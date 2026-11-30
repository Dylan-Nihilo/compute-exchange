import {LEGAL_VERSION} from "./legal.ts";
import {z} from "zod";

import {
  filterMarketSupplies,
  marketSupplies,
  paginateMarketSupplies,
  sortMarketSupplies,
  type MarketSort,
  type MarketSupply,
} from "../components/market/market-data.ts";
import {ApiError, createApiClient, type ApiClient} from "./api/client.ts";
import {BackendRequestError} from "./api/envelope.ts";
import type {FulfillmentMode, ProductAvailability} from "./domain/contracts.ts";
import {
  enabledRentalPrices,
  productPriceSchema,
  type RentalPrice,
} from "./flexible-pricing.ts";

// 2026-09-21 接口收口: 商品/交易配置读接口需登录, 浏览器经鉴权 BFF(/api/market-proxy)代理,
// 不再公开直连 /api/v1(SSR 直连同时废弃——市场页改为客户端取数)。
const marketProxyClient = createApiClient({baseUrl: "/api/market-proxy"});

const productSchema = z.object({
  id: z.number().int(),
  status: z.string().optional(),
  supplier_id: z.number().int().optional(),
  product_type: z.string(),
  gpu_model: z.string(),
  card_count: z.number().int().nonnegative(),
  machine_count: z.number().int().nonnegative().nullable(),
  rack_count: z.number().int().nonnegative().nullable(),
  memory_spec: z.string(),
  bandwidth_spec: z.string(),
  delivery_mode: z.string(),
  pricing_mode: z.string(),
  unit_price: z.number().int().nonnegative(),
  price_negotiable: z.boolean(),
  available_hours: z.string(),
  stock: z.number().int().nonnegative(),
  region: z.string(),
  total_pflops_approx: z.string().nullable().optional(),
  cpu_spec: z.string().optional(),
  storage_spec: z.string().optional(),
  min_order: z.number().int().positive().optional(),
  min_duration: z.number().int().positive().optional(),
  self_operated: z.boolean().optional(),
  supplier_name: z.string().optional(),
  health: z.enum(["unknown", "healthy", "degraded", "offline"]).optional(),
  // v1.2 (docs/26 §26.9): absent on backends before the managed rental release.
  fulfillment_mode: z.enum(["manual", "managed"]).optional(),
  availability: z.enum(["fulltime", "night_window"]).optional(),
  night_start_min: z.number().int().min(0).max(1439).nullable().optional(),
  night_end_min: z.number().int().min(0).max(1439).nullable().optional(),
  // compute productToJSON: ascending []int for card-split products, null otherwise.
  card_split_options: z.array(z.number().int()).nullable().optional(),
  max_free_per_node: z.number().int().nonnegative().nullable().optional(),
  prices: z.array(productPriceSchema).nullable().optional(),
});

export {productSchema as computeProductSchema};

const productDetailSchema = productSchema.extend({
  supplier_id: z.number().int(),
  total_pflops_approx: z.string().nullable(),
  power_capacity_kw: z.number().int().nonnegative().nullable(),
  cpu_spec: z.string(),
  storage_spec: z.string(),
  available_hours: z.string(),
  min_order: z.number().int().positive(),
  min_duration: z.number().int().positive(),
  status: z.string(),
  self_operated: z.boolean(),
});

const creditSchema = z.object({
  supplier_id: z.number().int(),
  fulfill_rate: z.number(),
  sla_rate: z.number(),
  violation_count: z.number().int().nonnegative(),
  total_orders: z.number().int().nonnegative(),
});

const envelopeSchema = z.object({
  code: z.number().int(),
  message: z.string(),
  data: z.unknown().optional(),
});

const pageSchema = z.object({
  list: z.array(productSchema).nullable(),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  page_size: z.number().int().positive(),
});

const detailSchema = z.object({
  product: productDetailSchema,
  credit: creditSchema.nullable(),
});

const productTypeLabels: Record<string, string> = {
  card_rental: "零租",
  center: "成熟算力中心",
  colocation: "空心机房",
  outright: "零售（买断）",
};

const deliveryModeLabels: Record<string, string> = {
  bare_metal: "裸金属",
  container: "容器",
  rack: "整机柜",
  vm: "虚拟机",
};

const pricingModeLabels: Record<string, string> = {
  daily: "按天",
  hourly: "按小时",
  monthly: "按月",
  nightly: "包夜",
  perpetual: "买断",
  weekly: "按周",
};

const statusLabels: Record<string, string> = {
  active: "在售",
  offline: "已下架",
  pending: "审核中",
  rejected: "未通过",
  sold_out: "交易进行中",
};

