import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  ArrowRightLeft,
  ClipboardCheck,
  AlertTriangle,
  Download,
  Check,
  X,
  Search,
} from 'lucide-react';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { ROLES } from '@/data/roles';
import { StockBatch, StockLocationType } from '@/types/domain';
import { exportToCsv } from '@/lib/exports';
import { formatCurrency, formatDate, formatDateTime, todayIsoDate } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
} from '@/components/ui/Primitives';

export function StockJournalPage() {
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');

  const {
    products,
    stockBatches,
    stockMovements,
    settings,
    activeRole,
    addStockBatch,
    transferOrReplenishStock,
    recordPhysicalCount,
    approveStockVariance,
    pushToast,
  } = useSuperMartStore();

  const canWrite = ROLES[activeRole].permissions.stock.write;
  const canApprove = ROLES[activeRole].permissions.stock.approve;

  const [tab, setTab] = useState<'batches' | 'ledger'>('batches');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveForm, setReceiveForm] = useState({
    productId: products[0]?.id ?? '',
    location: 'Receiving Bay',
    locationType: 'staging' as StockLocationType,
    batchCode: '',
    expiryDate: '',
    qty: 20,
    unitCostSnapshot: products[0]?.costPrice ?? 0,
    reason: 'Supplier GRN receipt',
  });

  const [moveBatch, setMoveBatch] = useState<StockBatch | null>(null);
  const [moveForm, setMoveForm] = useState({
    movementType: 'replenish' as 'transfer' | 'replenish' | 'spoilage',
    qty: 5,
    toLocation: 'Aisle A2 — Dairy Chiller',
    toLocationType: 'shelf' as StockLocationType,
    reason: 'Routine shelf replenishment',
  });

  const [countBatch, setCountBatch] = useState<StockBatch | null>(null);
  const [countedQty, setCountedQty] = useState(0);
  const [countReason, setCountReason] = useState('Physical cycle count variance');

  const productMap = useMemo(() => {
    const m = new Map<string, (typeof products)[number]>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const filteredBatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stockBatches.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      const p = productMap.get(b.productId);
      return (
        b.batchCode.toLowerCase().includes(q) ||
        b.refNo.toLowerCase().includes(q) ||
        b.location.toLowerCase().includes(q) ||
        (p?.sku.toLowerCase().includes(q) ?? false) ||
        (p?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [stockBatches, query, statusFilter, productMap]);

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addStockBatch(receiveForm);
    if (!res.ok) {
      pushToast({ title: 'Receive failed', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Batch received', description: `${res.data?.refNo} (${res.data?.batchCode}) added`, variant: 'success' });
    setReceiveOpen(false);
  };

  const handleMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveBatch) return;
    const res = transferOrReplenishStock({ batchId: moveBatch.id, ...moveForm });
    if (!res.ok) {
      pushToast({ title: 'Movement failed', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Stock updated', description: `${moveForm.movementType} of ${moveForm.qty} completed`, variant: 'success' });
    setMoveBatch(null);
  };

  const handleCount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!countBatch) return;
    const res = recordPhysicalCount(countBatch.id, countedQty, countReason);
    if (!res.ok) {
      pushToast({ title: 'Count failed', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Physical count recorded', description: 'Variance flagged for supervisor review if non-zero.', variant: 'info' });
    setCountBatch(null);
  };

  const handleExport = () => {
    exportToCsv(
      'leo-supermart-stock-batches.csv',
      filteredBatches.map((b) => ({
        Ref: b.refNo,
        SKU: productMap.get(b.productId)?.sku ?? b.productId,
        Product: productMap.get(b.productId)?.name ?? '',
        Location: b.location,
        Batch: b.batchCode,
        Expiry: b.expiryDate ?? '',
        Available: b.available,
        Reserved: b.reserved,
        Damaged: b.damaged,
        Counted: b.countedQty ?? '',
        Variance: b.variance ?? '',
        Status: b.status,
      }))
    );
    pushToast({ title: 'Exported stock batches CSV', variant: 'success' });
  };

  const expiredCount = stockBatches.filter((b) => b.status === 'expired' && b.available > 0).length;
  const nearExpiryCount = stockBatches.filter((b) => b.status === 'near_expiry' && b.available > 0).length;
  const varianceCount = stockBatches.filter((b) => b.status === 'variance_review').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl">Stock & Batch Journal</h1>
          <p className="text-xs text-stone-500">
            Receive, transfer, replenish shelves, record spoilage & reconcile physical counts. Expired batches are strictly excluded from POS checkout.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> CSV
          </Button>
          {canWrite && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setReceiveForm((f) => ({
                  ...f,
                  batchCode: `BCH-${todayIsoDate().replace(/-/g, '').slice(2)}-${Math.floor(10 + Math.random() * 89)}`,
                }));
                setReceiveOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" /> Receive Batch
            </Button>
          )}
        </div>
      </div>

      {/* Status alert banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-3 border-red-200 bg-red-50/50 dark:bg-red-950/20 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-red-700 dark:text-red-300">Expired (Blocked from Sale)</div>
            <div className="font-display font-bold text-lg text-fresh-red-600">{expiredCount} batch(es)</div>
          </div>
          <AlertTriangle className="w-5 h-5 text-fresh-red-600" />
        </Card>
        <Card className="p-3 border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Near Expiry (≤ {settings.nearExpiryAlertDays}d)</div>
            <div className="font-display font-bold text-lg text-amber-700">{nearExpiryCount} batch(es)</div>
          </div>
          <AlertTriangle className="w-5 h-5 text-amber-600" />
        </Card>
        <Card className="p-3 border-border-warm bg-cream/60 dark:bg-stone-900/40 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-stone-600 dark:text-stone-300">Count Variance Queue</div>
            <div className="font-display font-bold text-lg">{varianceCount} review(s)</div>
          </div>
          <ClipboardCheck className="w-5 h-5 text-forest-700" />
        </Card>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-cream-dark dark:bg-stone-800 p-1">
          <button
            onClick={() => setTab('batches')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'batches' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600 dark:text-stone-400'}`}
          >
            Stock Batches ({stockBatches.length})
          </button>
          <button
            onClick={() => setTab('ledger')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'ledger' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600 dark:text-stone-400'}`}
          >
            Movement Ledger ({stockMovements.length})
          </button>
        </div>

        {tab === 'batches' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search batch, SKU, shelf..."
                className="pl-8 w-52 text-xs"
              />
            </div>
            <Select className="w-auto text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Status</option>
              <option value="healthy">Healthy</option>
              <option value="near_expiry">Near Expiry</option>
              <option value="expired">Expired (Blocked)</option>
              <option value="variance_review">Variance Review</option>
              <option value="depleted">Depleted</option>
            </Select>
          </div>
        )}
      </div>

      {tab === 'batches' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm dark:border-stone-800 text-[11px] uppercase text-stone-600 dark:text-stone-400">
                <tr>
                  <th className="px-3.5 py-2.5">Ref / Batch</th>
                  <th className="px-3.5 py-2.5">SKU & Product</th>
                  <th className="px-3.5 py-2.5">Location</th>
                  <th className="px-3.5 py-2.5">Expiry</th>
                  <th className="px-3.5 py-2.5 text-right">Avail</th>
                  <th className="px-3.5 py-2.5 text-right">Res / Dmg</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                {filteredBatches.map((b) => {
                  const p = productMap.get(b.productId);
                  return (
                    <tr
                      key={b.id}
                      className={`hover:bg-cream/60 dark:hover:bg-stone-800/40 ${
                        highlightId === b.id ? 'bg-amber-50/70 dark:bg-amber-950/30' : ''
                      }`}
                    >
                      <td className="px-3.5 py-2.5 font-mono">
                        <div className="font-bold">{b.batchCode}</div>
                        <div className="text-[10px] text-stone-400">{b.refNo}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold">{p?.name ?? b.productId}</div>
                        <div className="text-[10px] text-stone-500 font-mono">
                          {p?.sku} • Cost {formatCurrency(b.unitCostSnapshot, settings.currency, settings.currencySymbol)}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div>{b.location}</div>
                        <div className="text-[10px] text-stone-400 capitalize">{b.locationType.replace(/_/g, ' ')}</div>
                      </td>
                      <td className={`px-3.5 py-2.5 ${b.status === 'expired' ? 'text-fresh-red-600 font-bold' : ''}`}>
                        {formatDate(b.expiryDate)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold tabular-nums">
                        {b.available} {p?.packUnit}
                        {b.countedQty !== undefined && (
                          <div className="text-[10px] text-amber-700">Count: {b.countedQty}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-stone-500 tabular-nums">
                        {b.reserved} / <span className={b.damaged > 0 ? 'text-fresh-red-600 font-semibold' : ''}>{b.damaged}</span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge
                          tone={
                            b.status === 'expired'
                              ? 'red'
                              : b.status === 'near_expiry' || b.status === 'variance_review'
                              ? 'amber'
                              : b.status === 'depleted'
                              ? 'slate'
                              : 'green'
                          }
                        >
                          {b.status === 'expired' ? 'Expired (Blocked)' : b.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          {canWrite && b.available > 0 && (
                            <>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => {
                                  setMoveBatch(b);
                                  setMoveForm({
                                    movementType: b.status === 'expired' ? 'spoilage' : 'replenish',
                                    qty: b.status === 'expired' ? b.available : Math.min(10, b.available),
                                    toLocation: b.status === 'expired' ? 'Damaged / Quarantine Bin' : (p?.rackShelf ?? 'Aisle A2 — Dairy Chiller'),
                                    toLocationType: b.status === 'expired' ? 'damaged_bin' : 'shelf',
                                    reason: b.status === 'expired' ? 'Expired batch quarantine' : 'Routine shelf replenishment',
                                  });
                                }}
                                title="Transfer / Replenish / Spoilage"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => {
                                  setCountBatch(b);
                                  setCountedQty(b.available);
                                }}
                                title="Physical Cycle Count"
                              >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}
                          {canApprove && b.status === 'variance_review' && (
                            <>
                              <Button
                                variant="primary"
                                size="xs"
                                onClick={() => {
                                  approveStockVariance(b.id, true);
                                  pushToast({ title: 'Variance approved & adjusted', variant: 'success' });
                                }}
                                title="Approve count variance"
                              >
                                <Check className="w-3 h-3" />
                              </Button>
                              <Button
                                variant="danger"
                                size="xs"
                                onClick={() => {
                                  approveStockVariance(b.id, false);
                                  pushToast({ title: 'Variance rejected', variant: 'info' });
                                }}
                                title="Reject count variance"
                              >
                                <X className="w-3 h-3" />
                              </Button>
                            </>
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
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm dark:border-stone-800 text-[11px] uppercase text-stone-600 dark:text-stone-400">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Date / Time</th>
                  <th className="px-3.5 py-2.5">Type</th>
                  <th className="px-3.5 py-2.5">SKU</th>
                  <th className="px-3.5 py-2.5 text-right">Qty Δ</th>
                  <th className="px-3.5 py-2.5">Reason / Linked Doc</th>
                  <th className="px-3.5 py-2.5">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                {stockMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3.5 py-2.5 font-mono font-semibold">{m.refNo}</td>
                    <td className="px-3.5 py-2.5 text-stone-500 whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={m.type === 'spoilage' || m.type === 'sale' ? 'red' : 'green'}>
                        {m.type.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5 font-medium">{productMap.get(m.productId)?.sku ?? m.productId}</td>
                    <td className={`px-3.5 py-2.5 text-right font-mono font-bold ${m.qtyDelta >= 0 ? 'text-emerald-700' : 'text-fresh-red-600'}`}>
                      {m.qtyDelta >= 0 ? '+' : ''}{m.qtyDelta}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {m.reason}
                      {m.linkedDocRef && <span className="ml-1.5 font-mono text-[10px] text-forest-700">[{m.linkedDocRef}]</span>}
                    </td>
                    <td className="px-3.5 py-2.5 text-stone-500">{m.performedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Receive Batch Modal */}
      <Modal
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        title="Receive Stock Batch"
        subtitle="Creates a new batch record and posts a movement entry to the ledger."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setReceiveOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleReceive}>Receive Batch</Button>
          </>
        }
      >
        <form onSubmit={handleReceive} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Product SKU" required>
            <Select
              value={receiveForm.productId}
              onChange={(e) => {
                const p = products.find((x) => x.id === e.target.value);
                setReceiveForm({ ...receiveForm, productId: e.target.value, unitCostSnapshot: p?.costPrice ?? 0 });
              }}
            >
              {products.filter((p) => !p.isArchived).map((p) => (
                <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Batch Code" required>
            <Input value={receiveForm.batchCode} onChange={(e) => setReceiveForm({ ...receiveForm, batchCode: e.target.value })} className="font-mono" />
          </Field>
          <Field label="Destination Location" required>
            <Select value={receiveForm.location} onChange={(e) => setReceiveForm({ ...receiveForm, location: e.target.value })}>
              {settings.shelfLocations.map((l) => <option key={l} value={l}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Expiry Date">
            <Input type="date" value={receiveForm.expiryDate} onChange={(e) => setReceiveForm({ ...receiveForm, expiryDate: e.target.value })} />
          </Field>
          <Field label="Received Qty" required>
            <Input type="number" step="0.1" min={0.1} value={receiveForm.qty} onChange={(e) => setReceiveForm({ ...receiveForm, qty: Number(e.target.value) })} />
          </Field>
          <Field label="Unit Cost Snapshot (₹)" required>
            <Input type="number" step="0.01" min={0} value={receiveForm.unitCostSnapshot} onChange={(e) => setReceiveForm({ ...receiveForm, unitCostSnapshot: Number(e.target.value) })} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Movement Reason">
              <Select value={receiveForm.reason} onChange={(e) => setReceiveForm({ ...receiveForm, reason: e.target.value })}>
                {settings.movementReasons.map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
            </Field>
          </div>
        </form>
      </Modal>

      {/* Transfer / Replenish / Spoilage Modal */}
      <Modal
        open={Boolean(moveBatch)}
        onClose={() => setMoveBatch(null)}
        title={`Move Batch ${moveBatch?.batchCode ?? ''}`}
        subtitle={`Current location: ${moveBatch?.location} • Available: ${moveBatch?.available}`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setMoveBatch(null)}>Cancel</Button>
            <Button variant={moveForm.movementType === 'spoilage' ? 'danger' : 'primary'} size="sm" onClick={handleMove}>
              Post Movement
            </Button>
          </>
        }
      >
        <form onSubmit={handleMove} className="space-y-3">
          <Field label="Movement Type">
            <Select
              value={moveForm.movementType}
              onChange={(e) => setMoveForm({ ...moveForm, movementType: e.target.value as typeof moveForm.movementType })}
            >
              <option value="replenish">Replenish Shelf</option>
              <option value="transfer">Location Transfer</option>
              <option value="spoilage">Record Spoilage / Quarantine</option>
            </Select>
          </Field>
          <Field label="Quantity" required>
            <Input
              type="number"
              step="0.1"
              min={0.1}
              max={moveBatch?.available}
              value={moveForm.qty}
              onChange={(e) => setMoveForm({ ...moveForm, qty: Number(e.target.value) })}
            />
          </Field>
          <Field label="Destination Location">
            <Select value={moveForm.toLocation} onChange={(e) => setMoveForm({ ...moveForm, toLocation: e.target.value })}>
              {settings.shelfLocations.map((l) => <option key={l} value={l}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Reason">
            <Select value={moveForm.reason} onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })}>
              {settings.movementReasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
          </Field>
        </form>
      </Modal>

      {/* Physical Count Modal */}
      <Modal
        open={Boolean(countBatch)}
        onClose={() => setCountBatch(null)}
        title={`Physical Count — ${countBatch?.batchCode ?? ''}`}
        subtitle={`System available: ${countBatch?.available}. Variances route to supervisor review.`}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setCountBatch(null)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleCount}>Submit Count</Button>
          </>
        }
      >
        <form onSubmit={handleCount} className="space-y-3">
          <Field label="Counted Qty" required>
            <Input type="number" step="0.1" min={0} value={countedQty} onChange={(e) => setCountedQty(Number(e.target.value))} />
          </Field>
          <Field label="Reason / Note">
            <Input value={countReason} onChange={(e) => setCountReason(e.target.value)} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
