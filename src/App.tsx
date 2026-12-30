import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  ArrowRight,
  Bell,
  LogOut,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wrench,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ProductEditorModal } from './components/ProductEditorModal';
import { ProductVisual } from './components/ProductVisual';
import { auth } from './lib/firebase';
import { formatLKR, normalizePhoneForWhatsApp } from './lib/format';
import {
  fetchProductPrivateMap,
  fetchStoreSettings,
  subscribeAdminNotifications,
  subscribeOrders,
  subscribeProducts,
} from './services/storeService';
import {
  ADMIN_EMAIL,
  BANNER_PATH,
  DEFAULT_SETTINGS,
  LOGO_PATH,
  type AdminNotification,
  type CartItem,
  type Order,
  type OrderReceipt,
  type Product,
  type ProductPrivate,
  type StoreSettings,
} from './types';

const CART_STORAGE_KEY = 'hurrybuy_lk_cart_v1';

function loadStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [view, setView] = useState<'store' | 'admin'>('store');
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);

  // Admin-only state (only populated when verified dinudadistribution@gmail.com is signed in)
  const [privateMap, setPrivateMap] = useState<Record<string, ProductPrivate>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  // Storefront UI state
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>(loadStoredCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'admin' | 'customer'>('admin');

  // Product editor modal (admin only)
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Subtle toast notification
  const [toast, setToast] = useState<{ message: string; actionLabel?: string; onAction?: () => void } | null>(null);

  const isAdmin = useMemo(() => {
    return Boolean(
      user &&
        user.email &&
        user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
        user.emailVerified,
    );
  }, [user]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const showToast = (
    message: string,
    actionLabel?: string,
    onAction?: () => void,
  ) => {
    setToast({ message, actionLabel, onAction });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist cart locally
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  // Sync Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load public store settings once
  useEffect(() => {
    void fetchStoreSettings().then(setSettings);
  }, []);

  // Subscribe to public product catalog (live inventory updates!)
  useEffect(() => {
    const unsub = subscribeProducts(
      (list) => {
        setProducts(list);
        setLoadingProducts(false);
      },
      () => {
        setLoadingProducts(false);
      },
    );
    return unsub;
  }, []);

  // Keep cart maxStock synced with live inventory
  useEffect(() => {
    if (products.length === 0) return;
    setCart((prev) =>
      prev
        .map((item) => {
          const match = products.find((p) => p.id === item.productId);
          if (!match) return item;
          return {
            ...item,
            price: match.price,
            maxStock: match.stock,
            quantity: match.stock > 0 ? Math.min(item.quantity, match.stock) : item.quantity,
          };
        })
        .filter((item) => {
          const match = products.find((p) => p.id === item.productId);
          return !match || match.stock > 0;
        }),
    );
  }, [products]);

  // Subscribe to admin-only private supplier links, orders, and notifications
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setPrivateMap({});
      setOrders([]);
      setNotifications([]);
      seenNotifIdsRef.current = null;
      if (view === 'admin') {
        setView('store');
      }
      return;
    }

    let active = true;
    void fetchProductPrivateMap()
      .then((map) => {
        if (active) setPrivateMap(map);
      })
      .catch(() => {
        // Handled cleanly in service logger
      });

    const unsubOrders = subscribeOrders((list) => {
      setOrders(list);
    });

    const unsubNotifs = subscribeAdminNotifications((list) => {
      // Trigger live toast alert only for genuinely new arriving notifications
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(list.map((n) => n.id));
      } else {
        const fresh = list.find((n) => !seenNotifIdsRef.current!.has(n.id));
        if (fresh) {
          seenNotifIdsRef.current.add(fresh.id);
          showToast(
            `New Order ${fresh.orderNumber} from ${fresh.customerName} (${formatLKR(fresh.total)})`,
            'View Alert',
            () => setView('admin'),
          );
        }
        for (const n of list) seenNotifIdsRef.current.add(n.id);
      }
      setNotifications(list);
    });

    return () => {
      active = false;
      unsubOrders();
      unsubNotifs();
    };
  }, [authReady, isAdmin]);

  const refreshPrivateMap = async () => {
    if (!isAdmin) return;
    try {
      const map = await fetchProductPrivateMap();
      setPrivateMap(map);
    } catch {
      // Logged in service
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return ['All', ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, searchQuery]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const handleAddToCart = (product: Product, quantity = 1) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + quantity);
        return prev.map((i) =>
          i.productId === product.id
            ? { ...i, quantity: nextQty, maxStock: product.stock, price: product.price }
            : i,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          sku: product.sku,
          price: product.price,
          image: product.images[0] || '',
          accentTone: product.accentTone,
          category: product.category,
          quantity: Math.min(product.stock, quantity),
          maxStock: product.stock,
        },
      ];
    });
    showToast(`Added "${product.name}" to cart`, 'View Cart', () => setCartOpen(true));
  };

  const handleUpdateCartQty = (productId: string, quantity: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, quantity: Math.max(1, Math.min(item.maxStock, quantity)) }
          : item,
      ),
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleOrderSuccess = (receipt: OrderReceipt) => {
    setCart([]);
    showToast(`Order ${receipt.orderNumber} confirmed!`);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setView('store');
    showToast('Signed out');
  };

  const waPhone = normalizePhoneForWhatsApp(settings.transferPhone);

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col">
        {view === 'admin' && isAdmin ? (
          <AdminDashboard
            products={products}
            privateMap={privateMap}
            orders={orders}
            notifications={notifications}
            settings={settings}
            adminEmail={user?.email || ADMIN_EMAIL}
            onBackToStore={() => setView('store')}
            onAddProduct={() => {
              setEditingProduct(null);
              setEditorOpen(true);
            }}
            onEditProduct={(product) => {
              setEditingProduct(product);
              setEditorOpen(true);
            }}
            onNotifyToast={(msg) => showToast(msg)}
            onSettingsUpdated={(next) => setSettings(next)}
          />
        ) : (
          <>
            {/* Top Navigation Bar — Clean 3-Zone Contract */}
            <header className="sticky top-0 z-40 bg-[#070B14]/92 backdrop-blur-md border-b border-[#1F2D4A]/80">
              <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
                {/* Zone 1: Brand Wordmark */}
                <a
                  href="#top"
                  onClick={(e) => {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
                >
                  <img
                    src={LOGO_PATH}
                    alt="HurryBuy LK"
                    className="w-8 h-8 rounded-md bg-white p-0.5 object-contain shrink-0"
                  />
                  <span className="font-display text-lg font-bold tracking-tight text-white">
                    HurryBuy <span className="text-amber-400">LK</span>
                  </span>
                </a>

                {/* Zone 2: Concise Single-Line Nav Links */}
                <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
                  <a
                    href="#catalog"
                    className="hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Catalog
                  </a>
                  <a
                    href="#about"
                    className="hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    About
                  </a>
                  <a
                    href="#contact"
                    className="hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Contact
                  </a>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setView('admin')}
                      className="text-amber-400 hover:text-amber-300 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Dashboard
                      {unreadCount > 0 && (
                        <span className="font-mono text-xs tabular-nums">
                          ({unreadCount})
                        </span>
                      )}
                    </button>
                  )}
                </nav>

                {/* Zone 3: Primary Actions */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="h-9 px-3.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span className="tabular-nums">Bag ({cartCount})</span>
                  </button>

                  {user ? (
                    <button
                      type="button"
                      onClick={handleSignOut}
                      aria-label="Sign out"
                      className="h-9 px-3 rounded-lg border border-[#1F2D4A] text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Sign Out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="h-9 px-3 rounded-lg border border-[#1F2D4A] text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Login
                    </button>
                  )}
                </div>
              </div>
            </header>

            <main id="top" className="flex-1">
              {/* Admin Quick Access Strip (Only visible to verified admin) */}
              {isAdmin && (
                <div className="bg-[#0D1628] border-b border-amber-500/25">
                  <div className="max-w-7xl mx-auto px-5 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-amber-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>
                        Signed in as owner (<span className="font-mono">{ADMIN_EMAIL}</span>)
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(null);
                          setEditorOpen(true);
                        }}
                        className="inline-flex items-center gap-1 text-slate-200 hover:text-amber-300 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Product
                      </button>
                      <button
                        type="button"
                        onClick={() => setView('admin')}
                        className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-medium cursor-pointer whitespace-nowrap"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        Open Admin Dashboard
                        {unreadCount > 0 ? ` (${unreadCount} new)` : ''}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Hero Section — Balanced 2-Column Split featuring Uploaded HurryBuy LK Banner */}
              <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-14 lg:pt-14 lg:pb-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                  <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
                    <p className="text-xs font-medium tracking-wider uppercase text-amber-400">
                      HurryBuy LK · Sri Lanka
                    </p>
                    <h1
                      className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-white leading-[1.08]"
                      style={{ textWrap: 'balance' }}
                    >
                      We sell, We build.
                    </h1>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
                      Precision tech gear, desk essentials, and builder hardware delivered
                      island-wide. Order with Cash on Delivery or contact us for fast Bank
                      Transfer confirmation.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href="#catalog"
                        className="px-6 py-3 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        Shop Catalog
                        <ArrowRight className="w-4 h-4" />
                      </a>
                      <a
                        href={`tel:${settings.transferPhone}`}
                        className="px-5 py-3 rounded-lg border border-[#1F2D4A] text-sm font-medium text-slate-200 hover:border-sky-400 hover:text-white transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <Phone className="w-4 h-4 text-sky-400" />
                        <span className="font-mono">{settings.transferPhone}</span>
                      </a>
                    </div>
                  </div>

                  {/* Right: User's Uploaded Banner */}
                  <div className="lg:col-span-7 flex">
                    <div className="w-full rounded-2xl overflow-hidden border border-[#1F2D4A] bg-white shadow-2xl min-h-[240px] lg:h-full">
                      <img
                        src={BANNER_PATH}
                        alt="HurryBuy LK — We sell, We build banner"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Featured Product Catalog */}
              <section
                id="catalog"
                className="max-w-7xl mx-auto px-5 sm:px-8 py-12 border-t border-[#1F2D4A]/70 space-y-8"
              >
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                      Store Catalog
                    </h2>
                    <p className="text-sm text-slate-400 mt-1">
                      Live inventory updated automatically as orders are placed.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="relative min-w-[220px]">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search products..."
                        className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-[#0D1424] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(null);
                          setEditorOpen(true);
                        }}
                        className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        Add Product
                      </button>
                    )}
                  </div>
                </div>

                {/* Interactive Category Filter Segmented Control */}
                {categories.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          categoryFilter === cat
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'bg-[#0D1424] border border-[#1F2D4A] text-slate-300 hover:text-white hover:border-slate-500'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                {/* Product Grid */}
                {loadingProducts ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="rounded-xl bg-[#0D1424] border border-[#1F2D4A] overflow-hidden animate-pulse"
                      >
                        <div className="aspect-[4/3] bg-[#131D33]" />
                        <div className="p-5 space-y-3">
                          <div className="h-3 w-24 bg-[#131D33] rounded" />
                          <div className="h-5 w-3/4 bg-[#131D33] rounded" />
                          <div className="h-4 w-28 bg-[#131D33] rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <div className="py-16 px-6 text-center rounded-2xl bg-[#0D1424] border border-[#1F2D4A] space-y-3">
                    <h3 className="text-lg font-medium text-white">
                      {products.length === 0
                        ? 'Catalog launching soon'
                        : 'No matching products'}
                    </h3>
                    <p className="text-sm text-slate-400 max-w-md mx-auto">
                      {products.length === 0
                        ? isAdmin
                          ? 'Open your Admin Dashboard to add products or load the starter catalog.'
                          : 'New drops are being prepared. Check back shortly or contact us on 0772624124.'
                        : 'Try clearing your search or selecting a different category.'}
                    </p>
                    {products.length === 0 && isAdmin && (
                      <button
                        type="button"
                        onClick={() => setView('admin')}
                        className="mt-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 cursor-pointer"
                      >
                        Go to Admin Dashboard
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredProducts.map((product) => {
                      const outOfStock = product.stock <= 0;
                      const lowStock = product.stock > 0 && product.stock <= 5;
                      return (
                        <article
                          key={product.id}
                          className="group rounded-xl bg-[#0D1424] border border-[#1F2D4A] hover:border-slate-600 transition-all duration-200 hover:-translate-y-0.5 overflow-hidden flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedProduct(product)}
                            className="relative aspect-[4/3] w-full text-left overflow-hidden cursor-pointer block"
                          >
                            <ProductVisual
                              src={product.images[0]}
                              alt={product.name}
                              category={product.category}
                              sku={product.sku}
                              accentTone={product.accentTone}
                              className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                            />
                          </button>

                          <div className="p-5 flex-1 flex flex-col gap-3">
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                              <span className="truncate">
                                {product.category}
                                {product.images.length > 1
                                  ? ` · ${product.images.length} photos`
                                  : ''}
                              </span>
                              <span
                                className={`shrink-0 ${
                                  outOfStock
                                    ? 'text-rose-400'
                                    : lowStock
                                      ? 'text-amber-300'
                                      : 'text-emerald-400'
                                }`}
                              >
                                {outOfStock
                                  ? 'Out of stock'
                                  : `${product.stock} left`}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectedProduct(product)}
                              className="text-left cursor-pointer"
                            >
                              <h3 className="text-base font-semibold text-white group-hover:text-amber-300 transition-colors leading-snug line-clamp-1">
                                {product.name}
                              </h3>
                            </button>

                            <div className="flex items-baseline gap-2.5 tabular-nums">
                              <span className="text-base font-mono font-semibold text-amber-400">
                                {formatLKR(product.price)}
                              </span>
                              {product.compareAtPrice &&
                                product.compareAtPrice > product.price && (
                                  <span className="text-xs font-mono text-slate-500 line-through">
                                    {formatLKR(product.compareAtPrice)}
                                  </span>
                                )}
                            </div>

                            <div className="mt-auto pt-3 flex items-center gap-2 border-t border-[#1F2D4A]/70">
                              <button
                                type="button"
                                disabled={outOfStock}
                                onClick={() => handleAddToCart(product, 1)}
                                className="flex-1 h-9 rounded-lg bg-[#131D33] border border-[#1F2D4A] text-xs font-medium text-white hover:bg-amber-500 hover:text-slate-950 hover:border-amber-500 transition-colors disabled:opacity-40 disabled:hover:bg-[#131D33] disabled:hover:text-white disabled:hover:border-[#1F2D4A] cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                {outOfStock ? 'Out of Stock' : 'Add to Cart'}
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProduct(product);
                                    setEditorOpen(true);
                                  }}
                                  aria-label={`Edit ${product.name}`}
                                  className="w-9 h-9 rounded-lg border border-[#1F2D4A] text-slate-300 hover:text-amber-400 hover:border-amber-400 flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* About / Brand Pillars ("We sell, We build") */}
              <section
                id="about"
                className="max-w-7xl mx-auto px-5 sm:px-8 py-14 border-t border-[#1F2D4A]/70"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="space-y-2.5">
                    <Wrench className="w-5 h-5 text-amber-400" />
                    <h3 className="text-base font-semibold text-white">We sell, We build</h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Every product we stock is chosen for real desk builds, upgrades, and
                      everyday reliability across Sri Lanka.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <Truck className="w-5 h-5 text-amber-400" />
                    <h3 className="text-base font-semibold text-white">
                      Island-Wide Cash on Delivery
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Pay when your package arrives. Standard delivery{' '}
                      <span className="font-mono text-slate-200">
                        {formatLKR(settings.deliveryFee)}
                      </span>
                      , or free on orders over{' '}
                      <span className="font-mono text-slate-200">
                        {formatLKR(settings.freeDeliveryThreshold)}
                      </span>
                      .
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <Phone className="w-5 h-5 text-sky-400" />
                    <h3 className="text-base font-semibold text-white">
                      Direct Bank Transfer Support
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Prefer transferring? Contact her directly on{' '}
                      <a
                        href={`tel:${settings.transferPhone}`}
                        className="font-mono text-sky-400 hover:text-sky-300"
                      >
                        {settings.transferPhone}
                      </a>{' '}
                      for account details and quick order confirmation.
                    </p>
                  </div>
                </div>
              </section>
            </main>

            {/* Footer */}
            <footer
              id="contact"
              className="border-t border-[#1F2D4A]/80 bg-[#090F1C]"
            >
              <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-3">
                  <img
                    src={LOGO_PATH}
                    alt="HurryBuy LK logo"
                    className="w-9 h-9 rounded-md bg-white p-0.5 object-contain shrink-0"
                  />
                  <div>
                    <p className="font-display font-semibold text-white">
                      HurryBuy <span className="text-amber-400">LK</span>
                    </p>
                    <p className="text-xs text-slate-400">We sell, We build</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <a
                    href={`tel:${settings.transferPhone}`}
                    className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white font-mono"
                  >
                    <Phone className="w-3.5 h-3.5 text-sky-400" />
                    {settings.transferPhone}
                  </a>
                  <a
                    href={`https://wa.me/${waPhone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp Support
                  </a>
                  <span className="text-slate-500">
                    © {new Date().getFullYear()} HurryBuy LK
                  </span>
                </div>
              </div>
            </footer>
          </>
        )}

        {/* Modals & Drawers */}
        <ProductDetailModal
          product={selectedProduct}
          transferPhone={settings.transferPhone}
          isAdmin={isAdmin}
          privateDetails={selectedProduct ? privateMap[selectedProduct.id] : undefined}
          onClose={() => setSelectedProduct(null)}
          onAddToCart={handleAddToCart}
          onEditAsAdmin={(prod) => {
            setEditingProduct(prod);
            setEditorOpen(true);
          }}
        />

        <CartDrawer
          open={cartOpen}
          items={cart}
          settings={settings}
          user={user}
          onRequestSignIn={() => {
            setAuthModalMode('customer');
            setAuthModalOpen(true);
          }}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateCartQty}
          onRemoveItem={handleRemoveCartItem}
          onOrderSuccess={handleOrderSuccess}
        />

        <AuthModal
          open={authModalOpen}
          defaultMode={authModalMode}
          onClose={() => {
            setAuthModalOpen(false);
            setAuthModalMode('admin');
          }}
          onAuthenticated={(adminGranted) => {
            if (adminGranted && !cartOpen) {
              setView('admin');
              showToast('Welcome back to HurryBuy LK Admin Dashboard');
            } else {
              showToast('Signed in — ready to place your order');
            }
          }}
        />

        {isAdmin && (
          <ProductEditorModal
            open={editorOpen}
            product={editingProduct}
            privateDetails={editingProduct ? privateMap[editingProduct.id] : undefined}
            onClose={() => {
              setEditorOpen(false);
              setEditingProduct(null);
            }}
            onSaved={(msg) => {
              showToast(msg);
              void refreshPrivateMap();
            }}
          />
        )}

        {/* Toast Alert */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-[60] max-w-sm rounded-xl bg-[#131D33] border border-amber-500/40 shadow-2xl px-4 py-3 flex items-center gap-3 text-xs text-white">
            <span className="flex-1 leading-snug">{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  setToast(null);
                }}
                className="text-amber-400 hover:text-amber-300 font-semibold whitespace-nowrap cursor-pointer"
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
