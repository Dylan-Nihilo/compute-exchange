"use client";

import {Button, Input, Label, Modal, TextField} from "@heroui/react";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {CircleOff, ShieldBan} from "lucide";
import Link from "next/link";
import {useState} from "react";
import {ConfirmDialog} from "@/components/system/confirm-dialog";

import {InteractiveIcon} from "@/components/system/interactive-icon";
import {
  type AdminRiskAlert,
  type AdminLead,
  type AdminOrder,
  type AdminRefund,
  assignAdminLead,
  bindAdminMerchant,
  executeAdminRefund,
  rejectAdminRefund,
  fetchAdminAuditLogs,
  fetchAdminInvoices,
  fetchAdminLeads,
  fetchAdminMerchants,
  fetchAdminOrders,
  fetchAdminPayments,
  fetchAdminProducts,
  fetchAdminRefunds,
  fetchAdminRiskAlerts,
  fetchAdminTickets,
  fetchAdminUsers,
  freezeAdminUser,
  offlineProduct,
  resolveRiskAlert,
  unfreezeAdminOrder,
  canUnfreezeAdminOrder,
  updateAdminOrderStatus,
} from "@/lib/admin-workspace";
import {useCurrentAccount} from "@/lib/auth/queries";
import {formatDateTime} from "@/lib/format/date";
import {notify} from "@/lib/notify";
import {pricingModeCopy, productStatusCopy, productTypeCopy} from "@/lib/supplier-workspace";
import {ticketStatusCopy} from "@/lib/buyer-tickets";
import {buyerOrderStatusCopy} from "@/lib/buyer-orders";
import {ListPagination} from "@/components/workspace/ui/list-pagination";
import {AdminTicketDialog} from "./admin-ticket-dialog";

import {
  AdminPage,
  AdminPanel,
  AdminTableHead,
  AdminTableShell,
  StatusBadge,
  adminTableClass,
} from "./admin-ui";

const money = new Intl.NumberFormat("zh-CN", {currency: "CNY", style: "currency"});

// 运营列表用可读名称替代 UID-x / #id 式展示; 老后端未下发新字段时回退原格式。
function orderBuyerLabel(order: AdminOrder) {
  return order.buyer_name || `UID-${order.buyer_id}`;
}
function orderProductLabel(order: AdminOrder) {
  return (
    (order.product_gpu_model || "").replace(/^NVIDIA\s+/i, "") ||
    (order.product_type ? productTypeCopy[order.product_type] ?? order.product_type : "") ||
    `商品 #${order.product_id}`
  );
}

