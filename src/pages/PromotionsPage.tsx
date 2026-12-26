import React, { useMemo, useState } from 'react';
import { Plus, Tag, Users, Sparkles, Pause, Play, Edit3 } from 'lucide-react';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { ROLES } from '@/data/roles';
import { Promotion, PromotionType } from '@/types/domain';
import { evaluateCartPromotions } from '@/lib/businessRules';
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

export function PromotionsPage() {
  const {
    promotions,
    products,
    loyaltyMembers,
    loyaltyTransactions,
    settings,
    activeRole,
    savePromotion,
    togglePromotionStatus,
    addLoyaltyMember,
    pushToast,
  } = useSuperMartStore();

  const canWrite = ROLES[activeRole].permissions.promotions.write;

  const [tab, setTab] = useState<'campaigns' | 'loyalty' | 'simulator'>('campaigns');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState({
    code: '',
    name: '',
    type: 'percentage' as PromotionType,
    eligibleScope: 'category' as Promotion['eligibleScope'],
    eligibleCategories: ['Fresh Produce'],
    eligibleProductIds: [] as string[],
    minQty: 1,
    minSpend: 100,
    discountValue: 10,
    startDate: todayIsoDate(),
    endDate: todayIsoDate(),
    pointsMultiplier: 1,
    stackingPolicy: 'stackable' as Promotion['stackingPolicy'],
    priority: 60,
    status: 'active' as Promotion['status'],
  });

  const [memberOpen, setMemberOpen] = useState(false);
  const [memberForm, setMemberForm] = useState({ name: '', phone: '', tier: 'Silver' as 'Silver' | 'Gold' | 'Platinum' });

  // Stacking Simulator state
  const [simItems, setSimItems] = useState<{ productId: string; qty: number }[]>([
    { productId: products[0]?.id ?? 'PRD-001', qty: 3 },
    { productId: products[2]?.id ?? 'PRD-003', qty: 2 },
  ]);

  const simEval = useMemo(() => {
    const lines = simItems
      .map((i) => {
        const p = products.find((x) => x.id === i.productId);
        return p ? { productId: p.id, qty: i.qty, unitPrice: p.price, category: p.category } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return evaluateCartPromotions(lines, promotions);
  }, [simItems, products, promotions]);

  const handleSavePromo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = savePromotion(form, editingId);
    if (!res.ok) {
      pushToast({ title: 'Validation error', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: editingId ? 'Campaign updated' : 'Campaign created', description: res.data?.code, variant: 'success' });
    setModalOpen(false);
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addLoyaltyMember(memberForm);
    if (!res.ok) {
      pushToast({ title: 'Could not add member', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Member enrolled', description: `${res.data?.name} (${res.data?.memberCode})`, variant: 'success' });
    setMemberOpen(false);
    setMemberForm({ name: '', phone: '', tier: 'Silver' });
  };

  const cur = (n: number) => formatCurrency(n, settings.currency, settings.currencySymbol);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl">Promotions & Loyalty</h1>
          <p className="text-xs text-stone-500">
            Active offer rules, stacking priority preview, loyalty tiers & points earned/redeemed from posted receipts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-cream-dark dark:bg-stone-800 p-1">
            <button onClick={() => setTab('campaigns')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'campaigns' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
              <Tag className="w-3 h-3 inline mr-1" /> Campaigns ({promotions.length})
            </button>
            <button onClick={() => setTab('simulator')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'simulator' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
              <Sparkles className="w-3 h-3 inline mr-1" /> Stacking Preview
            </button>
            <button onClick={() => setTab('loyalty')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'loyalty' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
              <Users className="w-3 h-3 inline mr-1" /> Loyalty ({loyaltyMembers.length})
            </button>
          </div>
          {canWrite && tab === 'campaigns' && (
            <Button
              size="sm"
              onClick={() => {
                setEditingId(undefined);
                setForm({
                  code: '',
                  name: '',
                  type: 'percentage',
                  eligibleScope: 'category',
                  eligibleCategories: [settings.categories[0] ?? 'Fresh Produce'],
                  eligibleProductIds: [],
                  minQty: 1,
                  minSpend: 100,
                  discountValue: 10,
                  startDate: todayIsoDate(),
                  endDate: todayIsoDate(),
                  pointsMultiplier: 1,
                  stackingPolicy: 'stackable',
                  priority: 60,
                  status: 'active',
                });
                setModalOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" /> New Campaign
            </Button>
          )}
          {tab === 'loyalty' && (
            <Button size="sm" onClick={() => setMemberOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> Enroll Member
            </Button>
          )}
        </div>
      </div>

      {tab === 'campaigns' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm dark:border-stone-800 text-[11px] uppercase text-stone-600">
                <tr>
                  <th className="px-3.5 py-2.5">Code / Campaign</th>
                  <th className="px-3.5 py-2.5">Eligible Scope</th>
                  <th className="px-3.5 py-2.5">Min Qty / Spend</th>
                  <th className="px-3.5 py-2.5">Discount / Pts</th>
                  <th className="px-3.5 py-2.5">Dates</th>
                  <th className="px-3.5 py-2.5">Stacking</th>
                  <th className="px-3.5 py-2.5 text-right">Usage</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                {promotions.map((pr) => (
                  <tr key={pr.id} className="hover:bg-cream/60 dark:hover:bg-stone-800/40">
                    <td className="px-3.5 py-2.5">
                      <div className="font-mono font-bold text-forest-800 dark:text-emerald-400">{pr.code}</div>
                      <div className="text-[11px] text-stone-600 dark:text-stone-300">{pr.name}</div>
                    </td>
                    <td className="px-3.5 py-2.5 capitalize">
                      {pr.eligibleScope === 'all'
                        ? 'Entire Basket'
                        : pr.eligibleScope === 'category'
                        ? pr.eligibleCategories.join(', ')
                        : `${pr.eligibleProductIds.length} SKU(s)`}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono">
                      {pr.minQty} qty / {cur(pr.minSpend)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-fresh-red-600">
                      {pr.type === 'percentage'
                        ? `${pr.discountValue}% off`
                        : pr.type === 'flat_off'
                        ? `${cur(pr.discountValue)} off`
                        : pr.type === 'bogo'
                        ? 'Buy 1 Get 1'
                        : `Bundle ${cur(pr.discountValue)}`}
                      {pr.pointsMultiplier > 1 && (
                        <span className="ml-1.5 text-forest-700 text-[10px]">{pr.pointsMultiplier}× pts</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-stone-500">
                      {formatDate(pr.startDate, 'dd MMM')} – {formatDate(pr.endDate, 'dd MMM')}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={pr.stackingPolicy === 'exclusive' ? 'amber' : 'blue'}>
                        {pr.stackingPolicy}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono">
                      <div>{pr.redemptionCount} bills</div>
                      <div className="text-[10px] text-stone-400">{cur(pr.totalDiscountGiven)}</div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={pr.status === 'active' ? 'green' : pr.status === 'scheduled' ? 'blue' : pr.status === 'expired' ? 'red' : 'slate'}>
                        {pr.status}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        {canWrite && (
                          <>
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => {
                                setEditingId(pr.id);
                                setForm({
                                  code: pr.code,
                                  name: pr.name,
                                  type: pr.type,
                                  eligibleScope: pr.eligibleScope,
                                  eligibleCategories: pr.eligibleCategories,
                                  eligibleProductIds: pr.eligibleProductIds,
                                  minQty: pr.minQty,
                                  minSpend: pr.minSpend,
                                  discountValue: pr.discountValue,
                                  startDate: pr.startDate,
                                  endDate: pr.endDate,
                                  pointsMultiplier: pr.pointsMultiplier,
                                  stackingPolicy: pr.stackingPolicy,
                                  priority: pr.priority,
                                  status: pr.status,
                                });
                                setModalOpen(true);
                              }}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => {
                                const next = pr.status === 'active' ? 'paused' : 'active';
                                togglePromotionStatus(pr.id, next);
                                pushToast({ title: `${pr.code} set to ${next}`, variant: 'info' });
                              }}
                              title={pr.status === 'active' ? 'Pause' : 'Activate'}
                            >
                              {pr.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 space-y-3">
            <h2 className="font-display font-bold text-sm">Sample Basket Builder</h2>
            <p className="text-xs text-stone-500">Test how active promotions evaluate and stack before checkout.</p>
            <div className="space-y-2">
              {simItems.map((it, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Select
                    value={it.productId}
                    onChange={(e) => {
                      const next = [...simItems];
                      next[idx].productId = e.target.value;
                      setSimItems(next);
                    }}
                  >
                    {products.filter((p) => !p.isArchived).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({cur(p.price)})</option>
                    ))}
                  </Select>
                  <Input
                    type="number"
                    min={1}
                    value={it.qty}
                    onChange={(e) => {
                      const next = [...simItems];
                      next[idx].qty = Math.max(1, Number(e.target.value));
                      setSimItems(next);
                    }}
                    className="w-20 font-mono"
                  />
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => setSimItems(simItems.filter((_, i) => i !== idx))}
                  >
                    ×
                  </Button>
                </div>
              ))}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSimItems([...simItems, { productId: products[0]?.id ?? 'PRD-001', qty: 1 }])}
            >
              <Plus className="w-3.5 h-3.5" /> Add Sample Line
            </Button>
          </Card>

          <Card className="p-4 space-y-3">
            <h2 className="font-display font-bold text-sm">Evaluation Outcome</h2>
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Total Promo Savings</span>
              <span className="font-mono font-bold text-lg text-forest-800 dark:text-emerald-400">{cur(simEval.totalDiscount)}</span>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase text-stone-500 mb-1.5">Applied ({simEval.appliedPromos.length})</div>
              {simEval.appliedPromos.length === 0 ? (
                <div className="text-xs text-stone-400">No promotions qualified for this sample basket.</div>
              ) : (
                <div className="space-y-1.5">
                  {simEval.appliedPromos.map((pr) => (
                    <div key={pr.id} className="p-2 rounded border border-emerald-200 text-xs flex justify-between">
                      <span><strong>{pr.code}</strong> — {pr.name}</span>
                      <Badge tone="green">{pr.stackingPolicy}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase text-stone-500 mb-1.5">Skipped / Not Eligible ({simEval.skippedPromos.length})</div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {simEval.skippedPromos.map((sk, idx) => (
                  <div key={idx} className="text-[11px] text-stone-500 flex justify-between gap-2">
                    <span className="font-mono">{sk.promo.code}</span>
                    <span className="text-right">{sk.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm text-[11px] uppercase text-stone-600">
                  <tr>
                    <th className="px-3.5 py-2.5">Code</th>
                    <th className="px-3.5 py-2.5">Member</th>
                    <th className="px-3.5 py-2.5">Tier</th>
                    <th className="px-3.5 py-2.5 text-right">Points Balance</th>
                    <th className="px-3.5 py-2.5 text-right">Total Spent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                  {loyaltyMembers.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3.5 py-2.5 font-mono font-bold text-forest-800">{m.memberCode}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold">{m.name}</div>
                        <div className="text-[10px] text-stone-500">{m.phone}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge tone={m.tier === 'Platinum' ? 'blue' : m.tier === 'Gold' ? 'amber' : 'slate'}>{m.tier}</Badge>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold">{m.pointsBalance} pts</td>
                      <td className="px-3.5 py-2.5 text-right font-mono">{cur(m.totalSpent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="font-display font-bold text-sm mb-3">Recent Points Ledger</h2>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {loyaltyTransactions.map((tx) => {
                const mem = loyaltyMembers.find((m) => m.id === tx.memberId);
                return (
                  <div key={tx.id} className="text-xs pb-2 border-b border-border-warm/60 dark:border-stone-800 flex justify-between gap-2">
                    <div>
                      <div className="font-semibold">{mem?.name ?? tx.memberId}</div>
                      <div className="text-[10px] text-stone-500">{tx.note}</div>
                    </div>
                    <span className={`font-mono font-bold whitespace-nowrap ${tx.pointsDelta >= 0 ? 'text-emerald-700' : 'text-fresh-red-600'}`}>
                      {tx.pointsDelta >= 0 ? '+' : ''}{tx.pointsDelta}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Create/Edit Promotion Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Promotion Campaign' : 'Create Promotion Campaign'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleSavePromo}>Save Campaign</Button>
          </>
        }
      >
        <form onSubmit={handleSavePromo} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Campaign Code" required>
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="e.g. WEEKEND15" className="font-mono" />
          </Field>
          <Field label="Campaign Name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Discount Type">
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as PromotionType })}>
              <option value="percentage">Percentage Off (%)</option>
              <option value="flat_off">Flat Amount Off (₹)</option>
              <option value="bogo">Buy 1 Get 1 Free</option>
            </Select>
          </Field>
          <Field label="Discount Value">
            <Input type="number" min={0} value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })} />
          </Field>
          <Field label="Eligible Scope">
            <Select value={form.eligibleScope} onChange={(e) => setForm({ ...form, eligibleScope: e.target.value as Promotion['eligibleScope'] })}>
              <option value="all">Entire Basket</option>
              <option value="category">Specific Category</option>
            </Select>
          </Field>
          {form.eligibleScope === 'category' && (
            <Field label="Category">
              <Select
                value={form.eligibleCategories[0] ?? settings.categories[0]}
                onChange={(e) => setForm({ ...form, eligibleCategories: [e.target.value] })}
              >
                {settings.categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Min Quantity">
            <Input type="number" min={0} value={form.minQty} onChange={(e) => setForm({ ...form, minQty: Number(e.target.value) })} />
          </Field>
          <Field label="Min Spend (₹)">
            <Input type="number" min={0} value={form.minSpend} onChange={(e) => setForm({ ...form, minSpend: Number(e.target.value) })} />
          </Field>
          <Field label="Start Date">
            <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label="End Date">
            <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Field label="Stacking Policy">
            <Select value={form.stackingPolicy} onChange={(e) => setForm({ ...form, stackingPolicy: e.target.value as Promotion['stackingPolicy'] })}>
              <option value="stackable">Stackable</option>
              <option value="exclusive">Exclusive (best wins)</option>
            </Select>
          </Field>
          <Field label="Points Multiplier">
            <Input type="number" min={1} max={5} value={form.pointsMultiplier} onChange={(e) => setForm({ ...form, pointsMultiplier: Number(e.target.value) })} />
          </Field>
        </form>
      </Modal>

      {/* Enroll Member Modal */}
      <Modal
        open={memberOpen}
        onClose={() => setMemberOpen(false)}
        title="Enroll Loyalty Member"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setMemberOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleAddMember}>Enroll</Button>
          </>
        }
      >
        <form onSubmit={handleAddMember} className="space-y-3">
          <Field label="Full Name" required>
            <Input value={memberForm.name} onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })} />
          </Field>
          <Field label="Phone (fictional demo format)" required>
            <Input value={memberForm.phone} onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })} placeholder="+91 98400 00000" />
          </Field>
          <Field label="Tier">
            <Select value={memberForm.tier} onChange={(e) => setMemberForm({ ...memberForm, tier: e.target.value as typeof memberForm.tier })}>
              <option value="Silver">Silver</option>
              <option value="Gold">Gold</option>
              <option value="Platinum">Platinum</option>
            </Select>
          </Field>
        </form>
      </Modal>
    </div>
  );
}
