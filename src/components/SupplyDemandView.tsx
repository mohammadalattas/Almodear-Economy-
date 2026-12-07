import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowLeftRight,
  Navigation,
  CheckCircle2,
  Calculator,
  ShoppingBag,
  MessageSquare,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  DemandTier,
  HourRatesConfig,
  ListScope,
  ListingDirection,
  ListingKind,
  MediaType,
  NetworkListing,
  ProfileTarget,
  UserProfile,
} from '../types';
import {
  JOB_DIRECTORY,
  PRODUCT_DIRECTORY,
  SERVICE_DIRECTORY,
  computeScopeHourValue,
  getTierLabel,
  getTierUsdRate,
  isSafeHttpUrl,
  matchesListScope,
} from '../data/catalog';
import { UserAvatarBadge } from './UserAvatarBadge';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';

interface SupplyDemandViewProps {
  listings: NetworkListing[];
  members: UserProfile[];
  hourRates: HourRatesConfig;
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  searchQuery: string;
  onCreateListing: (payload: Omit<NetworkListing, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteListing: (listingId: string) => Promise<void>;
  onToggleListingOnline: (listing: NetworkListing) => Promise<void>;
  onSelectForSession: (listing: NetworkListing) => void;
  onOpenSellerMenu: (ownerUid: string, ownerName: string, ownerAlmodearUid: string) => void;
  onMessageOwner: (ownerUid: string, ownerName: string, ownerAlmodearUid: string) => void;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

export function SupplyDemandView({
  listings,
  members,
  hourRates,
  userProfile,
  isSignedIn,
  searchQuery,
  onCreateListing,
  onDeleteListing,
  onToggleListingOnline,
  onSelectForSession,
  onOpenSellerMenu,
  onMessageOwner,
  onSelectProfile,
  onRequireSignIn,
}: SupplyDemandViewProps) {
  const [activeKind, setActiveKind] = useState<'all' | ListingKind>('all');
  const [formKind, setFormKind] = useState<ListingKind>('service');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | ListScope>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'online' | 'offline'>('all');

  // Reference area for scope filtering
  const [refDistrict, setRefDistrict] = useState(userProfile?.district || 'Al Olaya');
  const [refCity, setRefCity] = useState(userProfile?.city || 'Riyadh');
  const [refCountry, setRefCountry] = useState(userProfile?.country || 'Saudi Arabia');

  // Form state
  const [direction, setDirection] = useState<ListingDirection>('supply');
  const [selectedPreset, setSelectedPreset] = useState<string>(SERVICE_DIRECTORY[0]);
  const [customTitle, setCustomTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<ListScope>('district');
  const [district, setDistrict] = useState(userProfile?.district || 'Al Olaya');
  const [city, setCity] = useState(userProfile?.city || 'Riyadh');
  const [country, setCountry] = useState(userProfile?.country || 'Saudi Arabia');
  const [lat, setLat] = useState(userProfile?.lat || 24.7136);
  const [lng, setLng] = useState(userProfile?.lng || 46.6753);
  const [demandTier, setDemandTier] = useState<DemandTier>('medium');
  const [schedule, setSchedule] = useState('Sun–Thu · 09:00–17:00');
  const [adTitle, setAdTitle] = useState('');
  const [adDescription, setAdDescription] = useState('');
  const [adMediaUrl, setAdMediaUrl] = useState('');
  const [adMediaType, setAdMediaType] = useState<MediaType>('image');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutedUids = userProfile?.mutedUids || [];

  useEffect(() => {
    if (userProfile) {
      if (userProfile.district) {
        setRefDistrict(userProfile.district);
        setDistrict(userProfile.district);
      }
      if (userProfile.city) {
        setRefCity(userProfile.city);
        setCity(userProfile.city);
      }
      if (userProfile.country) {
        setRefCountry(userProfile.country);
        setCountry(userProfile.country);
      }
    }
  }, [userProfile]);

  const directoryOptions = useMemo(() => {
    if (formKind === 'service') return SERVICE_DIRECTORY;
    if (formKind === 'product') return PRODUCT_DIRECTORY;
    return JOB_DIRECTORY;
  }, [formKind]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(['Service', 'Product', 'Job']);
    for (const l of listings) {
      if (l.category) set.add(l.category);
    }
    return Array.from(set).sort();
  }, [listings]);

  const geoOptions = useMemo(() => {
    const countries = new Set<string>();
    const cities = new Set<string>();
    const districts = new Set<string>();
    for (const l of listings) {
      if (l.country) countries.add(l.country);
      if (l.city) cities.add(l.city);
      if (l.district) districts.add(l.district);
    }
    for (const m of members) {
      if (m.country) countries.add(m.country);
      if (m.city) cities.add(m.city);
      if (m.district) districts.add(m.district);
    }
    return {
      countries: Array.from(countries).sort(),
      cities: Array.from(cities).sort(),
      districts: Array.from(districts).sort(),
    };
  }, [listings, members]);

  const handleKindChange = (kind: 'all' | ListingKind) => {
    setActiveKind(kind);
    if (kind !== 'all') {
      setFormKind(kind);
      const first =
        kind === 'service'
          ? SERVICE_DIRECTORY[0]
          : kind === 'product'
            ? PRODUCT_DIRECTORY[0]
            : JOB_DIRECTORY[0];
      setSelectedPreset(first);
      setCustomTitle('');
    }
  };

  const handleFormKindChange = (kind: ListingKind) => {
    setFormKind(kind);
    const first =
      kind === 'service'
        ? SERVICE_DIRECTORY[0]
        : kind === 'product'
          ? PRODUCT_DIRECTORY[0]
          : JOB_DIRECTORY[0];
    setSelectedPreset(first);
    setCustomTitle('');
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setLat(Number(pos.coords.latitude.toFixed(5)));
      setLng(Number(pos.coords.longitude.toFixed(5)));
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }

    const title = (customTitle.trim() || selectedPreset).slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
    if (title.length < 2) return;

    const cleanMedia = adMediaUrl.trim().slice(0, BLUEPRINT_LIMITS.MEDIA_URL_MAX);

    const numLat = Number(lat);
    const numLng = Number(lng);
    if (
      !Number.isFinite(numLat) ||
      !Number.isFinite(numLng) ||
      numLat < -90 ||
      numLat > 90 ||
      numLng < -180 ||
      numLng > 180
    ) {
      setErrorMsg('Enter valid coordinates (Latitude -90..90, Longitude -180..180).');
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onCreateListing({
        ownerUid: userProfile.uid,
        ownerAlmodearUid: userProfile.almodearUid,
        ownerName: userProfile.displayName.slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        kind: formKind,
        direction,
        title,
        description: description.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        category: formKind === 'service' ? 'Service' : formKind === 'product' ? 'Product' : 'Job',
        scope,
        district: district.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        city: city.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        country: country.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        lat: numLat,
        lng: numLng,
        demandTier,
        isOnline: true,
        availabilitySchedule: schedule.trim().slice(0, BLUEPRINT_LIMITS.SCHEDULE_MAX),
        ...(adTitle.trim() ? { adTitle: adTitle.trim().slice(0, BLUEPRINT_LIMITS.AD_TITLE_MAX) } : {}),
        ...(adDescription.trim() ? { adDescription: adDescription.trim().slice(0, BLUEPRINT_LIMITS.AD_DESC_MAX) } : {}),
        ...(isSafeHttpUrl(cleanMedia) ? { adMediaUrl: cleanMedia, adMediaType } : {}),
      });
      setCustomTitle('');
      setDescription('');
      setAdTitle('');
      setAdDescription('');
      setAdMediaUrl('');
      setFeedback(`Published "${title}" to the ${scope} network.`);
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err, 'Unable to publish network listing.'));
    } finally {
      setSubmitting(false);
    }
  };

  const scopeFormula = useMemo(
    () =>
      computeScopeHourValue(
        listings,
        scopeFilter,
        refDistrict,
        refCity,
        refCountry,
        hourRates,
        mutedUids
      ),
    [listings, scopeFilter, refDistrict, refCity, refCountry, hourRates, mutedUids]
  );

  const filteredByKind = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((item) => {
      if (activeKind !== 'all' && item.kind !== activeKind) return false;
      if (
        categoryFilter !== 'all' &&
        (item.category || '').toLowerCase() !== categoryFilter.toLowerCase() &&
        item.kind.toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      const effectiveOnline = item.isOnline && !mutedUids.includes(item.ownerUid);
      if (availabilityFilter === 'online' && !effectiveOnline) return false;
      if (availabilityFilter === 'offline' && effectiveOnline) return false;
      if (!matchesListScope(item, scopeFilter, refDistrict, refCity, refCountry)) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.category || ''} ${item.ownerName} ${item.ownerAlmodearUid} ${item.city} ${item.country}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    listings,
    activeKind,
    categoryFilter,
    availabilityFilter,
    mutedUids,
    scopeFilter,
    refDistrict,
    refCity,
    refCountry,
    searchQuery,
  ]);

  const supplyItems = filteredByKind.filter((i) => i.direction === 'supply');
  const demandItems = filteredByKind.filter((i) => i.direction === 'demand');

  // Mutual Serve-to-Be-Served Matches across all listings
  const mutualMatches = useMemo(() => {
    const allSupplies = listings.filter((l) => l.direction === 'supply');
    const allDemands = listings.filter((l) => l.direction === 'demand');
    const pairs: { supply: NetworkListing; demand: NetworkListing }[] = [];

    for (const d of allDemands) {
      const dWords = d.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
      const match = allSupplies.find(
        (s) =>
          s.ownerUid !== d.ownerUid &&
          (s.title.toLowerCase() === d.title.toLowerCase() ||
            dWords.some((w) => s.title.toLowerCase().includes(w)))
      );
      if (match) {
        pairs.push({ supply: match, demand: d });
      }
    }
    return pairs.slice(0, 6);
  }, [listings]);

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-24 md:pb-12">
      {/* Header & Category Tabs */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Supply & Demand Network</h1>
          <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
            Serve to be served without money: publish what you do, make, or offer alongside what you need.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 gold-container rounded-xl self-start flex-wrap">
          {([
            { id: 'all', label: 'All Market' },
            { id: 'service', label: 'Services' },
            { id: 'product', label: 'Products' },
            { id: 'job', label: 'Jobs' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleKindChange(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                activeKind === tab.id
                  ? 'gold-accent-btn'
                  : 'text-[#1a1610] dark:text-[#f6f6f7] hover:bg-[#efe7cf]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Almodear Hour Value Formula Strip */}
      <section className="gold-container rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-[#8a681c]" />
          <div>
            <div className="font-semibold">
              Almodear Hour Value Formula ({scopeFilter === 'all' ? 'All Scopes' : scopeFilter.toUpperCase()})
            </div>
            <div className="text-[#5a4e36]">
              Demand Ratio = Requests ({scopeFormula.requestsCount}) ÷ Available Providers ({scopeFormula.availableProvidersCount}) ={' '}
              <strong className="font-mono-tabular">{scopeFormula.demandRatio}</strong>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-white px-3 py-1.5 rounded-lg border border-[#d8c38a]">
            Class: <strong>{scopeFormula.serviceClass}</strong>
          </div>
          <div className="bg-white px-3 py-1.5 rounded-lg border border-[#d8c38a] font-mono-tabular font-bold">
            ${scopeFormula.hourEquivalentUsd} USD / hr
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl px-4 py-3 text-xs font-semibold bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]">
          {errorMsg}
        </div>
      )}

      {/* Add Supply or Demand Form */}
      <section className="gold-container rounded-xl p-5 lg:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">
              {formKind === 'service' && 'Add Service You Do (Supply) or Need (Demand)'}
              {formKind === 'product' && 'Add Product You Make (Supply) or Want (Demand)'}
              {formKind === 'job' && 'Add Job You Offer (Supply) or Want (Demand)'}
            </h2>
            {activeKind === 'all' && (
              <div className="flex items-center gap-1 p-0.5 bg-white rounded-lg border border-[#d8c38a]">
                {(['service', 'product', 'job'] as const).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => handleFormKindChange(fk)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                      formKind === fk ? 'gold-accent-btn' : 'text-[#1a1610] dark:text-[#f6f6f7]'
                    }`}
                  >
                    {fk}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-white rounded-lg border border-[#d8c38a]">
            <button
              type="button"
              onClick={() => setDirection('supply')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                direction === 'supply' ? 'gold-accent-btn' : 'text-[#1a1610] dark:text-[#f6f6f7]'
              }`}
            >
              {formKind === 'service' ? 'I Offer This Service' : formKind === 'product' ? 'I Make This Product' : 'I Offer This Job'}
            </button>
            <button
              type="button"
              onClick={() => setDirection('demand')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                direction === 'demand' ? 'gold-accent-btn' : 'text-[#1a1610] dark:text-[#f6f6f7]'
              }`}
            >
              {formKind === 'service' ? 'I Need This Service' : formKind === 'product' ? 'I Want This Product' : 'I Want This Job'}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Select from Directory</label>
            <select
              value={selectedPreset}
              onChange={(e) => setSelectedPreset(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-white border border-[#d8c38a] text-[#1a1610]"
            >
              {directoryOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Or Enter Custom Title</label>
            <input
              type="text"
              value={customTitle}
              maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={`Custom ${formKind} name (optional)...`}
              className="w-full px-3 py-2 rounded-lg text-sm bg-white border border-[#d8c38a] text-[#1a1610]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">List Scope</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as ListScope)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-white border border-[#d8c38a] text-[#1a1610]"
            >
              <option value="district">District (Local Neighborhood)</option>
              <option value="city">City (Outside District)</option>
              <option value="country">Country (Outside City)</option>
              <option value="global">Global (Cross-Border)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">District / City / Country</label>
            <div className="grid grid-cols-3 gap-1.5">
              <input
                type="text"
                value={district}
                maxLength={BLUEPRINT_LIMITS.GEO_NAME_MAX}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="District"
                className="px-2 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              />
              <input
                type="text"
                value={city}
                maxLength={BLUEPRINT_LIMITS.GEO_NAME_MAX}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="px-2 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              />
              <input
                type="text"
                value={country}
                maxLength={BLUEPRINT_LIMITS.GEO_NAME_MAX}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Country"
                className="px-2 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Hour Equivalent Tier & Availability
            </label>
            <div className="flex gap-2">
              <select
                value={demandTier}
                onChange={(e) => setDemandTier(e.target.value as DemandTier)}
                className="flex-1 px-2.5 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              >
                <option value="hard">Hard (${hourRates.hardUsd}/hr)</option>
                <option value="medium">Medium (${hourRates.mediumUsd}/hr)</option>
                <option value="easy">Easy (${hourRates.easyUsd}/hr)</option>
                <option value="closed">Closed (${hourRates.closedUsd}/hr)</option>
              </select>
              <input
                type="text"
                value={schedule}
                maxLength={BLUEPRINT_LIMITS.SCHEDULE_MAX}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="Hours"
                className="flex-1 px-2.5 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Map Coordinates (Lat / Lng)</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="0.0001"
                value={Number.isFinite(lat) ? lat : ''}
                onChange={(e) => setLat(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-24 px-2 py-2 rounded-lg text-xs font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610]"
              />
              <input
                type="number"
                step="0.0001"
                value={Number.isFinite(lng) ? lng : ''}
                onChange={(e) => setLng(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-24 px-2 py-2 rounded-lg text-xs font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610]"
              />
              <button
                type="button"
                onClick={handleDetectLocation}
                className="p-2 rounded-lg bg-white border border-[#d8c38a] hover:bg-[#fbf8ef] cursor-pointer"
                title="Use GPS coordinates"
              >
                <Navigation className="w-4 h-4 text-[#9e7b2f]" />
              </button>
            </div>
          </div>

          {/* Optional Editable Map Card Ad */}
          <div>
            <label className="block text-xs font-semibold mb-1">Map Pin Hover Ad Title (Optional)</label>
            <input
              type="text"
              value={adTitle}
              maxLength={BLUEPRINT_LIMITS.AD_TITLE_MAX}
              onChange={(e) => setAdTitle(e.target.value)}
              placeholder="e.g. Same-Day Solar Inspection"
              className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Ad Picture or Video Link (https://)</label>
            <div className="flex gap-1.5">
              <input
                type="url"
                value={adMediaUrl}
                maxLength={BLUEPRINT_LIMITS.MEDIA_URL_MAX}
                onChange={(e) => setAdMediaUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 px-2.5 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              />
              <select
                value={adMediaType}
                onChange={(e) => setAdMediaType(e.target.value as MediaType)}
                className="px-2 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              >
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Ad Short Pitch (Optional)</label>
            <input
              type="text"
              value={adDescription}
              maxLength={BLUEPRINT_LIMITS.AD_DESC_MAX}
              onChange={(e) => setAdDescription(e.target.value)}
              placeholder="Visible when hovering map pin..."
              className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-3 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold mb-1">Details / Conditions</label>
              <input
                type="text"
                value={description}
                maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe capabilities, tools, quality standards, or requirements..."
                className="w-full px-3 py-2 rounded-lg text-sm bg-white border border-[#d8c38a] text-[#1a1610]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="gold-accent-btn px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? 'Publishing...' : 'Publish to Network'}</span>
            </button>
          </div>
        </form>

        {feedback && (
          <div className="flex items-center gap-2 text-xs font-semibold text-[#166534] bg-white/80 px-3 py-2 rounded-lg border border-[#d8c38a]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </section>

      {/* Market Filters: Category, Area Scope & User Availability */}
      <section className="gold-container rounded-xl p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <SlidersHorizontal className="w-4 h-4 text-[#8a681c]" />
            <span>Market Filters (Categories · Area Scope · User Availability)</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[#5a4e36]">
              Showing <span className="font-mono-tabular font-semibold">{filteredByKind.length}</span>{' '}
              {activeKind === 'all' ? 'market' : activeKind} entries
            </span>
            {(activeKind !== 'all' ||
              categoryFilter !== 'all' ||
              scopeFilter !== 'all' ||
              availabilityFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setActiveKind('all');
                  setCategoryFilter('all');
                  setScopeFilter('all');
                  setAvailabilityFilter('all');
                }}
                className="px-2.5 py-1 rounded-md bg-white border border-[#d8c38a] font-semibold cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          {/* Categories Filter */}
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

          {/* Area Scope Filter */}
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

          {/* User Availability Filter */}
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

        {/* Reference District / City / Country for Area Scope Filtering */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-[#d8c38a] items-end">
          <div>
            <label className="block text-[11px] font-semibold mb-0.5 text-[#5a4e36]">Filter Country</label>
            <input
              type="text"
              list="sd-countries-list"
              value={refCountry}
              onChange={(e) => setRefCountry(e.target.value)}
              placeholder="All Countries"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
            />
            <datalist id="sd-countries-list">
              {geoOptions.countries.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-0.5 text-[#5a4e36]">Filter City</label>
            <input
              type="text"
              list="sd-cities-list"
              value={refCity}
              onChange={(e) => setRefCity(e.target.value)}
              placeholder="All Cities"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
            />
            <datalist id="sd-cities-list">
              {geoOptions.cities.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-0.5 text-[#5a4e36]">Filter District</label>
            <input
              type="text"
              list="sd-districts-list"
              value={refDistrict}
              onChange={(e) => setRefDistrict(e.target.value)}
              placeholder="All Districts"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
            />
            <datalist id="sd-districts-list">
              {geoOptions.districts.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>
          <button
            type="button"
            onClick={() => {
              setRefCountry('');
              setRefCity('');
              setRefDistrict('');
            }}
            className="px-3 py-1.5 rounded-lg bg-white border border-[#d8c38a] font-semibold cursor-pointer"
          >
            Match Any Location
          </button>
        </div>
      </section>

      {/* Dual Column Supply vs Demand Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Supply Column */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Supply List ({supplyItems.length})</h3>
            <span className="text-xs text-[#5a554c] dark:text-[#b8b3a8]">Offered by members</span>
          </div>

          {supplyItems.length === 0 ? (
            <div className="gold-container-muted rounded-xl p-6 text-sm">
              No supply items match this scope yet. Add what you offer above.
            </div>
          ) : (
            <div className="space-y-3">
              {supplyItems.map((item) => {
                const effectiveOnline = item.isOnline && !mutedUids.includes(item.ownerUid);
                return (
                  <article key={item.id} className="gold-container rounded-xl p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-[#5a4e36] flex items-center gap-1.5 flex-wrap">
                          <span className="capitalize font-semibold">{item.scope}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.district}, {item.city}, {item.country}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">${getTierUsdRate(item.demandTier, hourRates)}/hr</span>
                        </div>
                        <h4 className="text-base font-bold mt-0.5">{item.title}</h4>
                      </div>

                      {userProfile?.uid === item.ownerUid && (
                        <button
                          type="button"
                          onClick={() => void onDeleteListing(item.id)}
                          className="p-1.5 rounded-lg hover:bg-white/70 text-[#991b1b] cursor-pointer"
                          title="Remove listing"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {item.description && (
                      <p className="text-xs text-[#3b3322] leading-relaxed">{item.description}</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#d8c38a] text-xs">
                      <UserAvatarBadge
                        uid={item.ownerUid}
                        almodearUid={item.ownerAlmodearUid}
                        name={item.ownerName}
                        members={members}
                        onSelectProfile={onSelectProfile}
                        mutedUids={mutedUids}
                        size="sm"
                        showOnlineDot
                        subtitle={effectiveOnline ? 'Online' : 'Offline'}
                      />

                      <div className="flex items-center gap-1.5">
                        {userProfile?.uid === item.ownerUid ? (
                          <button
                            type="button"
                            onClick={() => void onToggleListingOnline(item)}
                            className="px-2.5 py-1 rounded-md bg-white border border-[#d8c38a] text-xs font-semibold cursor-pointer"
                          >
                            {item.isOnline ? 'Go Offline' : 'Go Online'}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenSellerMenu(item.ownerUid, item.ownerName, item.ownerAlmodearUid)
                              }
                              className="px-2 py-1 rounded-md bg-white border border-[#d8c38a] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              <span>Menu</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onMessageOwner(item.ownerUid, item.ownerName, item.ownerAlmodearUid)
                              }
                              className="px-2 py-1 rounded-md bg-white border border-[#d8c38a] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectForSession(item)}
                              className="gold-accent-btn px-3 py-1 rounded-md text-xs font-semibold cursor-pointer"
                            >
                              Request Service
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Demand Column */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Demand List ({demandItems.length})</h3>
            <span className="text-xs text-[#5a554c] dark:text-[#b8b3a8]">Needed by members</span>
          </div>

          {demandItems.length === 0 ? (
            <div className="gold-container-muted rounded-xl p-6 text-sm">
              No demand items match this scope yet. Add what you need above.
            </div>
          ) : (
            <div className="space-y-3">
              {demandItems.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl p-4 space-y-2.5 border border-[#e5decb] dark:border-[#4f4222] bg-white dark:bg-[#1b1d22]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#5a554c] dark:text-[#bdb49f] flex items-center gap-1.5 flex-wrap">
                        <span className="capitalize font-semibold">{item.scope}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.district}, {item.city}, {item.country}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getTierLabel(item.demandTier)}</span>
                      </div>
                      <h4 className="text-base font-bold mt-0.5">{item.title}</h4>
                    </div>

                    {userProfile?.uid === item.ownerUid && (
                      <button
                        type="button"
                        onClick={() => void onDeleteListing(item.id)}
                        className="p-1.5 rounded-lg hover:bg-[#fee2e2] text-[#b91c1c] cursor-pointer"
                        title="Remove listing"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {item.description && (
                    <p className="text-xs text-[#4b473f] dark:text-[#dfd9cb] leading-relaxed">{item.description}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e5decb] dark:border-[#4f4222] text-xs">
                    <UserAvatarBadge
                      uid={item.ownerUid}
                      almodearUid={item.ownerAlmodearUid}
                      name={item.ownerName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      mutedUids={mutedUids}
                      size="sm"
                      showOnlineDot
                      subtitle={item.isOnline && !mutedUids.includes(item.ownerUid) ? 'Online' : 'Offline'}
                    />

                    {userProfile?.uid !== item.ownerUid && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onMessageOwner(item.ownerUid, item.ownerName, item.ownerAlmodearUid)
                          }
                          className="px-2 py-1 rounded-md bg-white border border-[#d8c38a] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>Chat</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectForSession(item)}
                          className="gold-accent-btn px-3 py-1 rounded-md text-xs font-semibold cursor-pointer"
                        >
                          Serve Client
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Zero-Money Mutual Matching Network */}
      <section className="gold-container rounded-xl p-5 lg:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="w-5 h-5 text-[#8a681c]" aria-hidden="true" />
          <div>
            <h3 className="text-base font-semibold">Mutual Network Exchange Matches</h3>
            <p className="text-xs text-[#5a4e36]">
              Direct supply-to-demand pairings across the Almodear network enabling mutual service without cash hiring barriers.
            </p>
          </div>
        </div>

        {mutualMatches.length === 0 ? (
          <p className="text-xs text-[#5a4e36]">
            Add matching supply and demand entries to see direct network pairings.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {mutualMatches.map((pair, idx) => (
              <div
                key={`${pair.supply.id}_${pair.demand.id}_${idx}`}
                className="bg-white rounded-lg p-3.5 border border-[#d8c38a] text-xs space-y-1.5"
              >
                <div className="font-semibold text-[#1a1610]">{pair.supply.title}</div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[#5a4e36]">
                  <UserAvatarBadge
                    uid={pair.supply.ownerUid}
                    almodearUid={pair.supply.ownerAlmodearUid}
                    name={pair.supply.ownerName}
                    members={members}
                    onSelectProfile={onSelectProfile}
                    size="xs"
                    subtitle="Provider"
                  />
                  <span aria-hidden="true">→</span>
                  <UserAvatarBadge
                    uid={pair.demand.ownerUid}
                    almodearUid={pair.demand.ownerAlmodearUid}
                    name={pair.demand.ownerName}
                    members={members}
                    onSelectProfile={onSelectProfile}
                    size="xs"
                    subtitle="Requester"
                  />
                </div>
                <div className="text-[11px] text-[#6e5c31]">
                  Scope: {pair.supply.scope} · Value: ${getTierUsdRate(pair.supply.demandTier, hourRates)}/hr
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
