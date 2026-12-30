import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  Copy,
  Database,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { parseReadableError } from '../lib/firebase';
import {
  buildNotificationSummaryText,
  formatDateTime,
  formatLKR,
  isSafeUrl,
  normalizePhoneForWhatsApp,
} from '../lib/format';
import {
  deleteNotification,
  deleteProductWithPrivate,
  markAllNotificationsRead,
  markNotificationRead,
  saveStoreSettings,
  seedStarterCatalog,
  updateOrderAdmin,
  updateProductQuickFields,
} from '../services/storeService';
import type {
  AdminNotification,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductPrivate,
  StoreSettings,
} from '../types';
import { ProductVisual } from './ProductVisual';

type AdminTab = 'overview' | 'products' | 'notifications' | 'orders' | 'settings';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Packing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Pending (COD)',
  'Awaiting Transfer',
  'Paid',
  'Refunded',
];

interface AdminDashboardProps {
  products: Product[];
  privateMap: Record<string, ProductPrivate>;
  orders: Order[];
  notifications: AdminNotification[];
  settings: StoreSettings;
  adminEmail: string;
  onBackToStore: () => void;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onNotifyToast: (msg: string) => void;
  onSettingsUpdated: (next: StoreSettings) => void;
}

export function AdminDashboard({
  products,
  privateMap,
  orders,
  notifications,
  settings,
  adminEmail,
  onBackToStore,
  onAddProduct,
  onEditProduct,
  onNotifyToast,
  onSettingsUpdated,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('notifications');
  const [searchQuery, setSearchQuery] = useState('');
  const [orderFilter, setOrderFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [editingPriceRow, setEditingPriceRow] = useState<string | null>(null);
  const [draftPrice, setDraftPrice] = useState('');
  const [draftStock, setDraftStock] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Settings form
  const [deliveryFee, setDeliveryFee] = useState(String(settings.deliveryFee));
  const [freeThreshold, setFreeThreshold] = useState(
    String(settings.freeDeliveryThreshold),
  );
  const [transferPhone, setTransferPhone] = useState(settings.transferPhone);
  const [bankInstructions, setBankInstructions] = useState(settings.bankInstructions);
  const [savingSettings, setSavingSettings] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.orderStatus !== 'Cancelled')
        .reduce((sum, o) => sum + o.total, 0),
    [orders],
  );

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= 5).length,
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [products, searchQuery]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'ALL' && o.orderStatus !== orderFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.city.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, searchQuery]);

  const startInlineEdit = (p: Product) => {
    setEditingPriceRow(p.id);
    setDraftPrice(String(p.price));
    setDraftStock(String(p.stock));
  };

  const commitInlineEdit = async (productId: string) => {
    try {
      await updateProductQuickFields(productId, {
        price: Number(draftPrice) || 0,
        stock: Math.max(0, Math.floor(Number(draftStock) || 0)),
      });
      setEditingPriceRow(null);
      onNotifyToast('Price & inventory updated');
    } catch (err) {
      onNotifyToast(parseReadableError(err));
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    try {
      await deleteProductWithPrivate(product.id);
      setConfirmDeleteId(null);
      onNotifyToast(`Removed "${product.name}"`);
    } catch (err) {
      onNotifyToast(parseReadableError(err));
    }
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await seedStarterCatalog();
      onNotifyToast('Starter catalog loaded with private supplier links');
    } catch (err) {
      onNotifyToast(parseReadableError(err));
    } finally {
      setSeeding(false);
    }
  };

  const handleCopyNotification = async (notif: AdminNotification) => {
    const text = buildNotificationSummaryText(notif, privateMap);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(notif.id);
      setTimeout(() => setCopiedId(null), 1800);
      onNotifyToast('Order summary & supplier links copied');
    } catch {
      onNotifyToast('Could not copy to clipboard');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTransferPhone = transferPhone.replace(/\D/g, '').slice(0, 10);
    if (!/^\d{10}$/.test(cleanTransferPhone)) {
      onNotifyToast('Bank transfer contact number must be exactly 10 digits.');
      return;
    }
    setSavingSettings(true);
    try {
      const next: StoreSettings = {
        deliveryFee: Math.max(0, Number(deliveryFee) || 0),
        freeDeliveryThreshold: Math.max(0, Number(freeThreshold) || 0),
        transferPhone: cleanTransferPhone,
        bankInstructions: bankInstructions.trim(),
      };
      await saveStoreSettings(next);
      onSettingsUpdated(next);
      onNotifyToast('Store settings saved');
    } catch (err) {
      onNotifyToast(parseReadableError(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const findNotificationForOrder = (orderId: string) =>
    notifications.find((n) => n.orderId === orderId)?.id;

  const NAV_ITEMS: { id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'notifications', label: 'Order Alerts', icon: Bell, count: unreadCount },
    { id: 'products', label: 'Products', icon: Package, count: products.length },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, count: orders.length },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-[#090F1C] border-b lg:border-b-0 lg:border-r border-[#1F2D4A] flex flex-col">
        <div className="p-5 border-b border-[#1F2D4A] space-y-3">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Storefront
          </button>
          <div>
            <h1 className="text-lg font-semibold text-white">Owner Dashboard</h1>
            <p className="text-xs text-slate-400 truncate mt-0.5">{adminEmail}</p>
          </div>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2.5 rounded-lg text-sm font-medium inline-flex items-center justify-between gap-2.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#131D33] text-amber-400'
                    : 'text-slate-400 hover:text-white hover:bg-[#0F182B]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      item.id === 'notifications' && unreadCount > 0
                        ? 'text-amber-400 font-semibold'
                        : 'text-slate-500'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block mt-auto p-4 border-t border-[#1F2D4A]">
          <button
            type="button"
            onClick={onAddProduct}
            className="w-full h-10 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 space-y-6">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#1F2D4A]">
          <div>
            <h2 className="text-2xl font-semibold text-white">
              {activeTab === 'overview' && 'Store Overview'}
              {activeTab === 'notifications' && 'Order Notifications'}
              {activeTab === 'products' && 'Products & Inventory'}
              {activeTab === 'orders' && 'Customer Orders'}
              {activeTab === 'settings' && 'Store Settings'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {activeTab === 'notifications' &&
                'Each alert shows customer shipping info, payment status, cost breakdown, and your private supplier links.'}
              {activeTab === 'products' &&
                'Add, edit, or remove products. Inventory decrements automatically on purchase.'}
              {activeTab === 'orders' &&
                'Review COD and Bank Transfer orders and update fulfillment status.'}
              {activeTab === 'overview' &&
                'Live catalog and order summary for HurryBuy LK.'}
              {activeTab === 'settings' &&
                'Update island-wide delivery pricing and bank transfer contact details.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {activeTab === 'notifications' && unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead(notifications)}
                className="px-3.5 py-2 rounded-lg border border-[#1F2D4A] text-xs font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onAddProduct}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          </div>
        </div>

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-xl bg-[#0D1424] border border-[#1F2D4A]">
                <p className="text-xs text-slate-400">Active Revenue</p>
                <p className="text-xl sm:text-2xl font-mono font-semibold text-amber-400 tabular-nums mt-1.5">
                  {formatLKR(totalRevenue)}
                </p>
              </div>
              <div className="p-5 rounded-xl bg-[#0D1424] border border-[#1F2D4A]">
                <p className="text-xs text-slate-400">Total Orders</p>
                <p className="text-xl sm:text-2xl font-mono font-semibold text-white tabular-nums mt-1.5">
                  {orders.length}
                </p>
              </div>
              <div className="p-5 rounded-xl bg-[#0D1424] border border-[#1F2D4A]">
                <p className="text-xs text-slate-400">Unread Alerts</p>
                <p className="text-xl sm:text-2xl font-mono font-semibold text-sky-400 tabular-nums mt-1.5">
                  {unreadCount}
                </p>
              </div>
              <div className="p-5 rounded-xl bg-[#0D1424] border border-[#1F2D4A]">
                <p className="text-xs text-slate-400">Low Stock Items (≤ 5)</p>
                <p className="text-xl sm:text-2xl font-mono font-semibold text-white tabular-nums mt-1.5">
                  {lowStockCount}
                </p>
              </div>
            </div>

            {products.length === 0 && (
              <div className="p-6 rounded-xl bg-[#0D1424] border border-[#1F2D4A] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-medium text-white">
                    Your catalog is currently empty
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Add your own products now, or load 6 sample starter products with private
                    supplier link fields to test the store immediately.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedCatalog}
                    className="px-4 py-2 rounded-lg bg-[#131D33] border border-[#1F2D4A] text-xs font-medium text-white hover:border-amber-400 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    {seeding ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Database className="w-4 h-4 text-amber-400" />
                    )}
                    Load Starter Catalog
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-medium text-white">Latest Alerts</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('notifications')}
                  className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  View all alerts
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center rounded-xl bg-[#0D1424] border border-[#1F2D4A]">
                  No orders yet. Customer orders will trigger instant notifications here.
                </p>
              ) : (
                <div className="divide-y divide-[#1F2D4A] rounded-xl bg-[#0D1424] border border-[#1F2D4A]">
                  {notifications.slice(0, 5).map((n) => (
                    <div
                      key={n.id}
                      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="text-white font-medium">
                          <span className="font-mono text-amber-400">{n.orderNumber}</span> ·{' '}
                          {n.customerName}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {n.items.length} item(s) · {n.city} · {n.paymentStatus}
                        </p>
                      </div>
                      <span className="font-mono text-sm text-white tabular-nums">
                        {formatLKR(n.total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* NOTIFICATIONS TAB */}
        {activeTab === 'notifications' && (
          <div className="space-y-4">
            {notifications.length === 0 ? (
              <div className="py-16 px-6 text-center rounded-xl bg-[#0D1424] border border-[#1F2D4A] space-y-2">
                <Bell className="w-6 h-6 text-slate-500 mx-auto" />
                <h3 className="text-base font-medium text-white">No order notifications</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  When a customer places a COD or Bank Transfer order, you&apos;ll see it here
                  with shipping address, contact info, cost breakdown, payment status, and the
                  private supplier link for each item.
                </p>
              </div>
            ) : (
              notifications.map((notif) => {
                const waCust = normalizePhoneForWhatsApp(notif.customerPhone);
                return (
                  <article
                    key={notif.id}
                    className={`rounded-xl border p-5 space-y-4 transition-colors ${
                      notif.isRead
                        ? 'bg-[#0D1424] border-[#1F2D4A]'
                        : 'bg-[#10192D] border-amber-500/45'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-amber-400 font-semibold">
                            {notif.orderNumber}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span
                            className={
                              notif.isRead ? 'text-slate-500' : 'text-amber-300 font-medium'
                            }
                          >
                            {notif.isRead ? 'Reviewed' : 'New Order'}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-slate-400">
                            {formatDateTime(notif.createdAt)}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-white">
                          {notif.customerName} ordered {notif.items.length} item
                          {notif.items.length === 1 ? '' : 's'}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyNotification(notif)}
                          className="px-3 py-1.5 rounded-lg border border-[#1F2D4A] text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          {copiedId === notif.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Copy Summary
                        </button>
                        {!notif.isRead && (
                          <button
                            type="button"
                            onClick={() => void markNotificationRead(notif.id, true)}
                            className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs text-amber-300 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
                          >
                            Mark Read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void deleteNotification(notif.id)}
                          aria-label="Delete notification"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-[#1F2D4A]/80 text-xs">
                      {/* Customer Contact & Shipping */}
                      <div className="space-y-1.5">
                        <p className="font-medium text-slate-300">Shipping &amp; Contact</p>
                        <p className="text-slate-200">{notif.customerName}</p>
                        <p className="text-slate-400 leading-relaxed">
                          {notif.shippingAddress}, {notif.city}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <a
                            href={`tel:${notif.customerPhone}`}
                            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-mono"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            {notif.customerPhone}
                          </a>
                          <a
                            href={`https://wa.me/${waCust}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WhatsApp
                          </a>
                        </div>
                        {notif.customerEmail && (
                          <p className="text-slate-400">{notif.customerEmail}</p>
                        )}
                      </div>

                      {/* Ordered Items + Private Supplier Links */}
                      <div className="space-y-2 md:col-span-1">
                        <p className="font-medium text-amber-300">
                          Ordered Items &amp; Private Supplier Links
                        </p>
                        <ul className="space-y-2.5">
                          {notif.items.map((item) => {
                            const priv = privateMap[item.productId];
                            return (
                              <li key={item.productId} className="space-y-0.5">
                                <div className="flex justify-between gap-2 text-slate-200">
                                  <span>
                                    {item.name} × {item.quantity}
                                  </span>
                                  <span className="font-mono tabular-nums shrink-0">
                                    {formatLKR(item.lineTotal)}
                                  </span>
                                </div>
                                {priv?.supplierLink && isSafeUrl(priv.supplierLink) ? (
                                  <a
                                    href={priv.supplierLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 break-all"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                    Supplier Link
                                    {priv.supplierName ? ` (${priv.supplierName})` : ''}
                                  </a>
                                ) : (
                                  <p className="text-slate-500">
                                    No supplier link added for this item
                                  </p>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      {/* Cost Breakdown & Payment Status */}
                      <div className="space-y-1.5 tabular-nums">
                        <p className="font-medium text-slate-300">
                          Cost Breakdown &amp; Payment
                        </p>
                        <div className="flex justify-between text-slate-400">
                          <span>Subtotal</span>
                          <span className="font-mono">{formatLKR(notif.subtotal)}</span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>Delivery</span>
                          <span className="font-mono">
                            {notif.deliveryFee === 0
                              ? 'Free'
                              : formatLKR(notif.deliveryFee)}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm font-semibold text-white pt-1 border-t border-[#1F2D4A]">
                          <span>Total</span>
                          <span className="font-mono text-amber-400">
                            {formatLKR(notif.total)}
                          </span>
                        </div>
                        <div className="pt-2 space-y-0.5">
                          <p className="text-slate-400">
                            Method:{' '}
                            <span className="text-slate-200">
                              {notif.paymentMethod === 'COD'
                                ? 'Cash on Delivery (COD)'
                                : 'Bank Transfer'}
                            </span>
                          </p>
                          <p className="text-slate-400">
                            Payment Status:{' '}
                            <span
                              className={
                                notif.paymentStatus === 'Paid'
                                  ? 'text-emerald-400 font-medium'
                                  : notif.paymentStatus === 'Awaiting Transfer'
                                    ? 'text-sky-400 font-medium'
                                    : 'text-amber-300 font-medium'
                              }
                            >
                              {notif.paymentStatus}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* PRODUCTS TAB */}
        {activeTab === 'products' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by title, SKU, or category..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-[#0D1424] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              {products.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedCatalog}
                  className="px-4 py-2 rounded-lg bg-[#131D33] border border-[#1F2D4A] text-xs font-medium text-white hover:border-amber-400 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {seeding ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Database className="w-4 h-4 text-amber-400" />
                  )}
                  Load Starter Catalog
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl bg-[#0D1424] border border-[#1F2D4A]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#1F2D4A] text-xs text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">Product</th>
                    <th className="py-3 px-4 font-medium">SKU</th>
                    <th className="py-3 px-4 font-medium text-right">Price (LKR)</th>
                    <th className="py-3 px-4 font-medium text-right">Stock</th>
                    <th className="py-3 px-4 font-medium">Supplier Link</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2D4A]/70">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                        No products match your search.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const priv = privateMap[p.id];
                      const isRowEditing = editingPriceRow === p.id;
                      return (
                        <tr key={p.id} className="hover:bg-[#111B30]/60 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-[200px]">
                              <ProductVisual
                                src={p.images[0]}
                                alt={p.name}
                                category={p.category}
                                accentTone={p.accentTone}
                                compact
                                className="w-10 h-10 rounded-lg border border-[#1F2D4A] shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-medium text-white truncate max-w-[240px]">
                                  {p.name}
                                </p>
                                <p className="text-xs text-slate-400">
                                  {p.category} · {p.images.length} img
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                            {p.sku}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {isRowEditing ? (
                              <input
                                type="number"
                                min={0}
                                value={draftPrice}
                                onChange={(e) => setDraftPrice(e.target.value)}
                                className="w-24 px-2 py-1 rounded bg-[#070B14] border border-amber-400 text-right text-xs text-white"
                              />
                            ) : (
                              <span className="text-amber-400">{formatLKR(p.price)}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {isRowEditing ? (
                              <input
                                type="number"
                                min={0}
                                value={draftStock}
                                onChange={(e) => setDraftStock(e.target.value)}
                                className="w-16 px-2 py-1 rounded bg-[#070B14] border border-amber-400 text-right text-xs text-white"
                              />
                            ) : (
                              <span
                                className={
                                  p.stock === 0
                                    ? 'text-rose-400'
                                    : p.stock <= 5
                                      ? 'text-amber-300'
                                      : 'text-emerald-400'
                                }
                              >
                                {p.stock}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            {priv?.supplierLink && isSafeUrl(priv.supplierLink) ? (
                              <a
                                href={priv.supplierLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open Link
                              </a>
                            ) : (
                              <span className="text-slate-500">Not set</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {isRowEditing ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void commitInlineEdit(p.id)}
                                    className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 text-xs font-medium cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingPriceRow(null)}
                                    className="px-2 py-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : confirmDeleteId === p.id ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteProduct(p)}
                                    className="px-2.5 py-1 rounded bg-rose-500 text-white text-xs font-medium cursor-pointer"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startInlineEdit(p)}
                                    className="px-2.5 py-1 rounded border border-[#1F2D4A] text-xs text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer"
                                  >
                                    Price/Stock
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onEditProduct(p)}
                                    aria-label={`Edit ${p.name}`}
                                    className="p-1.5 rounded text-slate-400 hover:text-sky-400 cursor-pointer"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(p.id)}
                                    aria-label={`Delete ${p.name}`}
                                    className="p-1.5 rounded text-slate-400 hover:text-rose-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search order #, customer, phone..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-[#0D1424] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0D1424] border border-[#1F2D4A] overflow-x-auto">
                {(['ALL', ...ORDER_STATUSES] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setOrderFilter(status)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                      orderFilter === status
                        ? 'bg-[#131D33] text-amber-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {status === 'ALL' ? 'All' : status}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="py-12 text-center rounded-xl bg-[#0D1424] border border-[#1F2D4A] text-sm text-slate-400">
                No orders found.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl bg-[#0D1424] border border-[#1F2D4A] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-white">
                          <span className="font-mono text-amber-400">
                            {order.orderNumber}
                          </span>{' '}
                          · {order.customerName}
                        </p>
                        <p className="text-xs text-slate-400">
                          {order.shippingAddress}, {order.city} ·{' '}
                          <span className="font-mono">{order.customerPhone}</span> ·{' '}
                          {formatDateTime(order.createdAt)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Order status"
                          value={order.orderStatus}
                          onChange={(e) => {
                            void updateOrderAdmin(
                              order.id,
                              {
                                orderStatus: e.target.value as OrderStatus,
                                paymentStatus: order.paymentStatus,
                              },
                              findNotificationForOrder(order.id),
                            );
                            onNotifyToast(`Order ${order.orderNumber} status updated`);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                        >
                          {ORDER_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="Payment status"
                          value={order.paymentStatus}
                          onChange={(e) => {
                            void updateOrderAdmin(
                              order.id,
                              {
                                orderStatus: order.orderStatus,
                                paymentStatus: e.target.value as PaymentStatus,
                              },
                              findNotificationForOrder(order.id),
                            );
                            onNotifyToast(`Payment status updated`);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                        >
                          {PAYMENT_STATUSES.map((ps) => (
                            <option key={ps} value={ps}>
                              {ps}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#1F2D4A]/70 text-xs">
                      <div className="space-y-1.5">
                        {order.items.map((item) => {
                          const priv = privateMap[item.productId];
                          return (
                            <div key={item.productId} className="flex flex-wrap justify-between gap-2">
                              <span className="text-slate-200">
                                {item.name} × {item.quantity}{' '}
                                {priv?.supplierLink && isSafeUrl(priv.supplierLink) && (
                                  <a
                                    href={priv.supplierLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="ml-1.5 text-sky-400 hover:text-sky-300 inline-flex items-center gap-0.5"
                                  >
                                    (Supplier <ExternalLink className="w-3 h-3" />)
                                  </a>
                                )}
                              </span>
                              <span className="font-mono tabular-nums text-slate-300">
                                {formatLKR(item.lineTotal)}
                              </span>
                            </div>
                          );
                        })}
                        {order.transferReference && (
                          <p className="text-sky-300 pt-1">
                            Transfer Ref: {order.transferReference}
                          </p>
                        )}
                        {order.notes && (
                          <p className="text-slate-400">Note: {order.notes}</p>
                        )}
                      </div>

                      <div className="space-y-1 md:text-right font-mono tabular-nums">
                        <p className="text-slate-400">
                          Subtotal: {formatLKR(order.subtotal)} · Delivery:{' '}
                          {order.deliveryFee === 0
                            ? 'Free'
                            : formatLKR(order.deliveryFee)}
                        </p>
                        <p className="text-sm font-semibold text-amber-400">
                          Total: {formatLKR(order.total)}
                        </p>
                        <p className="text-slate-400 font-sans">
                          {order.paymentMethod === 'COD'
                            ? 'Cash on Delivery (COD)'
                            : 'Bank Transfer'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-xl rounded-xl bg-[#0D1424] border border-[#1F2D4A] p-6 space-y-4"
          >
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Standard Delivery Fee (LKR)
              </label>
              <input
                type="number"
                min={0}
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm font-mono tabular-nums text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Free Delivery Threshold (LKR)
              </label>
              <input
                type="number"
                min={0}
                value={freeThreshold}
                onChange={(e) => setFreeThreshold(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm font-mono tabular-nums text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Bank Transfer Contact Number (10 digits)
              </label>
              <input
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}"
                required
                maxLength={10}
                value={transferPhone}
                onChange={(e) =>
                  setTransferPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                placeholder="0772624124"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm font-mono text-white focus:outline-none focus:border-amber-400"
              />
              <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                {transferPhone.length}/10 digits
              </p>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Bank Transfer Checkout Note
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={bankInstructions}
                onChange={(e) => setBankInstructions(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Settings
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
