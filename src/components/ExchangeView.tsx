import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Coins,
  Plus,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Pause,
  Play,
  Trash2,
  ArrowRight,
  Lock,
  Send,
  XCircle,
  X,
  SlidersHorizontal,
  MapPin,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  ExchangeCurrency,
  ExchangeOffer,
  ExchangeTrade,
  ListScope,
  NetworkListing,
  ProfileTarget,
  UserProfile,
} from '../types';
import { calculateDemandRankAndCredit, matchesMemberAreaScope } from '../data/catalog';
import { UserAvatarBadge } from './UserAvatarBadge';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';

interface ExchangeViewProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  members: UserProfile[];
  listings?: NetworkListing[];
  offers: ExchangeOffer[];
  trades: ExchangeTrade[];
  purchasedHours: number;
  soldHours: number;
  searchQuery: string;
  onCreateOffer: (params: {
    hoursForSale: number;
    pricePerHour: number;
    currency: ExchangeCurrency;
    paymentMethod: string;
    paymentDetails: string;
  }) => Promise<void>;
  onToggleOfferStatus: (offer: ExchangeOffer) => Promise<void>;
  onDeleteOffer: (offerId: string) => Promise<void>;
  onCreateTrade: (params: { offer: ExchangeOffer; hoursAmount: number }) => Promise<void>;
  onBuyerMarkMoneySent: (trade: ExchangeTrade, paymentReference: string) => Promise<void>;
  onSellerConfirmMoneyReceived: (trade: ExchangeTrade) => Promise<void>;
  onCancelTrade: (trade: ExchangeTrade) => Promise<void>;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

const CURRENCIES: ExchangeCurrency[] = ['USD', 'SAR', 'EUR', 'GBP', 'AED'];