export function AdminProducts() {
  const client = useQueryClient();
  const query = useQuery({queryKey: ["admin", "products"], queryFn: () => fetchAdminProducts({pageSize: 100})});
  const mutation = useMutation({
    mutationFn: (id: number) => offlineProduct(id),
    onSuccess: async () => { await client.invalidateQueries({queryKey: ["admin", "products"]}); notify.success("商品已下架"); },
    onError: (error) => notify.error(messageFor(error)),
  });
  return (
    <AdminPage title="商品管理" eyebrow="Catalog" description="查看商品规格与状态，审核待上架商品或下架在售商品。">
      <AdminPanel className="overflow-hidden p-3 sm:p-4">
        <AdminTableShell {...tableState(query, "暂无商品", "供给方发布的商品会显示在这里。") }>
          {query.data?.items.length ? <table className={adminTableClass}>
            <caption className="sr-only">平台商品列表</caption>
            <AdminTableHead><th scope="col">商品</th><th scope="col">供给方</th><th scope="col">类型</th><th scope="col">规格</th><th scope="col">价格</th><th scope="col">状态</th><th className="text-right" scope="col">操作</th></AdminTableHead>
            <tbody>{query.data.items.map((item) => <tr key={item.id}>
              <th className="px-4 py-3.5 font-medium text-[#173447]" scope="row">{item.gpu_model || `资源 #${item.id}`}</th>
              <td>{item.supplier_name || `UID-${item.supplier_id}`}</td><td>{productTypeCopy[item.product_type] ?? item.product_type}</td>
              <td>{item.product_type === "card_rental" ? `${item.card_count} 卡` : item.product_type === "colocation" ? `${item.rack_count ?? "—"} 机柜` : `${item.machine_count ?? "—"} 台`}</td>
              <td>{item.price_negotiable ? "面议" : `${money.format(item.unit_price / 100)} / ${pricingModeCopy[item.pricing_mode] ?? item.pricing_mode}`}</td>
              <td><StatusBadge status={item.status} label={productStatusCopy[item.status]} /></td>
              <td className="text-right">{item.status === "pending" ? <Link className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium text-accent focus-visible:outline-2 focus-visible:outline-offset-2" href="/admin/reviews?tab=products">去审核</Link> : item.status === "active" ? <Button isPending={mutation.isPending} size="sm" variant="tertiary" onPress={() => mutation.mutate(item.id)}><InteractiveIcon icon={CircleOff} size={14} />下架</Button> : "—"}</td>
            </tr>)}</tbody>
          </table> : null}
        </AdminTableShell>
      </AdminPanel>
    </AdminPage>
  );
}

export function AdminOrders() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [action, setAction] = useState<{order: AdminOrder; status: "cancelled" | "frozen"} | null>(null);
  const query = useQuery({queryKey: ["admin", "orders", {page, status}], queryFn: () => fetchAdminOrders({page, status, pageSize: 20}), staleTime: 0});
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 20));
  if (query.isSuccess && query.isFetchedAfterMount && !query.isFetching && page > totalPages) setPage(totalPages);
  const selected = query.data?.items.find((order) => order.id === selectedId);
  const [wrongFreeze, setWrongFreeze] = useState(false);
  const unfreeze = useMutation({
    mutationFn: (order: AdminOrder) => unfreezeAdminOrder(order.order_no, wrongFreeze),
    onSuccess: async (result) => {
      setSelectedId(null); setWrongFreeze(false);
      await client.invalidateQueries({queryKey: ["admin", "orders"]});
      notify.success(`订单已解冻，当前状态：${buyerOrderStatusCopy[result.status as keyof typeof buyerOrderStatusCopy] ?? result.status}`);
    },
    onError: async (error) => { await client.invalidateQueries({queryKey: ["admin", "orders"]}); notify.error(messageFor(error)); },
  });
  const mutation = useMutation({
    mutationFn: ({order, status}: NonNullable<typeof action>) => updateAdminOrderStatus(order.id, status),
    onSuccess: async (_, {status}) => { setAction(null); setSelectedId(null); await client.invalidateQueries({queryKey: ["admin", "orders"]}); notify.success(status === "frozen" ? "订单已冻结" : "订单已取消"); },
    onError: async (error) => { setAction(null); await client.invalidateQueries({queryKey: ["admin", "orders"]}); notify.error(messageFor(error)); },
  });
  return (
    <AdminPage title="订单管理" eyebrow="Orders" description="跟踪交易履约，必要时介入异常订单。">
      <label className="flex items-center gap-3 text-sm">订单状态
        <select aria-label="订单状态" className="min-h-10 rounded-xl border border-border bg-surface px-3" value={status} onChange={(event) => {setStatus(event.target.value); setPage(1);}}>
          <option value="">全部状态</option>
          {Object.entries(buyerOrderStatusCopy).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <AdminPanel className="overflow-hidden p-3 sm:p-4"><AdminTableShell {...tableState(query, "暂无订单", "当前条件下没有订单。") }>
        {query.data?.items.length ? <table className={adminTableClass}><caption className="sr-only">平台订单列表</caption>
          <AdminTableHead><th scope="col">订单号</th><th scope="col">买家</th><th scope="col">供给方</th><th scope="col">商品</th><th scope="col">金额</th><th scope="col">创建时间</th><th scope="col">状态</th><th className="text-right" scope="col">操作</th></AdminTableHead>
          <tbody>{query.data.items.map((item) => <tr key={item.id}><th className="px-4 py-3.5 font-medium" scope="row">{item.order_no}</th><td className="max-w-44 truncate">{orderBuyerLabel(item)}</td><td className="max-w-44 truncate">{item.supplier_name || "—"}</td><td><p className="max-w-52 truncate">{orderProductLabel(item)}</p><p className="text-[11px] text-[#8aa0ab]">×{item.quantity} · {item.duration} 个计费周期</p></td><td>{money.format(item.total_amount / 100)}</td><td>{formatDateTime(item.created_at)}</td><td><StatusBadge status={item.status} /></td><td className="text-right"><Button size="sm" variant="tertiary" onPress={() => setSelectedId(item.id)}>查看与处置</Button></td></tr>)}</tbody>
        </table> : null}
      </AdminTableShell></AdminPanel>
      {query.data ? <ListPagination page={page} totalPages={totalPages} onPageChange={setPage} /> : null}
      <Modal.Backdrop isOpen={Boolean(selected)} isKeyboardDismissDisabled={mutation.isPending} onOpenChange={(open) => {if (!open && !mutation.isPending) setSelectedId(null);}}>
        <Modal.Container size="lg" scroll="inside"><Modal.Dialog>
          <Modal.Header><Modal.Heading>订单处置</Modal.Heading><p className="break-all text-sm text-muted">{selected?.order_no}</p></Modal.Header>
          <Modal.Body>{selected ? <div className="space-y-5">
            <StatusBadge status={selected.status} />
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">买家</dt><dd>{orderBuyerLabel(selected)}<span className="ml-1 text-xs text-muted">UID-{selected.buyer_id}</span></dd></div>
              <div><dt className="text-muted">供给方</dt><dd>{selected.supplier_name || "—"}</dd></div>
              <div><dt className="text-muted">商品</dt><dd>{orderProductLabel(selected)}<span className="ml-1 text-xs text-muted">#{selected.product_id} · ×{selected.quantity} · {selected.duration} 个计费周期</span></dd></div>
              <div><dt className="text-muted">订单金额</dt><dd>{money.format(selected.total_amount / 100)}</dd></div>
              <div><dt className="text-muted">平台服务费</dt><dd>{money.format(selected.platform_fee / 100)}</dd></div>
              <div><dt className="text-muted">创建时间</dt><dd>{formatDateTime(selected.created_at)}</dd></div>
              <div><dt className="text-muted">租期结束</dt><dd>{selected.lease_end_at ? formatDateTime(selected.lease_end_at) : "—"}</dd></div>
            </dl>
            {!selected.allowed_actions.length && !canUnfreezeAdminOrder(selected) ? <p className="text-sm text-muted">当前状态没有可用处置操作。</p> : null}
            {canUnfreezeAdminOrder(selected) ? <div className="space-y-2 rounded-xl border border-border p-3 text-sm">
              <p>托管订单冻结期间租约暂停、容器与数据保留。解冻后订单状态由租约实况决定。若存在未结案的风控告警，请先结案再解冻。</p>
              <label className="flex items-start gap-2"><input className="mt-0.5" type="checkbox" checked={wrongFreeze} disabled={unfreeze.isPending} onChange={(event) => setWrongFreeze(event.target.checked)} />
                <span>误冻结（冻结期间记为平台责任停机，按买家选择的方式补偿）</span></label>
            </div> : null}
            <p className="text-sm text-muted">原路退款暂未开放。</p>
          </div> : null}</Modal.Body>
          <Modal.Footer className="flex-wrap">
            <Button variant="tertiary" isDisabled={mutation.isPending} onPress={() => setSelectedId(null)}>返回列表</Button>
            {selected && canUnfreezeAdminOrder(selected) ? <Button variant="primary" isPending={unfreeze.isPending} isDisabled={mutation.isPending} onPress={() => unfreeze.mutate(selected)}>解冻订单</Button> : null}
            {selected?.allowed_actions.map((status) => <Button key={status} variant="danger-soft" isDisabled={mutation.isPending} onPress={() => setAction({order: selected, status})}>{status === "frozen" ? "冻结订单" : "关闭订单"}</Button>)}
          </Modal.Footer>
        </Modal.Dialog></Modal.Container>
      </Modal.Backdrop>
      <ConfirmDialog open={action !== null} title={action?.status === "frozen" ? "冻结订单" : "关闭订单"} confirmLabel={action?.status === "frozen" ? "冻结订单" : "关闭订单"} isDestructive isPending={mutation.isPending}
        description={action ? `订单 ${action.order.order_no} ${action.status === "frozen" ? "冻结后，平台访问凭证将失效，资源仍保留占用。" : "关闭后将释放占用资源并使平台访问凭证失效，无法恢复。尚未开始租期的已付订单将经易宝原路自动退款；已开始租期的订单不会自动退款，需在「资金与对账」的退款待办中由运营执行。"}关联的待支付续租订单将一并取消。` : ""}
        onCancel={() => setAction(null)} onConfirm={() => {if (action) mutation.mutate(action);}} />
    </AdminPage>
  );
}

