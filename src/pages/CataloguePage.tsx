import React, { useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Barcode,
  Plus,
  Search,
  Edit3,
  Copy,
  Archive,
  RotateCcw,
  Eye,
  Download,
  Scale,
  Package,
} from 'lucide-react';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { ROLES } from '@/data/roles';
import { Product, TaxClass } from '@/types/domain';
import { getProductStockSummary } from '@/lib/businessRules';
import { exportToCsv, exportToExcel } from '@/lib/exports';
import { formatCurrency, formatDate } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  Textarea,
  EmptyState,
} from '@/components/ui/Primitives';

const EMPTY_FORM = {
  sku: '',
  barcode: '',
  name: '',
  category: 'Dairy & Chilled',
  brand: '',
  packUnit: 'pack',
  isWeighted: false,
  packConversion: 12,
  masterUnit: 'box',
  price: 0,
  costPrice: 0,
  taxClass: 5 as TaxClass,
  rackShelf: 'Aisle A1 — Fresh Produce',
  reorderPoint: 20,
  imageRef: '',
  status: 'active' as Product['status'],
  notes: '',
};

export function CataloguePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const highlightId = searchParams.get('highlight');

  const {
    products,
    stockBatches,
    stockMovements,
    settings,
    activeRole,
    saveProduct,
    toggleArchiveProduct,
    duplicateProduct,
    pushToast,
  } = useSuperMartStore();

  const canWrite = ROLES[activeRole].permissions.products.write;
  const canArchive = ROLES[activeRole].permissions.products.archive;

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'low_stock' | 'archived'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'price' | 'stock'>('name');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const [detailProduct, setDetailProduct] = useState<Product | null>(
    highlightId ? products.find((p) => p.id === highlightId) ?? null : null
  );

  const enriched = useMemo(() => {
    return products.map((p) => ({
      product: p,
      stock: getProductStockSummary(p.id, stockBatches, settings.nearExpiryAlertDays),
    }));
  }, [products, stockBatches, settings.nearExpiryAlertDays]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched
      .filter(({ product, stock }) => {
        if (statusFilter === 'archived' && !product.isArchived) return false;
        if (statusFilter !== 'archived' && product.isArchived && statusFilter !== 'all') return false;
        if (statusFilter === 'low_stock' && stock.sellableAvailable > product.reorderPoint) return false;
        if (statusFilter === 'active' && (product.isArchived || product.status === 'discontinued')) return false;
        if (categoryFilter !== 'all' && product.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          product.sku.toLowerCase().includes(q) ||
          product.barcode.toLowerCase().includes(q) ||
          product.name.toLowerCase().includes(q) ||
          product.brand.toLowerCase().includes(q) ||
          product.rackShelf.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'price') return b.product.price - a.product.price;
        if (sortBy === 'stock') return a.stock.sellableAvailable - b.stock.sellableAvailable;
        return a.product.name.localeCompare(b.product.name);
      });
  }, [enriched, query, categoryFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditingId(undefined);
    setForm({
      ...EMPTY_FORM,
      category: settings.categories[0] ?? 'Dairy & Chilled',
      rackShelf: settings.shelfLocations[0] ?? 'Aisle A1 — Fresh Produce',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      sku: p.sku,
      barcode: p.barcode,
      name: p.name,
      category: p.category,
      brand: p.brand,
      packUnit: p.packUnit,
      isWeighted: p.isWeighted,
      packConversion: p.packConversion,
      masterUnit: p.masterUnit,
      price: p.price,
      costPrice: p.costPrice,
      taxClass: p.taxClass,
      rackShelf: p.rackShelf,
      reorderPoint: p.reorderPoint,
      imageRef: p.imageRef ?? '',
      status: p.status,
      notes: p.notes ?? '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveProduct(form, editingId);
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save product.');
      return;
    }
    pushToast({
      title: editingId ? 'Product updated' : 'Product added to catalogue',
      description: `${res.data?.sku} — ${res.data?.name}`,
      variant: 'success',
    });
    setModalOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map(({ product: p, stock }) => ({
      SKU: p.sku,
      Barcode: p.barcode,
      Name: p.name,
      Category: p.category,
      Brand: p.brand,
      Unit: p.packUnit,
      Weighted: p.isWeighted ? 'Yes' : 'No',
      Price_INR: p.price,
      Cost_INR: p.costPrice,
      Tax_Class_Pct: p.taxClass,
      Shelf: p.rackShelf,
      Sellable_Stock: stock.sellableAvailable,
      Expired_Blocked: stock.expiredQty,
      Reorder_Point: p.reorderPoint,
      Status: p.isArchived ? 'archived' : p.status,
    }));
    if (type === 'csv') exportToCsv('leo-supermart-catalogue.csv', rows);
    else exportToExcel('leo-supermart-catalogue.xlsx', 'Catalogue', rows);
    pushToast({ title: `Exported ${rows.length} SKU(s) as ${type.toUpperCase()}`, variant: 'success' });
  };

  const cur = (n: number) => formatCurrency(n, settings.currency, settings.currencySymbol);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl">Product & Shelf Catalogue</h1>
          <p className="text-xs text-stone-500">
            Barcode lookup, weighted/unit SKUs, pack conversions, GST class & rack assignments
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
            <Download className="w-3.5 h-3.5" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
            <Download className="w-3.5 h-3.5" /> Excel
          </Button>
          {canWrite && (
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" /> Add SKU
            </Button>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <Card className="p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Scan or type barcode, SKU, brand, shelf..."
            className="pl-9 font-mono text-xs"
          />
        </div>
        <Select
          className="w-auto min-w-[160px]"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All Categories</option>
          {settings.categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
        <Select
          className="w-auto min-w-[140px]"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as typeof statusFilter);
            setPage(1);
          }}
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="low_stock">Low Stock (≤ Reorder)</option>
          <option value="archived">Archived</option>
        </Select>
        <Select
          className="w-auto min-w-[130px]"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
        >
          <option value="name">Sort: Name</option>
          <option value="price">Sort: Price (High)</option>
          <option value="stock">Sort: Stock (Low)</option>
        </Select>
      </Card>

      {/* Catalogue Table */}
      <Card className="overflow-hidden">
        {paged.length === 0 ? (
          <EmptyState
            icon={Barcode}
            title="No matching SKUs"
            description="Adjust your barcode search or filters, or create a new product SKU."
            action={canWrite ? <Button size="sm" onClick={openCreate}><Plus className="w-3.5 h-3.5" /> Add SKU</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm dark:border-stone-800 text-[11px] uppercase tracking-wider text-stone-600 dark:text-stone-400">
                <tr>
                  <th className="px-3.5 py-2.5">SKU / Barcode</th>
                  <th className="px-3.5 py-2.5">Product Name & Brand</th>
                  <th className="px-3.5 py-2.5">Category / Shelf</th>
                  <th className="px-3.5 py-2.5">Unit / Pack</th>
                  <th className="px-3.5 py-2.5 text-right">Price (Tax%)</th>
                  <th className="px-3.5 py-2.5 text-right">Sellable</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                {paged.map(({ product: p, stock }) => {
                  const isLow = stock.sellableAvailable <= p.reorderPoint;
                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-cream/60 dark:hover:bg-stone-800/40 ${
                        highlightId === p.id ? 'bg-amber-50/70 dark:bg-amber-950/30' : ''
                      }`}
                    >
                      <td className="px-3.5 py-2.5 font-mono">
                        <div className="font-bold text-forest-800 dark:text-emerald-400">{p.sku}</div>
                        <div className="text-[10px] text-stone-500">{p.barcode}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-stone-900 dark:text-white flex items-center gap-1.5">
                          {p.isWeighted ? (
                            <Scale className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <Package className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          )}
                          <span>{p.name}</span>
                        </div>
                        <div className="text-[11px] text-stone-500">{p.brand} • Rev v{p.revision}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium">{p.category}</div>
                        <div className="text-[10px] text-stone-500">{p.rackShelf}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div>{p.packUnit}{p.isWeighted ? ' (weighed)' : ''}</div>
                        <div className="text-[10px] text-stone-500">1 {p.masterUnit} = {p.packConversion} {p.packUnit}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                        <div className="font-bold">{cur(p.price)}</div>
                        <div className="text-[10px] text-stone-500">GST {p.taxClass}%</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                        <div className={isLow ? 'font-bold text-fresh-red-600' : 'font-semibold'}>
                          {stock.sellableAvailable} {p.packUnit}
                        </div>
                        <div className="text-[10px] text-stone-400">
                          ROP: {p.reorderPoint}
                          {stock.expiredQty > 0 && <span className="text-fresh-red-600 ml-1">({stock.expiredQty} exp)</span>}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        {p.isArchived ? (
                          <Badge tone="slate">Archived</Badge>
                        ) : stock.hasExpired ? (
                          <Badge tone="red">Expired Batch</Badge>
                        ) : isLow ? (
                          <Badge tone="amber">Low Stock</Badge>
                        ) : (
                          <Badge tone="green">Active</Badge>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="xs" onClick={() => setDetailProduct(p)} title="View details">
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          {canWrite && (
                            <>
                              <Button variant="ghost" size="xs" onClick={() => openEdit(p)} title="Edit SKU">
                                <Edit3 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => {
                                  const res = duplicateProduct(p.id);
                                  if (res.ok) pushToast({ title: 'Duplicated SKU', description: res.data?.sku, variant: 'success' });
                                }}
                                title="Duplicate SKU"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}
                          {canArchive && (
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => {
                                toggleArchiveProduct(p.id);
                                pushToast({ title: p.isArchived ? 'SKU restored' : 'SKU archived', variant: 'info' });
                              }}
                              title={p.isArchived ? 'Restore' : 'Archive'}
                            >
                              {p.isArchived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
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
        )}

        {/* Pagination */}
        <div className="px-4 py-2.5 border-t border-border-warm dark:border-stone-800 flex items-center justify-between text-xs text-stone-500">
          <span>Showing {paged.length} of {filtered.length} SKUs</span>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
            <span className="px-2 font-mono">{page} / {totalPages}</span>
            <Button variant="outline" size="xs" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </Card>

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Product SKU' : 'Add Product SKU'}
        subtitle="Configure barcode, shelf rack, pack conversion & GST class."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleSave}>Save SKU</Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-3">
          {formError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-fresh-red-600 font-medium">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="SKU Code" required>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="e.g. DRY-MLK-1L" />
            </Field>
            <Field label="Barcode" required>
              <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder="e.g. 8901262019999" className="font-mono" />
            </Field>
            <Field label="Product Name" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full descriptive name" />
            </Field>
            <Field label="Brand" required>
              <Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="e.g. Kovai Fresh" />
            </Field>
            <Field label="Category" required>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {settings.categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Rack / Shelf Location" required>
              <Select value={form.rackShelf} onChange={(e) => setForm({ ...form, rackShelf: e.target.value })}>
                {settings.shelfLocations.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
              </Select>
            </Field>
            <Field label="Selling Price (₹)" required>
              <Input type="number" step="0.01" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
            </Field>
            <Field label="Reference Cost Price (₹)" required>
              <Input type="number" step="0.01" min={0} value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })} />
            </Field>
            <Field label="Tax Class (GST %)">
              <Select value={form.taxClass} onChange={(e) => setForm({ ...form, taxClass: Number(e.target.value) as TaxClass })}>
                {[0, 5, 12, 18, 28].map((t) => <option key={t} value={t}>{t}% GST</option>)}
              </Select>
            </Field>
            <Field label="Reorder Point">
              <Input type="number" min={0} value={form.reorderPoint} onChange={(e) => setForm({ ...form, reorderPoint: Number(e.target.value) })} />
            </Field>
            <Field label="Sale Unit">
              <Select value={form.packUnit} onChange={(e) => setForm({ ...form, packUnit: e.target.value })}>
                {settings.packUnits.map((u) => <option key={u} value={u}>{u}</option>)}
              </Select>
            </Field>
            <Field label="Pack Conversion (units per master)">
              <div className="flex gap-2">
                <Input type="number" min={1} value={form.packConversion} onChange={(e) => setForm({ ...form, packConversion: Number(e.target.value) })} className="w-24" />
                <Input value={form.masterUnit} onChange={(e) => setForm({ ...form, masterUnit: e.target.value })} placeholder="box / crate" />
              </div>
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.isWeighted}
              onChange={(e) => setForm({ ...form, isWeighted: e.target.checked })}
              className="rounded border-stone-300"
            />
            <span>Weighed product (POS prompts for decimal scale kg/g weight)</span>
          </label>
          <Field label="Image Reference (optional URL or note)">
            <Input value={form.imageRef} onChange={(e) => setForm({ ...form, imageRef: e.target.value })} placeholder="Local reference or SKU photo note" />
          </Field>
          <Field label="Shelf & Handling Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </form>
      </Modal>

      {/* Product Detail Drawer/Modal */}
      {detailProduct && (() => {
        const stock = getProductStockSummary(detailProduct.id, stockBatches, settings.nearExpiryAlertDays);
        const batches = stockBatches.filter((b) => b.productId === detailProduct.id);
        const movs = stockMovements.filter((m) => m.productId === detailProduct.id).slice(0, 8);
        return (
          <Modal
            open={true}
            onClose={() => setDetailProduct(null)}
            title={detailProduct.name}
            subtitle={`${detailProduct.sku} • Barcode ${detailProduct.barcode} • Rev v${detailProduct.revision}`}
            size="xl"
            footer={
              <>
                <Button variant="outline" size="sm" onClick={() => navigate('/stock')}>Open Stock Journal</Button>
                <Button variant="primary" size="sm" onClick={() => navigate('/pos')}>Scan in POS</Button>
              </>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card className="p-3 bg-cream/40">
                  <div className="text-[10px] uppercase text-stone-500">Selling Price</div>
                  <div className="font-mono font-bold text-base mt-0.5">{cur(detailProduct.price)}</div>
                  <div className="text-[10px] text-stone-400">GST {detailProduct.taxClass}% • Cost {cur(detailProduct.costPrice)}</div>
                </Card>
                <Card className="p-3 bg-cream/40">
                  <div className="text-[10px] uppercase text-stone-500">Sellable Stock</div>
                  <div className="font-mono font-bold text-base text-forest-800 mt-0.5">{stock.sellableAvailable} {detailProduct.packUnit}</div>
                  <div className="text-[10px] text-stone-400">ROP: {detailProduct.reorderPoint}</div>
                </Card>
                <Card className="p-3 bg-cream/40">
                  <div className="text-[10px] uppercase text-stone-500">Expired (Blocked)</div>
                  <div className="font-mono font-bold text-base text-fresh-red-600 mt-0.5">{stock.expiredQty} {detailProduct.packUnit}</div>
                  <div className="text-[10px] text-stone-400">Excluded from POS sale</div>
                </Card>
                <Card className="p-3 bg-cream/40">
                  <div className="text-[10px] uppercase text-stone-500">Reserved / Damaged</div>
                  <div className="font-mono font-bold text-base mt-0.5">{stock.reservedQty} / {stock.damagedQty}</div>
                  <div className="text-[10px] text-stone-400">{detailProduct.rackShelf}</div>
                </Card>
              </div>

              <div>
                <h3 className="font-display font-bold text-xs uppercase tracking-wider text-stone-500 mb-2">Linked Stock Batches ({batches.length})</h3>
                <div className="border border-border-warm dark:border-stone-700 rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-cream-dark/60 dark:bg-stone-800 text-[10px] uppercase">
                      <tr>
                        <th className="px-3 py-2 text-left">Batch</th>
                        <th className="px-3 py-2 text-left">Location</th>
                        <th className="px-3 py-2 text-left">Expiry</th>
                        <th className="px-3 py-2 text-right">Available</th>
                        <th className="px-3 py-2 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                      {batches.map((b) => (
                        <tr key={b.id}>
                          <td className="px-3 py-2 font-mono font-semibold">{b.batchCode}</td>
                          <td className="px-3 py-2">{b.location}</td>
                          <td className="px-3 py-2">{formatDate(b.expiryDate)}</td>
                          <td className="px-3 py-2 text-right font-mono">{b.available}</td>
                          <td className="px-3 py-2">
                            <Badge tone={b.status === 'expired' ? 'red' : b.status === 'near_expiry' ? 'amber' : 'green'}>
                              {b.status.replace(/_/g, ' ')}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="font-display font-bold text-xs uppercase tracking-wider text-stone-500 mb-2">Recent Movements</h3>
                <div className="space-y-1.5 text-xs">
                  {movs.length === 0 ? (
                    <div className="text-stone-400">No stock movements recorded yet.</div>
                  ) : (
                    movs.map((m) => (
                      <div key={m.id} className="flex items-center justify-between py-1.5 border-b border-border-warm/60 dark:border-stone-800">
                        <div>
                          <span className="font-mono font-semibold text-forest-800 mr-2">{m.refNo}</span>
                          <span className="capitalize">{m.type.replace(/_/g, ' ')}</span> — {m.reason}
                        </div>
                        <span className={`font-mono font-bold ${m.qtyDelta >= 0 ? 'text-emerald-700' : 'text-fresh-red-600'}`}>
                          {m.qtyDelta >= 0 ? '+' : ''}{m.qtyDelta}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}