export function ExchangeView({
  userProfile,
  isSignedIn,
  members,
  listings = [],
  offers,
  trades,
  purchasedHours,
  soldHours,
  searchQuery,
  onCreateOffer,
  onToggleOfferStatus,
  onDeleteOffer,
  onCreateTrade,
  onBuyerMarkMoneySent,
  onSellerConfirmMoneyReceived,
  onCancelTrade,
  onSelectProfile,
  onRequireSignIn,
}: ExchangeViewProps) {
  // Create offer form state
  const [hoursForSale, setHoursForSale] = useState(2);
  const [pricePerHour, setPricePerHour] = useState(50);
  const [currency, setCurrency] = useState<ExchangeCurrency>('USD');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer / Instant Pay');
  const [paymentDetails, setPaymentDetails] = useState('');

  // Market Filters (Category, Currency, Area Scope, User Availability)
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | ExchangeCurrency>('ALL');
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

  // Active buy modal state
  const [buyingOffer, setBuyingOffer] = useState<ExchangeOffer | null>(null);
  const [buyHoursAmount, setBuyHoursAmount] = useState(1);

  // Payment reference drafts keyed by tradeId
  const [paymentRefs, setPaymentRefs] = useState<Record<string, string>>({});
  const [tradeFilter, setTradeFilter] = useState<'all' | 'seller' | 'buyer'>('all');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const metrics = userProfile
    ? calculateDemandRankAndCredit(userProfile, {
        purchasedHours,
        soldHours,
      })
    : null;

  const openListedByMeHours = useMemo(() => {
    if (!userProfile) return 0;
    return offers
      .filter((o) => o.sellerUid === userProfile.uid && o.status !== 'completed')
      .reduce((acc, o) => acc + o.hoursRemaining, 0);
  }, [offers, userProfile]);

  const availableToSellHours = metrics
    ? Math.max(0, Number((metrics.remainingServiceBudgetHours - openListedByMeHours).toFixed(2)))
    : 0;

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(['Service', 'Product', 'Job']);
    for (const l of listings) {
      if (l.category) set.add(l.category);
    }
    return Array.from(set).sort();
  }, [listings]);

  const resolveSellerContext = (sellerUid: string, sellerAlmodearUid?: string) => {
    const sellerMember = members.find(
      (m) => m.uid === sellerUid || (sellerAlmodearUid && m.almodearUid === sellerAlmodearUid)
    );
    const sellerListings = listings.filter(
      (l) => l.ownerUid === sellerUid || (sellerAlmodearUid && l.ownerAlmodearUid === sellerAlmodearUid)
    );
    const primaryListing = sellerListings[0];
    const district = sellerMember?.district || primaryListing?.district || '';
    const city = sellerMember?.city || primaryListing?.city || '';
    const country = sellerMember?.country || primaryListing?.country || '';
    const isOnline =
      (sellerMember ? sellerMember.isOnline : primaryListing ? primaryListing.isOnline : true) &&
      !mutedUids.includes(sellerUid);
    return { sellerMember, sellerListings, district, city, country, isOnline };
  };

  const visibleOffers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return offers.filter((o) => {
      if (o.status === 'completed' || o.hoursRemaining <= 0) return false;
      if (currencyFilter !== 'ALL' && o.currency !== currencyFilter) return false;

      const ctx = resolveSellerContext(o.sellerUid, o.sellerAlmodearUid);

      if (categoryFilter !== 'all') {
        const catLower = categoryFilter.toLowerCase();
        const hasMatch = ctx.sellerListings.some(
          (l) =>
            (l.category || '').toLowerCase() === catLower ||
            l.kind.toLowerCase() === catLower
        );
        if (!hasMatch) return false;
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

      if (!q) return true;
      const hay = `${o.sellerName} ${o.sellerAlmodearUid} ${o.currency} ${o.paymentMethod} ${ctx.city} ${ctx.country}`.toLowerCase();
      return hay.includes(q);
    });
  }, [
    offers,
    searchQuery,
    currencyFilter,
    categoryFilter,
    availabilityFilter,
    scopeFilter,
    refDistrict,
    refCity,
    refCountry,
    members,
    listings,
    mutedUids,
  ]);

  const visibleTrades = useMemo(() => {
    if (!userProfile) return [];
    return trades.filter((t) => {
      if (tradeFilter === 'seller') return t.sellerUid === userProfile.uid;
      if (tradeFilter === 'buyer') return t.buyerUid === userProfile.uid;
      return t.sellerUid === userProfile.uid || t.buyerUid === userProfile.uid;
    });
  }, [trades, tradeFilter, userProfile]);

  const pendingSellerConfirmations = useMemo(() => {
    if (!userProfile) return 0;
    return trades.filter(
      (t) =>
        t.sellerUid === userProfile.uid &&
        (t.status === 'awaiting_money' || t.status === 'money_sent')
    ).length;
  }, [trades, userProfile]);

  const handlePublishOffer = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }

    const hrs = Number(hoursForSale);
    const rate = Number(pricePerHour);
    if (!Number.isFinite(hrs) || hrs <= 0) {
      setError('Enter a valid positive number of hours to list.');
      return;
    }
    if (hrs > availableToSellHours + 0.001) {
      setError(
        `Insufficient unlocked hours: You have ${availableToSellHours.toFixed(2)}h available after active offers (${openListedByMeHours.toFixed(2)}h already listed). Serve clients or earn hours first.`
      );
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setError('Price per hour must be greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateOffer({
        hoursForSale: Number(hrs.toFixed(2)),
        pricePerHour: Number(rate.toFixed(2)),
        currency,
        paymentMethod: paymentMethod.trim().slice(0, BLUEPRINT_LIMITS.PAYMENT_METHOD_MAX),
        paymentDetails: paymentDetails.trim().slice(0, BLUEPRINT_LIMITS.PAYMENT_DETAILS_MAX),
      });
      setPaymentDetails('');
      setFeedback(`Listed ${hrs.toFixed(2)}h on Almodear Exchange at ${rate} ${currency}/hr.`);
    } catch (err) {
      setError(extractFriendlyErrorMessage(err, 'Unable to publish exchange offer.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBuyRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    if (!buyingOffer) return;

    if (
      buyingOffer.sellerUid === userProfile.uid ||
      buyingOffer.sellerAlmodearUid === userProfile.almodearUid
    ) {
      setError('Self-trading blocked: You cannot buy hours from your own Almodear UID.');
      return;
    }

    const hrs = Number(buyHoursAmount);
    if (!Number.isFinite(hrs) || hrs <= 0 || hrs > buyingOffer.hoursRemaining) {
      setError(`Requested hours must be between 0.25 and ${buyingOffer.hoursRemaining}h.`);
      return;
    }

    setSubmitting(true);
    try {
      await onCreateTrade({
        offer: buyingOffer,
        hoursAmount: Number(hrs.toFixed(2)),
      });
      setFeedback(
        `Trade opened for ${hrs.toFixed(2)}h (${(hrs * buyingOffer.pricePerHour).toFixed(2)} ${buyingOffer.currency}). Hours stay locked until ${buyingOffer.sellerName} confirms receiving the money.`
      );
      setBuyingOffer(null);
    } catch (err) {
      setError(extractFriendlyErrorMessage(err, 'Unable to create exchange trade.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-24 md:pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Almodear Exchange · Peer-to-Peer Time Market</h1>
          <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
            List your earned service hours in exchange for money. Hours never transfer until the seller explicitly confirms receiving the money.
          </p>
        </div>

        <div className="gold-container rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-2 self-start">
          <Lock className="w-4 h-4 text-[#8a681c]" />
          <span>Seller Confirmation Escrow Active</span>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="gold-container rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#5a4e36]">Available Hours to Sell</div>
          <div className="text-2xl font-bold font-mono-tabular">
            {availableToSellHours.toFixed(2)}h
          </div>
          <div className="text-[11px] text-[#6e5c31]">
            {openListedByMeHours.toFixed(2)}h currently listed
          </div>
        </div>

        <div className="gold-container rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#5a4e36]">Confirmed Bought Hours</div>
          <div className="text-2xl font-bold font-mono-tabular">
            +{purchasedHours.toFixed(2)}h
          </div>
          <div className="text-[11px] text-[#6e5c31]">Credited after seller confirmation</div>
        </div>

        <div className="gold-container rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#5a4e36]">Confirmed Sold Hours</div>
          <div className="text-2xl font-bold font-mono-tabular">
            -{soldHours.toFixed(2)}h
          </div>
          <div className="text-[11px] text-[#6e5c31]">Released after money received</div>
        </div>

        <div className="gold-container rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#5a4e36]">Pending Money Confirmations</div>
          <div className="text-2xl font-bold font-mono-tabular">
            {pendingSellerConfirmations}
          </div>
          <div className="text-[11px] text-[#6e5c31]">Awaiting seller verification</div>
        </div>
      </div>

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

      {/* List Your Earned Hours for Sale */}
      <section className="gold-container rounded-xl p-5 lg:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="w-5 h-5 text-[#8a681c]" />
            <h2 className="text-base font-semibold">Offer Your Time Value for Money</h2>
          </div>
          <span className="text-xs text-[#5a4e36]">
            Total Offer Value:{' '}
            <strong className="font-mono-tabular">
              {(Number(hoursForSale || 0) * Number(pricePerHour || 0)).toFixed(2)} {currency}
            </strong>
          </span>
        </div>

        <form onSubmit={handlePublishOffer} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs">
          <div>
            <label className="block font-semibold mb-1">Hours to Sell</label>
            <input
              type="number"
              step="0.25"
              min={0.25}
              max={10000}
              required
              value={hoursForSale}
              onChange={(e) => setHoursForSale(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular text-[#1a1610]"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Price per Hour & Currency</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={1000000}
                required
                value={pricePerHour}
                onChange={(e) => setPricePerHour(Number(e.target.value))}
                className="flex-1 px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular text-[#1a1610]"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as ExchangeCurrency)}
                className="px-2 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold text-[#1a1610]"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Accepted Payment Method</label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.PAYMENT_METHOD_MAX}
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              placeholder="Bank Transfer, STC Pay, Cash..."
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Payout Instructions (Optional)</label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.PAYMENT_DETAILS_MAX}
              value={paymentDetails}
              onChange={(e) => setPaymentDetails(e.target.value)}
              placeholder="Account memo / meetup note..."
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="gold-accent-btn py-2.5 px-4 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Listing...' : 'List Exchange Offer'}</span>
          </button>
        </form>
      </section>

      {/* Open P2P Time-for-Money Marketplace */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Open Exchange Offers ({visibleOffers.length})</h2>
          <span className="text-xs text-[#5a554c] dark:text-[#b8b3a8]">
            Click any member&apos;s avatar or name to inspect their full profile
          </span>
        </div>

        {/* Market Filters Panel */}
        <div className="gold-container rounded-xl p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <SlidersHorizontal className="w-4 h-4 text-[#8a681c]" />
              <span>Market Filters (Categories · Area Scope · User Availability)</span>
            </div>
            {(categoryFilter !== 'all' ||
              currencyFilter !== 'ALL' ||
              scopeFilter !== 'all' ||
              availabilityFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setCurrencyFilter('ALL');
                  setScopeFilter('all');
                  setAvailabilityFilter('all');
                }}
                className="px-2.5 py-1 rounded-md bg-white border border-[#d8c38a] font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block font-semibold mb-1 text-[#5a4e36]">Seller Category</label>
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
              <label className="block font-semibold mb-1 text-[#5a4e36]">Currency</label>
              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value as 'ALL' | ExchangeCurrency)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
              >
                <option value="ALL">All Currencies</option>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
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
                  { id: 'all', label: 'All' },
                  { id: 'online', label: 'Available' },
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
        </div>

        {visibleOffers.length === 0 ? (
          <div className="gold-container-muted rounded-xl p-6 text-sm">
            No open exchange offers match your category, scope, or availability filters right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleOffers.map((offer) => {
              const isOwn = userProfile?.uid === offer.sellerUid;
              const isPaused = offer.status === 'paused';
              const sellerCtx = resolveSellerContext(offer.sellerUid, offer.sellerAlmodearUid);
              const sellerLoc = [sellerCtx.district, sellerCtx.city, sellerCtx.country]
                .filter(Boolean)
                .join(', ');
              return (
                <article
                  key={offer.id}
                  className="gold-container rounded-xl p-4 flex flex-col justify-between space-y-3 text-xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <UserAvatarBadge
                        uid={offer.sellerUid}
                        almodearUid={offer.sellerAlmodearUid}
                        name={offer.sellerName}
                        members={members}
                        onSelectProfile={onSelectProfile}
                        mutedUids={mutedUids}
                        size="md"
                        showOnlineDot
                        subtitle={sellerCtx.isOnline ? 'Online' : 'Offline'}
                      />
                      <span
                        className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded border ${
                          isPaused
                            ? 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]'
                            : 'bg-white text-[#166534] border-[#d8c38a]'
                        }`}
                      >
                        {offer.status}
                      </span>
                    </div>

                    {sellerLoc && (
                      <div className="flex items-center gap-1 text-[11px] text-[#5a4e36]">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{sellerLoc}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 bg-white rounded-lg p-3 border border-[#d8c38a]">
                      <div>
                        <div className="text-[10px] text-[#5a4e36]">Hours Available</div>
                        <div className="text-base font-bold font-mono-tabular">
                          {offer.hoursRemaining}h{' '}
                          <span className="text-[11px] font-normal text-[#6e5c31]">
                            / {offer.hoursForSale}h
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-[#5a4e36]">Price per Hour</div>
                        <div className="text-base font-bold font-mono-tabular">
                          {offer.pricePerHour} {offer.currency}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1 text-[#4b4231]">
                      <div>
                        Method: <strong>{offer.paymentMethod}</strong>
                      </div>
                      {offer.paymentDetails && (
                        <p className="text-[11px] leading-relaxed">{offer.paymentDetails}</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#d8c38a] flex items-center gap-2">
                    {isOwn ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void onToggleOfferStatus(offer)}
                          className="flex-1 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          {isPaused ? (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              <span>Reopen</span>
                            </>
                          ) : (
                            <>
                              <Pause className="w-3.5 h-3.5" />
                              <span>Pause</span>
                            </>
                          )}
                        </button>
                        {!offer.id.startsWith('seed_') && (
                          <button
                            type="button"
                            onClick={() => void onDeleteOffer(offer.id)}
                            className="p-2 rounded-lg bg-white border border-[#d8c38a] text-[#991b1b] cursor-pointer"
                            title="Delete Offer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isPaused}
                        onClick={() => {
                          if (!isSignedIn) {
                            onRequireSignIn();
                            return;
                          }
                          setError(null);
                          setBuyHoursAmount(Math.min(2, offer.hoursRemaining));
                          setBuyingOffer(offer);
                        }}
                        className="w-full gold-accent-btn py-2 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>{isPaused ? 'Paused by Seller' : 'Buy Hours with Money'}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Active & Past Escrow Trades */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">My P2P Exchange Trades ({visibleTrades.length})</h2>
            <p className="text-xs text-[#5a554c] dark:text-[#b8b3a8]">
              Seller confirmation is mandatory before hours transfer to the buyer&apos;s Almodear balance.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 gold-container rounded-xl text-xs">
            {([
              { id: 'all', label: 'All Trades' },
              { id: 'seller', label: 'Selling Hours' },
              { id: 'buyer', label: 'Buying Hours' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTradeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  tradeFilter === tab.id ? 'gold-accent-btn' : 'text-[#1a1610]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {!isSignedIn ? (
          <div className="gold-container-muted rounded-xl p-6 text-sm flex flex-wrap items-center justify-between gap-3">
            <span>Sign in to buy time hours or manage your P2P exchange confirmations.</span>
            <button
              type="button"
              onClick={onRequireSignIn}
              className="gold-accent-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Sign In with Google
            </button>
          </div>
        ) : visibleTrades.length === 0 ? (
          <div className="gold-container-muted rounded-xl p-6 text-sm">
            No P2P exchange trades yet. Choose an offer above to initiate a money-for-hours trade.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleTrades.map((trade) => {
              const isSeller = userProfile?.uid === trade.sellerUid;
              const isBuyer = userProfile?.uid === trade.buyerUid;
              return (
                <article
                  key={trade.id}
                  className="gold-container rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <UserAvatarBadge
                        uid={trade.sellerUid}
                        almodearUid={trade.sellerAlmodearUid}
                        name={trade.sellerName}
                        members={members}
                        onSelectProfile={onSelectProfile}
                        subtitle="Seller"
                      />
                      <ArrowRight className="w-4 h-4 text-[#8a681c] shrink-0" />
                      <UserAvatarBadge
                        uid={trade.buyerUid}
                        almodearUid={trade.buyerAlmodearUid}
                        name={trade.buyerName}
                        members={members}
                        onSelectProfile={onSelectProfile}
                        subtitle="Buyer"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="bg-white px-3 py-1.5 rounded-lg border border-[#d8c38a] font-mono-tabular font-bold">
                        {trade.hoursAmount}h ↔ {trade.moneyAmount.toFixed(2)} {trade.currency}
                      </div>
                      <span
                        className={`uppercase text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                          trade.status === 'completed'
                            ? 'bg-[#ecfdf5] text-[#065f46] border-[#a7f3d0]'
                            : trade.status === 'cancelled'
                              ? 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]'
                              : 'bg-white text-[#8a681c] border-[#d8c38a]'
                        }`}
                      >
                        {trade.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Escrow Gate Status */}
                  <div className="bg-white/85 rounded-lg px-3 py-2 border border-[#e4d5ab] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span>
                      {trade.sellerConfirmedMoney && trade.status === 'completed' ? (
                        <strong className="text-[#166534]">
                          Money Confirmed by Seller · {trade.hoursAmount}h transferred to {trade.buyerName}.
                        </strong>
                      ) : trade.status === 'cancelled' ? (
                        <strong className="text-[#991b1b]">
                          Trade Cancelled · 0h transferred.
                        </strong>
                      ) : (
                        <strong className="text-[#8a681c]">
                          Hours Held (0h transferred yet) · Waiting for{' '}
                          {trade.status === 'awaiting_money'
                            ? 'buyer payment & seller confirmation'
                            : 'seller to confirm receiving the money'}
                          .
                        </strong>
                      )}
                    </span>
                    {trade.paymentReference && (
                      <span className="font-mono-tabular text-[#4b4231]">
                        Ref: <strong>{trade.paymentReference}</strong>
                      </span>
                    )}
                  </div>

                  {/* Role-specific Escrow Actions */}
                  {isBuyer && trade.status === 'awaiting_money' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.PAYMENT_DETAILS_MAX}
                        value={paymentRefs[trade.id] || ''}
                        onChange={(e) =>
                          setPaymentRefs((prev) => ({ ...prev, [trade.id]: e.target.value }))
                        }
                        placeholder="Enter transfer reference / receipt note..."
                        className="flex-1 px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void onBuyerMarkMoneySent(
                            trade,
                            (paymentRefs[trade.id] || 'Payment sent').trim()
                          )
                        }
                        className="gold-accent-btn px-4 py-2 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Mark Money Sent</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onCancelTrade(trade)}
                        className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#991b1b] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}

                  {isSeller && (trade.status === 'awaiting_money' || trade.status === 'money_sent') && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#5a4e36]">
                        {trade.buyerMarkedPaid
                          ? 'Buyer marked money as sent. Verify receipt in your account before releasing hours.'
                          : 'Awaiting buyer money transfer. Only click confirm once you have received the funds.'}
                      </span>
                      <div className="flex items-center gap-2 ml-auto">
                        {trade.status === 'awaiting_money' && (
                          <button
                            type="button"
                            onClick={() => void onCancelTrade(trade)}
                            className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#991b1b] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onSellerConfirmMoneyReceived(trade)}
                          className="gold-accent-btn px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Confirm Money Received &amp; Release Hours</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Buy Hours Modal */}
      {buyingOffer && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setBuyingOffer(null)}
        >
          <div
            className="gold-container rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Buy Time Hours from Seller</h3>
              <button
                type="button"
                onClick={() => setBuyingOffer(null)}
                className="p-1 rounded hover:bg-white/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <UserAvatarBadge
              uid={buyingOffer.sellerUid}
              almodearUid={buyingOffer.sellerAlmodearUid}
              name={buyingOffer.sellerName}
              members={members}
              onSelectProfile={onSelectProfile}
              size="md"
              subtitle={`${buyingOffer.pricePerHour} ${buyingOffer.currency}/hr`}
            />

            <form onSubmit={handleConfirmBuyRequest} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">
                  Hours to Purchase (Max {buyingOffer.hoursRemaining}h)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={0.25}
                  max={buyingOffer.hoursRemaining}
                  required
                  value={buyHoursAmount}
                  onChange={(e) => setBuyHoursAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular"
                />
              </div>

              <div className="bg-white rounded-lg p-3 border border-[#d8c38a] space-y-1">
                <div className="flex justify-between">
                  <span>Money to Send Seller:</span>
                  <strong className="font-mono-tabular">
                    {(Number(buyHoursAmount || 0) * buyingOffer.pricePerHour).toFixed(2)}{' '}
                    {buyingOffer.currency}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Payment Method:</span>
                  <strong>{buyingOffer.paymentMethod}</strong>
                </div>
              </div>

              <p className="text-[11px] text-[#5a4e36] leading-relaxed">
                Escrow Rule: Creating this trade does <strong>not</strong> transfer hours yet. Hours transfer to your Almodear balance only after the seller confirms receiving your money.
              </p>

              <button
                type="submit"
                disabled={submitting}
                className="w-full gold-accent-btn py-2.5 rounded-lg font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Opening Trade...' : 'Lock Trade & Proceed to Pay Seller'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