const refundStatusCopy: Record<string, string> = {pending: "排队中", processing: "退款中", success: "已退款", failed: "退款失败"};
const merchantStatusCopy: Record<string, string> = {
  COMPLETED: "已开通", INIT: "待提交", WAIT_SIGN: "待签约", REVIEWING: "审核中", REVIEW_BACK: "已驳回",
  AUTHENTICITY_VERIFYING: "真实性验证中", AGREEMENT_SIGNING: "协议签署中", BUSINESS_OPENING: "业务开通中",
};

export function AdminFinance() {
  const client = useQueryClient();
  const invoices = useQuery({queryKey: ["admin", "invoices"], queryFn: () => fetchAdminInvoices({pageSize: 100})});
  const payments = useQuery({queryKey: ["admin", "payments"], queryFn: () => fetchAdminPayments()});
  const refunds = useQuery({queryKey: ["admin", "payment", "refunds"], queryFn: () => fetchAdminRefunds()});
  const merchants = useQuery({queryKey: ["admin", "payment", "merchants"], queryFn: () => fetchAdminMerchants()});
  const [refundTarget, setRefundTarget] = useState<AdminRefund | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const refund = useMutation({
    mutationFn: (item: AdminRefund) => executeAdminRefund(item.order_no, refundReason),
    onSuccess: async (status) => {
      await client.invalidateQueries({queryKey: ["admin", "payment", "refunds"]});
      setRefundTarget(null);
      setRefundReason("");
      notify.success(status === "pending" ? "款项尚未清算，已排队，清算后自动提交易宝退款" : "已提交易宝原路退款");
    },
    onError: (error) => notify.error(messageFor(error)),
  });
  const [rejectTarget, setRejectTarget] = useState<AdminRefund | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const reject = useMutation({
    mutationFn: (item: AdminRefund) => rejectAdminRefund(item.order_no, rejectReason),
    onSuccess: async () => {
      await client.invalidateQueries({queryKey: ["admin", "payment", "refunds"]});
      setRejectTarget(null);
      setRejectReason("");
      notify.success("已驳回退款申请，订单恢复到申请前的状态");
    },
    onError: (error) => notify.error(messageFor(error)),
  });
  const [bindUserId, setBindUserId] = useState("");
  const [bindMerchantNo, setBindMerchantNo] = useState("");
  const bind = useMutation({
    mutationFn: () => bindAdminMerchant(Number(bindUserId), bindMerchantNo),
    onSuccess: async () => {
      await client.invalidateQueries({queryKey: ["admin", "payment", "merchants"]});
      setBindUserId("");
      setBindMerchantNo("");
      notify.success("收款商编已绑定，该供给方的待分账订单将自动分账");
    },
    onError: (error) => notify.error(messageFor(error)),
  });
  const pendingRefunds = refunds.data?.filter((item) => item.refund_status !== "success").length;
  const canExecute = (item: AdminRefund) => item.payment_status === "paid" && (item.refund_status === null || item.refund_status === "failed");

  return (
    <AdminPage title="资金与对账" eyebrow="Finance" description="易宝支付退款处理、供给方收款商编与开票状态。">
      <div className="grid gap-4 sm:grid-cols-3">
        <AdminPanel className="px-5 py-4"><p className="text-xs text-[#78909c]">待处理退款</p><p className="mt-2 text-2xl font-semibold text-[#173447]">{pendingRefunds ?? "—"}</p></AdminPanel>
        <AdminPanel className="px-5 py-4"><p className="text-xs text-[#78909c]">今日支付流水</p><p className="mt-2 text-2xl font-semibold text-[#173447]">{payments.data?.length ?? "—"}</p></AdminPanel>
        <AdminPanel className="px-5 py-4"><p className="text-xs text-[#78909c]">发票申请</p><p className="mt-2 text-2xl font-semibold text-[#173447]">{invoices.data?.total ?? "—"}</p></AdminPanel>
      </div>

      <AdminPanel className="overflow-hidden p-3 sm:p-4">
        <h2 className="px-1 pb-3 text-sm font-semibold text-[#173447]">退款待办</h2>
        <AdminTableShell {...tableState(refunds, "暂无退款待办", "买家申请退款或交付后关闭的已付订单会显示在这里。") }>
          {refunds.data?.length ? <table className={adminTableClass}><caption className="sr-only">退款待办</caption>
            <AdminTableHead><th scope="col">订单</th><th scope="col">买家</th><th scope="col">金额</th><th scope="col">订单状态</th><th scope="col">退款状态</th><th scope="col">清算</th><th scope="col">说明</th><th className="text-right" scope="col">操作</th></AdminTableHead>
            <tbody>{refunds.data.map((item) => <tr key={item.order_no}>
              <th className="whitespace-nowrap px-4 py-3.5 font-medium text-[#173447]" scope="row">{item.order_no}</th>
              <td>UID-{item.buyer_id}</td>
              <td className="whitespace-nowrap">{money.format(item.amount / 100)}</td>
              <td><StatusBadge status={item.order_status} /></td>
              <td>{item.refund_status ? <StatusBadge status={item.refund_status} label={refundStatusCopy[item.refund_status]} /> : <StatusBadge status="pending" label="待运营处理" />}</td>
              <td className="whitespace-nowrap">{item.cleared_at ? formatDateTime(item.cleared_at) : "未清算"}</td>
              <td><p className="max-w-48 truncate" title={item.refund_reason}>{item.refund_reason || "—"}</p></td>
              <td className="text-right"><div className="flex justify-end gap-2">{item.order_status === "refunding" && (item.refund_status === null || item.refund_status === "pending" || item.refund_status === "failed") ? <Button size="sm" variant="outline" onPress={() => {setRejectTarget(item); setRejectReason("");}}>驳回</Button> : null}{canExecute(item) ? <Button size="sm" variant="danger-soft" onPress={() => {setRefundTarget(item); setRefundReason(item.refund_reason);}}>{item.refund_status === "failed" ? "重试退款" : "执行退款"}</Button> : null}</div></td>
            </tr>)}</tbody>
          </table> : null}
        </AdminTableShell>
      </AdminPanel>

      <AdminPanel className="overflow-hidden p-3 sm:p-4">
        <h2 className="px-1 pb-1 text-sm font-semibold text-[#173447]">供给方收款商编</h2>
        <p className="px-1 pb-3 text-xs text-[#78909c]">供给方自助开通或运营绑定易宝商编后，交付确认且清算完成的订单自动分账。商编不能填写平台收单商编。</p>
        <form className="flex flex-wrap items-end gap-3 px-1 pb-4" onSubmit={(event) => {event.preventDefault(); bind.mutate();}}>
          <TextField className="w-40" value={bindUserId} onChange={setBindUserId}><Label>供给方 UID</Label><Input inputMode="numeric" placeholder="如 101" /></TextField>
          <TextField className="w-64" value={bindMerchantNo} onChange={setBindMerchantNo}><Label>易宝商编</Label><Input inputMode="numeric" placeholder="8-32 位数字" /></TextField>
          <Button type="submit" isPending={bind.isPending} isDisabled={!bindUserId.trim() || !bindMerchantNo.trim()}>绑定商编</Button>
        </form>
        <AdminTableShell {...tableState(merchants, "暂无收款商编", "供给方开通或运营绑定后会显示在这里。") }>
          {merchants.data?.length ? <table className={adminTableClass}><caption className="sr-only">供给方收款商编</caption>
            <AdminTableHead><th scope="col">供给方</th><th scope="col">商编</th><th scope="col">状态</th><th scope="col">来源</th><th scope="col">审核意见</th><th scope="col">更新时间</th></AdminTableHead>
            <tbody>{merchants.data.map((item) => <tr key={item.id}>
              <th className="whitespace-nowrap px-4 py-3.5 font-medium text-[#173447]" scope="row">UID-{item.user_id}</th>
              <td className="whitespace-nowrap">{item.merchant_no ?? "—"}</td>
              <td><StatusBadge status={item.application_status === "COMPLETED" ? "success" : "pending"} label={merchantStatusCopy[item.application_status] ?? item.application_status} /></td>
              <td>{item.bound_by ? `运营绑定 (UID-${item.bound_by})` : "自助开通"}</td>
              <td><p className="max-w-56 truncate" title={item.audit_opinion}>{item.audit_opinion || "—"}</p></td>
              <td className="whitespace-nowrap">{formatDateTime(item.updated_at)}</td>
            </tr>)}</tbody>
          </table> : null}
        </AdminTableShell>
      </AdminPanel>

      <AdminPanel className="overflow-hidden p-3 sm:p-4"><h2 className="px-1 pb-3 text-sm font-semibold text-[#173447]">发票</h2><AdminTableShell {...tableState(invoices, "暂无发票记录", "开票申请会显示在这里。") }>
        {invoices.data?.items.length ? <table className={adminTableClass}><caption className="sr-only">发票记录</caption><AdminTableHead><th scope="col">申请单</th><th scope="col">买家</th><th scope="col">抬头</th><th scope="col">金额</th><th scope="col">状态</th><th scope="col">申请时间</th></AdminTableHead><tbody>{invoices.data.items.map((item) => <tr key={item.id}><th className="px-4 py-3.5 font-medium text-[#173447]" scope="row">{item.invoice_no}</th><td>UID-{item.buyer_id}</td><td>{item.company_name}</td><td>{money.format(item.amount_fen / 100)}</td><td><StatusBadge status={item.status} /></td><td>{formatDateTime(item.applied_at)}</td></tr>)}</tbody></table> : null}
      </AdminTableShell></AdminPanel>

      <Modal.Backdrop isOpen={rejectTarget !== null} onOpenChange={(open) => {if (!open && !reject.isPending) setRejectTarget(null);}}>
        <Modal.Container><Modal.Dialog className="sm:max-w-md">
          <Modal.Header><Modal.Heading>驳回退款申请</Modal.Heading></Modal.Header>
          <Modal.Body className="space-y-3 text-sm text-[#24495d]">
            <p>订单 {rejectTarget?.order_no} 将恢复到买家申请退款前的状态，供给方结算继续进行。驳回原因会通知买家。平台托管订单与续租订单不支持驳回。</p>
            <TextField value={rejectReason} onChange={setRejectReason}><Label>驳回原因</Label><Input maxLength={200} placeholder="如：资源已按约交付并确认" /></TextField>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" isDisabled={reject.isPending} onPress={() => setRejectTarget(null)}>取消</Button>
            <Button isDisabled={rejectReason.trim().length < 2} isPending={reject.isPending} onPress={() => {if (rejectTarget) reject.mutate(rejectTarget);}}>确认驳回</Button>
          </Modal.Footer>
        </Modal.Dialog></Modal.Container>
      </Modal.Backdrop>

      <Modal.Backdrop isOpen={refundTarget !== null} onOpenChange={(open) => {if (!open && !refund.isPending) setRefundTarget(null);}}>
        <Modal.Container><Modal.Dialog className="sm:max-w-md">
          <Modal.Header><Modal.Heading>执行原路退款</Modal.Heading></Modal.Header>
          <Modal.Body className="space-y-3 text-sm text-[#24495d]">
            <p>订单 {refundTarget?.order_no} 将全额 {refundTarget ? money.format(refundTarget.amount / 100) : ""} 经易宝原路退回买家。已分账给供给方的部分会从其易宝账户同步退回；供给方余额不足时退款会失败，需联系供给方后重试。</p>
            <TextField value={refundReason} onChange={setRefundReason}><Label>退款说明</Label><Input maxLength={80} placeholder="如：买家申请退款，运营已核实" /></TextField>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" isDisabled={refund.isPending} onPress={() => setRefundTarget(null)}>取消</Button>
            <Button variant="danger" isPending={refund.isPending} onPress={() => {if (refundTarget) refund.mutate(refundTarget);}}>确认退款</Button>
          </Modal.Footer>
        </Modal.Dialog></Modal.Container>
      </Modal.Backdrop>
    </AdminPage>
  );
}

