import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileText,
  HelpCircle,
  IndianRupee,
  Menu,
  Moon,
  Package,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  addCustomer,
  addProduct,
  addTeamMember,
  createInvoice,
  deleteCustomer,
  deleteProduct,
  deleteTeamMember,
  fetchAllData,
  seedSampleData,
} from './lib/store';
import type { Customer, Invoice, InvoiceItem, Product, TeamMember } from './types';

type Tab = 'invoice' | 'bills' | 'customers' | 'products' | 'team';
type Theme = 'dark' | 'light';

interface DraftLine {
  productId: string;
  quantity: string;
}

const UNITS = ['pcs', 'kg', 'g', 'liter', 'ml', 'box', 'pack', 'meter'];
const THEME_KEY = 'accc_theme';
const SEEN_BILLS_KEY = 'accc_seen_bills_v1';
const TOUR_DONE_KEY = 'accc_tour_done_v1';

const TOUR_STEPS: { tab: Tab; title: string; body: string }[] = [
  {
    tab: 'customers',
    title: 'Step 1: Add Customer',
    body: 'Click Customers in the sidebar, enter Customer Name, GSTIN & Address, then click Save Customer.',
  },
  {
    tab: 'products',
    title: 'Step 2: Add Product',
    body: 'Click Products in the sidebar, enter Product Name, Unit (pcs, kg, liter...), Rate & GST %, then click Save Product.',
  },
  {
    tab: 'team',
    title: 'Step 3: Add Team Member',
    body: 'Click Team Members here to add staff. Only added names appear in dropdowns—no manual typing mistakes.',
  },
  {
    tab: 'invoice',
    title: 'Step 4: Create Invoice & Download PDF',
    body: 'Select Customer, Team Member & Product from the dropdowns, enter Quantity, and click Generate & Save Bill to view & download your Tax Invoice.',
  },
];

