import React, { useState } from 'react';
import { Plus, Check, PackageCheck, Banknote, Truck } from 'lucide-react';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { ROLES } from '@/data/roles';
import { PurchaseOrder, Supplier } from '@/types/domain';
import { addDays, format } from 'date-fns';
import { formatCurrency, formatDate, todayIsoDate } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
} from '@/components/ui/Primitives';

export function PurchasesPage() {
  const {
    purchaseOrders,
    suppliers,
    supplierPayments,
    products,
    settings,
    activeRole,
    savePurchaseOrder,
    updatePurchaseOrderStatus,
    receivePurchaseOrder,
    recordSupplierPayment,
    pushToast,
  } = useSuperMartStore();

  const canWrite = ROLES[activeRole].permissions.purchases.write;
  const canApprove = ROLES[activeRole].permissions.purchases.approve;
  const canReceive = ROLES[activeRole].permissions.purchases.receive;

  const [tab, setTab] = useState<'pos' | 'suppliers' | 'payments'>('pos');
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    supplierId: suppliers[0]?.id ?? '',
    orderDate: todayIsoDate(),
    dueDate: format(addDays(new Date(), 14), 'yyyy-MM-dd'),
    notes: '',
    lines: [{ productId: products[0]?.id ?? '', orderedQty: 20, unitCostSnapshot: products[0]?.costPrice ?? 0, taxRate: products[0]?.taxClass ?? 5 }],
  });

  const [receivePo, setReceivePo] = useState<PurchaseOrder | null>(null);
  const [grnInvoice, setGrnInvoice] = useState('');
  const [grnBatches, setGrnBatches] = useState<{ lineId: string; receiveQty: number; batchCode: string; expiryDate: string }[]>([]);

  const [paySupplier, setPaySupplier] = useState<Supplier | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payRef, setPayRef] = useState('');

  const handleSavePo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = savePurchaseOrder(poForm);
    if (!res.ok) {
      pushToast({ title: 'PO error', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: `Created ${res.data?.poNo}`, description: 'Submitted for approval.', variant: 'success' });
    setPoModalOpen(false);
  };

  const openGrnModal = (po: PurchaseOrder) => {
    setReceivePo(po);
    setGrnInvoice(po.invoiceNo ?? `INV-${Math.floor(1000 + Math.random() * 8999)}`);
    setGrnBatches(
      po.lines.map((l) => ({
        lineId: l.id,
        receiveQty: Math.max(0, l.orderedQty - l.receivedQty),
        batchCode: `GRN-${todayIsoDate().replace(/-/g, '').slice(2)}-${Math.floor(10 + Math.random() * 89)}`,
        expiryDate: format(addDays(new Date(), 30), 'yyyy-MM-dd'),
      }))
    );
  };

  const handleReceiveGrn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivePo) return;
    const res = receivePurchaseOrder(receivePo.id, grnInvoice, grnBatches);
    if (!res.ok) {
      pushToast({ title: 'GRN failed', description: res.error, variant: 'error' });
      return;
    }
    pushToast({
      title: `Received GRN for ${receivePo.poNo}`,
      description: 'Stock batches created in Receiving Bay & supplier payable updated.',
      variant: 'success',
    });
    setReceivePo(null);
  };

  const handleRecordPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySupplier) return;
    const res = recordSupplierPayment({
      supplierId: paySupplier.id,
      amount: payAmount,
      method: 'bank_transfer_demo',
      referenceNote: payRef,
    });
    if (!res.ok) {
      pushToast({ title: 'Payment error', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Simulated supplier payment posted', description: `${cur(payAmount)} to ${paySupplier.name}`, variant: 'success' });
    setPaySupplier(null);
  };

  const cur = (n: number) => formatCurrency(n, settings.currency, settings.currencySymbol);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl">Purchases & Suppliers</h1>
          <p className="text-xs text-stone-500">
            Purchase orders, GRN receiving into stock batches, cost snapshots & simulated supplier payables.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-cream-dark dark:bg-stone-800 p-1">
            <button onClick={() => setTab('pos')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'pos' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
              Purchase Orders ({purchaseOrders.length})
            </button>
            <button onClick={() => setTab('suppliers')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'suppliers' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
              Suppliers ({suppliers.length})
            </button>
            <button onClick={() => setTab('payments')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'payments' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
              Payables Ledger ({supplierPayments.length})
            </button>
          </div>
          {canWrite && (
            <Button size="sm" onClick={() => setPoModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> New PO
            </Button>
          )}
        </div>
      </div>

      {tab === 'pos' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm text-[11px] uppercase text-stone-600">
                <tr>
                  <th className="px-3.5 py-2.5">PO # / Invoice</th>
                  <th className="px-3.5 py-2.5">Supplier</th>
                  <th className="px-3.5 py-2.5">Lines</th>
                  <th className="px-3.5 py-2.5">Order / Due</th>
                  <th className="px-3.5 py-2.5 text-right">Total</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                {purchaseOrders.map((po) => {
                  const sup = suppliers.find((s) => s.id === po.supplierId);
                  return (
                    <tr key={po.id} className="hover:bg-cream/60 dark:hover:bg-stone-800/40">
                      <td className="px-3.5 py-2.5 font-mono">
                        <div className="font-bold text-forest-800 dark:text-emerald-400">{po.poNo}</div>
                        <div className="text-[10px] text-stone-500">{po.invoiceNo ?? 'No invoice yet'}</div>
                      </td>
                      <td className="px-3.5 py-2.5 font-medium">{sup?.name ?? po.supplierId}</td>
                      <td className="px-3.5 py-2.5">{po.lines.length} SKU(s)</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-stone-500">
                        {formatDate(po.orderDate, 'dd MMM')} → {formatDate(po.dueDate, 'dd MMM')}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold tabular-nums">{cur(po.grandTotal)}</td>
                      <td className="px-3.5 py-2.5">
                        <Badge
                          tone={
                            po.status === 'received'
                              ? 'green'
                              : po.status === 'approved' || po.status === 'partially_received'
                              ? 'blue'
                              : po.status === 'pending_approval'
                              ? 'amber'
                              : po.status === 'cancelled'
                              ? 'red'
                              : 'slate'
                          }
                        >
                          {po.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          {canApprove && (po.status === 'pending_approval' || po.status === 'draft') && (
                            <Button
                              size="xs"
                              variant="primary"
                              onClick={() => {
                                updatePurchaseOrderStatus(po.id, 'approved');
                                pushToast({ title: `${po.poNo} approved`, variant: 'success' });
                              }}
                            >
                              <Check className="w-3 h-3" /> Approve
                            </Button>
                          )}
                          {canReceive && (po.status === 'approved' || po.status === 'partially_received') && (
                            <Button size="xs" variant="outline" onClick={() => openGrnModal(po)}>
                              <PackageCheck className="w-3 h-3" /> Receive GRN
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {suppliers.map((sup) => (
            <Card key={sup.id} className="p-4 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-forest-700" />
                  <h3 className="font-display font-bold text-sm">{sup.name}</h3>
                </div>
                <div className="text-xs text-stone-500">
                  {sup.contactPerson} • {sup.city} • Net {sup.paymentTermsDays} days
                </div>
                <div className="text-[11px] font-mono text-stone-400">
                  {sup.phone} • GSTIN: {sup.gstinDemo}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] uppercase text-stone-400">Payable</div>
                <div className="font-mono font-bold text-base text-fresh-red-600">{cur(sup.balancePayable)}</div>
                {sup.balancePayable > 0 && (
                  <Button
                    size="xs"
                    variant="outline"
                    className="mt-1.5"
                    onClick={() => {
                      setPaySupplier(sup);
                      setPayAmount(sup.balancePayable);
                      setPayRef(`DEMO-NEFT-${Math.floor(100 + Math.random() * 899)}`);
                    }}
                  >
                    <Banknote className="w-3 h-3" /> Record Pay
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'payments' && (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm text-[11px] uppercase text-stone-600">
              <tr>
                <th className="px-3.5 py-2.5">Ref</th>
                <th className="px-3.5 py-2.5">Date</th>
                <th className="px-3.5 py-2.5">Supplier</th>
                <th className="px-3.5 py-2.5">Mode (Demo)</th>
                <th className="px-3.5 py-2.5">Reference Note</th>
                <th className="px-3.5 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-warm dark:divide-stone-800">
              {supplierPayments.map((py) => (
                <tr key={py.id}>
                  <td className="px-3.5 py-2.5 font-mono font-bold">{py.refNo}</td>
                  <td className="px-3.5 py-2.5">{formatDate(py.date)}</td>
                  <td className="px-3.5 py-2.5">{suppliers.find((s) => s.id === py.supplierId)?.name ?? py.supplierId}</td>
                  <td className="px-3.5 py-2.5 uppercase font-mono text-[10px]">{py.method.replace(/_/g, ' ')}</td>
                  <td className="px-3.5 py-2.5 text-stone-500">{py.referenceNote}</td>
                  <td className="px-3.5 py-2.5 text-right font-mono font-bold text-forest-800">{cur(py.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* New PO Modal */}
      <Modal
        open={poModalOpen}
        onClose={() => setPoModalOpen(false)}
        title="Create Purchase Order"
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPoModalOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleSavePo}>Submit PO</Button>
          </>
        }
      >
        <form onSubmit={handleSavePo} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Supplier" required>
              <Select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Order Date">
              <Input type="date" value={poForm.orderDate} onChange={(e) => setPoForm({ ...poForm, orderDate: e.target.value })} />
            </Field>
            <Field label="Due Date">
              <Input type="date" value={poForm.dueDate} onChange={(e) => setPoForm({ ...poForm, dueDate: e.target.value })} />
            </Field>
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold text-stone-600">PO Line Items</div>
            {poForm.lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-6">
                  <Select
                    value={line.productId}
                    onChange={(e) => {
                      const p = products.find((x) => x.id === e.target.value);
                      const next = [...poForm.lines];
                      next[idx] = { ...line, productId: e.target.value, unitCostSnapshot: p?.costPrice ?? 0, taxRate: p?.taxClass ?? 5 };
                      setPoForm({ ...poForm, lines: next });
                    }}
                  >
                    {products.filter((p) => !p.isArchived).map((p) => (
                      <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2">
                  <Input
                    type="number"
                    min={1}
                    value={line.orderedQty}
                    onChange={(e) => {
                      const next = [...poForm.lines];
                      next[idx] = { ...line, orderedQty: Number(e.target.value) };
                      setPoForm({ ...poForm, lines: next });
                    }}
                    placeholder="Qty"
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    value={line.unitCostSnapshot}
                    onChange={(e) => {
                      const next = [...poForm.lines];
                      next[idx] = { ...line, unitCostSnapshot: Number(e.target.value) };
                      setPoForm({ ...poForm, lines: next });
                    }}
                    placeholder="Unit Cost"
                  />
                </div>
                <div className="col-span-1 text-right">
                  {poForm.lines.length > 1 && (
                    <Button variant="ghost" size="xs" onClick={() => setPoForm({ ...poForm, lines: poForm.lines.filter((_, i) => i !== idx) })}>×</Button>
                  )}
                </div>
              </div>
            ))}
            <Button
              variant="outline"
              size="xs"
              onClick={() =>
                setPoForm({
                  ...poForm,
                  lines: [...poForm.lines, { productId: products[0]?.id ?? '', orderedQty: 10, unitCostSnapshot: products[0]?.costPrice ?? 0, taxRate: products[0]?.taxClass ?? 5 }],
                })
              }
            >
              <Plus className="w-3 h-3" /> Add Line
            </Button>
          </div>
        </form>
      </Modal>

      {/* Receive GRN Modal */}
      <Modal
        open={Boolean(receivePo)}
        onClose={() => setReceivePo(null)}
        title={`Receive Goods (GRN) — ${receivePo?.poNo ?? ''}`}
        subtitle="Creates stock batches in Receiving Bay & preserves cost snapshots."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setReceivePo(null)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleReceiveGrn}>Post GRN to Stock</Button>
          </>
        }
      >
        <form onSubmit={handleReceiveGrn} className="space-y-3">
          <Field label="Supplier Invoice No." required>
            <Input value={grnInvoice} onChange={(e) => setGrnInvoice(e.target.value)} className="font-mono" />
          </Field>
          {receivePo?.lines.map((line, idx) => {
            const p = products.find((x) => x.id === line.productId);
            const g = grnBatches[idx];
            if (!g) return null;
            return (
              <div key={line.id} className="p-3 rounded-lg border border-border-warm space-y-2">
                <div className="text-xs font-semibold">{p?.name ?? line.productId} (Ordered: {line.orderedQty})</div>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Receive Qty">
                    <Input
                      type="number"
                      min={0}
                      value={g.receiveQty}
                      onChange={(e) => {
                        const next = [...grnBatches];
                        next[idx] = { ...g, receiveQty: Number(e.target.value) };
                        setGrnBatches(next);
                      }}
                    />
                  </Field>
                  <Field label="Batch Code">
                    <Input
                      value={g.batchCode}
                      onChange={(e) => {
                        const next = [...grnBatches];
                        next[idx] = { ...g, batchCode: e.target.value };
                        setGrnBatches(next);
                      }}
                      className="font-mono"
                    />
                  </Field>
                  <Field label="Expiry Date">
                    <Input
                      type="date"
                      value={g.expiryDate}
                      onChange={(e) => {
                        const next = [...grnBatches];
                        next[idx] = { ...g, expiryDate: e.target.value };
                        setGrnBatches(next);
                      }}
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </form>
      </Modal>

      {/* Supplier Payment Modal */}
      <Modal
        open={Boolean(paySupplier)}
        onClose={() => setPaySupplier(null)}
        title={`Record Payable Entry (Demo) — ${paySupplier?.name ?? ''}`}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPaySupplier(null)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleRecordPay}>Post Entry</Button>
          </>
        }
      >
        <form onSubmit={handleRecordPay} className="space-y-3">
          <p className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">
            Simulated payment entry only — no real bank transfer is executed.
          </p>
          <Field label="Amount (₹)" required>
            <Input type="number" step="0.01" min={1} max={paySupplier?.balancePayable} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} />
          </Field>
          <Field label="Reference Note">
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
