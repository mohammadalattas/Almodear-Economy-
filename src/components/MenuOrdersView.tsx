import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Edit3,
  CheckCircle2,
  AlertCircle,
  CalendarClock,
  PackageCheck,
  XCircle,
  X,
  SlidersHorizontal,
  MapPin,
  Truck,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  DeliveryRequest,
  DemandTier,
  HourRatesConfig,
  ListScope,
  LogisticsService,
  MediaType,
  MenuItem,
  MenuOrder,
  NetworkListing,
  ProfileTarget,
  UserProfile,
  UserSubscription,
} from '../types';
import {
  getTierUsdRate,
  isSafeHttpUrl,
  matchesLogisticsAreaScope,
  matchesMemberAreaScope,
} from '../data/catalog';
import { UserAvatarBadge } from './UserAvatarBadge';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';

interface MenuOrdersViewProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  members: UserProfile[];
  listings?: NetworkListing[];
  hourRates: HourRatesConfig;
  menuItems: MenuItem[];
  orders: MenuOrder[];
  subscriptions: UserSubscription[];
  logisticsServices?: LogisticsService[];
  deliveries?: DeliveryRequest[];
  filterSellerUid?: string | null;
  onClearSellerFilter?: () => void;
  onCreateMenuItem: (params: {
    kind: 'service' | 'product';
    title: string;
    specification: string;
    mediaUrl: string;
    mediaType: MediaType;
    priceHours: number;
    demandTier: DemandTier;
    inventory: number;
    allowInstallments: boolean;
    installmentCount: number;
    subscriptionInterval: 'none' | 'monthly' | 'yearly';
  }) => Promise<void>;
  onUpdateMenuItem: (
    itemId: string,
    updates: Partial<
      Pick<
        MenuItem,
        | 'title'
        | 'specification'
        | 'mediaUrl'
        | 'mediaType'
        | 'priceHours'
        | 'demandTier'
        | 'inventory'
        | 'allowInstallments'
        | 'installmentCount'
        | 'subscriptionInterval'
      >
    >
  ) => Promise<void>;
  onPlaceOrder: (params: {
    item: MenuItem;
    quantity: number;
    paymentMode: 'one_time' | 'installment' | 'subscription';
    dailyInstallmentHours: number;
    usdEquivalent: number;
  }) => Promise<void>;
  onConfirmOrder: (order: MenuOrder) => Promise<void>;
  onRequestDelivery?: (order: MenuOrder, service: LogisticsService) => Promise<void>;
  onPayDelivery?: (delivery: DeliveryRequest) => Promise<void>;
  onConfirmDeliveryPayment?: (delivery: DeliveryRequest) => Promise<void>;
  onCancelSubscription: (sub: UserSubscription) => Promise<void>;
  onActivatePlatformFeeSub: () => Promise<void>;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

