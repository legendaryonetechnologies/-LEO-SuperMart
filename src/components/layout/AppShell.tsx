import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Barcode,
  Boxes,
  ScanLine,
  Tag,
  Truck,
  RotateCcw,
  BarChart3,
  Settings,
  Search,
  Bell,
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  UserCheck,
  ShieldAlert,
  ChevronRight,
} from 'lucide-react';
import { BrandLogo, Badge, ToastContainer } from '@/components/ui/Primitives';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { ROLES, ROLE_LIST } from '@/data/roles';
import { cn, formatDateTime } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
  badgeKey?: 'lowStock' | 'heldCarts' | 'pendingReturns' | 'pendingPos';
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, group: 'Operations' },
  { to: '/pos', label: 'POS & Checkout', icon: ScanLine, group: 'Operations', badgeKey: 'heldCarts' },
  { to: '/catalogue', label: 'Product & Shelf', icon: Barcode, group: 'Inventory', badgeKey: 'lowStock' },
  { to: '/stock', label: 'Stock & Batch Journal', icon: Boxes, group: 'Inventory' },
  { to: '/promotions', label: 'Promotions & Loyalty', icon: Tag, group: 'Commercial' },
  { to: '/purchases', label: 'Purchases & Suppliers', icon: Truck, group: 'Commercial', badgeKey: 'pendingPos' },
  { to: '/returns', label: 'Returns & Register Close', icon: RotateCcw, group: 'Commercial', badgeKey: 'pendingReturns' },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, group: 'Insights' },
  { to: '/settings', label: 'Settings', icon: Settings, group: 'Insights' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const {
    products,
    stockBatches,
    sales,
    promotions,
    purchaseOrders,
    returns,
    registerShifts,
    notifications,
    settings,
    activeRole,
    activeCounter,
    setRole,
    setActiveCounter,
    toggleTheme,
    markNotificationRead,
    markAllNotificationsRead,
  } = useSuperMartStore();

  const roleDef = ROLES[activeRole];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const navBadges = useMemo(() => {
    const heldCarts = sales.filter((s) => s.status === 'held').length;
    const pendingReturns = returns.filter((r) => r.status === 'pending_approval').length +
      registerShifts.filter((sh) => sh.status === 'pending_review').length;
    const pendingPos = purchaseOrders.filter((p) => p.status === 'pending_approval').length;
    const expiredCount = stockBatches.filter((b) => b.status === 'expired' && b.available > 0).length;
    return { heldCarts, pendingReturns, pendingPos, lowStock: expiredCount };
  }, [sales, returns, registerShifts, purchaseOrders, stockBatches]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: { type: string; label: string; sub: string; to: string }[] = [];

    for (const p of products) {
      if (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.includes(q) ||
        p.category.toLowerCase().includes(q)
      ) {
        results.push({ type: 'SKU', label: p.name, sub: `${p.sku} • ${p.barcode} • ₹${p.price}`, to: `/catalogue?highlight=${p.id}` });
      }
    }
    for (const b of stockBatches) {
      if (b.batchCode.toLowerCase().includes(q) || b.refNo.toLowerCase().includes(q) || b.location.toLowerCase().includes(q)) {
        results.push({ type: 'Batch', label: `${b.batchCode} (${b.refNo})`, sub: `${b.location} • Avail: ${b.available}`, to: `/stock?highlight=${b.id}` });
      }
    }
    for (const s of sales) {
      if (s.receiptNo.toLowerCase().includes(q) || (s.customerName ?? '').toLowerCase().includes(q)) {
        results.push({ type: 'Receipt', label: s.receiptNo, sub: `${s.customerName ?? 'Walk-in'} • ₹${s.grandTotal.toFixed(2)}`, to: `/pos?receipt=${s.id}` });
      }
    }
    for (const pr of promotions) {
      if (pr.code.toLowerCase().includes(q) || pr.name.toLowerCase().includes(q)) {
        results.push({ type: 'Promo', label: `${pr.code} — ${pr.name}`, sub: pr.status, to: `/promotions?highlight=${pr.id}` });
      }
    }
    for (const po of purchaseOrders) {
      if (po.poNo.toLowerCase().includes(q) || (po.invoiceNo ?? '').toLowerCase().includes(q)) {
        results.push({ type: 'PO', label: po.poNo, sub: `${po.status} • ₹${po.grandTotal.toFixed(2)}`, to: `/purchases?highlight=${po.id}` });
      }
    }
    return results.slice(0, 10);
  }, [searchQuery, products, stockBatches, sales, promotions, purchaseOrders]);

  const currentNav = NAV_ITEMS.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)));

  const groups = ['Operations', 'Inventory', 'Commercial', 'Insights'];

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-forest-950 text-emerald-50 select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 h-16 border-b border-white/10 shrink-0">
        <BrandLogo compact={collapsed && !isMobile} light />
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-200/80 hover:text-white cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {groups.map((grp) => {
          const items = NAV_ITEMS.filter((i) => i.group === grp);
          return (
            <div key={grp}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300/60">
                  {grp}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const count = item.badgeKey ? navBadges[item.badgeKey] : 0;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors',
                          isActive
                            ? 'bg-fresh-red-600 text-white shadow-sm'
                            : 'text-emerald-100/80 hover:bg-white/10 hover:text-white',
                          collapsed && !isMobile && 'justify-center px-0'
                        )
                      }
                      title={collapsed && !isMobile ? item.label : undefined}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {count > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-white/15 text-white tabular-nums">
                              {count}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      {(!collapsed || isMobile) && (
        <div className="p-3 border-t border-white/10 text-[10px] text-emerald-200/70 space-y-1">
          <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Demo Session (Local Browser)</span>
          </div>
          <p className="leading-snug text-emerald-200/60">
            {settings.branchName} • All payments & roles simulated locally.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-cream dark:bg-[#111613] text-stone-900 dark:text-stone-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col shrink-0 transition-all duration-200 sticky top-0 h-screen no-print',
          collapsed ? 'w-[68px]' : 'w-60'
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-64 h-full shadow-2xl">{renderSidebarContent(true)}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top App Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#151c18]/95 backdrop-blur border-b border-border-warm dark:border-stone-800 px-3 sm:px-5 flex items-center gap-3 no-print">
          <button
            onClick={() => setMobileOpen(true)}
            className="lg:hidden p-2 rounded-lg hover:bg-cream-dark dark:hover:bg-stone-800 cursor-pointer"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Breadcrumb */}
          <div className="hidden md:flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400 shrink-0">
            <span className="font-semibold text-forest-800 dark:text-emerald-400">LEO SuperMart</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-semibold text-stone-900 dark:text-white">{currentNav?.label ?? 'Workspace'}</span>
          </div>

          {/* Global Search */}
          <div className="relative flex-1 max-w-md ml-auto md:ml-4">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search SKU, barcode, batch, receipt, PO..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-border-warm dark:border-stone-700 bg-cream/70 dark:bg-[#111613] focus:outline-none focus:ring-2 focus:ring-forest-600/30"
            />
            {searchFocused && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-[#19211d] border border-border-warm-strong dark:border-stone-700 rounded-xl shadow-xl overflow-hidden z-50">
                {searchResults.length === 0 ? (
                  <div className="p-4 text-xs text-stone-500 text-center">No matching records for "{searchQuery}"</div>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-border-warm dark:divide-stone-800">
                    {searchResults.map((res, idx) => (
                      <button
                        key={idx}
                        onMouseDown={() => {
                          navigate(res.to);
                          setSearchQuery('');
                        }}
                        className="w-full px-3 py-2.5 flex items-center gap-2.5 text-left hover:bg-cream dark:hover:bg-stone-800 cursor-pointer"
                      >
                        <Badge tone="green">{res.type}</Badge>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-stone-900 dark:text-white truncate">{res.label}</div>
                          <div className="text-[11px] text-stone-500 truncate">{res.sub}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Active Counter Selector */}
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cream dark:bg-stone-800/80 border border-border-warm dark:border-stone-700 text-xs">
              <span className="text-stone-500 dark:text-stone-400">Counter</span>
              <select
                value={activeCounter}
                onChange={(e) => setActiveCounter(Number(e.target.value))}
                className="font-bold text-forest-800 dark:text-emerald-400 bg-transparent focus:outline-none cursor-pointer"
              >
                {Array.from({ length: settings.countersCount }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n} className="text-stone-900">
                    #{n}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg hover:bg-cream-dark dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 cursor-pointer"
              title="Toggle light/dark appearance"
              aria-label="Toggle theme"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setRoleOpen(false);
                }}
                className="relative p-2 rounded-lg hover:bg-cream-dark dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-fresh-red-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-[#19211d] border border-border-warm-strong dark:border-stone-700 rounded-xl shadow-2xl overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 border-b border-border-warm dark:border-stone-800 flex items-center justify-between">
                    <span className="text-xs font-bold">Alerts & Work Queue</span>
                    <button
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-forest-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-border-warm dark:divide-stone-800">
                    {notifications.slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          markNotificationRead(n.id);
                          setNotifOpen(false);
                          if (n.link) navigate(n.link);
                        }}
                        className={cn(
                          'w-full px-3.5 py-2.5 text-left hover:bg-cream dark:hover:bg-stone-800 cursor-pointer',
                          !n.read && 'bg-emerald-50/40 dark:bg-emerald-950/20'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold truncate">{n.title}</span>
                          {!n.read && <span className="w-2 h-2 rounded-full bg-fresh-red-600 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-2">{n.message}</p>
                        <div className="text-[10px] text-stone-400 mt-1">{formatDateTime(n.createdAt)}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Simulated Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setRoleOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-lg border border-border-warm dark:border-stone-700 hover:bg-cream-dark/60 dark:hover:bg-stone-800 cursor-pointer"
              >
                <div className="w-7 h-7 rounded-full bg-forest-800 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {roleDef.staffName.split(' ').map((x) => x[0]).join('').slice(0, 2)}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-semibold">{roleDef.label}</div>
                  <div className="text-[10px] text-stone-500 dark:text-stone-400">{roleDef.staffName}</div>
                </div>
              </button>
              {roleOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-white dark:bg-[#19211d] border border-border-warm-strong dark:border-stone-700 rounded-xl shadow-2xl overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 border-b border-border-warm dark:border-stone-800 bg-cream/60 dark:bg-stone-900/40">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <UserCheck className="w-3.5 h-3.5 text-forest-700" />
                      <span>Switch Demo Role</span>
                    </div>
                    <p className="text-[10px] text-stone-500 mt-0.5">
                      Simulated frontend access control — not production authentication.
                    </p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    {ROLE_LIST.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setRole(r.id);
                          setRoleOpen(false);
                        }}
                        className={cn(
                          'w-full px-3 py-2 rounded-lg text-left transition-colors cursor-pointer',
                          activeRole === r.id
                            ? 'bg-forest-800 text-white'
                            : 'hover:bg-cream dark:hover:bg-stone-800'
                        )}
                      >
                        <div className="text-xs font-semibold flex items-center justify-between">
                          <span>{r.label}</span>
                          <span className={cn('text-[10px]', activeRole === r.id ? 'text-emerald-200' : 'text-stone-400')}>
                            {r.staffName}
                          </span>
                        </div>
                        <p className={cn('text-[10px] mt-0.5 line-clamp-1', activeRole === r.id ? 'text-emerald-100/80' : 'text-stone-500')}>
                          {r.description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Page Body */}
        <main className="flex-1 p-3 sm:p-5 max-w-[1600px] w-full mx-auto">{children}</main>

        {/* Subtle Footer */}
        <footer className="px-5 py-3 text-[11px] text-stone-500 dark:text-stone-400 border-t border-border-warm dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>
            <strong className="text-forest-800 dark:text-emerald-400">LEO SuperMart</strong> • Specialised Retail & Distribution Demo
          </span>
          <span>Powered by Legendary One • All data stored locally in your browser</span>
        </footer>
      </div>

      <ToastContainer />
    </div>
  );
}
