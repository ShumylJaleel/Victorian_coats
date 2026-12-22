import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { formatINR, PAYMENT_METHOD_LABELS } from '../../config/product.ts';
import { auth, authFetch, logOut, signInWithGoogle } from '../../lib/firebase.ts';
import type { AdminStatsDTO, OrderStatus, OrderSummaryDTO } from '../../types/store.ts';

interface AdminDashboardProps {
  onBackHome: () => void;
}

type FilterTab = 'ALL' | 'AWAITING_APPROVAL' | 'APPROVED' | 'FULFILLMENT' | 'CLOSED';

const FULFILLMENT_STATUSES: OrderStatus[] = [
  'PENDING_PAYMENT',
  'AWAITING_APPROVAL',
  'APPROVED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'REJECTED',
  'CANCELLED',
];

export function AdminDashboard({ onBackHome }: AdminDashboardProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [canClaimFirstAdmin, setCanClaimFirstAdmin] = useState(false);
  const [envRestricted, setEnvRestricted] = useState(false);
  const [orders, setOrders] = useState<OrderSummaryDTO[]>([]);
  const [stats, setStats] = useState<AdminStatsDTO | null>(null);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [loading, setLoading] = useState(false);
  const [updatingOrder, setUpdatingOrder] = useState<string | null>(null);
  const [rejectingOrder, setRejectingOrder] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [shippingOrder, setShippingOrder] = useState<string | null>(null);
  const [courierInput, setCourierInput] = useState('');
  const [trackingInput, setTrackingInput] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const loadOrders = useCallback(async (query = '') => {
    setLoading(true);
    setError('');
    try {
      const url = query.trim()
        ? `/api/admin/orders?q=${encodeURIComponent(query.trim())}`
        : '/api/admin/orders';
      const response = await authFetch(url);
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Could not load orders.');
        return;
      }
      setOrders(data.orders || []);
      setStats(data.stats || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  const checkAccess = useCallback(async () => {
    if (!user) {
      setIsAdmin(false);
      setCanClaimFirstAdmin(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await authFetch('/api/admin/me');
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Authorization check failed.');
        return;
      }
      setIsAdmin(Boolean(data.isAdmin));
      setCanClaimFirstAdmin(Boolean(data.canClaimFirstAdmin));
      setEnvRestricted(Boolean(data.envRestricted));
      if (data.isAdmin) {
        await loadOrders('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authorization check failed.');
    } finally {
      setLoading(false);
    }
  }, [user, loadOrders]);

  useEffect(() => {
    if (authReady && user) {
      void checkAccess();
    } else if (authReady && !user) {
      setIsAdmin(false);
      setOrders([]);
      setStats(null);
    }
  }, [authReady, user, checkAccess]);

  const handleSignIn = async () => {
    setError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleClaimAdmin = async () => {
    setError('');
    setLoading(true);
    try {
      const response = await authFetch('/api/admin/claim', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Unable to claim admin access.');
        return;
      }
      setIsAdmin(true);
      setCanClaimFirstAdmin(false);
      setFeedback('Admin access configured for your account.');
      await loadOrders('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim admin access.');
    } finally {
      setLoading(false);
    }
  };

  const runOrderAction = async (
    orderNumber: string,
    payload: Record<string, unknown>,
    successMsg: string,
  ) => {
    setUpdatingOrder(orderNumber);
    setError('');
    setFeedback('');
    try {
      const response = await authFetch(
        `/api/admin/orders/${encodeURIComponent(orderNumber)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Could not update order.');
        return;
      }
      setFeedback(successMsg);
      setRejectingOrder(null);
      setRejectNote('');
      setShippingOrder(null);
      await loadOrders(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setUpdatingOrder(null);
    }
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void loadOrders(search);
  };

  const filteredOrders = orders.filter((order) => {
    if (filterTab === 'ALL') return true;
    if (filterTab === 'AWAITING_APPROVAL') return order.orderStatus === 'AWAITING_APPROVAL';
    if (filterTab === 'APPROVED') return order.orderStatus === 'APPROVED';
    if (filterTab === 'FULFILLMENT') {
      return order.orderStatus === 'PROCESSING' || order.orderStatus === 'SHIPPED';
    }
    if (filterTab === 'CLOSED') {
      return (
        order.orderStatus === 'DELIVERED' ||
        order.orderStatus === 'REJECTED' ||
        order.orderStatus === 'CANCELLED'
      );
    }
    return true;
  });

  return (
    <section className="min-h-screen bg-[#080808] pt-28 pb-24">
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262523] pb-6">
          <div>
            <button
              type="button"
              onClick={onBackHome}
              className="cursor-pointer inline-flex items-center gap-2 text-[12px] tracking-[0.14em] text-[#A39D92] uppercase hover:text-[#E8E3D9]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Storefront
            </button>
            <h1 className="mt-4 font-serif text-4xl font-medium text-[#E8E3D9]">
              Order Approval Console
            </h1>
          </div>

          {user && (
            <div className="flex items-center gap-4 text-xs">
              <span className="text-[#A39D92]">{user.email}</span>
              <button
                type="button"
                onClick={() => void logOut()}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#33312E] px-3.5 py-2 text-[#E8E3D9] hover:border-[#C8CCD2]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>

        {!authReady ? (
          <div className="py-20 text-center text-sm text-[#A39D92]">
            Checking session...
          </div>
        ) : !user ? (
          <div className="mx-auto mt-14 max-w-lg border border-[#262523] bg-[#111111] p-10 text-center">
            <h2 className="font-serif text-3xl font-medium text-[#E8E3D9]">
              Protected Console
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#A39D92]">
              Sign in with your authorized Google account to approve or decline orders, verify bank transfers and Razorpay payments, and manage courier tracking.
            </p>
            {error && (
              <p role="alert" className="mt-4 text-sm text-[#F1CACA]">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="mt-7 w-full cursor-pointer bg-[#E8E3D9] py-3.5 text-[12px] font-medium tracking-[0.15em] text-[#080808] uppercase transition-colors hover:bg-[#C8CCD2]"
            >
              Sign in with Google
            </button>
          </div>
        ) : !isAdmin ? (
          <div className="mx-auto mt-14 max-w-lg border border-[#262523] bg-[#111111] p-10 text-center">
            <h2 className="font-serif text-3xl font-medium text-[#E8E3D9]">
              {canClaimFirstAdmin ? 'Initial Admin Setup' : 'Access Restricted'}
            </h2>
            {canClaimFirstAdmin ? (
              <>
                <p className="mt-3 text-sm leading-relaxed text-[#CFC9BE]">
                  Claim one-time administrator access for{' '}
                  <span className="font-mono text-[#E8E3D9]">{user.email}</span> to begin approving orders. Once claimed, initial setup locks permanently.
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleClaimAdmin()}
                  className="mt-7 w-full cursor-pointer bg-[#E8E3D9] py-3.5 text-[12px] font-medium tracking-[0.15em] text-[#080808] uppercase transition-colors hover:bg-[#C8CCD2] disabled:opacity-60"
                >
                  {loading ? 'Configuring...' : 'Claim Store Admin Access'}
                </button>
              </>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-[#A39D92]">
                {envRestricted
                  ? `Your account (${user.email}) is not authorized in ADMIN_EMAILS.`
                  : `Your account (${user.email}) does not hold administrator privileges for this store.`}
              </p>
            )}
            {error && (
              <p role="alert" className="mt-4 text-sm text-[#F1CACA]">
                {error}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-10 space-y-8">
            {/* Summary strip */}
            {stats && (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <div className="border border-[#262523] bg-[#111111] p-6">
                  <p className="text-[11px] tracking-[0.14em] text-[#A39D92] uppercase">
                    Paid Revenue
                  </p>
                  <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-[#E8E3D9]">
                    {formatINR(stats.paidSalesInr)}
                  </p>
                </div>
                <div className="border border-[#262523] bg-[#111111] p-6">
                  <p className="text-[11px] tracking-[0.14em] text-[#A39D92] uppercase">
                    Needs Approval
                  </p>
                  <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-[#E8E3D9]">
                    {stats.awaitingApprovalCount}
                  </p>
                </div>
                <div className="border border-[#262523] bg-[#111111] p-6">
                  <p className="text-[11px] tracking-[0.14em] text-[#A39D92] uppercase">
                    Approved Orders
                  </p>
                  <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-[#E8E3D9]">
                    {stats.approvedOrdersCount}
                  </p>
                </div>
                <div className="border border-[#262523] bg-[#111111] p-6">
                  <p className="text-[11px] tracking-[0.14em] text-[#A39D92] uppercase">
                    COD Orders
                  </p>
                  <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-[#E8E3D9]">
                    {stats.codOrdersCount}
                  </p>
                </div>
              </div>
            )}

            {/* Filter tabs + Search */}
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1 border border-[#262523] bg-[#111111] p-1">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'AWAITING_APPROVAL', label: 'Needs Approval' },
                    { id: 'APPROVED', label: 'Approved' },
                    { id: 'FULFILLMENT', label: 'In Fulfillment' },
                    { id: 'CLOSED', label: 'Closed' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`cursor-pointer px-3.5 py-2 text-xs whitespace-nowrap transition-colors ${
                      filterTab === tab.id
                        ? 'bg-[#E8E3D9] text-[#080808] font-medium'
                        : 'text-[#A39D92] hover:text-[#E8E3D9]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSearch} className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A39D92]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Order ID, name, or email"
                    className="w-full border border-[#33312E] bg-[#111111] py-2 pl-10 pr-3 text-sm text-[#E8E3D9] placeholder:text-[#666159] focus:border-[#C8CCD2] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="cursor-pointer border border-[#E8E3D9] bg-[#E8E3D9] px-4 py-2 text-xs font-medium tracking-[0.08em] text-[#080808] uppercase hover:bg-[#C8CCD2]"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => void loadOrders(search)}
                  aria-label="Refresh orders"
                  className="cursor-pointer border border-[#33312E] p-2 text-[#E8E3D9] hover:border-[#C8CCD2]"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </form>
            </div>

            {error && (
              <div
                role="alert"
                className="border border-[#7E4A4A] bg-[#241313] px-4 py-3 text-sm text-[#F1CACA]"
              >
                {error}
              </div>
            )}
            {feedback && (
              <div
                role="status"
                className="border border-[#365445] bg-[#101C16] px-4 py-3 text-sm text-[#C7E6D5]"
              >
                {feedback}
              </div>
            )}

            {/* Order Approval Cards / Table */}
            {loading && orders.length === 0 ? (
              <div className="py-16 text-center text-sm text-[#A39D92]">
                <Loader2 className="mx-auto mb-3 h-5 w-5 animate-spin" />
                Loading orders...
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="border border-[#262523] bg-[#111111] py-16 text-center">
                <p className="font-serif text-2xl text-[#E8E3D9]">
                  No orders in this queue
                </p>
                <p className="mt-2 text-sm text-[#A39D92]">
                  Incoming orders across Razorpay, Bank Transfer, and Cash on Delivery will appear here for approval.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const item = order.items[0];
                  const isBusy = updatingOrder === order.orderNumber;
                  const canApproveOrReject =
                    order.orderStatus === 'AWAITING_APPROVAL' ||
                    order.orderStatus === 'PENDING_PAYMENT';

                  return (
                    <article
                      key={order.id}
                      className="border border-[#262523] bg-[#111111] p-6"
                    >
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                        {/* Order & customer info */}
                        <div className="lg:col-span-4 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-mono text-sm font-medium text-[#E8E3D9]">
                              {order.orderNumber}
                            </span>
                            <span className="border border-[#C8CCD2]/30 px-2.5 py-0.5 font-mono text-[11px] text-[#E8E3D9]">
                              {order.orderStatus}
                            </span>
                          </div>
                          <p className="text-xs text-[#A39D92]">
                            {new Date(order.createdAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                          <p className="pt-2 text-sm font-medium text-[#E8E3D9]">
                            {order.customerName}
                          </p>
                          <p className="text-xs text-[#A39D92]">
                            {order.phone} · {order.email}
                          </p>
                          <p className="text-xs text-[#7D786F]">
                            {order.shippingAddress}, {order.city}, {order.state} {order.pincode}
                          </p>
                        </div>

                        {/* Item & payment details */}
                        <div className="lg:col-span-4 space-y-2 text-xs">
                          <div className="flex justify-between border-b border-[#262523] pb-2">
                            <span className="text-[#A39D92]">Garment</span>
                            <span className="text-[#E8E3D9]">
                              Size {item?.size ?? '—'} · Qty {item?.quantity ?? 0}
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-[#262523] pb-2">
                            <span className="text-[#A39D92]">Total</span>
                            <span className="font-mono tabular-nums text-[#E8E3D9]">
                              {formatINR(order.totalAmount)} INR
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-[#262523] pb-2">
                            <span className="text-[#A39D92]">Method</span>
                            <span className="text-[#E8E3D9]">
                              {PAYMENT_METHOD_LABELS[order.paymentMethod]?.short ||
                                order.paymentMethod}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#A39D92]">Payment Status</span>
                            <span className="font-mono text-[#E8E3D9]">
                              {order.paymentStatus}
                            </span>
                          </div>
                          {order.payment?.gatewayPaymentId && (
                            <p className="pt-1 font-mono text-[11px] text-[#9AC2AB]">
                              Razorpay ID: {order.payment.gatewayPaymentId}
                            </p>
                          )}
                          {order.payment?.transferReference && (
                            <p className="pt-1 font-mono text-[11px] text-[#CFC9BE]">
                              Transfer Ref: {order.payment.transferReference}
                            </p>
                          )}
                          {order.approvedBy && (
                            <p className="pt-1 text-[11px] text-[#9AC2AB]">
                              Reviewed by {order.approvedBy}
                            </p>
                          )}
                        </div>

                        {/* Approval & fulfillment actions */}
                        <div className="lg:col-span-4 flex flex-col justify-between gap-4">
                          <div className="flex flex-wrap gap-2">
                            {canApproveOrReject && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void runOrderAction(
                                      order.orderNumber,
                                      { action: 'APPROVE' },
                                      `Approved ${order.orderNumber}.`,
                                    )
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#E8E3D9] px-4 py-2 text-[11px] font-medium tracking-[0.1em] text-[#080808] uppercase hover:bg-[#C8CCD2] disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Approve Order
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setRejectingOrder(order.orderNumber);
                                    setRejectNote('');
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#7E4A4A] px-4 py-2 text-[11px] font-medium tracking-[0.1em] text-[#F1CACA] uppercase hover:bg-[#2A1616] disabled:opacity-50"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </>
                            )}

                            {order.paymentStatus !== 'PAID' &&
                              order.orderStatus !== 'REJECTED' &&
                              order.orderStatus !== 'CANCELLED' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void runOrderAction(
                                      order.orderNumber,
                                      { action: 'MARK_PAID' },
                                      `Marked payment received for ${order.orderNumber}.`,
                                    )
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#C8CCD2]/45 bg-[#1D2D48]/45 px-3.5 py-2 text-[11px] tracking-[0.08em] text-[#E8E3D9] uppercase hover:bg-[#1D2D48] disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Mark Paid
                                </button>
                              )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 border-t border-[#262523] pt-3">
                            <select
                              aria-label={`Fulfillment status for ${order.orderNumber}`}
                              disabled={isBusy}
                              value={order.orderStatus}
                              onChange={(e) =>
                                void runOrderAction(
                                  order.orderNumber,
                                  {
                                    action: 'UPDATE_FULFILLMENT',
                                    orderStatus: e.target.value as OrderStatus,
                                  },
                                  `Updated ${order.orderNumber} to ${e.target.value}.`,
                                )
                              }
                              className="border border-[#33312E] bg-[#080808] px-2.5 py-1.5 font-mono text-[11px] text-[#E8E3D9] focus:border-[#C8CCD2] focus:outline-none"
                            >
                              {FULFILLMENT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                setShippingOrder(
                                  shippingOrder === order.orderNumber ? null : order.orderNumber,
                                );
                                setCourierInput(order.courierName || '');
                                setTrackingInput(order.trackingNumber || '');
                              }}
                              className="cursor-pointer border border-[#33312E] px-3 py-1.5 text-[11px] text-[#CFC9BE] hover:border-[#C8CCD2]"
                            >
                              {order.trackingNumber ? 'Edit Tracking' : 'Add Tracking'}
                            </button>
                          </div>

                          {order.trackingNumber && shippingOrder !== order.orderNumber && (
                            <p className="font-mono text-[11px] text-[#9AC2AB]">
                              {order.courierName || 'Courier'}: {order.trackingNumber}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Inline reject note form */}
                      {rejectingOrder === order.orderNumber && (
                        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#3A2323] pt-4">
                          <input
                            type="text"
                            value={rejectNote}
                            onChange={(e) => setRejectNote(e.target.value)}
                            placeholder="Reason for rejecting order (e.g., transfer not received / unserviceable PIN)"
                            className="min-w-[260px] flex-1 border border-[#7E4A4A] bg-[#080808] px-3 py-2 text-xs text-[#E8E3D9] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void runOrderAction(
                                order.orderNumber,
                                { action: 'REJECT', adminNote: rejectNote },
                                `Rejected ${order.orderNumber}.`,
                              )
                            }
                            className="cursor-pointer bg-[#7E4A4A] px-4 py-2 text-xs text-[#F7ECEC] uppercase hover:bg-[#965858]"
                          >
                            Confirm Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectingOrder(null)}
                            className="cursor-pointer px-3 py-2 text-xs text-[#A39D92] hover:text-[#E8E3D9]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {/* Inline tracking form */}
                      {shippingOrder === order.orderNumber && (
                        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#262523] pt-4">
                          <input
                            type="text"
                            value={courierInput}
                            onChange={(e) => setCourierInput(e.target.value)}
                            placeholder="Courier (e.g., Blue Dart)"
                            className="w-48 border border-[#33312E] bg-[#080808] px-3 py-2 text-xs text-[#E8E3D9] focus:border-[#C8CCD2] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={trackingInput}
                            onChange={(e) => setTrackingInput(e.target.value)}
                            placeholder="Tracking / AWB Number"
                            className="min-w-[200px] flex-1 border border-[#33312E] bg-[#080808] px-3 py-2 font-mono text-xs text-[#E8E3D9] focus:border-[#C8CCD2] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void runOrderAction(
                                order.orderNumber,
                                {
                                  action: 'UPDATE_FULFILLMENT',
                                  orderStatus: 'SHIPPED',
                                  courierName: courierInput,
                                  trackingNumber: trackingInput,
                                },
                                `Saved tracking and marked ${order.orderNumber} as SHIPPED.`,
                              )
                            }
                            className="cursor-pointer bg-[#E8E3D9] px-4 py-2 text-xs font-medium text-[#080808] uppercase hover:bg-[#C8CCD2]"
                          >
                            Save & Mark Shipped
                          </button>
                          <button
                            type="button"
                            onClick={() => setShippingOrder(null)}
                            className="cursor-pointer px-3 py-2 text-xs text-[#A39D92] hover:text-[#E8E3D9]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