function errMsg(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return fallback;
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  );
  const [tab, setTab] = useState<Tab>(() =>
    localStorage.getItem(TOUR_DONE_KEY) ? 'invoice' : TOUR_STEPS[0].tab
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [seenBillIds, setSeenBillIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SEEN_BILLS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [tourStep, setTourStep] = useState<number | null>(() =>
    localStorage.getItem(TOUR_DONE_KEY) ? null : 0
  );
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [cName, setCName] = useState('');
  const [cGst, setCGst] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [showAddCustomer, setShowAddCustomer] = useState(false);

  const [pName, setPName] = useState('');
  const [pUnit, setPUnit] = useState('pcs');
  const [pPrice, setPPrice] = useState('');
  const [pGst, setPGst] = useState('18');
  const [productQuery, setProductQuery] = useState('');
  const [showAddProduct, setShowAddProduct] = useState(false);

  const [tName, setTName] = useState('');
  const [tRole, setTRole] = useState('Sales');
  const [teamQuery, setTeamQuery] = useState('');
  const [showAddTeam, setShowAddTeam] = useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([{ productId: '', quantity: '1' }]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem(THEME_KEY, next);
      return next;
    });
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchAllData();
      setCustomers(data.customers);
      setProducts(data.products);
      setTeamMembers(data.teamMembers);
      setInvoices(data.invoices);
    } catch (err) {
      setError(errMsg(err, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (tab !== 'bills' || invoices.length === 0) return;
    const allIds = invoices.map((i) => i.id);
    setSeenBillIds((prev) => {
      const merged = Array.from(new Set([...prev, ...allIds]));
      if (merged.length === prev.length) return prev;
      localStorage.setItem(SEEN_BILLS_KEY, JSON.stringify(merged));
      return merged;
    });
  }, [tab, invoices]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.gst_number.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [customers, customerQuery]);
  const teamMap = useMemo(() => new Map(teamMembers.map((t) => [t.id, t])), [teamMembers]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.unit.toLowerCase().includes(q)
    );
  }, [products, productQuery]);

  const filteredTeam = useMemo(() => {
    const q = teamQuery.trim().toLowerCase();
    if (!q) return teamMembers;
    return teamMembers.filter(
      (t) => t.name.toLowerCase().includes(q) || t.role.toLowerCase().includes(q)
    );
  }, [teamMembers, teamQuery]);

  const totalRevenue = useMemo(
    () => invoices.reduce((sum, inv) => sum + inv.grand_total, 0),
    [invoices]
  );

  const unreadBillsCount = useMemo(
    () => invoices.filter((inv) => !seenBillIds.includes(inv.id)).length,
    [invoices, seenBillIds]
  );

  const draftSummary = useMemo(() => {
    const items: InvoiceItem[] = [];
    let subtotal = 0;
    let gstTotal = 0;

    for (const line of lines) {
      const prod = productMap.get(line.productId);
      const qty = Number(line.quantity);
      if (!prod || !Number.isFinite(qty) || qty <= 0) continue;

      const base = prod.price * qty;
      const gst = base * (prod.gst_percent / 100);
      subtotal += base;
      gstTotal += gst;
      items.push({
        product_id: prod.id,
        product_name: prod.name,
        unit: prod.unit,
        quantity: qty,
        unit_price: prod.price,
        gst_percent: prod.gst_percent,
        line_total: Number((base + gst).toFixed(2)),
      });
    }

    return {
      items,
      subtotal: Number(subtotal.toFixed(2)),
      gstTotal: Number(gstTotal.toFixed(2)),
      grandTotal: Number((subtotal + gstTotal).toFixed(2)),
    };
  }, [lines, productMap]);

  const handleLoadSample = async () => {
    try {
      setSeeding(true);
      setError(null);
      const data = await seedSampleData();
      setCustomers(data.customers);
      setProducts(data.products);
      setTeamMembers(data.teamMembers);
      setInvoices(data.invoices);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample data');
    } finally {
      setSeeding(false);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    try {
      const created = await addCustomer({
        name: cName.trim(),
        gst_number: cGst.trim().toUpperCase(),
        address: cAddress.trim(),
      });
      setCustomers((prev) => [created, ...prev]);
      setCName('');
      setCGst('');
      setCAddress('');
      setShowAddCustomer(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add customer');
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(pPrice);
    const gst = Number(pGst) || 0;
    if (!pName.trim() || !Number.isFinite(price) || price < 0) return;
    try {
      const created = await addProduct({
        name: pName.trim(),
        unit: pUnit,
        price,
        gst_percent: gst,
      });
      setProducts((prev) => [created, ...prev]);
      setPName('');
      setPPrice('');
      setShowAddProduct(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add product');
    }
  };

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) return;
    try {
      const created = await addTeamMember({
        name: tName.trim(),
        role: tRole.trim() || 'Staff',
      });
      setTeamMembers((prev) => [created, ...prev]);
      setTName('');
      setShowAddTeam(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add team member');
    }
  };

  const handleGenerateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId || !selectedTeamId || draftSummary.items.length === 0) {
      setError('Select a customer, a team member, and at least one product with valid quantity.');
      return;
    }
    try {
      setError(null);
      const created = await createInvoice({
        customer_id: selectedCustomerId,
        team_member_id: selectedTeamId,
        items: draftSummary.items,
        subtotal: draftSummary.subtotal,
        gst_total: draftSummary.gstTotal,
        grand_total: draftSummary.grandTotal,
      });
      setInvoices((prev) => [created, ...prev]);
      setSelectedBillId(created.id);
      setLines([{ productId: '', quantity: '1' }]);
      setTab('bills');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate invoice');
    }
  };

  const navItems: { id: Tab; label: string; icon: typeof FileText; count?: number }[] = [
    { id: 'invoice', label: 'Create Invoice', icon: Plus },
    { id: 'bills', label: 'Tax Invoices', icon: Receipt, count: unreadBillsCount },
    { id: 'customers', label: 'Customers', icon: Users, count: customers.length },
    { id: 'products', label: 'Products', icon: Package, count: products.length },
    { id: 'team', label: 'Team Members', icon: UserCheck, count: teamMembers.length },
  ];

  const selectTab = (next: Tab) => {
    setTab(next);
    if (next === 'bills') setSelectedBillId(null);
    setDrawerOpen(false);
  };

  const finishTour = () => {
    localStorage.setItem(TOUR_DONE_KEY, '1');
    setTourStep(null);
  };

  const goTourStep = (nextIdx: number) => {
    if (nextIdx >= TOUR_STEPS.length) {
      finishTour();
      return;
    }
    setTourStep(nextIdx);
    selectTab(TOUR_STEPS[nextIdx].tab);
  };

  const isDark = theme === 'dark';

  const renderInvoiceSheet = (inv: Invoice | null, colClass: string, emptyHint: string) => (
    <div
      key={inv?.id ?? 'empty'}
      className={`design-frame rounded-2xl p-3 ${colClass} ${
        printingId && inv && printingId !== inv.id ? 'no-print' : ''
      }`}
    >
      <div className="invoice-sheet h-full rounded-xl p-7">
        {inv ? (
          <div className="space-y-6">
            <div className="t-border flex items-start justify-between border-b pb-5">
              <div>
                <span className="inline-block rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500 ring-1 ring-emerald-500/30">
                  FINALIZED BILL
                </span>
                <h2 className="t-primary mt-2 text-2xl font-bold tracking-tight">TAX INVOICE</h2>
                <p className="t-muted text-xs">
                  Invoice #: {inv.invoice_number} · {new Date(inv.created_at).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const prev = document.title;
                  document.title = inv.invoice_number;
                  setPrintingId(inv.id);
                  requestAnimationFrame(() => {
                    window.print();
                    document.title = prev;
                    setPrintingId(null);
                  });
                }}
                className="no-print inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-500"
              >
                <Download className="h-4 w-4" /> Download PDF
              </button>
            </div>

            <div className="design-subtle grid gap-4 rounded-xl p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="t-muted text-[11px] font-semibold uppercase tracking-wider">
                  Billed To
                </p>
                <p className="t-primary mt-1 font-semibold">
                  {customerMap.get(inv.customer_id)?.name ?? 'Select a customer'}
                </p>
                <p className="t-muted text-xs">
                  GSTIN: {customerMap.get(inv.customer_id)?.gst_number || 'N/A'}
                </p>
                <p className="t-muted text-xs">{customerMap.get(inv.customer_id)?.address}</p>
              </div>
              <div className="sm:text-right">
                <p className="t-muted text-[11px] font-semibold uppercase tracking-wider">
                  Team Member
                </p>
                <p className="t-primary mt-1 font-semibold">
                  {teamMap.get(inv.team_member_id)?.name ?? 'Select team member'}
                </p>
                <p className="t-muted text-xs">{teamMap.get(inv.team_member_id)?.role}</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="t-border t-muted border-y">
                    <th className="py-2.5 pl-3">Product</th>
                    <th className="py-2.5">Volume</th>
                    <th className="py-2.5 text-right">Rate</th>
                    <th className="py-2.5 text-right">GST</th>
                    <th className="py-2.5 pr-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="t-muted py-6 text-center">
                        Select products on the left to preview line items
                      </td>
                    </tr>
                  ) : (
                    inv.items.map((item, i) => (
                      <tr key={i} className="t-border border-b last:border-b-0">
                        <td className="t-primary py-3 pl-3 font-medium">{item.product_name}</td>
                        <td className="t-muted py-3">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="t-muted py-3 text-right">₹{item.unit_price.toFixed(2)}</td>
                        <td className="t-muted py-3 text-right">{item.gst_percent}%</td>
                        <td className="t-primary py-3 pr-3 text-right font-semibold">
                          ₹{item.line_total.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="t-border ml-auto max-w-xs space-y-1.5 border-t pt-4 text-sm">
              <div className="t-muted flex justify-between">
                <span>Subtotal</span>
                <span>₹{inv.subtotal.toFixed(2)}</span>
              </div>
              <div className="t-muted flex justify-between">
                <span>Total GST</span>
                <span>₹{inv.gst_total.toFixed(2)}</span>
              </div>
              <div className="t-border t-primary flex justify-between border-t pt-2 text-lg font-bold">
                <span>Grand Total</span>
                <span>₹{inv.grand_total.toFixed(2)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="t-muted flex h-full min-h-80 flex-col items-center justify-center text-center">
            <Receipt className="mb-3 h-10 w-10 opacity-40" />
            <p className="t-primary text-sm font-semibold">Tax Invoice</p>
            <p className="mt-1 max-w-xs text-xs">{emptyHint}</p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`glass-bg flex h-screen w-full flex-col overflow-hidden transition-colors duration-200 lg:flex-row ${
        isDark ? 'theme-dark' : 'theme-light'
      }`}
    >
      {drawerOpen && (
        <div
          onClick={() => setDrawerOpen(false)}
          className="no-print fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Tour Dimmer Overlay: blacks out everything except the active step button & guide card */}
      {tourStep !== null && (
        <div className="no-print fixed inset-0 z-30 bg-black/80 backdrop-blur-[2px]" />
      )}

      {/* Floating Designer-Frame Side Drawer */}
      <aside
        className={`no-print glass-sidebar fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col justify-between transition-transform duration-200 ease-out lg:static lg:m-3 lg:w-64 lg:translate-x-0 lg:rounded-2xl ${
          tourStep !== null ? 'lg:z-40' : ''
        } ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="t-border flex items-center justify-between border-b px-5 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/25">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <h1 className="t-primary text-sm font-bold tracking-tight">Accc Billing</h1>
                <p className="t-muted text-[11px]">Studio Invoice Suite</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="t-muted rounded-lg p-1.5 hover:bg-indigo-500/10 lg:hidden"
              aria-label="Close navigation drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="t-muted px-4 pt-4 pb-1 text-[10px] font-semibold uppercase tracking-widest">
            Workspace
          </div>

          <nav className="space-y-1.5 p-3">
            {navItems.map(({ id, label, icon: Icon, count }) => {
              const active = tab === id;
              const tourHighlighted = tourStep !== null && TOUR_STEPS[tourStep]?.tab === id;
              return (
                <button
                  key={id}
                  onClick={() => {
                    selectTab(id);
                    if (tourHighlighted && tourStep !== null) {
                      setTab(id);
                    }
                  }}
                  className={`group relative flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition focus:outline-none ${
                    tourHighlighted
                      ? 'z-50 bg-white text-black shadow-[0_0_28px_rgba(255,255,255,0.55)] ring-4 ring-white/35'
                      : tourStep !== null
                        ? 'opacity-25'
                        : active
                          ? isDark
                            ? 'border border-white/15 bg-white/[0.08] text-white'
                            : 'border border-indigo-200/80 bg-indigo-50/90 text-indigo-950'
                          : isDark
                            ? 'border border-transparent text-zinc-400 hover:border-white/10 hover:bg-white/[0.04] hover:text-zinc-100'
                            : 'border border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {active && !tourHighlighted && (
                    <span className="absolute left-1.5 top-2.5 bottom-2.5 w-1 rounded-full bg-indigo-500 shadow-[0_0_8px_#6366f1]" />
                  )}
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${
                        tourHighlighted
                          ? 'text-black'
                          : active
                            ? 'text-indigo-500'
                            : 't-muted group-hover:text-indigo-500'
                      }`}
                    />
                    {label}
                  </span>
                  {typeof count === 'number' && (
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        tourHighlighted
                          ? 'bg-black text-white'
                          : active
                            ? 'bg-indigo-600 text-white'
                            : isDark
                              ? 'bg-white/[0.07] text-zinc-400'
                              : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="t-border border-t p-4">
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleLoadSample()}
            className="design-subtle t-primary flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition hover:border-indigo-500/50 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            {seeding ? 'Loading Sample...' : 'Load Sample Data'}
          </button>
          <p className="t-muted mt-2.5 text-center text-[11px]">
            React · TS · Tailwind · Supabase
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="no-print glass-header design-frame z-20 flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5 lg:mx-6 lg:mt-3 lg:rounded-2xl">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="design-subtle t-primary rounded-xl p-2 lg:hidden"
              aria-label="Open navigation drawer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className={`text-lg font-bold tracking-tight ${isDark ? 'text-white' : 'text-black'}`}>
              {tab === 'invoice'
                ? 'Invoice'
                : navItems.find((n) => n.id === tab)?.label}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab !== 'invoice' && (
              <button
                type="button"
                onClick={() => selectTab('invoice')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" /> New Invoice
              </button>
            )}

            <button
              type="button"
              onClick={() => goTourStep(0)}
              className="design-subtle t-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition hover:border-indigo-500/50"
            >
              <HelpCircle className="h-3.5 w-3.5 text-indigo-500" /> Guide
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="design-subtle t-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition hover:border-indigo-500/50"
              aria-label="Toggle dark and light mode"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" /> Light
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-600" /> Dark
                </>
              )}
            </button>
          </div>
        </header>

        <main className="min-h-0 w-full flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
          {/* KPI Strip */}
          <section className="no-print grid grid-cols-2 gap-4 xl:grid-cols-4">
            <div className="design-frame rounded-2xl p-4">
              <div className="t-muted flex items-center justify-between text-xs font-medium">
                <span>Total Billed</span>
                <span className="kpi-icon flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-sm shadow-indigo-500/30">
                  <IndianRupee className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="t-primary mt-2 text-2xl font-bold">
                ₹{totalRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="design-frame rounded-2xl p-4">
              <div className="t-muted flex items-center justify-between text-xs font-medium">
                <span>Invoices Generated</span>
                <span className="kpi-icon flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-500/30">
                  <FileText className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="t-primary mt-2 text-2xl font-bold">{invoices.length}</p>
            </div>
            <div className="design-frame rounded-2xl p-4">
              <div className="t-muted flex items-center justify-between text-xs font-medium">
                <span>Saved Customers</span>
                <span className="kpi-icon flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-sky-500 text-white shadow-sm shadow-cyan-500/30">
                  <Users className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="t-primary mt-2 text-2xl font-bold">{customers.length}</p>
            </div>
            <div className="design-frame rounded-2xl p-4">
              <div className="t-muted flex items-center justify-between text-xs font-medium">
                <span>Products &amp; Team</span>
                <span className="kpi-icon flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-500 text-white shadow-sm shadow-fuchsia-500/30">
                  <Package className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="t-primary mt-2 text-2xl font-bold">
                {products.length}{' '}
                <span className="t-muted text-sm font-normal">/ {teamMembers.length} staff</span>
              </p>
            </div>
          </section>

          {error && (
            <div className="no-print rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-500">
              {error}
            </div>
          )}

          {loading ? (
            <div className="design-frame t-muted rounded-2xl p-8 text-center text-sm">
              Loading workspace...
            </div>
          ) : (
            <>
              {tab === 'customers' && (
                <div className="page-enter space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="t-primary text-lg font-bold">
                      Customers ({filteredCustomers.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative w-full sm:w-64">
                        <Search className="t-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                        <input
                          value={customerQuery}
                          onChange={(e) => setCustomerQuery(e.target.value)}
                          placeholder="Search"
                          className="design-input w-full rounded-xl py-2 pr-3 pl-9 text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddCustomer(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-500"
                      >
                        <Plus className="h-4 w-4" /> New customer
                      </button>
                    </div>
                  </div>

                  <div className="design-frame overflow-hidden rounded-2xl">
                    {filteredCustomers.length === 0 ? (
                      <p className="t-muted p-6 text-sm">
                        {customers.length === 0
                          ? 'No customers added yet. Click + New customer to add your first customer.'
                          : 'No matching customers found.'}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="t-muted text-xs uppercase">
                            <tr className="t-border border-b">
                              <th className="px-6 py-3">#</th>
                              <th className="px-6 py-3">Name</th>
                              <th className="px-6 py-3">GSTIN</th>
                              <th className="px-6 py-3">Address</th>
                              <th className="px-6 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredCustomers.map((c, idx) => (
                              <tr key={c.id} className="t-border border-b last:border-b-0">
                                <td className="t-muted px-6 py-3.5 text-xs font-semibold">
                                  {idx + 1}
                                </td>
                                <td className="px-6 py-3.5 font-semibold text-indigo-500">
                                  {c.name}
                                </td>
                                <td className="t-muted px-6 py-3.5 font-mono text-xs">
                                  {c.gst_number || '—'}
                                </td>
                                <td className="t-muted px-6 py-3.5">{c.address || '—'}</td>
                                <td className="px-6 py-3.5 text-right">
                                  <button
                                    onClick={() =>
                                      void deleteCustomer(c.id).then(() =>
                                        setCustomers((prev) => prev.filter((x) => x.id !== c.id))
                                      )
                                    }
                                    className="text-xs font-semibold text-red-500 hover:underline"
                                  >
                                    Delete
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {showAddCustomer && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                      <form
                        onSubmit={handleAddCustomer}
                        className="design-frame w-full max-w-md rounded-2xl p-6 shadow-2xl"
                      >
                        <div className="mb-4 flex items-center justify-between">
                          <h3 className="t-primary text-base font-bold">New Customer</h3>
                          <button
                            type="button"
                            onClick={() => setShowAddCustomer(false)}
                            className="t-muted rounded-lg p-1 hover:bg-white/10"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="space-y-4">
                          <div>
                            <label className="t-muted mb-1.5 block text-xs font-medium">
                              Customer Name *
                            </label>
                            <input
                              required
                              autoFocus
                              value={cName}
                              onChange={(e) => setCName(e.target.value)}
                              placeholder="e.g. Patel Enterprises"
                              className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                            />
                          </div>
                          <div>
                            <label className="t-muted mb-1.5 block text-xs font-medium">
                              GST Number
                            </label>
                            <input
                              value={cGst}
                              onChange={(e) => setCGst(e.target.value)}
                              placeholder="e.g. 24AABCP1234F1Z5"
                              className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm uppercase"
                            />
                          </div>
                          <div>
                            <label className="t-muted mb-1.5 block text-xs font-medium">
                              Address
                            </label>
                            <textarea
                              rows={3}
                              value={cAddress}
                              onChange={(e) => setCAddress(e.target.value)}
                              placeholder="Shop / Office address"
                              className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                            />
                          </div>
                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setShowAddCustomer(false)}
                              className="design-subtle t-primary rounded-xl px-4 py-2 text-sm font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                            >
                              <Plus className="h-4 w-4" /> Save Customer
                            </button>
                          </div>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              )}

              {tab === 'products' && (
                <div className="page-enter space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="t-primary text-lg font-bold">
                      Products ({filteredProducts.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative w-full sm:w-64">
                        <Search className="t-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                        <input
                          value={productQuery}
                          onChange={(e) => setProductQuery(e.target.value)}
                          placeholder="Search"
                          className="design-input w-full rounded-xl py-2 pr-3 pl-9 text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddProduct(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-500"
                      >
                        <Plus className="h-4 w-4" /> New product
                      </button>
                    </div>
                  </div>

                  <div className="design-frame overflow-hidden rounded-2xl">
                    {filteredProducts.length === 0 ? (
                      <p className="t-muted p-6 text-sm">
                        {products.length === 0
                          ? 'No products added yet. Click + New product to add one.'
                          : 'No matching products found.'}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="t-muted text-xs uppercase">
                            <tr className="t-border border-b">
                              <th className="px-6 py-3">#</th>
                              <th className="px-6 py-3">Product</th>
                              <th className="px-6 py-3">Unit</th>
                              <th className="px-6 py-3 text-right">Rate</th>
                              <th className="px-6 py-3 text-right">GST</th>
                              <th className="px-6 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredProducts.map((p, idx) => (
                              <tr key={p.id} className="t-border border-b last:border-b-0">
                                <td className="t-muted px-6 py-3.5 text-xs font-semibold">
                                  {idx + 1}
                                </td>
                                <td className="px-6 py-3.5 font-semibold text-indigo-500">
                                  {p.name}
                                </td>
                                <td className="px-6 py-3.5">
                                  <span className="design-subtle t-muted rounded-md px-2 py-0.5 text-xs font-medium">
                                    {p.unit}
                                  </span>
                                </td>
                                <td className="t-primary px-6 py-3.5 text-right font-medium">
                                  ₹{p.price.toFixed(2)}
                                </td>
                                <td className="t-muted px-6 py-3.5 text-right">{p.gst_percent}%</td>
                                <td className="px-6 py-3.5 text-right">
                                  <button
                                    onClick={() =>
                                      void deleteProduct(p.id).then(() =>
                                        setProducts((prev) => prev.filter((x) => x.id !== p.id))
                                      )
                                    }
                                    className="text-xs font-semibold text-red-500 hover:underline"
                                  >
                                    Delete
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {showAddProduct && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                      <form
                        onSubmit={handleAddProduct}
                        className="design-frame w-full max-w-md rounded-2xl p-6 shadow-2xl"
                      >
                        <div className="mb-4 flex items-center justify-between">
                          <h3 className="t-primary text-base font-bold">New Product</h3>
                          <button
                            type="button"
                            onClick={() => setShowAddProduct(false)}
                            className="t-muted rounded-lg p-1 hover:bg-white/10"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="space-y-4">
                          <div>
                            <label className="t-muted mb-1.5 block text-xs font-medium">
                              Product Name *
                            </label>
                            <input
                              required
                              autoFocus
                              value={pName}
                              onChange={(e) => setPName(e.target.value)}
                              placeholder="e.g. Industrial Lubricant Oil"
                              className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="t-muted mb-1.5 block text-xs font-medium">
                                Unit *
                              </label>
                              <select
                                value={pUnit}
                                onChange={(e) => setPUnit(e.target.value)}
                                className="design-input w-full rounded-xl px-3 py-2.5 text-sm"
                              >
                                {UNITS.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="t-muted mb-1.5 block text-xs font-medium">
                                GST %
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={pGst}
                                onChange={(e) => setPGst(e.target.value)}
                                className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="t-muted mb-1.5 block text-xs font-medium">
                              Rate per Unit (₹) *
                            </label>
                            <input
                              required
                              type="number"
                              min="0"
                              step="0.01"
                              value={pPrice}
                              onChange={(e) => setPPrice(e.target.value)}
                              placeholder="e.g. 320"
                              className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                            />
                          </div>
                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setShowAddProduct(false)}
                              className="design-subtle t-primary rounded-xl px-4 py-2 text-sm font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                            >
                              <Plus className="h-4 w-4" /> Save Product
                            </button>
                          </div>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              )}

              {tab === 'team' && (
                <div className="page-enter space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="t-primary text-lg font-bold">
                      Team Members ({filteredTeam.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative w-full sm:w-64">
                        <Search className="t-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                        <input
                          value={teamQuery}
                          onChange={(e) => setTeamQuery(e.target.value)}
                          placeholder="Search"
                          className="design-input w-full rounded-xl py-2 pr-3 pl-9 text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddTeam(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-500"
                      >
                        <Plus className="h-4 w-4" /> New member
                      </button>
                    </div>
                  </div>

                  <div className="design-frame overflow-hidden rounded-2xl">
                    {filteredTeam.length === 0 ? (
                      <p className="t-muted p-6 text-sm">
                        {teamMembers.length === 0
                          ? 'No team members added yet. Click + New member to add staff.'
                          : 'No matching team members found.'}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="t-muted text-xs uppercase">
                            <tr className="t-border border-b">
                              <th className="px-6 py-3">#</th>
                              <th className="px-6 py-3">Name</th>
                              <th className="px-6 py-3">Role</th>
                              <th className="px-6 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredTeam.map((t, idx) => (
                              <tr key={t.id} className="t-border border-b last:border-b-0">
                                <td className="t-muted px-6 py-3.5 text-xs font-semibold">
                                  {idx + 1}
                                </td>
                                <td className="px-6 py-3.5 font-semibold text-indigo-500">
                                  {t.name}
                                </td>
                                <td className="t-muted px-6 py-3.5">{t.role}</td>
                                <td className="px-6 py-3.5 text-right">
                                  <button
                                    onClick={() =>
                                      void deleteTeamMember(t.id).then(() =>
                                        setTeamMembers((prev) => prev.filter((x) => x.id !== t.id))
                                      )
                                    }
                                    className="text-xs font-semibold text-red-500 hover:underline"
                                  >
                                    Delete
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {showAddTeam && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                      <form
                        onSubmit={handleAddTeamMember}
                        className="design-frame w-full max-w-md rounded-2xl p-6 shadow-2xl"
                      >
                        <div className="mb-4 flex items-center justify-between">
                          <h3 className="t-primary text-base font-bold">New Team Member</h3>
                          <button
                            type="button"
                            onClick={() => setShowAddTeam(false)}
                            className="t-muted rounded-lg p-1 hover:bg-white/10"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="t-muted mb-4 text-xs">
                          Only team members added here appear in the invoice selector (no free typing).
                        </p>
                        <div className="space-y-4">
                          <div>
                            <label className="t-muted mb-1.5 block text-xs font-medium">
                              Member Name *
                            </label>
                            <input
                              required
                              autoFocus
                              value={tName}
                              onChange={(e) => setTName(e.target.value)}
                              placeholder="e.g. Rahul Shah"
                              className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                            />
                          </div>
                          <div>
                            <label className="t-muted mb-1.5 block text-xs font-medium">Role</label>
                            <input
                              value={tRole}
                              onChange={(e) => setTRole(e.target.value)}
                              placeholder="e.g. Senior Sales"
                              className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                            />
                          </div>
                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setShowAddTeam(false)}
                              className="design-subtle t-primary rounded-xl px-4 py-2 text-sm font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                            >
                              <Plus className="h-4 w-4" /> Add Team Member
                            </button>
                          </div>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              )}

              {tab === 'invoice' && (
                <div className="page-enter grid gap-6 xl:grid-cols-12">
                  {/* Build New Bill (Full Width) */}
                  <form
                    onSubmit={handleGenerateBill}
                    className="no-print design-frame space-y-5 rounded-2xl p-6 xl:col-span-12"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="t-primary text-base font-semibold">Build New Bill</h3>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="t-muted mb-1.5 block text-xs font-semibold">
                          Select Customer *
                        </label>
                        <select
                          required
                          value={selectedCustomerId}
                          onChange={(e) => setSelectedCustomerId(e.target.value)}
                          className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                        >
                          <option value="">-- Choose customer --</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} {c.gst_number ? `(${c.gst_number})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="t-muted mb-1.5 block text-xs font-semibold">
                          Select Team Member *
                        </label>
                        <select
                          required
                          value={selectedTeamId}
                          onChange={(e) => setSelectedTeamId(e.target.value)}
                          className="design-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                        >
                          <option value="">-- Choose member --</option>
                          {teamMembers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.role})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="t-muted text-xs font-semibold">
                          Products, Unit &amp; Volume *
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => [...prev, { productId: '', quantity: '1' }])
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-500 hover:bg-indigo-500/25"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Product Row
                        </button>
                      </div>

                      {lines.map((line, idx) => {
                        const prod = productMap.get(line.productId);
                        const qty = Number(line.quantity) || 0;
                        const rowTotal = prod
                          ? prod.price * qty * (1 + prod.gst_percent / 100)
                          : 0;
                        return (
                          <div
                            key={idx}
                            className="design-subtle grid grid-cols-12 items-center gap-2 rounded-xl p-2"
                          >
                            <select
                              value={line.productId}
                              onChange={(e) => {
                                setLines((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, productId: e.target.value } : r
                                  )
                                );
                              }}
                              className="design-input col-span-5 rounded-lg px-2.5 py-2 text-sm"
                            >
                              <option value="">-- Select product --</option>
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} (₹{p.price}/{p.unit})
                                </option>
                              ))}
                            </select>

                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={line.quantity}
                              onChange={(e) => {
                                setLines((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, quantity: e.target.value } : r
                                  )
                                );
                              }}
                              placeholder="Qty"
                              className="design-input col-span-2 rounded-lg px-2.5 py-2 text-sm"
                            />

                            <span className="t-muted col-span-2 truncate text-xs font-medium">
                              {prod ? prod.unit : 'unit'}
                            </span>

                            <span className="t-primary col-span-2 text-right text-xs font-semibold">
                              ₹{rowTotal.toFixed(0)}
                            </span>

                            <button
                              type="button"
                              disabled={lines.length === 1}
                              onClick={() =>
                                setLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="t-muted col-span-1 flex justify-end hover:text-red-500 disabled:opacity-30"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="design-subtle rounded-xl p-4 text-sm">
                      <div className="t-muted flex justify-between">
                        <span>Subtotal</span>
                        <span>₹{draftSummary.subtotal.toFixed(2)}</span>
                      </div>
                      <div className="t-muted mt-1 flex justify-between">
                        <span>GST Total</span>
                        <span>₹{draftSummary.gstTotal.toFixed(2)}</span>
                      </div>
                      <div className="t-border t-primary mt-2 flex justify-between border-t pt-2 text-base font-bold">
                        <span>Grand Total</span>
                        <span>₹{draftSummary.grandTotal.toFixed(2)}</span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500"
                    >
                      <FileText className="h-4 w-4" /> Generate &amp; Save Bill
                    </button>
                  </form>
                </div>
              )}

              {tab === 'bills' && (
                <div className="page-enter space-y-6">
                  {selectedBillId ? (
                    (() => {
                      const bill = invoices.find((i) => i.id === selectedBillId) ?? null;
                      return (
                        <div className="space-y-4">
                          <button
                            type="button"
                            onClick={() => setSelectedBillId(null)}
                            className="no-print design-subtle t-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition hover:border-indigo-500/50"
                          >
                            ← Back to All Bills ({invoices.length})
                          </button>
                          {renderInvoiceSheet(
                            bill,
                            'w-full',
                            'Invoice not found.'
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="design-frame overflow-hidden rounded-2xl">
                      <div className="t-border flex items-center justify-between border-b px-6 py-4">
                        <h3 className="t-primary text-base font-semibold">
                          All Tax Invoices ({invoices.length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => selectTab('invoice')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                        >
                          <Plus className="h-3.5 w-3.5" /> New Bill
                        </button>
                      </div>
                      {invoices.length === 0 ? (
                        <p className="t-muted p-6 text-sm">
                          No bills generated yet. Click New Bill to create your first invoice.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead className="t-muted text-xs uppercase">
                              <tr className="t-border border-b">
                                <th className="px-6 py-3">#</th>
                                <th className="px-6 py-3">Invoice</th>
                                <th className="px-6 py-3">Customer</th>
                                <th className="px-6 py-3">Team Member</th>
                                <th className="px-6 py-3">Date</th>
                                <th className="px-6 py-3 text-right">Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {invoices.map((inv, idx) => (
                                <tr
                                  key={inv.id}
                                  onClick={() => setSelectedBillId(inv.id)}
                                  className="t-border cursor-pointer border-b transition last:border-b-0 hover:bg-indigo-500/10"
                                >
                                  <td className="t-muted px-6 py-3.5 text-xs font-semibold">
                                    {idx + 1}
                                  </td>
                                  <td className="px-6 py-3.5 font-semibold text-indigo-500">
                                    {inv.invoice_number}
                                  </td>
                                  <td className="t-primary px-6 py-3.5 font-medium">
                                    {customerMap.get(inv.customer_id)?.name ?? 'Customer'}
                                  </td>
                                  <td className="t-muted px-6 py-3.5">
                                    {teamMap.get(inv.team_member_id)?.name ?? '—'}
                                  </td>
                                  <td className="t-muted px-6 py-3.5 text-xs">
                                    {new Date(inv.created_at).toLocaleDateString()}
                                  </td>
                                  <td className="t-primary px-6 py-3.5 text-right font-bold">
                                    ₹{inv.grand_total.toFixed(2)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>
      {/* First-Time Interactive Guide Card */}
      {tourStep !== null && (
        <div className="no-print fixed right-4 bottom-4 z-50 w-80 max-w-[calc(100vw-2rem)] sm:right-6 sm:bottom-6">
          <div className="design-frame rounded-2xl p-5 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                Guide {tourStep + 1} / {TOUR_STEPS.length}
              </span>
              <button
                type="button"
                onClick={finishTour}
                className="t-muted text-xs font-medium hover:underline"
              >
                Skip
              </button>
            </div>
            <h4 className="t-primary text-sm font-bold">{TOUR_STEPS[tourStep].title}</h4>
            <p className="t-muted mt-1 text-xs leading-relaxed">
              {TOUR_STEPS[tourStep].body}
            </p>
            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={tourStep === 0}
                onClick={() => goTourStep(tourStep - 1)}
                className="design-subtle t-primary rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => goTourStep(tourStep + 1)}
                className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                {tourStep === TOUR_STEPS.length - 1 ? 'Done ✓' : 'Next Step →'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