const leadTypeCopy: Record<string, string> = {compute: "算力询价", finance_lease: "融资租赁", equipment: "设备居间", construction: "机房建设"};
const leadSourceCopy: Record<string, string> = {leasing_page: "融资租赁页", equipment_page: "设备页", construction_page: "机电页", equipment_market: "设备市场询价", product_inquiry: "算力商品询价"};

export function AdminCrm() {
  const client = useQueryClient();
  const account = useCurrentAccount().data;
  const [detail, setDetail] = useState<AdminLead | null>(null);
  const query = useQuery({queryKey: ["admin", "leads"], queryFn: () => fetchAdminLeads({pageSize: 100})});
  const mutation = useMutation({
    mutationFn: (id: number) => assignAdminLead(id, Number(account?.id)),
    onSuccess: async () => { await client.invalidateQueries({queryKey: ["admin", "leads"]}); setDetail(null); notify.success("线索已由你跟进"); },
    onError: (error) => notify.error(messageFor(error)),
  });
  const assigneeLabel = (item: AdminLead) =>
    item.assignee_id ? (String(item.assignee_id) === account?.id ? "我" : `UID-${item.assignee_id}`) : "待分配";
  const canAssign = (item: AdminLead) => item.status === "new" && !item.assignee_id;

  return (
    <AdminPage title="CRM 线索" eyebrow="CRM" description="跟进算力询价、设备居间与工程建设需求，点击详情查看完整信息。">
      <AdminPanel className="overflow-hidden p-3 sm:p-4">
        <AdminTableShell {...tableState(query, "暂无业务线索", "客户提交需求后会显示在这里。") }>
          {query.data?.items.length ? <table className={adminTableClass}>
            <caption className="sr-only">CRM 线索</caption>
            {/* 长文本(需求描述/企业全称)不进列表, 点「详情」在弹窗看全量, 避免表格挤压换行 */}
            <AdminTableHead><th scope="col">联系人</th><th scope="col">类型</th><th scope="col">联系方式</th><th scope="col">企业</th><th scope="col">预算/期限</th><th scope="col">状态</th><th scope="col">负责人</th><th scope="col">提交时间</th><th className="text-right" scope="col">操作</th></AdminTableHead>
            <tbody>{query.data.items.map((item) => <tr key={item.id}>
              <th className="whitespace-nowrap px-4 py-3.5 font-medium text-[#173447]" scope="row">{item.contact_name}</th>
              <td className="whitespace-nowrap">{leadTypeCopy[item.type] ?? item.type}</td>
              <td className="whitespace-nowrap">{item.contact_phone || item.contact_email}</td>
              <td><p className="max-w-40 truncate">{item.company_name || "—"}</p></td>
              <td className="whitespace-nowrap">{[item.amount_range, item.term].filter(Boolean).join(" / ") || "—"}</td>
              <td><StatusBadge status={item.status} /></td>
              <td className="whitespace-nowrap">{assigneeLabel(item)}</td>
              <td className="whitespace-nowrap">{formatDateTime(item.created_at)}</td>
              <td className="text-right"><div className="flex justify-end gap-2">
                <Button size="sm" variant="tertiary" onPress={() => setDetail(item)}>详情</Button>
                {canAssign(item) ? <Button size="sm" variant="primary" isDisabled={!account} isPending={mutation.isPending} onPress={() => mutation.mutate(item.id)}>由我跟进</Button> : null}
              </div></td>
            </tr>)}</tbody>
          </table> : null}
        </AdminTableShell>
      </AdminPanel>

      <Modal.Root isOpen={detail !== null} onOpenChange={(open) => { if (!open) setDetail(null); }}>
        <Modal.Backdrop>
          <Modal.Container size="lg" scroll="inside"><Modal.Dialog>
            <Modal.Header>
              <Modal.Heading>线索详情</Modal.Heading>
              {detail ? <p className="text-sm text-muted">{leadTypeCopy[detail.type] ?? detail.type} · {formatDateTime(detail.created_at)}</p> : null}
            </Modal.Header>
            <Modal.Body>{detail ? <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={detail.status} /><span className="text-sm text-muted">负责人：{assigneeLabel(detail)}</span></div>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-muted">联系人</dt><dd className="mt-1 font-medium">{detail.contact_name}</dd></div>
                <div><dt className="text-muted">联系电话</dt><dd className="mt-1">{detail.contact_phone || "—"}</dd></div>
                <div><dt className="text-muted">邮箱</dt><dd className="mt-1 break-all">{detail.contact_email || "—"}</dd></div>
                <div><dt className="text-muted">企业名称</dt><dd className="mt-1 break-words">{detail.company_name || "—"}</dd></div>
                <div><dt className="text-muted">预算/金额</dt><dd className="mt-1">{detail.amount_range || "—"}</dd></div>
                <div><dt className="text-muted">期望期限</dt><dd className="mt-1">{detail.term || "—"}</dd></div>
                <div><dt className="text-muted">来源</dt><dd className="mt-1">{leadSourceCopy[detail.source] ?? (detail.source || "—")}</dd></div>
                <div><dt className="text-muted">线索编号</dt><dd className="mt-1">#{detail.id}</dd></div>
              </dl>
              <div>
                <p className="text-sm text-muted">需求描述</p>
                <p className="mt-2 rounded-xl bg-[#f3f8fa] px-4 py-3 text-sm leading-6 whitespace-pre-wrap break-words text-[#24495d]">{detail.description || "—"}</p>
              </div>
            </div> : null}</Modal.Body>
            <Modal.Footer className="flex-wrap">
              <Button variant="tertiary" onPress={() => setDetail(null)}>关闭</Button>
              {detail && canAssign(detail) ? <Button variant="primary" isDisabled={!account} isPending={mutation.isPending} onPress={() => mutation.mutate(detail.id)}>由我跟进</Button> : null}
            </Modal.Footer>
          </Modal.Dialog></Modal.Container>
        </Modal.Backdrop>
      </Modal.Root>
    </AdminPage>
  );
}

