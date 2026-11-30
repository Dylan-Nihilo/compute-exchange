import {z} from "zod";
import {ticketMessageSchema, ticketSchema} from "./buyer-tickets.ts";
import {equipmentWireSchema, type EquipmentWire} from "./equipment-api.ts";

export type AdminEquipment = EquipmentWire;

const qualificationSchema = z.object({
  id: z.number().int().positive(),
  user_id: z.number().int().positive(),
  qual_type: z.string(),
  cert_name: z.string(),
  cert_number: z.string(),
  cert_url: z.string(),
  expires_at: z.string().nullable(),
  status: z.string(),
  rejected_reason: z.string().optional(),
  created_at: z.string(),
  application: z.object({
    company_name: z.string(),
    credit_code: z.string(),
    representative: z.string(),
    representative_id_number: z.string(),
    business_license_file_name: z.string(),
    contact_method: z.string(),
    bank_name: z.string(),
    account_name: z.string(),
    account_number: z.string(),
    facility_address: z.string(),
    has_idc_license: z.boolean(),
    power_description: z.string(),
    cooling_description: z.string(),
  }).optional(),
});

const productSchema = z.object({
  id: z.number().int().positive(),
  supplier_id: z.number().int().positive(),
  supplier_name: z.string().optional(),
  product_type: z.string(),
  gpu_model: z.string(),
  card_count: z.number().int().nonnegative(),
  machine_count: z.number().int().positive().nullable(),
  total_pflops_approx: z.string().nullable(),
  power_capacity_kw: z.number().int().positive().nullable(),
  rack_count: z.number().int().positive().nullable(),
  cpu_spec: z.string(),
  memory_spec: z.string(),
  storage_spec: z.string(),
  bandwidth_spec: z.string(),
  delivery_mode: z.string(),
  pricing_mode: z.string(),
  unit_price: z.number().int().nonnegative(),
  price_negotiable: z.boolean(),
  available_hours: z.string(),
  stock: z.number().int().nonnegative(),
  min_order: z.number().int().positive(),
  min_duration: z.number().int().positive(),
  region: z.string(),
  status: z.string(),
  health: z.string().optional(),
  self_operated: z.boolean(),
  compliance_agreed: z.boolean().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

const orderSchema = z.object({
  supplier_name: z.string().optional(),
  /** 买家标识: 已认证企业名, 无企业认证时为手机号(运营内部可见全量) */
  buyer_name: z.string().optional(),
  product_gpu_model: z.string().optional(),
  product_type: z.string().optional(),
  id: z.number().int().positive(),
  order_no: z.string(),
  buyer_id: z.number().int().positive(),
  product_id: z.number().int().positive(),
  quantity: z.number().int().positive(),
  duration: z.number().int().positive(),
  unit_price: z.number().int().nonnegative(),
  total_amount: z.number().int().nonnegative(),
  platform_fee: z.number().int().nonnegative(),
  status: z.string(),
  allowed_actions: z.array(z.enum(["cancelled", "frozen"])).default([]),
  // compute.Order fulfillment snapshot (migration 026); absent on older backends → manual behaviour.
  fulfillment_mode: z.string().optional(),
  payment_expires_at: z.string().nullable(),
  lease_start_at: z.string().nullable(),
  lease_end_at: z.string().nullable(),
  compliance_agreed: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

const invoiceSchema = z.object({
  id: z.number().int().positive(),
  invoice_no: z.string(),
  buyer_id: z.number().int().positive(),
  company_name: z.string(),
  tax_no: z.string(),
  bank_name: z.string(),
  bank_account: z.string(),
  amount_fen: z.number().int().nonnegative(),
  invoice_type: z.string(),
  status: z.string(),
  tax_invoice_no: z.string().nullable().optional(),
  pdf_filename: z.string().nullable().optional(),
  reject_reason: z.string().nullable().optional(),
  applied_at: z.string(),
  issued_at: z.string().nullable(),
});

const leadSchema = z.object({
  id: z.number().int().positive(),
  type: z.string(),
  contact_name: z.string(),
  contact_phone: z.string(),
  contact_email: z.string(),
  company_name: z.string().optional().default(""),
  description: z.string(),
  amount_range: z.string(),
  term: z.string(),
  source: z.string().optional().default(""),
  status: z.string(),
  assignee_id: z.number().int().positive().nullable(),
  created_at: z.string(),
});

const alertSchema = z.object({
  id: z.number().int().positive(),
  level: z.string(),
  alert_type: z.string(),
  target_type: z.string(),
  target_id: z.number().int().nonnegative(),
  rule_detail: z.string(),
  status: z.string(),
  created_at: z.string(),
});

const auditLogSchema = z.object({
  id: z.number().int().positive(),
  operator_id: z.number().int().nonnegative(),
  action: z.string(),
  target_type: z.string(),
  target_id: z.number().int().nonnegative(),
  before_value: z.string(),
  after_value: z.string(),
  ip: z.string(),
  created_at: z.string(),
});

const userSchema = z.object({
  id: z.number().int().positive(),
  phone: z.string(),
  email: z.string(),
  status: z.string(),
  roles: z.array(z.string()),
  created_at: z.string(),
});

const paymentSchema = z.object({
  id: z.number().int().positive(),
  payment_no: z.string().optional(),
  order_no: z.string().optional(),
  amount: z.number().int().nonnegative().optional(),
  status: z.string().optional(),
  created_at: z.string().optional(),
}).passthrough();

// 退款待办: 买家申请退款、交付后被关闭或已进入易宝退款流程的支付。
const refundSchema = z.object({
  order_no: z.string(),
  order_status: z.string(),
  buyer_id: z.number().int().positive(),
  amount: z.number().int().nonnegative(),
  payment_status: z.string(),
  refund_status: z.enum(["pending", "processing", "success", "failed"]).nullable(),
  refund_reason: z.string(),
  paid_at: z.string().nullable(),
  cleared_at: z.string().nullable(),
  refunded_at: z.string().nullable(),
});

// 供给方易宝收款商编(分账接收方)。
const merchantSchema = z.object({
  id: z.number().int().positive(),
  user_id: z.number().int().positive(),
  merchant_no: z.string().nullable(),
  application_status: z.string(),
  audit_opinion: z.string(),
  bound_by: z.number().int().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

const configSchema = z.object({
  fee_rate: z.number().int().nonnegative(),
  trading_enabled: z.boolean(),
});

const noticeSchema = z.object({
  id: z.number().int().positive(),
  content: z.string(),
  status: z.string(),
  created_by: z.number().int().positive(),
  created_at: z.string(),
});

const envelope = <T extends z.ZodTypeAny>(data: T) =>
  z.object({code: z.number().int(), message: z.string(), data: data.optional()});

const listEnvelope = <T extends z.ZodTypeAny>(item: T) =>
  envelope(z.array(item).nullable());

const pageEnvelope = <T extends z.ZodTypeAny>(item: T) =>
  envelope(
    z.object({
      list: z.array(item).nullable(),
      total: z.number().int().nonnegative(),
      page: z.number().int().positive(),
      page_size: z.number().int().positive(),
    }),
  );

const actionEnvelope = envelope(z.unknown());

export type AdminQualification = z.infer<typeof qualificationSchema>;
export type AdminProduct = z.infer<typeof productSchema>;
export type AdminOrder = z.infer<typeof orderSchema>;
export type AdminInvoice = z.infer<typeof invoiceSchema>;
export type AdminTicket = z.infer<typeof ticketSchema>;
export type AdminLead = z.infer<typeof leadSchema>;
export type AdminRiskAlert = z.infer<typeof alertSchema>;
export type AdminAuditLog = z.infer<typeof auditLogSchema>;
export type AdminUser = z.infer<typeof userSchema>;
export type AdminPayment = z.infer<typeof paymentSchema>;
export type AdminRefund = z.infer<typeof refundSchema>;
export type AdminMerchant = z.infer<typeof merchantSchema>;
export type AdminConfig = z.infer<typeof configSchema>;
export type AdminNotice = z.infer<typeof noticeSchema>;

type FetchPage = {page?: number; pageSize?: number; status?: string; keyword?: string};

async function request<T extends {code: number; message: string}>(
  url: string,
  schema: z.ZodType<T>,
  fallbackMessage: string,
  init?: RequestInit,
  fetchImplementation: typeof fetch = fetch,
) {
  let response: Response;
  try {
    response = await fetchImplementation(url, init);
  } catch {
    throw new Error("管理工作台服务暂不可用");
  }
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error("管理服务返回格式错误");
  if (!response.ok || parsed.data.code !== 0) {
    throw new Error(parsed.data.message || fallbackMessage);
  }
  return parsed.data;
}

function pageQuery({page = 1, pageSize = 20, status, keyword}: FetchPage = {}) {
  const params = new URLSearchParams({page: String(page), page_size: String(pageSize)});
  if (status) params.set("status", status);
  if (keyword?.trim()) params.set("keyword", keyword.trim());
  return params.toString();
}

function action(
  url: string,
  fallbackMessage: string,
  init: RequestInit,
  fetchImplementation: typeof fetch,
) {
  return request(url, actionEnvelope, fallbackMessage, init, fetchImplementation);
}

export function fetchAdminQualifications(
  status: "pending" | "all" = "pending",
  fetchImplementation: typeof fetch = fetch,
) {
  const query = status === "all" ? "?status=all" : "";
  return request(
    `/api/admin/audits/qualifications${query}`,
    listEnvelope(qualificationSchema),
    "资质审核列表读取失败",
    undefined,
    fetchImplementation,
  ).then(({data}) => data ?? []);
}

export function approveQualification(id: number, fetchImplementation: typeof fetch = fetch) {
  return action(`/api/admin/audits/qualifications/${id}/approve`, "资质审核失败", {method: "POST"}, fetchImplementation);
}

export function rejectQualification(id: number, reason: string, fetchImplementation: typeof fetch = fetch) {
  return action(
    `/api/admin/audits/qualifications/${id}/reject`,
    "资质驳回失败",
    {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({reason})},
    fetchImplementation,
  );
}

export function fetchAdminProducts(query: FetchPage = {}, fetchImplementation: typeof fetch = fetch) {
  return request(`/api/admin/products?${pageQuery(query)}`, pageEnvelope(productSchema), "商品列表读取失败", undefined, fetchImplementation)
    .then(({data}) => ({items: data?.list ?? [], total: data?.total ?? 0}));
}

export function reviewProduct(id: number, decision: "approve" | "reject", reason?: string, fetchImplementation: typeof fetch = fetch) {
  return action(`/api/admin/audits/products/${id}/${decision}`, "商品审核失败", {
    method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({reason}),
  }, fetchImplementation);
}

export function offlineProduct(id: number, fetchImplementation: typeof fetch = fetch) {
  return action(`/api/admin/products/${id}/offline`, "商品下架失败", {method: "PATCH"}, fetchImplementation);
}

// ===== 设备商品(设备市场)审核 =====

export function fetchAdminEquipments(query: FetchPage = {}, fetchImplementation: typeof fetch = fetch) {
  return request(`/api/admin/equipments?${pageQuery(query)}`, pageEnvelope(equipmentWireSchema), "设备商品列表读取失败", undefined, fetchImplementation)
    .then(({data}) => ({items: data?.list ?? [], total: data?.total ?? 0}));
}

// 驳回原因落库(rejected_reason), 供应方修改重提后回到 pending 再次进入本队列。
export function reviewEquipment(id: number, decision: "approve" | "reject", reason?: string, fetchImplementation: typeof fetch = fetch) {
  return action(`/api/admin/equipments/${id}/${decision}`, "设备商品审核失败", {
    method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({reason}),
  }, fetchImplementation);
}

export function fetchAdminOrders(query: FetchPage = {}, fetchImplementation: typeof fetch = fetch) {
  return request(`/api/admin/orders?${pageQuery(query)}`, pageEnvelope(orderSchema), "订单列表读取失败", undefined, fetchImplementation)
    .then(({data}) => ({items: data?.list ?? [], total: data?.total ?? 0}));
}

export function updateAdminOrderStatus(id: number, status: "cancelled" | "frozen", fetchImplementation: typeof fetch = fetch) {
  return action(
    `/api/admin/orders/${id}/status`,
    "订单状态更新失败",
    {method: "PATCH", headers: {"content-type": "application/json"}, body: JSON.stringify({status})},
    fetchImplementation,
  );
}

/** Managed frozen orders can be unfrozen (T-088); manual orders are not eligible (backend 40001). */
export function canUnfreezeAdminOrder(order: {status: string; fulfillment_mode?: string}) {
  return order.status === "frozen" && order.fulfillment_mode === "managed";
}

/**
 * POST /admin/orders/:id/unfreeze `{wrong_freeze}` → `{order_no, status, wrong_freeze}`. The resulting status is
 * decided by the lease (active/paid/pending_payment/completed); `wrong_freeze` records a platform-liable outage.
 */
export async function unfreezeAdminOrder(orderNo: string, wrongFreeze: boolean, fetchImplementation: typeof fetch = fetch) {
  const {data} = await request(
    `/api/admin/orders/${encodeURIComponent(orderNo)}/unfreeze`,
    envelope(z.object({order_no: z.string(), status: z.string(), wrong_freeze: z.boolean()})),
    "订单解冻失败",
    {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({wrong_freeze: wrongFreeze})},
    fetchImplementation,
  );
  if (!data) throw new Error("订单解冻失败");
  return data;
}

export function fetchAdminInvoices(query: FetchPage & {status?: string} = {}, fetchImplementation: typeof fetch = fetch) {
  const params = new URLSearchParams(pageQuery(query));
  if (query.status) params.set("status", query.status);
  return request(`/api/admin/invoices?${params}`, pageEnvelope(invoiceSchema), "发票列表读取失败", undefined, fetchImplementation)
    .then(({data}) => ({items: data?.list ?? [], total: data?.total ?? 0}));
}

export function rejectAdminInvoice(id: number, reason: string, fetchImplementation: typeof fetch = fetch) {
  return action(
    `/api/admin/invoices/${id}/reject`,
    "发票驳回失败",
    {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({reason})},
    fetchImplementation,
  );
}

export function issueAdminInvoice(
  id: number,
  pdf: File,
  taxInvoiceNo = "",
  fetchImplementation: typeof fetch = fetch,
) {
  const body = new FormData();
  body.set("pdf", pdf);
  if (taxInvoiceNo.trim()) body.set("tax_invoice_no", taxInvoiceNo.trim());
  return action(
    `/api/admin/invoices/${id}/issue`,
    "开票提交失败",
    {method: "POST", body},
    fetchImplementation,
  );
}

export function fetchAdminTickets(query: FetchPage = {}, fetchImplementation: typeof fetch = fetch) {
  return request(`/api/admin/tickets?${pageQuery(query)}`, pageEnvelope(ticketSchema), "工单列表读取失败", undefined, fetchImplementation)
    .then(({data}) => ({items: data?.list ?? [], total: data?.total ?? 0}));
}

export async function fetchAdminTicketDetail(id: number, fetchImplementation: typeof fetch = fetch) {
  const result = await request(`/api/admin/tickets/${id}`, envelope(z.object({
    ticket: ticketSchema,
    messages: z.array(ticketMessageSchema).nullable(),
  })), "工单详情读取失败", {cache: "no-store"}, fetchImplementation);
  if (!result.data) throw new Error("工单详情读取失败");
  return {ticket: result.data.ticket, messages: result.data.messages ?? []};
}

export function appendAdminTicketMessage(id: number, content: string, fetchImplementation: typeof fetch = fetch) {
  return action(`/api/admin/tickets/${id}/messages`, "回复发送失败", {
    method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({content: content.trim()}),
  }, fetchImplementation);
}

export function updateAdminTicket(
  id: number,
  decision: "claim" | "resolve" | "close",
  fetchImplementation: typeof fetch = fetch,
) {
  return action(`/api/admin/tickets/${id}/${decision}`, "工单状态更新失败", {method: "POST"}, fetchImplementation);
}

export function fetchAdminPayments(fetchImplementation: typeof fetch = fetch) {
  return request("/api/admin/payment/list", listEnvelope(paymentSchema), "支付流水读取失败", undefined, fetchImplementation)
    .then(({data}) => data ?? []);
}

export function fetchAdminRefunds(fetchImplementation: typeof fetch = fetch) {
  return request("/api/admin/payment/refunds", listEnvelope(refundSchema), "退款待办读取失败", {cache: "no-store"}, fetchImplementation)
    .then(({data}) => data ?? []);
}

// executeAdminRefund 经易宝原路退款; 款项未清算时先排队(pending), 清算后自动提交。
export async function executeAdminRefund(orderNo: string, reason: string, fetchImplementation: typeof fetch = fetch) {
  const result = await request(
    `/api/admin/payment/refunds/${encodeURIComponent(orderNo)}`,
    envelope(z.object({refund_status: z.enum(["pending", "processing", "success", "failed"])})),
    "退款提交失败",
    {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({reason: reason.trim()})},
    fetchImplementation,
  );
  if (!result.data) throw new Error("退款提交失败");
  return result.data.refund_status;
}

// rejectAdminRefund 驳回买家的退款申请(人工交付订单): 订单回到申请前的阶段, 供给方结算不再被挂起。
export async function rejectAdminRefund(orderNo: string, reason: string, fetchImplementation: typeof fetch = fetch) {
  await request(
    `/api/admin/orders/${encodeURIComponent(orderNo)}/refund/reject`,
    envelope(z.unknown()),
    "退款驳回失败",
    {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({reason: reason.trim()})},
    fetchImplementation,
  );
}

export function fetchAdminMerchants(fetchImplementation: typeof fetch = fetch) {
  return request("/api/admin/payment/merchants", listEnvelope(merchantSchema), "收款商编读取失败", {cache: "no-store"}, fetchImplementation)
    .then(({data}) => data ?? []);
}

export function isYeepayMerchantNo(value: string) {
  return /^\d{8,32}$/.test(value.trim());
}

export function bindAdminMerchant(userId: number, merchantNo: string, fetchImplementation: typeof fetch = fetch) {
  if (!Number.isInteger(userId) || userId <= 0) return Promise.reject(new Error("请输入有效的供给方 UID"));
  if (!isYeepayMerchantNo(merchantNo)) return Promise.reject(new Error("易宝商编应为 8-32 位数字"));
  return action(`/api/admin/payment/merchants/${userId}`, "商编绑定失败", {
    method: "PUT", headers: {"content-type": "application/json"}, body: JSON.stringify({merchant_no: merchantNo.trim()}),
  }, fetchImplementation);
}

export function fetchAdminLeads(query: FetchPage = {}, fetchImplementation: typeof fetch = fetch) {
  return request(`/api/admin/leads?${pageQuery(query)}`, pageEnvelope(leadSchema), "线索列表读取失败", undefined, fetchImplementation)
    .then(({data}) => ({items: data?.list ?? [], total: data?.total ?? 0}));
}

export function assignAdminLead(id: number, assigneeId: number, fetchImplementation: typeof fetch = fetch) {
  return action(
    `/api/admin/leads/${id}/assign`,
    "线索分配失败",
    {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({assignee_id: assigneeId})},
    fetchImplementation,
  );
}

export function fetchAdminRiskAlerts(query: FetchPage = {}, fetchImplementation: typeof fetch = fetch) {
  return request(`/api/admin/risk/alerts?${pageQuery(query)}`, pageEnvelope(alertSchema), "风控告警读取失败", undefined, fetchImplementation)
    .then(({data}) => ({items: data?.list ?? [], total: data?.total ?? 0}));
}

export function resolveRiskAlert(id: number, decision: "freeze" | "dismiss", fetchImplementation: typeof fetch = fetch) {
  return action(`/api/admin/risk/alerts/${id}/${decision}`, "告警处置失败", {method: "POST"}, fetchImplementation);
}

export function fetchAdminAuditLogs(query: FetchPage = {}, fetchImplementation: typeof fetch = fetch) {
  return request(`/api/admin/audit-logs?${pageQuery(query)}`, pageEnvelope(auditLogSchema), "审计日志读取失败", undefined, fetchImplementation)
    .then(({data}) => ({items: data?.list ?? [], total: data?.total ?? 0}));
}

export function fetchAdminConfig(fetchImplementation: typeof fetch = fetch) {
  return request("/api/admin/config", envelope(configSchema), "系统配置读取失败", undefined, fetchImplementation)
    .then(({data}) => { if (!data) throw new Error("系统配置读取失败"); return data; });
}

export function updateAdminConfig(key: string, value: string, fetchImplementation: typeof fetch = fetch) {
  return action(
    "/api/admin/config",
    "系统配置更新失败",
    {method: "PUT", headers: {"content-type": "application/json"}, body: JSON.stringify({key, value})},
    fetchImplementation,
  );
}

export function fetchAdminUsers(fetchImplementation: typeof fetch = fetch) {
  return request("/api/admin/users", envelope(z.array(userSchema)), "用户列表读取失败", undefined, fetchImplementation)
    .then(({data}) => data ?? []);
}

export function freezeAdminUser(id: number, fetchImplementation: typeof fetch = fetch) {
  return action(`/api/admin/users/${id}/freeze`, "用户状态更新失败", {method: "PATCH"}, fetchImplementation);
}

export function createAdminNotice(content: string, fetchImplementation: typeof fetch = fetch) {
  return action(
    "/api/admin/cms/notices",
    "公告发布失败",
    {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({content})},
    fetchImplementation,
  );
}

export function fetchAdminNotices(fetchImplementation: typeof fetch = fetch) {
  return request("/api/admin/cms/notices", listEnvelope(noticeSchema), "公告读取失败", undefined, fetchImplementation)
    .then(({data}) => data ?? []);
}

export async function fetchAdminSummary(fetchImplementation: typeof fetch = fetch) {
  const [qualifications, products, orders, alerts] = await Promise.all([
    fetchAdminQualifications("pending", fetchImplementation),
    fetchAdminProducts({status: "pending", pageSize: 100}, fetchImplementation),
    fetchAdminOrders({pageSize: 100}, fetchImplementation),
    fetchAdminRiskAlerts({pageSize: 100}, fetchImplementation),
  ]);
  return {
    pendingQualifications: qualifications.filter(({status}) => status === "pending").length,
    pendingProducts: products.total,
    activeOrders: orders.items.filter(({status}) => !["completed", "cancelled", "refunded"].includes(status)).length,
    openRiskAlerts: alerts.items.filter(({status}) => status === "pending").length,
  };
}
