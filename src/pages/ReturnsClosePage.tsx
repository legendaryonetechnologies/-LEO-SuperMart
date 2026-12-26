import React, { useState } from 'react';
import { Plus, Check, X, Banknote, RotateCcw } from 'lucide-react';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { ROLES } from '@/data/roles';
import { RegisterShift, ReturnCondition } from '@/types/domain';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui/Primitives';

export function ReturnsClosePage() {
  const {
    returns,
    sales,
    registerShifts,
    settings,
    activeRole,
    activeCounter,
    createReturn,
    processReturn,
    openRegisterShift,
    closeRegisterShift,
    approveShiftReview,
    pushToast,
  } = useSuperMartStore();

  const canCreateReturn = ROLES[activeRole].permissions.returns.create;
  const canApprove = ROLES[activeRole].permissions.returns.approve;
  const canClose = ROLES[activeRole].permissions.returns.closeRegister;

  const [tab, setTab] = useState<'returns' | 'shifts'>('returns');
  const [returnModal, setReturnModal] = useState(false);
  const completedSales = sales.filter((s) => s.status !== 'held' && s.status !== 'voided');

  const [retForm, setRetForm] = useState({
    saleId: completedSales[0]?.id ?? '',
    productId: completedSales[0]?.lines[0]?.productId ?? '',
    qty: 1,
    reason: settings.returnReasons[0] ?? 'Damaged packaging',
    condition: 'resellable' as ReturnCondition,
  });

  const selectedSale = completedSales.find((s) => s.id === retForm.saleId);

  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [openingCash, setOpeningCash] = useState(5000);
  const [shiftCounter, setShiftCounter] = useState(activeCounter);

  const [closeShift, setCloseShift] = useState<RegisterShift | null>(null);
  const [countedCash, setCountedCash] = useState(0);
  const [varianceNote, setVarianceNote] = useState('');

  const handleCreateReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createReturn(retForm);
    if (!res.ok) {
      pushToast({ title: 'Return rejected', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: `Return ${res.data?.returnNo} submitted`, description: 'Awaiting supervisor approval.', variant: 'success' });
    setReturnModal(false);
  };

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    const res = openRegisterShift(shiftCounter, openingCash);
    if (!res.ok) {
      pushToast({ title: 'Cannot open shift', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: `Shift ${res.data?.shiftNo} opened`, description: `Counter #${shiftCounter} ready.`, variant: 'success' });
    setOpenShiftModal(false);
  };

  const handleCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeShift) return;
    const res = closeRegisterShift(closeShift.id, countedCash, varianceNote);
    if (!res.ok) {
      pushToast({ title: 'Closeout error', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: `Shift ${closeShift.shiftNo} closed`, description: 'Cash variance recorded.', variant: 'info' });
    setCloseShift(null);
  };

  const cur = (n: number) => formatCurrency(n, settings.currency, settings.currencySymbol);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl">Returns & Register Close</h1>
          <p className="text-xs text-stone-500">
            Authorised returns against original receipt lines, restock/damage disposition & daily counter cash reconciliation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-cream-dark dark:bg-stone-800 p-1">
            <button onClick={() => setTab('returns')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'returns' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
              <RotateCcw className="w-3 h-3 inline mr-1" /> Returns ({returns.length})
            </button>
            <button onClick={() => setTab('shifts')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'shifts' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
              <Banknote className="w-3 h-3 inline mr-1" /> Register Shifts ({registerShifts.length})
            </button>
          </div>
          {tab === 'returns' && canCreateReturn && (
            <Button size="sm" onClick={() => setReturnModal(true)}>
              <Plus className="w-3.5 h-3.5" /> New Return
            </Button>
          )}
          {tab === 'shifts' && canClose && (
            <Button size="sm" onClick={() => setOpenShiftModal(true)}>
              <Plus className="w-3.5 h-3.5" /> Open Counter Shift
            </Button>
          )}
        </div>
      </div>

      {tab === 'returns' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm text-[11px] uppercase text-stone-600">
                <tr>
                  <th className="px-3.5 py-2.5">Return / Receipt</th>
                  <th className="px-3.5 py-2.5">Item</th>
                  <th className="px-3.5 py-2.5 text-right">Qty / Refund</th>
                  <th className="px-3.5 py-2.5">Reason / Condition</th>
                  <th className="px-3.5 py-2.5">Disposition</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                {returns.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3.5 py-2.5 font-mono">
                      <div className="font-bold text-forest-800 dark:text-emerald-400">{r.returnNo}</div>
                      <div className="text-[10px] text-stone-500">Ref: {r.receiptNo}</div>
                    </td>
                    <td className="px-3.5 py-2.5 font-medium">{r.itemName}</td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                      <div>{r.qty} / {r.maxOriginalQty}</div>
                      <div className="font-bold text-fresh-red-600">{cur(r.refundAmount)}</div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div>{r.reason}</div>
                      <div className="text-[10px] text-stone-500 capitalize">{r.condition.replace(/_/g, ' ')}</div>
                    </td>
                    <td className="px-3.5 py-2.5 capitalize text-stone-500">{r.disposition.replace(/_/g, ' ')}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={r.status === 'completed' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}>
                        {r.status.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5">
                      {canApprove && r.status === 'pending_approval' && (
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="xs"
                            variant="primary"
                            onClick={() => {
                              const disp = r.condition === 'resellable' ? 'restock_shelf' : 'move_damaged';
                              processReturn(r.id, true, disp);
                              pushToast({ title: `Approved ${r.returnNo}`, description: `Disposition: ${disp.replace(/_/g, ' ')}`, variant: 'success' });
                            }}
                          >
                            <Check className="w-3 h-3" /> Approve
                          </Button>
                          <Button
                            size="xs"
                            variant="danger"
                            onClick={() => {
                              processReturn(r.id, false, 'pending', 'Rejected during supervisor inspection');
                              pushToast({ title: `Rejected ${r.returnNo}`, variant: 'info' });
                            }}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {registerShifts.map((sh) => (
            <Card key={sh.id} className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono font-bold text-sm text-forest-800 dark:text-emerald-400">{sh.shiftNo}</span>
                  <span className="ml-2 text-xs font-semibold">Counter #{sh.counterNo}</span>
                </div>
                <Badge tone={sh.status === 'open' ? 'green' : sh.status === 'pending_review' ? 'amber' : 'slate'}>
                  {sh.status.replace(/_/g, ' ')}
                </Badge>
              </div>
              <div className="text-[11px] text-stone-500">
                {sh.cashierName} • Opened {formatDateTime(sh.openedAt)}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono">
                <div className="p-2 rounded bg-cream/70 dark:bg-stone-900/50">
                  <div className="text-[10px] text-stone-400 font-sans">Opening</div>
                  <div className="font-bold">{cur(sh.openingCash)}</div>
                </div>
                <div className="p-2 rounded bg-cream/70 dark:bg-stone-900/50">
                  <div className="text-[10px] text-stone-400 font-sans">Expected</div>
                  <div className="font-bold">{cur(sh.expectedCash)}</div>
                </div>
                <div className="p-2 rounded bg-cream/70 dark:bg-stone-900/50">
                  <div className="text-[10px] text-stone-400 font-sans">Variance</div>
                  <div className={`font-bold ${(sh.variance ?? 0) < 0 ? 'text-fresh-red-600' : 'text-emerald-700'}`}>
                    {sh.variance !== undefined ? cur(sh.variance) : '—'}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-stone-500 flex justify-between">
                <span>Cash Sales: {cur(sh.cashSalesTotal)}</span>
                <span>Digital (Demo): {cur(sh.digitalSalesDemoTotal)}</span>
                <span>Refunds: {cur(sh.refundsTotal)}</span>
              </div>
              {sh.varianceNote && <p className="text-[11px] text-amber-700 bg-amber-50 dark:bg-amber-950/30 p-2 rounded">{sh.varianceNote}</p>}
              <div className="flex justify-end gap-2 pt-1">
                {sh.status === 'open' && canClose && (
                  <Button
                    size="xs"
                    variant="danger"
                    onClick={() => {
                      setCloseShift(sh);
                      setCountedCash(sh.expectedCash);
                      setVarianceNote('');
                    }}
                  >
                    Close Register
                  </Button>
                )}
                {sh.status === 'pending_review' && canApprove && (
                  <Button
                    size="xs"
                    variant="primary"
                    onClick={() => {
                      approveShiftReview(sh.id, 'Reviewed & accepted by supervisor');
                      pushToast({ title: `Shift ${sh.shiftNo} signed off`, variant: 'success' });
                    }}
                  >
                    <Check className="w-3 h-3" /> Sign Off Variance
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* New Return Modal */}
      <Modal
        open={returnModal}
        onClose={() => setReturnModal(false)}
        title="Initiate Customer Return"
        subtitle="Enforces original receipt line quantity limits."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setReturnModal(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleCreateReturn}>Submit Return</Button>
          </>
        }
      >
        <form onSubmit={handleCreateReturn} className="space-y-3">
          <Field label="Original Receipt" required>
            <Select
              value={retForm.saleId}
              onChange={(e) => {
                const s = completedSales.find((x) => x.id === e.target.value);
                setRetForm({ ...retForm, saleId: e.target.value, productId: s?.lines[0]?.productId ?? '' });
              }}
            >
              {completedSales.map((s) => (
                <option key={s.id} value={s.id}>{s.receiptNo} — {cur(s.grandTotal)} ({s.customerName ?? 'Walk-in'})</option>
              ))}
            </Select>
          </Field>
          <Field label="Item on Receipt" required>
            <Select value={retForm.productId} onChange={(e) => setRetForm({ ...retForm, productId: e.target.value })}>
              {(selectedSale?.lines ?? []).map((l) => (
                <option key={l.productId} value={l.productId}>
                  {l.name} (Purchased {l.qty}, Returned {l.returnedQty})
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Return Qty" required>
              <Input type="number" step="0.1" min={0.1} value={retForm.qty} onChange={(e) => setRetForm({ ...retForm, qty: Number(e.target.value) })} />
            </Field>
            <Field label="Item Condition">
              <Select value={retForm.condition} onChange={(e) => setRetForm({ ...retForm, condition: e.target.value as ReturnCondition })}>
                <option value="resellable">Resellable (Restock shelf)</option>
                <option value="damaged">Damaged (Move to bin)</option>
                <option value="expired">Expired (Quarantine)</option>
                <option value="opened_pack">Opened Pack</option>
              </Select>
            </Field>
          </div>
          <Field label="Return Reason">
            <Select value={retForm.reason} onChange={(e) => setRetForm({ ...retForm, reason: e.target.value })}>
              {settings.returnReasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
          </Field>
        </form>
      </Modal>

      {/* Open Shift Modal */}
      <Modal
        open={openShiftModal}
        onClose={() => setOpenShiftModal(false)}
        title="Open Register Shift"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setOpenShiftModal(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleOpenShift}>Open Shift</Button>
          </>
        }
      >
        <form onSubmit={handleOpenShift} className="space-y-3">
          <Field label="Counter Number">
            <Select value={shiftCounter} onChange={(e) => setShiftCounter(Number(e.target.value))}>
              {Array.from({ length: settings.countersCount }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>Counter #{n}</option>
              ))}
            </Select>
          </Field>
          <Field label="Opening Cash Float (₹)" required>
            <Input type="number" min={0} value={openingCash} onChange={(e) => setOpeningCash(Number(e.target.value))} className="font-mono" />
          </Field>
        </form>
      </Modal>

      {/* Close Shift Modal */}
      <Modal
        open={Boolean(closeShift)}
        onClose={() => setCloseShift(null)}
        title={`Close Shift ${closeShift?.shiftNo ?? ''}`}
        subtitle={`Expected cash in drawer: ${cur(closeShift?.expectedCash ?? 0)}`}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setCloseShift(null)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={handleCloseShift}>Confirm Closeout</Button>
          </>
        }
      >
        <form onSubmit={handleCloseShift} className="space-y-3">
          <Field label="Physical Counted Cash (₹)" required>
            <Input type="number" step="0.01" min={0} value={countedCash} onChange={(e) => setCountedCash(Number(e.target.value))} className="font-mono" />
          </Field>
          <div className="text-xs font-mono">
            Variance: <strong className={countedCash - (closeShift?.expectedCash ?? 0) < 0 ? 'text-fresh-red-600' : 'text-emerald-700'}>
              {cur(countedCash - (closeShift?.expectedCash ?? 0))}
            </strong>
            <span className="text-[10px] text-stone-400 ml-1">(Threshold: ±{cur(settings.maxCashVarianceThreshold)})</span>
          </div>
          <Field label="Variance / Closeout Note">
            <Textarea rows={2} value={varianceNote} onChange={(e) => setVarianceNote(e.target.value)} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