export function AdminRisk() {
  const client = useQueryClient();
  const [freezing, setFreezing] = useState<AdminRiskAlert | null>(null);
  const query = useQuery({queryKey: ["admin", "risk"], queryFn: () => fetchAdminRiskAlerts({pageSize: 100})});
  const mutation = useMutation({mutationFn: ({id, decision}: {id: number; decision: "freeze" | "dismiss"}) => resolveRiskAlert(id, decision), onSuccess: async () => { setFreezing(null); await client.invalidateQueries({queryKey: ["admin", "risk"]}); notify.success("告警已处置"); }, onError: async (error) => { setFreezing(null); await client.invalidateQueries({queryKey: ["admin", "risk"]}); notify.error(messageFor(error)); }});
  return <AdminPage title="风控工作台" eyebrow="Risk" description="处置交易、账户与履约风险告警。"><AdminPanel className="overflow-hidden p-3 sm:p-4"><AdminTableShell {...tableState(query, "暂无风险告警", "当前没有待处置告警。")}>{query.data?.items.length ? <table className={adminTableClass}><caption className="sr-only">风险告警</caption><AdminTableHead><th scope="col">等级</th><th scope="col">类型</th><th scope="col">对象</th><th scope="col">触发规则</th><th scope="col">状态</th><th scope="col">时间</th><th className="text-right" scope="col">操作</th></AdminTableHead><tbody>{query.data.items.map((item) => <tr key={item.id}><td>{item.level}</td><th className="px-4 py-3.5 font-medium text-[#173447]" scope="row">{item.alert_type}</th><td>{item.target_type} #{item.target_id}</td><td>{item.rule_detail}</td><td><StatusBadge status={item.status} /></td><td>{formatDateTime(item.created_at)}</td><td><div className="flex justify-end gap-2">{["pending", "processing"].includes(item.status) ? <><Button isDisabled={mutation.isPending || item.status === "processing"} size="sm" variant="tertiary" onPress={() => mutation.mutate({id: item.id, decision: "dismiss"})}>忽略</Button><Button isDisabled={mutation.isPending || !["order", "user", "account"].includes(item.target_type) || item.target_id <= 0} size="sm" variant="danger-soft" onPress={() => setFreezing(item)}><InteractiveIcon icon={ShieldBan} size={14} />{item.status === "processing" ? "重试冻结" : "冻结"}</Button></> : "—"}</div></td></tr>)}</tbody></table> : null}</AdminTableShell></AdminPanel><ConfirmDialog open={Boolean(freezing)} title="确认冻结" confirmLabel="确认冻结" isDestructive isPending={mutation.isPending}
 description={freezing ? `${freezing.target_type === "order" ? "订单" : "账户"} #${freezing.target_id} 冻结后，${freezing.target_type === "order" ? "该订单的访问凭证将被吊销" : "该账户将无法继续访问平台"}。` : ""}
 onCancel={() => setFreezing(null)} onConfirm={() => freezing && mutation.mutate({id: freezing.id, decision: "freeze"})} /></AdminPage>;
}

export function AdminTickets() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const query = useQuery({queryKey: ["admin", "tickets", {page, status, keyword}], queryFn: () => fetchAdminTickets({page, status, keyword, pageSize: 20}), staleTime: 0});
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 20));
  if (query.isSuccess && query.isFetchedAfterMount && !query.isFetching && page > totalPages) setPage(totalPages);
  return <AdminPage title="工单处理" eyebrow="Support" description="处理故障、不可用与交易申诉。">
    <div className="flex flex-wrap items-end gap-4">
      <label className="grid gap-2 text-sm">工单状态
        <select aria-label="工单状态" className="min-h-10 rounded-xl border border-border bg-surface px-3" value={status} onChange={(event) => {setStatus(event.target.value); setPage(1);}}>
          <option value="">全部状态</option>
          {Object.entries(ticketStatusCopy).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <TextField className="w-full sm:max-w-sm" value={keyword} onChange={(value) => {setKeyword(value); setPage(1);}}><Label>搜索工单</Label><Input placeholder="工单号或标题" /></TextField>
    </div>
    <AdminPanel className="overflow-hidden p-3 sm:p-4"><AdminTableShell {...tableState(query, "暂无工单", "当前条件下没有工单。")}>{query.data?.items.length ? <table className={adminTableClass}>
      <caption className="sr-only">平台工单</caption><AdminTableHead><th scope="col">工单号</th><th scope="col">标题</th><th scope="col">买家</th><th scope="col">关联订单</th><th scope="col">状态</th><th scope="col">更新时间</th><th className="text-right" scope="col">操作</th></AdminTableHead>
      <tbody>{query.data.items.map((item) => <tr key={item.id}><th className="px-4 py-3.5 font-medium" scope="row">{item.ticket_no}</th><td className="max-w-72 whitespace-pre-wrap break-words">{item.title}</td><td>UID-{item.buyer_id}</td><td>{item.order_no}</td><td><StatusBadge status={item.status} /></td><td>{formatDateTime(item.updated_at)}</td><td className="text-right"><Button size="sm" variant="tertiary" onPress={() => setSelectedId(item.id)}>查看工单</Button></td></tr>)}</tbody>
    </table> : null}</AdminTableShell></AdminPanel>
    {query.data ? <ListPagination page={page} totalPages={totalPages} onPageChange={setPage} /> : null}
    {selectedId !== null ? <AdminTicketDialog key={selectedId} id={selectedId} onClose={() => setSelectedId(null)} /> : null}
  </AdminPage>;
}

export function AdminUsers() {
  const client = useQueryClient();
  const query = useQuery({queryKey: ["admin", "users"], queryFn: () => fetchAdminUsers()});
  const mutation = useMutation({mutationFn: (id: number) => freezeAdminUser(id), onSuccess: async () => { await client.invalidateQueries({queryKey: ["admin", "users"]}); notify.success("账户已冻结"); }, onError: (error) => notify.error(messageFor(error))});
  return <AdminPage title="用户管理" eyebrow="Accounts" description="查看账户身份和当前状态。"><AdminPanel className="overflow-hidden p-3 sm:p-4"><AdminTableShell {...tableState(query, "暂无用户数据", "用户服务尚未返回账户记录。")}>{query.data?.length ? <table className={adminTableClass}><caption className="sr-only">平台用户</caption><AdminTableHead><th scope="col">账户</th><th scope="col">手机号</th><th scope="col">邮箱</th><th scope="col">角色</th><th scope="col">状态</th><th scope="col">注册时间</th><th className="text-right" scope="col">操作</th></AdminTableHead><tbody>{query.data.map((item) => <tr key={item.id}><th className="px-4 py-3.5 font-medium text-[#173447]" scope="row">UID-{item.id}</th><td>{item.phone}</td><td>{item.email || "—"}</td><td>{item.roles.join(" / ")}</td><td><StatusBadge status={item.status} /></td><td>{formatDateTime(item.created_at)}</td><td className="text-right">{item.status === "active" ? <Button size="sm" variant="danger-soft" onPress={() => mutation.mutate(item.id)}>冻结</Button> : "—"}</td></tr>)}</tbody></table> : null}</AdminTableShell></AdminPanel></AdminPage>;
}

export function AdminAudit() {
  const query = useQuery({queryKey: ["admin", "audit"], queryFn: () => fetchAdminAuditLogs({pageSize: 100})});
  return <AdminPage title="审计日志" eyebrow="Audit" description="追踪后台关键操作与变更记录。"><AdminPanel className="overflow-hidden p-3 sm:p-4"><AdminTableShell {...tableState(query, "暂无审计记录", "管理员操作后会形成审计记录。")}>{query.data?.items.length ? <table className={adminTableClass}><caption className="sr-only">审计日志</caption><AdminTableHead><th scope="col">操作人</th><th scope="col">动作</th><th scope="col">对象</th><th scope="col">结果</th><th scope="col">IP</th></AdminTableHead><tbody>{query.data.items.map((item) => <tr key={item.id}><td>UID-{item.operator_id}</td><th className="px-4 py-3.5 font-medium text-[#173447]" scope="row">{item.action}</th><td>{item.target_type} #{item.target_id || "—"}</td><td className="max-w-80 truncate">{item.after_value || "—"}</td><td>{item.ip || "—"}</td></tr>)}</tbody></table> : null}</AdminTableShell></AdminPanel></AdminPage>;
}

function tableState(query: {isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown}, emptyTitle: string, emptyDescription: string) {
  return {emptyTitle, emptyDescription, isLoading: query.isPending, error: query.isError ? messageFor(query.error) : undefined, onRetry: () => void query.refetch()};
}

function messageFor(error: unknown) {
  const message = error instanceof Error ? error.message : "请求未完成";
  return message === "order not active" ? "订单状态已变化，请刷新后重试。" : message;
}