const priceSuffixes: Record<string, string> = {
  daily: "天",
  hourly: "小时",
  monthly: "月",
  nightly: "晚",
  weekly: "周",
};

const currencyFormatter = new Intl.NumberFormat("zh-CN", {
  currency: "CNY",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
  style: "currency",
});

type ComputeProduct = z.infer<typeof productSchema>;
type ComputeProductDetail = z.infer<typeof productDetailSchema>;

export type MarketQuery = {
  query: string;
  productType: string;
  gpuModel: string;
  region: string;
  deliveryMode: string;
  pricingMode: string;
  availableHours: string;
  priceMin: number | null;
  priceMax: number | null;
  /** Product spec filter `card_count_min`: listing has at least N cards in total. */
  cardCountMin: number | null;
  /** v1.2 `min_cards`: N cards can be rented at once (managed: within one node's free slots). */
  minCards: number | null;
  sort: MarketSort;
  page: number;
  pageSize: number;
};

export type MarketPage = {
  items: MarketSupply[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type MarketSearchParams = Record<
  string,
  string | string[] | undefined
>;

export const defaultMarketQuery: MarketQuery = {
  query: "",
  productType: "card_rental",
  gpuModel: "",
  region: "",
  deliveryMode: "",
  pricingMode: "",
  availableHours: "",
  priceMin: null,
  priceMax: null,
  cardCountMin: null,
  minCards: null,
  sort: "price_asc",
  page: 1,
  pageSize: 10,
};

const productTypes = ["card_rental", "outright", "center", "colocation"] as const;
const deliveryModes = ["bare_metal", "container", "rack", "vm"] as const;
const pricingModes = ["hourly", "daily", "weekly", "monthly", "nightly", "perpetual"] as const;
const marketSorts: readonly MarketSort[] = [
  "created_at_desc",
  "price_asc",
  "price_desc",
  "stock_desc",
];
const pageSizes = [10, 20, 50] as const;

export type MarketProductDetail = MarketSupply & {
  supplierId: string;
  /** 脱敏后的供给方名称(北京***有限公司/平台自营), 由后端下发 */
  supplierName?: string;
  productTypeLabel: string;
  cpuSpec: string;
  memorySpec: string;
  storageSpec: string;
  availableHours: string;
  minimumOrder: number;
  minimumDuration: number;
  durationUnit: string;
  status: string;
  statusLabel: string;
  selfOperated: boolean;
  machineCount: number | null;
  rackCount: number | null;
  totalPflopsApprox: string | null;
  powerCapacityKw: number | null;
  credit: {
    fulfillmentRate: number;
    slaRate: number;
    violationCount: number;
    totalOrders: number;
  } | null;
};

/**
 * v1.2 managed-rental fields. Keys are only present when the backend sends them, so legacy
 * products keep their exact mapped shape.
 */
export type ManagedRentalFields = {
  fulfillmentMode?: FulfillmentMode;
  availability?: ProductAvailability;
  nightWindow?: {startMin: number; endMin: number};
  cardSplitOptions?: number[];
  maxFreePerNode?: number;
  prices?: RentalPrice[];
};

function mapManagedRentalFields(product: ComputeProduct): ManagedRentalFields {
  // 后端会把当前可整机租用的卡数并入集合(可能不在平台分卡集合 1/2/4/6/8 内), 这里按正整数原样保留。
  const splitOptions = [...new Set((product.card_split_options ?? []).filter((option) => Number.isInteger(option) && option > 0))].sort((left, right) => left - right);
  const prices = product.prices ? enabledRentalPrices(product.prices) : [];
  return {
    ...(product.fulfillment_mode ? {fulfillmentMode: product.fulfillment_mode} : {}),
    ...(product.availability ? {availability: product.availability} : {}),
    ...(product.availability === "night_window" &&
    typeof product.night_start_min === "number" &&
    typeof product.night_end_min === "number"
      ? {nightWindow: {startMin: product.night_start_min, endMin: product.night_end_min}}
      : {}),
    ...(splitOptions.length ? {cardSplitOptions: splitOptions} : {}),
    ...(typeof product.max_free_per_node === "number" ? {maxFreePerNode: product.max_free_per_node} : {}),
    ...(prices.length ? {prices} : {}),
  };
}

export function mapComputeProduct(product: ComputeProduct): MarketSupply {
  const unitLabel =
    product.product_type === "colocation"
      ? "机柜"
      : product.product_type === "center" || product.product_type === "outright"
        ? "台"
        : "GPU";
  const listedUnits =
    unitLabel === "机柜"
      ? product.rack_count
      : unitLabel === "台"
        ? product.machine_count
        : product.card_count;
  const typeLabel = productTypeLabels[product.product_type] ?? "算力供给";
  const specification = [product.gpu_model, product.memory_spec]
    .filter(Boolean)
    .join(" ");
  const priceSuffix = priceSuffixes[product.pricing_mode];

  return {
    id: String(product.id),
    name: specification ? `${specification} ${typeLabel}` : typeLabel,
    gpuModel: product.gpu_model,
    region: product.region,
    totalUnits: Math.max(listedUnits ?? 0, product.stock),
    availableUnits: product.stock,
    ...(product.status ? {status: product.status} : {}),
    health: product.health ?? "unknown",
    unitLabel,
    deliveryMode:
      deliveryModeLabels[product.delivery_mode] ?? "协商交付",
    deliveryModeCode: product.delivery_mode,
    billingMode: pricingModeLabels[product.pricing_mode] ?? product.pricing_mode,
    network: product.bandwidth_spec || "—",
    unitPrice: product.price_negotiable
      ? "面议"
      : currencyFormatter.format(product.unit_price / 100),
    priceUnit:
      product.price_negotiable || !priceSuffix
        ? ""
        : `${unitLabel}·${priceSuffix}`,
    productType: product.product_type,
    pricingMode: product.pricing_mode,
    availableHours: product.available_hours,
    unitPriceMinor: product.price_negotiable ? undefined : product.unit_price,
    cardCount: product.card_count,
    supplierId: product.supplier_id ? String(product.supplier_id) : undefined,
    // 条件展开: 无企业名时不带键, 保持映射对象形状稳定(测试用 deepEqual 全量比对)。
    ...(product.supplier_name ? {supplierName: product.supplier_name} : {}),
    productTypeLabel: typeLabel,
    cpuSpec: product.cpu_spec,
    memorySpec: product.memory_spec,
    storageSpec: product.storage_spec,
    minimumOrder: product.min_order,
    minimumDuration: product.min_duration,
    selfOperated: product.self_operated,
    totalPflopsApprox: product.total_pflops_approx,
    ...mapManagedRentalFields(product),
  };
}

function mapComputeProductDetail(
  product: ComputeProductDetail,
  credit: z.infer<typeof creditSchema> | null,
): MarketProductDetail {
  return {
    ...mapComputeProduct(product),
    supplierId: String(product.supplier_id),
    productTypeLabel:
      productTypeLabels[product.product_type] ?? "算力供给",
    cpuSpec: product.cpu_spec,
    memorySpec: product.memory_spec,
    storageSpec: product.storage_spec,
    availableHours: product.available_hours,
    minimumOrder: product.min_order,
    minimumDuration: product.min_duration,
    durationUnit: priceSuffixes[product.pricing_mode] ?? "期",
    status: product.status,
    statusLabel: statusLabels[product.status] ?? "状态待确认",
    selfOperated: product.self_operated,
    machineCount: product.machine_count,
    rackCount: product.rack_count,
    totalPflopsApprox: product.total_pflops_approx,
    powerCapacityKw: product.power_capacity_kw,
    credit: credit
      ? {
          fulfillmentRate: credit.fulfill_rate,
          slaRate: credit.sla_rate,
          violationCount: credit.violation_count,
          totalOrders: credit.total_orders,
        }
      : null,
  };
}

function mapMockProductDetail(supply: MarketSupply): MarketProductDetail {
  return {
    ...supply,
    supplierId: "—",
    productTypeLabel: "按卡租赁",
    cpuSpec: "—",
    memorySpec: "—",
    storageSpec: "—",
    availableHours: "全天",
    minimumOrder: 1,
    minimumDuration: 1,
    durationUnit: supply.billingMode.replace(/^按/, "") || "期",
    status: "active",
    statusLabel: "在售",
    selfOperated: false,
    machineCount: null,
    rackCount: null,
    totalPflopsApprox: null,
    powerCapacityKw: null,
    credit: null,
  };
}

export function parseMarketQuery(params: MarketSearchParams): MarketQuery {
  return {
    query: textParam(params.q),
    productType:
      enumParam(params.product_type, productTypes) ||
      defaultMarketQuery.productType,
    gpuModel: textParam(params.gpu_model),
    region: textParam(params.region),
    deliveryMode: enumParam(params.delivery_mode, deliveryModes),
    pricingMode: enumParam(params.pricing_mode, pricingModes),
    availableHours: textParam(params.available_hours),
    priceMin: decimalParam(params.price_min),
    priceMax: decimalParam(params.price_max),
    cardCountMin: integerParam(params.card_count_min, null),
    minCards: integerParam(params.min_cards, null),
    sort: enumParam(params.sort, marketSorts) || defaultMarketQuery.sort,
    page: integerParam(params.page, 1) ?? 1,
    pageSize: enumNumberParam(
      params.page_size,
      pageSizes,
      defaultMarketQuery.pageSize,
    ),
  };
}

export function buildMarketHref(query: MarketQuery) {
  const params = new URLSearchParams();
  append(params, "q", query.query);
  if (query.productType !== defaultMarketQuery.productType) {
    append(params, "product_type", query.productType);
  }
  append(params, "gpu_model", query.gpuModel);
  append(params, "region", query.region);
  append(params, "delivery_mode", query.deliveryMode);
  append(params, "pricing_mode", query.pricingMode);
  append(params, "available_hours", query.availableHours);
  append(params, "price_min", query.priceMin);
  append(params, "price_max", query.priceMax);
  append(params, "card_count_min", query.cardCountMin);
  append(params, "min_cards", query.minCards);
  if (query.sort !== defaultMarketQuery.sort) params.set("sort", query.sort);
  if (query.page !== 1) params.set("page", String(query.page));
  if (query.pageSize !== defaultMarketQuery.pageSize) {
    params.set("page_size", String(query.pageSize));
  }
  const search = params.toString();
  return search ? `/market?${search}` : "/market";
}

export async function getMarketSupplies(
  query: MarketQuery = defaultMarketQuery,
  client: ApiClient | null = marketProxyClient,
): Promise<MarketPage> {
  if (!client) {
    const filtered = filterMarketSupplies(marketSupplies, query);
    const sorted = sortMarketSupplies(filtered, query.sort);
    const paginated = paginateMarketSupplies(sorted, query.page, query.pageSize);
    return {
      items: paginated.items,
      total: filtered.length,
      page: paginated.page,
      pageSize: query.pageSize,
      totalPages: paginated.totalPages,
    };
  }

  const params = new URLSearchParams({
    page: String(query.page),
    page_size: String(query.pageSize),
    sort: query.sort,
  });
  append(params, "q", query.query);
  append(params, "product_type", query.productType);
  append(params, "gpu_model", query.gpuModel);
  append(params, "region", query.region);
  append(params, "delivery_mode", query.deliveryMode);
  append(params, "pricing_mode", query.pricingMode);
  append(params, "available_hours", query.availableHours);
  append(params, "price_min", toMinorUnits(query.priceMin));
  append(params, "price_max", toMinorUnits(query.priceMax));
  append(params, "card_count_min", query.cardCountMin);
  // v1.2 (compute ListProducts): separate from card_count_min; older backends ignore it.
  append(params, "min_cards", query.minCards);

  const response = await client.request(
    `/products?${params.toString()}`,
    envelopeSchema,
    {cache: "no-store"},
  );
  if (response.code !== 0) {
    throw new ApiError(response.message, {
      code: String(response.code),
      details: response.data,
      status: 502,
    });
  }

  const page = pageSchema.parse(response.data);
  return {
    items: (page.list ?? []).map(mapComputeProduct),
    total: page.total,
    page: page.page,
    pageSize: page.page_size,
    totalPages: Math.max(1, Math.ceil(page.total / page.page_size)),
  };
}

export async function getMarketProduct(
  productId: string,
  client: ApiClient | null = marketProxyClient,
): Promise<MarketProductDetail | null> {
  if (!client) {
    const product = marketSupplies.find(({id}) => id === productId);
    return product ? mapMockProductDetail(product) : null;
  }
  if (!/^[1-9]\d*$/.test(productId)) return null;

  const response = await client.request(
    `/products/${productId}`,
    envelopeSchema,
    {cache: "no-store"},
  );
  if (response.code === 40400) return null;
  if (response.code !== 0) {
    throw new ApiError(response.message, {
      code: String(response.code),
      details: response.data,
      status: 502,
    });
  }

  const detail = detailSchema.parse(response.data);
  return mapComputeProductDetail(detail.product, detail.credit);
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function textParam(value: string | string[] | undefined) {
  return (firstParam(value) ?? "").trim().slice(0, 100);
}

function enumParam<const T extends string>(
  value: string | string[] | undefined,
  allowed: readonly T[],
) {
  const item = firstParam(value) ?? "";
  return allowed.includes(item as T) ? (item as T) : "";
}

function decimalParam(value: string | string[] | undefined) {
  const item = firstParam(value)?.trim();
  if (!item || !/^\d+(?:\.\d{1,2})?$/.test(item)) return null;
  const number = Number(item);
  return Number.isSafeInteger(Math.round(number * 100)) ? number : null;
}

function integerParam(
  value: string | string[] | undefined,
  fallback: number | null,
) {
  const item = firstParam(value)?.trim();
  if (!item || !/^\d+$/.test(item)) return fallback;
  const number = Number(item);
  return Number.isSafeInteger(number) && number > 0
    ? Math.min(number, 1_000_000)
    : fallback;
}

function enumNumberParam<const T extends number>(
  value: string | string[] | undefined,
  allowed: readonly T[],
  fallback: T,
) {
  const number = integerParam(value, fallback) ?? fallback;
  return allowed.includes(number as T) ? (number as T) : fallback;
}

function append(
  params: URLSearchParams,
  name: string,
  value: string | number | null,
) {
  if (value !== "" && value !== null) params.set(name, String(value));
}

function toMinorUnits(value: number | null) {
  return value === null ? null : Math.round(value * 100);
}

// ===== Checkout =====

const placeOrderResponseSchema = z.object({
  code: z.number().int(),
  message: z.string(),
  data: z.object({
    order_no: z.string(),
    total_amount: z.number().int().nonnegative(),
    platform_fee: z.number().int().nonnegative(),
    status: z.string(),
    payment_expires_at: z.string().nullable(),
  }).optional(),
});

export type PlaceOrderInput = {
  product_id: number;
  quantity: number;
  duration: number;
  compliance_agreed: boolean;
  /** v1.2: required for multi-price rental products; omitted for legacy single-price ones. */
  pricing_mode?: string;
  /** v1.2 nightly (compute/service.go:1070): first night, YYYY-MM-DD; required when pricing_mode=nightly. */
  night_start_date?: string;
};

export type PlaceOrderResult = {
  order_no: string;
  total_amount: number;
  platform_fee: number;
  status: string;
  payment_expires_at: string | null;
};

// 价格试算与后端 CalcOrderAmount 同口径: total = 单价(分) × 数量 × 计费周期数。
export function calcOrderPreview(unitPriceMinor: number, quantity: number, duration: number, feeRate: number) {
  if (![unitPriceMinor, quantity, duration, feeRate].every(Number.isSafeInteger) ||
      unitPriceMinor < 0 || quantity < 1 || duration < 1 || feeRate < 0 || feeRate > 10000) {
    throw new Error("订单参数无效");
  }
  const total = BigInt(unitPriceMinor) * BigInt(quantity) * BigInt(duration);
  if (total > 1_000_000_000_000n) throw new Error("订单金额超出上限");
  return {totalMinor: Number(total), feeMinor: Number(total * BigInt(feeRate) / 10000n)};
}

export async function getTradingConfig(client: ApiClient | null = marketProxyClient) {
  if (!client) throw new Error("交易配置暂不可用");
  const response = await client.request("/trading-config", envelopeSchema, {cache: "no-store"});
  if (response.code !== 0) throw new Error(response.message || "交易配置暂不可用");
  return z.object({trading_enabled: z.boolean(), fee_rate: z.number().int().min(0).max(10000)}).parse(response.data);
}

export async function placeOrder(
  input: PlaceOrderInput,
  fetchImplementation: typeof fetch = fetch,
): Promise<PlaceOrderResult> {
  let response: Response;
  try {
    response = await fetchImplementation("/api/checkout/orders", {
      method: "POST",
      headers: {"content-type": "application/json"},
      body: JSON.stringify({...input, compliance_version: LEGAL_VERSION}),
    });
  } catch {
    throw new BackendRequestError("订单服务暂不可用", {code: null, status: 0});
  }
  const parsed = placeOrderResponseSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!parsed.success) throw new BackendRequestError("订单服务返回格式错误", {code: null, status: response.status});
  if (!response.ok || parsed.data.code !== 0 || !parsed.data.data) {
    // Keep the backend code: 40900 (no whole-node capacity for the chosen cards) re-quotes the page.
    throw new BackendRequestError(parsed.data.message || "下单失败", {
      code: parsed.data.code,
      status: response.status,
    });
  }
  return parsed.data.data;
}

export async function submitProductInquiry(productId: string, input: {contact_name: string; contact_phone: string; message: string}, fetchImplementation: typeof fetch = fetch) {
  const response = await fetchImplementation(`/api/market/products/${encodeURIComponent(productId)}/inquiries`, {
    method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(input),
  });
  const parsed = envelopeSchema.extend({data: z.object({id: z.number().int().positive()}).optional()}).safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error("询价服务返回格式错误");
  if (!response.ok || parsed.data.code !== 0 || !parsed.data.data) throw new Error(parsed.data.message || "询价提交失败");
  return parsed.data.data;
}
