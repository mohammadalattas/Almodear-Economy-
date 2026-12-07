import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  ColorScheme,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
  Navigation as NavigationIcon,
  Clock,
  MapPin,
  Search,
  AlertTriangle,
  ShoppingBag,
  MessageSquare,
  Calculator,
  Megaphone,
} from 'lucide-react';
import {
  DemandTier,
  HourRatesConfig,
  ListScope,
  ListingDirection,
  ListingKind,
  NetworkListing,
  ProfileTarget,
  UserProfile,
} from '../types';
import {
  computeScopeHourValue,
  getTierUsdRate,
  isSafeHttpUrl,
  matchesListScope,
} from '../data/catalog';
import { UserAvatarBadge } from './UserAvatarBadge';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

interface MapExplorerProps {
  listings: NetworkListing[];
  members: UserProfile[];
  hourRates: HourRatesConfig;
  theme: 'light' | 'dark';
  searchQuery: string;
  userProfile: UserProfile | null;
  onActionServeOrRequest: (listing: NetworkListing) => void;
  onOpenReportModal: (listing: NetworkListing) => void;
  onOpenSellerMenu: (ownerUid: string, ownerName: string, ownerAlmodearUid: string) => void;
  onMessageOwner: (ownerUid: string, ownerName: string, ownerAlmodearUid: string) => void;
  onSelectProfile: (target: ProfileTarget) => void;
  onNavigateAddListing: () => void;
}

interface MarkerWithInfoProps {
  listing: NetworkListing;
  effectiveOnline: boolean;
  isSelected: boolean;
  onSelect: (listing: NetworkListing, marker: google.maps.marker.AdvancedMarkerElement) => void;
  onHoverChange: (listing: NetworkListing | null) => void;
}

function ListingAdvancedMarker({
  listing,
  effectiveOnline,
  isSelected,
  onSelect,
  onHoverChange,
}: MarkerWithInfoProps) {
  const [markerEl, setMarkerEl] = useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const markerRef = useCallback((m: google.maps.marker.AdvancedMarkerElement | null) => {
    setMarkerEl(m);
  }, []);

  const isSupply = listing.direction === 'supply';
  const pinBackground = isSelected
    ? '#a77f22'
    : !effectiveOnline
      ? '#6b7280'
      : isSupply
        ? '#c59b38'
        : '#2c2f36';
  const pinBorder = isSupply ? '#7c5d16' : '#c59b38';

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: listing.lat, lng: listing.lng }}
      title={`${listing.title} — ${listing.ownerName} (${listing.ownerAlmodearUid})`}
      zIndex={isSelected ? 1000 : isSupply ? 20 : 10}
      onClick={() => {
        if (markerEl) {
          onSelect(listing, markerEl);
        }
      }}
    >
      <div
        onMouseEnter={() => onHoverChange(listing)}
        onMouseLeave={() => onHoverChange(null)}
        className="cursor-pointer"
      >
        <Pin
          background={pinBackground}
          borderColor={pinBorder}
          glyphColor="#ffffff"
          scale={isSelected ? 1.2 : 1.0}
        />
      </div>
    </AdvancedMarker>
  );
}

function AdMediaFrame({
  adTitle,
  adDescription,
  adMediaUrl,
  adMediaType,
  ownerName,
  ownerAlmodearUid,
}: {
  adTitle?: string;
  adDescription?: string;
  adMediaUrl?: string;
  adMediaType?: 'image' | 'video';
  ownerName: string;
  ownerAlmodearUid: string;
}) {
  const safeUrl = isSafeHttpUrl(adMediaUrl) ? adMediaUrl!.trim() : null;
  if (!adTitle && !adDescription && !safeUrl) return null;

  return (
    <div className="rounded-lg border border-[#d8c38a] bg-[#fbf8ef] p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[10px] font-semibold text-[#8a681c]">
        <span className="inline-flex items-center gap-1">
          <Megaphone className="w-3 h-3" />
          <span>Member Ad Card</span>
        </span>
        <span className="font-mono-tabular">{ownerAlmodearUid}</span>
      </div>

      {safeUrl && (
        <div className="w-full h-28 rounded-md overflow-hidden bg-black/5 border border-[#e4d5ab]">
          {adMediaType === 'video' ? (
            <video
              src={safeUrl}
              controls
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={safeUrl}
              alt={adTitle || `${ownerName} service ad`}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          )}
        </div>
      )}

      {adTitle && <div className="text-xs font-bold text-[#1a1610] leading-snug">{adTitle}</div>}
      {adDescription && <p className="text-[11px] text-[#4b4231] leading-snug">{adDescription}</p>}
    </div>
  );
}