export function MenuOrdersView({
  userProfile,
  isSignedIn,
  members,
  listings = [],
  hourRates,
  menuItems,
  orders,
  subscriptions,
  logisticsServices = [],
  deliveries = [],
  filterSellerUid,
  onClearSellerFilter,
  onCreateMenuItem,
  onUpdateMenuItem,
  onPlaceOrder,
  onConfirmOrder,
  onRequestDelivery,
  onPayDelivery,
  onConfirmDeliveryPayment,
  onCancelSubscription,
  onActivatePlatformFeeSub,
  onSelectProfile,
  onRequireSignIn,
}: MenuOrdersViewProps) {
  const [activeTab, setActiveTab] = useState<'catalog' | 'orders' | 'subscriptions'>('catalog');
  const [expandedDeliveryOrderId, setExpandedDeliveryOrderId] = useState<string | null>(null);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [checkoutItem, setCheckoutItem] = useState<MenuItem | null>(null);

  // Market Filters (Category, Area Scope, User Availability)
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | ListScope>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [refDistrict, setRefDistrict] = useState(userProfile?.district || 'Al Olaya');
  const [refCity, setRefCity] = useState(userProfile?.city || 'Riyadh');
  const [refCountry, setRefCountry] = useState(userProfile?.country || 'Saudi Arabia');

  useEffect(() => {
    if (userProfile) {
      if (userProfile.district) setRefDistrict(userProfile.district);
      if (userProfile.city) setRefCity(userProfile.city);
      if (userProfile.country) setRefCountry(userProfile.country);
    }
  }, [userProfile]);

  const mutedUids = userProfile?.mutedUids || [];

  // Add/Edit Item Form
  const [kind, setKind] = useState<'service' | 'product'>('service');
  const [title, setTitle] = useState('');
  const [specification, setSpecification] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('image');
  const [priceHours, setPriceHours] = useState(2);
  const [demandTier, setDemandTier] = useState<DemandTier>('medium');
  const [inventory, setInventory] = useState(10);
  const [allowInstallments, setAllowInstallments] = useState(true);
  const [installmentCount, setInstallmentCount] = useState(4);
  const [subscriptionInterval, setSubscriptionInterval] = useState<'none' | 'monthly' | 'yearly'>('monthly');

  // Checkout Dialog State
  const [quantity, setQuantity] = useState(1);
  const [paymentMode, setPaymentMode] = useState<'one_time' | 'installment' | 'subscription'>('one_time');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dailyWorkingHours = userProfile?.dailyWorkingHours ?? 8;
  const maxDailyObligationHours = Number((dailyWorkingHours * 0.5).toFixed(2));

  // Compute current daily obligations from active installments + active subscriptions
  const activeDailyObligationHours = useMemo(() => {
    if (!userProfile) return 0;
    const installmentSum = orders
      .filter(
        (o) =>
          o.buyerUid === userProfile.uid &&
          o.paymentMode === 'installment' &&
          o.status !== 'confirmed'
      )
      .reduce((acc, o) => acc + (o.dailyInstallmentHours || 0), 0);

    const subSum = subscriptions
      .filter((s) => s.subscriberUid === userProfile.uid && s.status === 'active')
      .reduce(
        (acc, s) =>
          acc +
          (s.dailyObligationHours ??
            s.hoursPerCycle / (s.interval === 'yearly' ? 365 : 30)),
        0
      );

    return Number((installmentSum + subSum).toFixed(2));
  }, [orders, subscriptions, userProfile]);

  const platformMonthlyHours = hourRates.platformMonthlyFeeHours ?? 4;
  const platformSub = subscriptions.find(
    (s) => s.subscriberUid === userProfile?.uid && s.isPlatformFee
  );

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(['Service', 'Product']);
    for (const l of listings) {
      if (l.category) set.add(l.category);
    }
    return Array.from(set).sort();
  }, [listings]);

  const resolveSellerContext = (ownerUid: string, ownerAlmodearUid?: string) => {
    const sellerMember = members.find(
      (m) => m.uid === ownerUid || (ownerAlmodearUid && m.almodearUid === ownerAlmodearUid)
    );
    const sellerListings = listings.filter(
      (l) => l.ownerUid === ownerUid || (ownerAlmodearUid && l.ownerAlmodearUid === ownerAlmodearUid)
    );
    const primaryListing = sellerListings[0];
    const district = sellerMember?.district || primaryListing?.district || '';
    const city = sellerMember?.city || primaryListing?.city || '';
    const country = sellerMember?.country || primaryListing?.country || '';
    const isOnline =
      (sellerMember ? sellerMember.isOnline : primaryListing ? primaryListing.isOnline : true) &&
      !mutedUids.includes(ownerUid);
    return { sellerMember, sellerListings, district, city, country, isOnline };
  };

  const visibleMenuItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (filterSellerUid && item.ownerUid !== filterSellerUid) return false;

      const ctx = resolveSellerContext(item.ownerUid, item.ownerAlmodearUid);

      if (categoryFilter !== 'all') {
        const catLower = categoryFilter.toLowerCase();
        const matchesKind = item.kind.toLowerCase() === catLower;
        const matchesSellerCategory = ctx.sellerListings.some(
          (l) => (l.category || '').toLowerCase() === catLower
        );
        if (!matchesKind && !matchesSellerCategory) return false;
      }

      if (availabilityFilter === 'online' && !ctx.isOnline) return false;
      if (availabilityFilter === 'offline' && ctx.isOnline) return false;

      if (
        !matchesMemberAreaScope(
          { district: ctx.district, city: ctx.city, country: ctx.country },
          scopeFilter,
          refDistrict,
          refCity,
          refCountry
        )
      ) {
        return false;
      }

      return true;
    });
  }, [
    menuItems,
    filterSellerUid,
    members,
    listings,
    mutedUids,
    categoryFilter,
    availabilityFilter,
    scopeFilter,
    refDistrict,
    refCity,
    refCountry,
  ]);

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setKind(item.kind);
    setTitle(item.title);
    setSpecification(item.specification || '');
    setMediaUrl(item.mediaUrl || '');
    setMediaType(item.mediaType || 'image');
    setPriceHours(item.priceHours);
    setDemandTier(item.demandTier || 'medium');
    setInventory(item.inventory);
    setAllowInstallments(Boolean(item.allowInstallments));
    setInstallmentCount(item.installmentCount || 3);
    setSubscriptionInterval(item.subscriptionInterval || 'none');
    setAddDialogOpen(true);
  };

  const resetForm = () => {
    setEditingItem(null);
    setKind('service');
    setTitle('');
    setSpecification('');
    setMediaUrl('');
    setMediaType('image');
    setPriceHours(2);
    setDemandTier('medium');
    setInventory(10);
    setAllowInstallments(true);
    setInstallmentCount(4);
    setSubscriptionInterval('monthly');
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    if (title.trim().length < 2) return;
    const cleanPrice = Number(priceHours);
    const cleanInv = Number(inventory);
    const cleanInst = Number(installmentCount);
    if (!Number.isFinite(cleanPrice) || cleanPrice < 0 || !Number.isFinite(cleanInv) || cleanInv < 0) {
      setError('Enter valid non-negative numbers for Price (Hours) and Inventory.');
      return;
    }
    const safePrice = Number(cleanPrice.toFixed(2));
    const safeInv = Math.max(0, Math.floor(cleanInv));
    const safeInst = Number.isFinite(cleanInst)
      ? Math.max(1, Math.min(36, Math.floor(cleanInst)))
      : 4;

    setSaving(true);
    try {
      const cleanMedia = isSafeHttpUrl(mediaUrl)
        ? mediaUrl.trim().slice(0, BLUEPRINT_LIMITS.MEDIA_URL_MAX)
        : '';

      if (editingItem) {
        await onUpdateMenuItem(editingItem.id, {
          title: title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
          specification: specification.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
          mediaUrl: cleanMedia,
          mediaType,
          priceHours: safePrice,
          demandTier,
          inventory: safeInv,
          allowInstallments,
          installmentCount: safeInst,
          subscriptionInterval,
        });
        setFeedback(`Updated menu item ${editingItem.itemNumber}.`);
      } else {
        await onCreateMenuItem({
          kind,
          title: title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
          specification: specification.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
          mediaUrl: cleanMedia,
          mediaType,
          priceHours: safePrice,
          demandTier,
          inventory: safeInv,
          allowInstallments,
          installmentCount: safeInst,
          subscriptionInterval,
        });
        setFeedback(`Added "${title.trim()}" to your Menu with a new sequential Item Number.`);
      }
      setAddDialogOpen(false);
      resetForm();
    } catch (err) {
      setError(extractFriendlyErrorMessage(err, 'Unable to save menu item.'));
    } finally {
      setSaving(false);
    }
  };

  const proposedDailyObligation = useMemo(() => {
    if (!checkoutItem) return 0;
    const total = checkoutItem.priceHours * quantity;
    if (paymentMode === 'installment') {
      const days = Math.max(1, checkoutItem.installmentCount || 4);
      return Number((total / days).toFixed(2));
    }
    if (paymentMode === 'subscription') {
      const days = checkoutItem.subscriptionInterval === 'yearly' ? 365 : 30;
      return Number((total / days).toFixed(2));
    }
    return 0;
  }, [checkoutItem, quantity, paymentMode]);

  const exceedsHalfCap =
    (paymentMode === 'installment' || paymentMode === 'subscription') &&
    activeDailyObligationHours + proposedDailyObligation > maxDailyObligationHours;

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    if (!checkoutItem) return;

    if (
      checkoutItem.ownerUid === userProfile.uid ||
      checkoutItem.ownerAlmodearUid === userProfile.almodearUid
    ) {
      setError('Same Almodear UID cannot order from or serve itself.');
      return;
    }

    const safeQty = Math.floor(Number(quantity));
    if (!Number.isFinite(safeQty) || safeQty < 1 || safeQty > checkoutItem.inventory) {
      setError(`Quantity must be between 1 and available inventory (${checkoutItem.inventory}).`);
      return;
    }

    if (exceedsHalfCap) {
      setError(
        `Obligation limit reached: Installments & subscriptions (${(
          activeDailyObligationHours + proposedDailyObligation
        ).toFixed(2)}h/day) exceed 50% of your ${dailyWorkingHours}h working day (${maxDailyObligationHours}h max). Please use One-Time Payment until existing obligations finish.`
      );
      return;
    }

    const totalHours = Number((checkoutItem.priceHours * safeQty).toFixed(2));
    const usdEq = Number(
      (totalHours * getTierUsdRate(checkoutItem.demandTier || 'medium', hourRates)).toFixed(2)
    );

    setSaving(true);
    try {
      await onPlaceOrder({
        item: checkoutItem,
        quantity: safeQty,
        paymentMode,
        dailyInstallmentHours: proposedDailyObligation,
        usdEquivalent: usdEq,
      });
      setFeedback(
        `Order placed for ${checkoutItem.itemNumber} (${checkoutItem.title} ×${safeQty}). Please confirm receipt on the Orders tab after delivery.`
      );
      setCheckoutItem(null);
      setActiveTab('orders');
    } catch (err) {
      setError(extractFriendlyErrorMessage(err, 'Unable to place order.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24 md:pb-12">
      {/* Header & Tabs */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Menu Dialog, Item Catalog & Orders</h1>
          <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
            Publish items with sequential Item Numbers, media previews, specs, and live inventory counts. Confirm receipt on Orders and manage subscriptions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 gold-container rounded-xl">
            {([
              { id: 'catalog', label: `Menu (${visibleMenuItems.length})` },
              { id: 'orders', label: `Orders (${orders.length})` },
              { id: 'subscriptions', label: `Subscriptions (${subscriptions.length})` },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  activeTab === tab.id ? 'gold-accent-btn' : 'text-[#1a1610] hover:bg-[#efe7cf]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isSignedIn) {
                onRequireSignIn();
                return;
              }
              resetForm();
              setAddDialogOpen(true);
            }}
            className="gold-accent-btn px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Menu Item</span>
          </button>
        </div>
      </div>

      {/* 50% Daily Working Hours Obligation Meter */}
      <section className="gold-container rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div>
          <div className="font-semibold">Installment & Subscription Safety Limit (50% Daily Working Hours Cap)</div>
          <div className="text-[#5a4e36]">
            Active Daily Obligations: <strong className="font-mono-tabular">{activeDailyObligationHours.toFixed(2)}h</strong> /{' '}
            <strong className="font-mono-tabular">{maxDailyObligationHours.toFixed(2)}h max</strong>{' '}
            ({dailyWorkingHours}h/day schedule)
          </div>
        </div>
        <div className="bg-white px-3 py-1.5 rounded-lg border border-[#d8c38a] font-semibold">
          {activeDailyObligationHours >= maxDailyObligationHours
            ? 'Limit Reached · One-Time Payment Only'
            : 'Installments & Subscriptions Available'}
        </div>
      </section>

      {feedback && (
        <div className="gold-container rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 text-[#166534]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl px-4 py-3 text-xs bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: MENU CATALOG */}
      {activeTab === 'catalog' && (
        <div className="space-y-4">
          {filterSellerUid && (
            <div className="flex items-center justify-between bg-[#fbf8ef] border border-[#d8c38a] rounded-lg px-4 py-2 text-xs text-[#1a1610]">
              <span>Filtering Menu by seller UID</span>
              {onClearSellerFilter && (
                <button type="button" onClick={onClearSellerFilter} className="underline font-semibold cursor-pointer">
                  Show All Network Menu Items
                </button>
              )}
            </div>
          )}

          {/* Market Filters Bar */}
          <section className="gold-container rounded-xl p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <SlidersHorizontal className="w-4 h-4 text-[#8a681c]" />
                <span>Market Filters (Categories · Area Scope · User Availability)</span>
              </div>
              {(categoryFilter !== 'all' || scopeFilter !== 'all' || availabilityFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('all');
                    setScopeFilter('all');
                    setAvailabilityFilter('all');
                  }}
                  className="px-2.5 py-1 rounded-md bg-white border border-[#d8c38a] font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block font-semibold mb-1 text-[#5a4e36]">Category</label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
                >
                  <option value="all">All Categories</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[#5a4e36]">Area Scope</label>
                <div className="grid grid-cols-5 gap-1 p-1 bg-white rounded-lg border border-[#d8c38a]">
                  {(['all', 'global', 'country', 'city', 'district'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScopeFilter(s)}
                      className={`py-1.5 rounded-md capitalize font-semibold cursor-pointer transition-colors ${
                        scopeFilter === s
                          ? 'gold-accent-btn'
                          : 'text-[#1a1610] dark:text-[#f6f6f7] hover:bg-[#f7f2e3]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[#5a4e36]">User Availability</label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-white rounded-lg border border-[#d8c38a]">
                  {([
                    { id: 'all', label: 'All Users' },
                    { id: 'online', label: 'Available Now' },
                    { id: 'offline', label: 'Offline' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvailabilityFilter(opt.id)}
                      className={`py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                        availabilityFilter === opt.id
                          ? 'gold-accent-btn'
                          : 'text-[#1a1610] dark:text-[#f6f6f7] hover:bg-[#f7f2e3]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#d8c38a]">
              <div>
                <label className="block text-[11px] font-semibold mb-0.5 text-[#5a4e36]">Reference District</label>
                <input
                  type="text"
                  value={refDistrict}
                  onChange={(e) => setRefDistrict(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-0.5 text-[#5a4e36]">Reference City</label>
                <input
                  type="text"
                  value={refCity}
                  onChange={(e) => setRefCity(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-0.5 text-[#5a4e36]">Reference Country</label>
                <input
                  type="text"
                  value={refCountry}
                  onChange={(e) => setRefCountry(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
                />
              </div>
            </div>
          </section>

          {visibleMenuItems.length === 0 ? (
            <div className="gold-container-muted rounded-xl p-6 text-sm">
              No menu items match the selected category, area scope, or availability filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleMenuItems.map((item) => {
              const safeMedia = isSafeHttpUrl(item.mediaUrl) ? item.mediaUrl!.trim() : null;
              const isOwn = userProfile?.uid === item.ownerUid;
              const sellerCtx = resolveSellerContext(item.ownerUid, item.ownerAlmodearUid);
              const sellerLoc = [sellerCtx.district, sellerCtx.city, sellerCtx.country]
                .filter(Boolean)
                .join(', ');
              const usdVal = Number(
                (item.priceHours * getTierUsdRate(item.demandTier || 'medium', hourRates)).toFixed(2)
              );

              return (
                <article key={item.id} className="gold-container rounded-xl overflow-hidden flex flex-col">
                  {safeMedia && (
                    <div className="w-full h-44 bg-black/5 border-b border-[#d8c38a]">
                      {item.mediaType === 'video' ? (
                        <video
                          src={safeMedia}
                          controls
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={safeMedia}
                          alt={item.title}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      )}
                    </div>
                  )}

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#8a681c]">
                        <span className="font-mono-tabular px-2 py-0.5 rounded bg-white border border-[#d8c38a]">
                          {item.itemNumber}
                        </span>
                        <span className="uppercase">{item.kind}</span>
                      </div>

                      <h3 className="text-base font-bold leading-snug">{item.title}</h3>
                      {item.specification && (
                        <p className="text-xs text-[#4b4231] leading-relaxed">{item.specification}</p>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-[#d8c38a] text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <UserAvatarBadge
                          uid={item.ownerUid}
                          almodearUid={item.ownerAlmodearUid}
                          name={item.ownerName || 'Member'}
                          members={members}
                          onSelectProfile={onSelectProfile}
                          mutedUids={mutedUids}
                          size="sm"
                          showOnlineDot
                          subtitle={sellerCtx.isOnline ? 'Online' : 'Offline'}
                        />
                        <span className="font-mono-tabular font-bold shrink-0">
                          {item.priceHours}h (${usdVal})
                        </span>
                      </div>

                      {sellerLoc && (
                        <div className="flex items-center gap-1 text-[11px] text-[#5a4e36]">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{sellerLoc}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-[#5a4e36]">
                        <span>
                          Inventory: <strong className="font-mono-tabular">{item.inventory}</strong>
                        </span>
                        <span>
                          Sales Count: <strong className="font-mono-tabular">{item.salesCount}</strong>
                        </span>
                        <span>
                          {item.subscriptionInterval && item.subscriptionInterval !== 'none'
                            ? `Sub: ${item.subscriptionInterval}`
                            : item.allowInstallments
                              ? `Up to ${item.installmentCount || 3}x inst.`
                              : 'One-Time'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        {isOwn ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="w-full py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Item & Inventory</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={item.inventory <= 0}
                            onClick={() => {
                              setError(null);
                              setQuantity(1);
                              setPaymentMode('one_time');
                              setCheckoutItem(item);
                            }}
                            className="w-full gold-accent-btn py-2 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>{item.inventory > 0 ? 'Order from Menu' : 'Out of Inventory'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ORDERS, DELIVERY SERVICE UNFOLD & MANDATORY CONFIRMATION */}
      {activeTab === 'orders' && (
        <section className="space-y-3">
          {orders.length === 0 ? (
            <div className="gold-container-muted rounded-xl p-6 text-sm">
              No menu orders yet. Order an item from the Menu tab to track inventory payment, select area delivery services, and confirm receipt here.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const isBuyer = userProfile?.uid === order.buyerUid;
                const delivery = deliveries.find((d) => d.orderId === order.id);
                const isDeliveryUnfolded = expandedDeliveryOrderId === order.id;
                const areaDistrict = userProfile?.district || refDistrict;
                const areaCity = userProfile?.city || refCity;
                const areaCountry = userProfile?.country || refCountry;
                const areaLogistics = logisticsServices.filter(
                  (svc) =>
                    svc.isOnline &&
                    svc.providerUid !== userProfile?.uid &&
                    matchesLogisticsAreaScope(svc, areaDistrict, areaCity, areaCountry)
                );

                return (
                  <article
                    key={order.id}
                    className="gold-container rounded-xl p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular font-bold px-2 py-0.5 rounded bg-white border border-[#d8c38a]">
                            {order.itemNumber}
                          </span>
                          <span className="text-sm font-bold">{order.itemTitle}</span>
                          <span className="font-mono-tabular">× {order.quantity}</span>
                          <span className="uppercase px-2 py-0.5 rounded bg-white/80 font-semibold">
                            {order.paymentMode.replace('_', ' ')}
                          </span>
                        </div>
                        {order.itemSpecification && (
                          <p className="text-[#4b4231]">{order.itemSpecification}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[#5a4e36]">
                          <UserAvatarBadge
                            uid={order.buyerUid}
                            almodearUid={order.buyerAlmodearUid}
                            name={order.buyerName}
                            members={members}
                            onSelectProfile={onSelectProfile}
                            size="xs"
                            subtitle="Buyer"
                          />
                          <span aria-hidden="true">→</span>
                          <UserAvatarBadge
                            uid={order.sellerUid}
                            almodearUid={order.sellerAlmodearUid}
                            name={order.sellerName}
                            members={members}
                            onSelectProfile={onSelectProfile}
                            size="xs"
                            subtitle="Seller"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <div className="font-mono-tabular font-bold text-sm">
                            {order.totalHours}h (${(order.usdEquivalent || 0).toFixed(2)})
                          </div>
                          <div className="uppercase text-[11px] font-semibold">
                            {order.status.replace('_', ' ')}
                          </div>
                        </div>

                        {isBuyer && !delivery && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDeliveryOrderId(isDeliveryUnfolded ? null : order.id)
                            }
                            className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Truck className="w-4 h-4 text-[#8a681c]" />
                            <span>{isDeliveryUnfolded ? 'Hide Delivery' : 'Delivery Service'}</span>
                          </button>
                        )}

                        {isBuyer && order.status === 'awaiting_confirmation' && (
                          <button
                            type="button"
                            onClick={() => void onConfirmOrder(order)}
                            className="gold-accent-btn px-3.5 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <PackageCheck className="w-4 h-4" />
                            <span>Confirm Received</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Unfolded Area Delivery Services & Prices */}
                    {isDeliveryUnfolded && !delivery && (
                      <div className="bg-white rounded-xl border border-[#d8c38a] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">
                            Available Area Delivery Services ({areaDistrict || areaCity || areaCountry || 'All Areas'})
                          </span>
                          <span className="text-[11px] text-[#5a4e36]">
                            {areaLogistics.length} carriers available
                          </span>
                        </div>
                        {areaLogistics.length === 0 ? (
                          <p className="text-[#5a4e36]">
                            No online delivery providers cover this area yet. Add one in the Logistics section.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {areaLogistics.map((svc) => {
                              const delUsd = Number(
                                (svc.priceHours * getTierUsdRate('medium', hourRates)).toFixed(2)
                              );
                              return (
                                <div
                                  key={svc.id}
                                  className="rounded-lg border border-[#d8c38a] bg-[#fbf8ef] p-3 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="font-bold truncate">{svc.title}</div>
                                    <div className="text-[11px] text-[#5a4e36]">
                                      {svc.providerName} ({svc.providerType}) ·{' '}
                                      <span className="uppercase">{svc.scope}</span>
                                    </div>
                                    <div className="text-[11px] text-[#5a4e36] truncate">
                                      Items: {svc.itemTypes}
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0 space-y-1">
                                    <div className="font-mono-tabular font-bold">
                                      {svc.priceHours}h (${delUsd})
                                    </div>
                                    {onRequestDelivery && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          setError(null);
                                          try {
                                            await onRequestDelivery(order, svc);
                                            setExpandedDeliveryOrderId(null);
                                            setFeedback(
                                              `Selected delivery carrier "${svc.providerName}" for ${order.itemNumber}.`
                                            );
                                          } catch (err) {
                                            setError(
                                              extractFriendlyErrorMessage(
                                                err,
                                                'Unable to request delivery service.'
                                              )
                                            );
                                          }
                                        }}
                                        className="gold-accent-btn px-2.5 py-1 rounded font-semibold cursor-pointer"
                                      >
                                        Select Delivery
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Active Delivery Settlement Row */}
                    {delivery && (
                      <div className="bg-white rounded-xl border border-[#d8c38a] p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Truck className="w-4 h-4 text-[#8a681c]" />
                          <span>
                            Delivery by <strong>{delivery.carrierName}</strong> ({delivery.providerType}) ·{' '}
                            <strong className="font-mono-tabular">{delivery.priceHours}h</strong>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {delivery.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Service is Completed</span>
                            </span>
                          ) : (
                            <span className="uppercase font-semibold px-2 py-1 rounded bg-[#fbf8ef] border border-[#d8c38a]">
                              Delivery: {delivery.status.replace('_', ' ')}
                            </span>
                          )}

                          {isBuyer &&
                            !delivery.buyerPaid &&
                            delivery.status !== 'completed' &&
                            delivery.status !== 'cancelled' &&
                            onPayDelivery && (
                              <button
                                type="button"
                                onClick={() => void onPayDelivery(delivery)}
                                className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                              >
                                Pay Delivery ({delivery.priceHours}h)
                              </button>
                            )}

                          {userProfile?.uid === delivery.carrierUid &&
                            (delivery.status === 'delivered' || delivery.status === 'payment_sent') &&
                            onConfirmDeliveryPayment && (
                              <button
                                type="button"
                                onClick={() => void onConfirmDeliveryPayment(delivery)}
                                className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Confirm Payment Received</span>
                              </button>
                            )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: SUBSCRIPTIONS & 4-HOUR PLATFORM FEE */}
      {activeTab === 'subscriptions' && (
        <section className="space-y-4">
          {/* Platform Monthly Fee Card */}
          <div className="gold-container rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-[#8a681c]" />
                <h2 className="text-base font-semibold">
                  Almodear Platform Network Fee ({platformMonthlyHours} Hours / Month)
                </h2>
              </div>
              <p className="text-xs text-[#5a4e36]">
                Standard platform contribution is {platformMonthlyHours} service hours per month (adjustable by Admin). You may cancel any subscription from the next due payment.
              </p>
            </div>

            {!platformSub || platformSub.status === 'cancelled' ? (
              <button
                type="button"
                onClick={() =>
                  isSignedIn ? void onActivatePlatformFeeSub() : onRequireSignIn()
                }
                className="gold-accent-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Activate {platformMonthlyHours}h/mo Subscription
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase px-2.5 py-1 rounded bg-white border border-[#d8c38a]">
                  {platformSub.status.replace(/_/g, ' ')}
                </span>
                {platformSub.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => void onCancelSubscription(platformSub)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#d8c38a] text-xs font-semibold text-[#991b1b] cursor-pointer"
                  >
                    Cancel Next Due
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-semibold">Active & Scheduled Subscriptions</h3>
            {subscriptions.length === 0 ? (
              <div className="gold-container-muted rounded-xl p-6 text-sm">
                No active subscriptions found under your UID.
              </div>
            ) : (
              subscriptions.map((sub) => (
                <article
                  key={sub.id}
                  className="gold-container-muted rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-sm">
                      {sub.title}{' '}
                      {sub.itemNumber && (
                        <span className="font-mono-tabular text-xs text-[#8a681c]">({sub.itemNumber})</span>
                      )}
                    </div>
                    <div className="text-[#5a4e36] flex flex-wrap items-center gap-2 mt-1">
                      {sub.providerUid && sub.providerUid !== 'almodear_platform' && (
                        <UserAvatarBadge
                          uid={sub.providerUid}
                          almodearUid={sub.providerAlmodearUid}
                          name={sub.providerName}
                          members={members}
                          onSelectProfile={onSelectProfile}
                          size="xs"
                          subtitle="Provider"
                        />
                      )}
                      <span>
                        Interval: <strong className="capitalize">{sub.interval}</strong> ·{' '}
                        <strong className="font-mono-tabular">{sub.hoursPerCycle}h/cycle</strong> · Next Due:{' '}
                        <span className="font-mono-tabular">{sub.nextDueDate || 'Scheduled'}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="uppercase font-semibold px-2.5 py-1 rounded bg-white border border-[#d8c38a]">
                      {sub.status.replace(/_/g, ' ')}
                    </span>
                    {sub.status === 'active' && sub.subscriberUid === userProfile?.uid && (
                      <button
                        type="button"
                        onClick={() => void onCancelSubscription(sub)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#d8c38a] text-[#991b1b] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel from Next Due</span>
                      </button>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {/* ADD / EDIT MENU ITEM DIALOG */}
      {addDialogOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="gold-container rounded-2xl max-w-xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingItem ? `Edit Menu Item (${editingItem.itemNumber})` : 'Add Menu Item (Auto ITEM-#)'}
              </h2>
              <button
                type="button"
                onClick={() => setAddDialogOpen(false)}
                className="p-1 rounded hover:bg-white/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Type</label>
                  <select
                    disabled={Boolean(editingItem)}
                    value={kind}
                    onChange={(e) => setKind(e.target.value as 'service' | 'product')}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
                  >
                    <option value="service">Service</option>
                    <option value="product">Product</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Item Name</label>
                  <input
                    type="text"
                    required
                    value={title}
                    maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Solar Battery Diagnostics"
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Specification & Details</label>
                <textarea
                  rows={2}
                  value={specification}
                  maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
                  onChange={(e) => setSpecification(e.target.value)}
                  placeholder="Dimensions, turnaround, deliverables, included warranty..."
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">Picture or Video Link (https://)</label>
                  <input
                    type="url"
                    value={mediaUrl}
                    maxLength={BLUEPRINT_LIMITS.MEDIA_URL_MAX}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Media Type</label>
                  <select
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value as MediaType)}
                    className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                  >
                    <option value="image">Picture</option>
                    <option value="video">Video</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Price (Hours)</label>
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    max={5000}
                    value={priceHours}
                    onChange={(e) => setPriceHours(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Available Inventory</label>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={inventory}
                    onChange={(e) => setInventory(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Subscription</label>
                  <select
                    value={subscriptionInterval}
                    onChange={(e) =>
                      setSubscriptionInterval(e.target.value as 'none' | 'monthly' | 'yearly')
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                  >
                    <option value="none">None</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowInstallments}
                    onChange={(e) => setAllowInstallments(e.target.checked)}
                    className="accent-[#c59b38]"
                  />
                  <span className="font-semibold">Allow Installments</span>
                </label>
                {allowInstallments && (
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Days / Count:</span>
                    <input
                      type="number"
                      min={1}
                      max={36}
                      value={installmentCount}
                      onChange={(e) => setInstallmentCount(Number(e.target.value))}
                      className="w-20 px-2 py-1 rounded bg-white border border-[#d8c38a] font-mono-tabular"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full gold-accent-btn py-2.5 rounded-lg font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : editingItem ? 'Save Item Changes' : 'Create Menu Item'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* CHECKOUT / ORDER DIALOG */}
      {checkoutItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="gold-container rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono-tabular text-[11px] font-bold text-[#8a681c]">
                  {checkoutItem.itemNumber}
                </span>
                <h2 className="text-base font-bold">{checkoutItem.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutItem(null)}
                className="p-1 rounded hover:bg-white/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Quantity (Max {checkoutItem.inventory})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, checkoutItem.inventory)}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) =>
                      setPaymentMode(e.target.value as 'one_time' | 'installment' | 'subscription')
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                  >
                    <option value="one_time">One-Time Payment</option>
                    {checkoutItem.allowInstallments && (
                      <option value="installment">
                        Installment ({checkoutItem.installmentCount || 4}x)
                      </option>
                    )}
                    {checkoutItem.subscriptionInterval &&
                      checkoutItem.subscriptionInterval !== 'none' && (
                        <option value="subscription">
                          Subscription ({checkoutItem.subscriptionInterval})
                        </option>
                      )}
                  </select>
                </div>
              </div>

              <div className="bg-white rounded-lg p-3 border border-[#d8c38a] space-y-1">
                <div className="flex justify-between">
                  <span>Order Total:</span>
                  <strong className="font-mono-tabular">
                    {(checkoutItem.priceHours * quantity).toFixed(2)} hours
                  </strong>
                </div>
                {proposedDailyObligation > 0 && (
                  <div className="flex justify-between">
                    <span>Added Daily Obligation:</span>
                    <strong className="font-mono-tabular">
                      +{proposedDailyObligation.toFixed(2)}h / day
                    </strong>
                  </div>
                )}
              </div>

              {exceedsHalfCap && (
                <div className="bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] rounded-lg p-2.5">
                  Daily obligation limit exceeded ({maxDailyObligationHours}h/day max). Switch Payment Mode to <strong>One-Time Payment</strong> to complete this order.
                </div>
              )}

              <button
                type="submit"
                disabled={saving || exceedsHalfCap}
                className="w-full gold-accent-btn py-2.5 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Processing Order...' : 'Pay & Submit Order for Confirmation'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
