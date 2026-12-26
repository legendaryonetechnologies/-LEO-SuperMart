import React, { useState } from 'react';
import { Save, Download, Upload, RotateCcw, ShieldAlert } from 'lucide-react';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { ROLE_LIST, ROLES } from '@/data/roles';
import { downloadJsonBackup } from '@/lib/exports';
import { Button, Card, ConfirmDialog, Field, Input, Badge } from '@/components/ui/Primitives';

export function SettingsPage() {
  const store = useSuperMartStore();
  const { settings, activeRole, updateSettings, importBackupJson, resetDemoData, pushToast } = store;
  const canEdit = ROLES[activeRole].permissions.settings.write;
  const canReset = ROLES[activeRole].permissions.settings.reset;

  const [form, setForm] = useState(settings);
  const [resetConfirm, setResetConfirm] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
    pushToast({ title: 'Settings saved', description: 'Reflected across POS receipts, reports & alerts.', variant: 'success' });
  };

  const handleBackupExport = () => {
    const payload = {
      schemaVersion: store.schemaVersion,
      products: store.products,
      stockBatches: store.stockBatches,
      stockMovements: store.stockMovements,
      sales: store.sales,
      loyaltyMembers: store.loyaltyMembers,
      loyaltyTransactions: store.loyaltyTransactions,
      promotions: store.promotions,
      suppliers: store.suppliers,
      purchaseOrders: store.purchaseOrders,
      supplierPayments: store.supplierPayments,
      returns: store.returns,
      registerShifts: store.registerShifts,
      activityLogs: store.activityLogs,
      notifications: store.notifications,
      settings: store.settings,
      sequences: store.sequences,
    };
    downloadJsonBackup(payload, `leo-supermart-backup-${new Date().toISOString().slice(0, 10)}.json`);
    pushToast({ title: 'JSON backup downloaded', variant: 'success' });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importBackupJson(text);
    if (!res.ok) {
      pushToast({ title: 'Restore rejected (rollback kept current data)', description: res.error, variant: 'error' });
    } else {
      pushToast({ title: 'Backup restored successfully', variant: 'success' });
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display font-bold text-xl">Store Settings & Data Controls</h1>
        <p className="text-xs text-stone-500">
          Business profile, POS/loyalty rules, simulated role permissions matrix, JSON backup/restore & demo reset.
        </p>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <h2 className="font-display font-bold text-sm">Business & Receipt Profile</h2>
          <Field label="Store Name">
            <Input disabled={!canEdit} value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
          </Field>
          <Field label="Branch Label">
            <Input disabled={!canEdit} value={form.branchName} onChange={(e) => setForm({ ...form, branchName: e.target.value })} />
          </Field>
          <Field label="Address">
            <Input disabled={!canEdit} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City / State">
              <Input disabled={!canEdit} value={form.cityState} onChange={(e) => setForm({ ...form, cityState: e.target.value })} />
            </Field>
            <Field label="Phone">
              <Input disabled={!canEdit} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
          </div>
          <Field label="Receipt Footer Note">
            <Input disabled={!canEdit} value={form.receiptFooter} onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })} />
          </Field>
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="font-display font-bold text-sm">Operational Rules & Thresholds</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Active Checkout Counters">
              <Input disabled={!canEdit} type="number" min={1} max={12} value={form.countersCount} onChange={(e) => setForm({ ...form, countersCount: Number(e.target.value) })} />
            </Field>
            <Field label="Near-Expiry Alert (Days)">
              <Input disabled={!canEdit} type="number" min={1} max={90} value={form.nearExpiryAlertDays} onChange={(e) => setForm({ ...form, nearExpiryAlertDays: Number(e.target.value) })} />
            </Field>
            <Field label="Cash Variance Review (₹)">
              <Input disabled={!canEdit} type="number" min={0} value={form.maxCashVarianceThreshold} onChange={(e) => setForm({ ...form, maxCashVarianceThreshold: Number(e.target.value) })} />
            </Field>
            <Field label="Points Earned per ₹100">
              <Input disabled={!canEdit} type="number" min={0} value={form.pointsPerHundredInr} onChange={(e) => setForm({ ...form, pointsPerHundredInr: Number(e.target.value) })} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium pt-1 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={form.taxInclusivePricing}
              onChange={(e) => setForm({ ...form, taxInclusivePricing: e.target.checked })}
            />
            <span>Tax-inclusive MRP pricing at POS checkout</span>
          </label>
          {canEdit && (
            <div className="pt-2">
              <Button type="submit" size="sm">
                <Save className="w-3.5 h-3.5" /> Save Settings
              </Button>
            </div>
          )}
        </Card>
      </form>

      {/* Role Permission Matrix */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600" />
          <h2 className="font-display font-bold text-sm">Simulated Role Permissions Matrix</h2>
        </div>
        <p className="text-[11px] text-stone-500">
          Frontend-only demonstration access controls. Switch roles from the top-right profile menu. Not production security.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-cream-dark/70 dark:bg-stone-900/60 text-[10px] uppercase">
              <tr>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Products</th>
                <th className="px-3 py-2">Stock</th>
                <th className="px-3 py-2">POS</th>
                <th className="px-3 py-2">Promos</th>
                <th className="px-3 py-2">Purchases</th>
                <th className="px-3 py-2">Returns/Close</th>
                <th className="px-3 py-2">Settings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-warm dark:divide-stone-800">
              {ROLE_LIST.map((r) => (
                <tr key={r.id} className={activeRole === r.id ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''}>
                  <td className="px-3 py-2 font-semibold">{r.label}</td>
                  <td className="px-3 py-2">{r.permissions.products.write ? <Badge tone="green">Edit</Badge> : <Badge tone="slate">Read</Badge>}</td>
                  <td className="px-3 py-2">{r.permissions.stock.approve ? <Badge tone="green">Approve</Badge> : r.permissions.stock.write ? <Badge tone="blue">Edit</Badge> : <Badge tone="slate">Read</Badge>}</td>
                  <td className="px-3 py-2">{r.permissions.pos.void ? <Badge tone="green">Full</Badge> : r.permissions.pos.operate ? <Badge tone="blue">Operate</Badge> : <Badge tone="slate">None</Badge>}</td>
                  <td className="px-3 py-2">{r.permissions.promotions.approve ? <Badge tone="green">Approve</Badge> : r.permissions.promotions.write ? <Badge tone="blue">Edit</Badge> : <Badge tone="slate">Read</Badge>}</td>
                  <td className="px-3 py-2">{r.permissions.purchases.approve ? <Badge tone="green">Approve</Badge> : r.permissions.purchases.receive ? <Badge tone="blue">GRN</Badge> : <Badge tone="slate">None</Badge>}</td>
                  <td className="px-3 py-2">{r.permissions.returns.approve ? <Badge tone="green">Approve</Badge> : r.permissions.returns.create ? <Badge tone="blue">Create</Badge> : <Badge tone="slate">None</Badge>}</td>
                  <td className="px-3 py-2">{r.permissions.settings.write ? <Badge tone="green">Admin</Badge> : <Badge tone="slate">Read</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Local Data Management */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-sm">Local Browser Data Backup & Reset</h2>
          <p className="text-xs text-stone-500">
            All records persist in your browser's localStorage. Export JSON backups or restore safely (invalid files are rejected).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleBackupExport}>
            <Download className="w-3.5 h-3.5" /> Export JSON Backup
          </Button>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-border-warm-strong hover:bg-cream-dark/70 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Restore JSON
            <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
          </label>
          {canReset && (
            <Button variant="danger" size="sm" onClick={() => setResetConfirm(true)}>
              <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
            </Button>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={resetConfirm}
        title="Reset all demo data?"
        message="This will permanently clear all local edits, receipts, stock adjustments, and custom SKUs in this browser and restore the initial seeded LEO SuperMart dataset."
        confirmLabel="Yes, Reset Demo Data"
        danger
        onConfirm={() => {
          resetDemoData();
          setResetConfirm(false);
        }}
        onCancel={() => setResetConfirm(false)}
      />
    </div>
  );
}