function PlaceJumpSearch({
  onJumpToLocation,
}: {
  onJumpToLocation: (coords: { lat: number; lng: number; label: string }) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const map = useMap();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = query.trim();
    if (!trimmed) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setSearchError(null);
      return;
    }
    if (lastFetchedKeyRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res.suggestions || []);
          setSearchError(null);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSuggestions([]);
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setSearchError('Place search unavailable.');
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, query]);

  const handleSelectPrediction = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const pred = suggestion.placePrediction;
    if (!pred) return;
    const place = pred.toPlace();
    try {
      await place.fetchFields({ fields: ['location', 'displayName', 'viewport'] });
      if (place.location) {
        const coords = {
          lat: place.location.lat(),
          lng: place.location.lng(),
          label: place.displayName || pred.text.text,
        };
        onJumpToLocation(coords);
        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else {
            map.panTo({ lat: coords.lat, lng: coords.lng });
            map.setZoom(12);
          }
        }
      }
      setQuery('');
      setSuggestions([]);
      sessionTokenRef.current = null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setSearchError('Unable to load place coordinates.');
    }
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7e7257]" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Jump map to city or district..."
          className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610] focus:outline-none focus:ring-2 focus:ring-[#c59b38]"
        />
      </div>
      {searchError && <p className="text-[11px] text-[#b91c1c] mt-1">{searchError}</p>}
      {suggestions.length > 0 && (
        <ul className="mt-1 max-h-40 overflow-y-auto rounded-lg bg-white border border-[#d8c38a] divide-y divide-[#efe7cf] shadow-md">
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelectPrediction(s)}
                  className="w-full text-left px-2.5 py-1.5 text-xs text-[#1a1610] hover:bg-[#f7f2e3] cursor-pointer truncate"
                >
                  {pred.text.text}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function MapViewportSync({ targetCoords }: { targetCoords: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (map && targetCoords) {
      map.panTo(targetCoords);
      map.setZoom(11);
    }
  }, [map, targetCoords]);
  return null;
}

export function MapExplorer({
  listings,
  members,
  hourRates,
  theme,
  searchQuery,
  userProfile,
  onActionServeOrRequest,
  onOpenReportModal,
  onOpenSellerMenu,
  onMessageOwner,
  onSelectProfile,
  onNavigateAddListing,
}: MapExplorerProps) {
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [kindFilter, setKindFilter] = useState<'all' | ListingKind>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | ListingDirection>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | ListScope>('all');
  const [tierFilter, setTierFilter] = useState<'all' | DemandTier>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'online' | 'offline'>('all');

  const [userDistrict, setUserDistrict] = useState(userProfile?.district || 'Al Olaya');
  const [userCity, setUserCity] = useState(userProfile?.city || 'Riyadh');
  const [userCountry, setUserCountry] = useState(userProfile?.country || 'Saudi Arabia');

  const [selectedListing, setSelectedListing] = useState<NetworkListing | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [hoveredListing, setHoveredListing] = useState<NetworkListing | null>(null);
  const [jumpCoords, setJumpCoords] = useState<{ lat: number; lng: number } | null>(null);

  const mutedUids = userProfile?.mutedUids || [];

  useEffect(() => {
    if (userProfile) {
      if (userProfile.district) setUserDistrict(userProfile.district);
      if (userProfile.city) setUserCity(userProfile.city);
      if (userProfile.country) setUserCountry(userProfile.country);
    }
  }, [userProfile]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of listings) {
      if (l.category) set.add(l.category);
    }
    return Array.from(set).sort();
  }, [listings]);

  const enrichWithMemberAd = useCallback(
    (item: NetworkListing) => {
      const ownerMember = members.find((m) => m.uid === item.ownerUid);
      return {
        adTitle: item.adTitle || ownerMember?.adTitle,
        adDescription: item.adDescription || ownerMember?.adDescription,
        adMediaUrl: item.adMediaUrl || ownerMember?.adMediaUrl,
        adMediaType: item.adMediaType || ownerMember?.adMediaType,
        serviceProfile: ownerMember?.serviceProfile,
      };
    },
    [members]
  );

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((item) => {
      const effectiveOnline = item.isOnline && !mutedUids.includes(item.ownerUid);
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (categoryFilter !== 'all' && (item.category || '').toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (directionFilter !== 'all' && item.direction !== directionFilter) return false;
      if (tierFilter !== 'all' && item.demandTier !== tierFilter) return false;
      if (availabilityFilter === 'online' && !effectiveOnline) return false;
      if (availabilityFilter === 'offline' && effectiveOnline) return false;
      if (!matchesListScope(item, scopeFilter, userDistrict, userCity, userCountry)) return false;

      if (q) {
        const hay = `${item.title} ${item.category || ''} ${item.ownerName} ${item.ownerAlmodearUid} ${item.district} ${item.city} ${item.country} ${item.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    listings,
    mutedUids,
    kindFilter,
    categoryFilter,
    directionFilter,
    tierFilter,
    availabilityFilter,
    scopeFilter,
    userDistrict,
    userCity,
    userCountry,
    searchQuery,
  ]);

  const scopeFormula = useMemo(
    () =>
      computeScopeHourValue(
        listings,
        scopeFilter,
        userDistrict,
        userCity,
        userCountry,
        hourRates,
        mutedUids
      ),
    [listings, scopeFilter, userDistrict, userCity, userCountry, hourRates, mutedUids]
  );

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setJumpCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        // user declined geolocation
      }
    );
  };

  const hoveredAd = hoveredListing ? enrichWithMemberAd(hoveredListing) : null;
  const selectedAd = selectedListing ? enrichWithMemberAd(selectedListing) : null;

  return (
    <div className="relative w-full h-[calc(100vh-4rem)] min-h-[520px] pb-14 md:pb-0">
      {/* Hover Ad Frame Overlay when hovering a pin */}
      {hoveredListing && hoveredAd && (
        <div className="absolute left-3 top-3 z-20 w-72 gold-container rounded-xl p-3 shadow-lg space-y-2 pointer-events-none">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#8a681c]">
            <span className="uppercase">
              {hoveredListing.kind} · {hoveredListing.direction}
            </span>
            <span>
              {hoveredListing.isOnline && !mutedUids.includes(hoveredListing.ownerUid)
                ? 'Online'
                : 'Offline'}
            </span>
          </div>
          <div className="text-sm font-bold text-[#1a1610] leading-snug">{hoveredListing.title}</div>
          <UserAvatarBadge
            uid={hoveredListing.ownerUid}
            almodearUid={hoveredListing.ownerAlmodearUid}
            name={hoveredListing.ownerName}
            members={members}
            onSelectProfile={onSelectProfile}
            mutedUids={mutedUids}
            size="xs"
            showOnlineDot
          />
          {hoveredAd.serviceProfile && (
            <p className="text-[11px] text-[#3b3322] line-clamp-2">{hoveredAd.serviceProfile}</p>
          )}
          <AdMediaFrame
            adTitle={hoveredAd.adTitle}
            adDescription={hoveredAd.adDescription}
            adMediaUrl={hoveredAd.adMediaUrl}
            adMediaType={hoveredAd.adMediaType}
            ownerName={hoveredListing.ownerName}
            ownerAlmodearUid={hoveredListing.ownerAlmodearUid}
          />
        </div>
      )}

      {/* Bottom-left Legend / Summary */}
      <div className="absolute left-3 bottom-16 md:bottom-4 z-20 gold-container rounded-xl px-3.5 py-2.5 shadow-sm max-w-xs">
        <div className="flex items-center justify-between gap-4 text-xs font-semibold">
          <span>Active Network Nodes: <span className="font-mono-tabular">{filteredListings.length}</span></span>
          <button
            type="button"
            onClick={onNavigateAddListing}
            className="underline hover:text-[#7c5d16] cursor-pointer whitespace-nowrap"
          >
            + Add Supply/Demand
          </button>
        </div>
        <div className="mt-1 flex items-center gap-3 text-[11px] text-[#5a4e36]">
          <span>Gold Pin: Supply</span>
          <span aria-hidden="true">·</span>
          <span>Charcoal Pin: Demand</span>
        </div>
      </div>

      {/* Right-sided Collapsible Floating Filters */}
      <div className="absolute top-3 right-3 z-20 flex items-start gap-2 max-h-[calc(100%-5rem)]">
        <button
          type="button"
          onClick={() => setFiltersOpen((prev) => !prev)}
          aria-label={filtersOpen ? 'Collapse map filters' : 'Expand map filters'}
          className="gold-accent-btn px-3 py-2 rounded-xl shadow-md flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          <span>Filters</span>
          {filtersOpen ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>

        {filtersOpen && (
          <aside
            className="w-72 sm:w-80 gold-container rounded-xl shadow-lg p-4 space-y-3.5 overflow-y-auto max-h-[calc(100vh-10rem)]"
            aria-label="Map Scope and Supply Filters"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Network Map Filters</h2>
              <button
                type="button"
                onClick={handleLocateMe}
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md bg-white border border-[#d8c38a] hover:bg-[#fbf8ef] cursor-pointer"
                title="Center map on my location"
              >
                <NavigationIcon className="w-3 h-3 text-[#9e7b2f]" aria-hidden="true" />
                <span>Near Me</span>
              </button>
            </div>

            {MAPS_API_KEY && (
              <PlaceJumpSearch
                onJumpToLocation={(coords) => setJumpCoords({ lat: coords.lat, lng: coords.lng })}
              />
            )}

            {/* Dynamic Almodear Hour Value Formula Readout */}
            <div className="bg-white/90 rounded-lg p-2.5 border border-[#d8c38a] space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#8a681c]">
                <span className="inline-flex items-center gap-1">
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Scope Hour Value Formula</span>
                </span>
                <span className="uppercase font-mono-tabular">{scopeFormula.serviceClass}</span>
              </div>
              <div className="text-[11px] text-[#3b3322] flex items-center justify-between">
                <span>
                  Requests ({scopeFormula.requestsCount}) ÷ Providers ({scopeFormula.availableProvidersCount})
                </span>
                <span className="font-mono-tabular font-bold">
                  Ratio {scopeFormula.demandRatio} → ${scopeFormula.hourEquivalentUsd}/hr
                </span>
              </div>
            </div>

            {/* Category & Specialty */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#5a4e36]">Category</span>
              <div className="grid grid-cols-4 gap-1 p-1 bg-white/80 rounded-lg border border-[#e4d5ab]">
                {(['all', 'service', 'product', 'job'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKindFilter(k)}
                    className={`py-1 rounded-md text-[11px] font-medium capitalize cursor-pointer transition-colors ${
                      kindFilter === k
                        ? 'gold-accent-btn font-semibold'
                        : 'text-[#1a1610] hover:bg-[#f7f2e3]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by specialty category"
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              >
                <option value="all">All Specialty Categories</option>
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Supply vs Demand */}
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-[#5a4e36]">Network Direction</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-white/80 rounded-lg border border-[#e4d5ab]">
                {(['all', 'supply', 'demand'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDirectionFilter(d)}
                    className={`py-1 rounded-md text-[11px] font-medium capitalize cursor-pointer transition-colors ${
                      directionFilter === d
                        ? 'gold-accent-btn font-semibold'
                        : 'text-[#1a1610] hover:bg-[#f7f2e3]'
                    }`}
                  >
                    {d === 'all' ? 'All' : d === 'supply' ? 'Supply' : 'Demand'}
                  </button>
                ))}
              </div>
            </div>

            {/* Hierarchical List Scope */}
            <div className="space-y-1.5 pt-1 border-t border-[#d8c38a]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#5a4e36]">List Scope Cascade</span>
                <span className="text-[10px] text-[#6e5c31]">Exclusive Tiers</span>
              </div>
              <div className="grid grid-cols-5 gap-1 p-1 bg-white/80 rounded-lg border border-[#e4d5ab]">
                {(['all', 'district', 'city', 'country', 'global'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScopeFilter(s)}
                    className={`py-1 rounded-md text-[10px] font-medium capitalize cursor-pointer transition-colors ${
                      scopeFilter === s
                        ? 'gold-accent-btn font-semibold'
                        : 'text-[#1a1610] hover:bg-[#f7f2e3]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <div>
                  <label className="block text-[10px] text-[#5a4e36] mb-0.5">District</label>
                  <input
                    type="text"
                    value={userDistrict}
                    onChange={(e) => setUserDistrict(e.target.value)}
                    className="w-full px-2 py-1 rounded-md text-[11px] bg-white border border-[#d8c38a] text-[#1a1610]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#5a4e36] mb-0.5">City</label>
                  <input
                    type="text"
                    value={userCity}
                    onChange={(e) => setUserCity(e.target.value)}
                    className="w-full px-2 py-1 rounded-md text-[11px] bg-white border border-[#d8c38a] text-[#1a1610]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#5a4e36] mb-0.5">Country</label>
                  <input
                    type="text"
                    value={userCountry}
                    onChange={(e) => setUserCountry(e.target.value)}
                    className="w-full px-2 py-1 rounded-md text-[11px] bg-white border border-[#d8c38a] text-[#1a1610]"
                  />
                </div>
              </div>
              <p className="text-[10px] text-[#5a4e36] leading-snug">
                {scopeFilter === 'district' && 'Showing listings inside your selected District.'}
                {scopeFilter === 'city' && 'Showing City listings excluding your District.'}
                {scopeFilter === 'country' && 'Showing Country listings excluding your City and District.'}
                {scopeFilter === 'global' && 'Showing Global listings excluding your Country, City, and District.'}
                {scopeFilter === 'all' && 'Showing all District, City, Country, and Global scopes.'}
              </p>
            </div>

            {/* Demand Tier / Hour Equivalent */}
            <div className="space-y-1 pt-1 border-t border-[#d8c38a]">
              <span className="text-[11px] font-semibold text-[#5a4e36]">Hour Equivalent Tier</span>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as 'all' | DemandTier)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              >
                <option value="all">All Tiers</option>
                <option value="hard">Hard · Ratio ≥ 5 (${hourRates.hardUsd}/hr)</option>
                <option value="medium">Medium · Ratio 1–5 (${hourRates.mediumUsd}/hr)</option>
                <option value="easy">Easy · Ratio &lt; 1 (${hourRates.easyUsd}/hr)</option>
                <option value="closed">Closed · Ratio 0 (${hourRates.closedUsd}/hr)</option>
              </select>
            </div>

            {/* User Availability */}
            <div className="space-y-1 pt-1 border-t border-[#d8c38a]">
              <span className="text-[11px] font-semibold text-[#5a4e36]">User Availability</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-white/80 rounded-lg border border-[#e4d5ab]">
                {([
                  { id: 'all', label: 'All' },
                  { id: 'online', label: 'Online' },
                  { id: 'offline', label: 'Offline' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAvailabilityFilter(opt.id)}
                    className={`py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      availabilityFilter === opt.id
                        ? 'gold-accent-btn font-semibold'
                        : 'text-[#1a1610] hover:bg-[#f7f2e3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Google Maps Viewport */}
      {MAPS_API_KEY ? (
        <APIProvider apiKey={MAPS_API_KEY} language="en">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: 24.7136, lng: 46.6753 }}
            defaultZoom={4}
            gestureHandling="greedy"
            disableDefaultUI={false}
            colorScheme={theme === 'dark' ? ColorScheme.DARK : ColorScheme.LIGHT}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
            onClick={() => {
              setSelectedListing(null);
              setSelectedMarker(null);
            }}
          >
            <MapViewportSync targetCoords={jumpCoords} />

            {filteredListings.map((item) => (
              <ListingAdvancedMarker
                key={item.id}
                listing={item}
                effectiveOnline={item.isOnline && !mutedUids.includes(item.ownerUid)}
                isSelected={selectedListing?.id === item.id}
                onHoverChange={setHoveredListing}
                onSelect={(listing, marker) => {
                  setSelectedListing(listing);
                  setSelectedMarker(marker);
                }}
              />
            ))}

            {selectedListing && selectedMarker && (
              <InfoWindow
                anchor={selectedMarker}
                pixelOffset={[0, -4]}
                onCloseClick={() => {
                  setSelectedListing(null);
                  setSelectedMarker(null);
                }}
              >
                <div className="p-1 max-w-[270px] text-[#111111] dark:text-[#f6f6f7] space-y-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a681c]">
                      {selectedListing.kind} · {selectedListing.direction} · {selectedListing.scope}
                    </p>
                    <h3 className="text-sm font-bold leading-snug">{selectedListing.title}</h3>
                  </div>

                  {selectedListing.description && (
                    <p className="text-xs text-[#444] dark:text-[#dfd9cb] leading-relaxed">
                      {selectedListing.description}
                    </p>
                  )}

                  {selectedAd && (
                    <AdMediaFrame
                      adTitle={selectedAd.adTitle}
                      adDescription={selectedAd.adDescription}
                      adMediaUrl={selectedAd.adMediaUrl}
                      adMediaType={selectedAd.adMediaType}
                      ownerName={selectedListing.ownerName}
                      ownerAlmodearUid={selectedListing.ownerAlmodearUid}
                    />
                  )}

                  <div className="text-[11px] space-y-1.5 border-t border-[#e5decb] dark:border-[#4f4222] pt-2">
                    <UserAvatarBadge
                      uid={selectedListing.ownerUid}
                      almodearUid={selectedListing.ownerAlmodearUid}
                      name={selectedListing.ownerName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      mutedUids={mutedUids}
                      size="sm"
                      showOnlineDot
                    />
                    <div className="flex items-center gap-1.5 text-[#555] dark:text-[#bdb49f]">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        {[selectedListing.district, selectedListing.city, selectedListing.country]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#555] dark:text-[#bdb49f]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {selectedListing.isOnline && !mutedUids.includes(selectedListing.ownerUid)
                          ? 'Online Now'
                          : 'Offline'}
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#1a1610] dark:text-[#f6f6f7]">
                        ${getTierUsdRate(selectedListing.demandTier, hourRates)}/hr ({selectedListing.demandTier})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onActionServeOrRequest(selectedListing)}
                      className="gold-accent-btn px-2 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer"
                    >
                      {selectedListing.direction === 'supply' ? 'Request & Log' : 'Offer Service'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSellerMenu(
                          selectedListing.ownerUid,
                          selectedListing.ownerName,
                          selectedListing.ownerAlmodearUid
                        )
                      }
                      className="px-2 py-1.5 rounded-md text-[11px] font-semibold bg-[#f7f2e3] border border-[#d8c38a] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ShoppingBag className="w-3 h-3" />
                      <span>Menu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onMessageOwner(
                          selectedListing.ownerUid,
                          selectedListing.ownerName,
                          selectedListing.ownerAlmodearUid
                        )
                      }
                      className="px-2 py-1.5 rounded-md text-[11px] font-semibold bg-white border border-[#d8c38a] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Message</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenReportModal(selectedListing)}
                      className="px-2 py-1.5 rounded-md text-[11px] font-semibold bg-white border border-[#d8c38a] text-[#7c2d12] inline-flex items-center justify-center gap-1 cursor-pointer"
                      title="Report service issue"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      <span>Report</span>
                    </button>
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </APIProvider>
      ) : (
        <div className="w-full h-full flex items-center justify-center p-6">
          <div className="gold-container rounded-xl p-6 max-w-md text-center space-y-2">
            <h3 className="text-base font-semibold">Google Maps Key Pending</h3>
            <p className="text-xs text-[#5a4e36]">
              Configure VITE_GOOGLE_MAPS_API_KEY to render the interactive map canvas.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
