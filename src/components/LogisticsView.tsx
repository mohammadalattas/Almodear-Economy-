import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Truck,
  Plus,
  Trash2,
  MapPin,
  PackageCheck,
  CheckCircle2,
  Power,
  Building2,
  User,
} from 'lucide-react';
import {
  Association,
  BLUEPRINT_LIMITS,
  DeliveryRequest,
  HourRatesConfig,
  ListScope,
  LogisticsService,
  ProfileTarget,
  UserProfile,
} from '../types';
import { getTierUsdRate, matchesLogisticsAreaScope } from '../data/catalog';
import { UserAvatarBadge } from './UserAvatarBadge';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';

interface LogisticsViewProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  members: UserProfile[];
  associations: Association[];
  logisticsServices: LogisticsService[];
  deliveries: DeliveryRequest[];
  hourRates: HourRatesConfig;
  onCreateLogisticsService: (
    payload: Omit<
      LogisticsService,
      'id' | 'providerUid' | 'providerAlmodearUid' | 'providerName' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onToggleServiceOnline: (service: LogisticsService) => Promise<void>;
  onDeleteService: (serviceId: string) => Promise<void>;
  onUpdateDeliveryStatus: (
    delivery: DeliveryRequest,
    status: 'in_transit' | 'delivered'
  ) => Promise<void>;
  onPayDelivery: (delivery: DeliveryRequest) => Promise<void>;
  onConfirmDeliveryPayment: (delivery: DeliveryRequest) => Promise<void>;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

export function LogisticsView({
  userProfile,
  isSignedIn,
  members,
  associations,
  logisticsServices,
  deliveries,
  hourRates,
  onCreateLogisticsService,
  onToggleServiceOnline,
  onDeleteService,
  onUpdateDeliveryStatus,
  onPayDelivery,
  onConfirmDeliveryPayment,
  onSelectProfile,
  onRequireSignIn,
}: LogisticsViewProps) {
  const [providerType, setProviderType] = useState<'individual' | 'association'>('individual');
  const [associationId, setAssociationId] = useState('');
  const [title, setTitle] = useState('');
  const [itemTypes, setItemTypes] = useState('Parcels, Fresh Food, Electronics, Home Goods');
  const [scope, setScope] = useState<ListScope>('city');
  const [district, setDistrict] = useState(userProfile?.district || 'Al Olaya');
  const [city, setCity] = useState(userProfile?.city || 'Riyadh');
  const [country, setCountry] = useState(userProfile?.country || 'Saudi Arabia');
  const [priceHours, setPriceHours] = useState(1);

  // Filter state
  const [scopeFilter, setScopeFilter] = useState<'all' | ListScope>('all');
  const [filterDistrict, setFilterDistrict] = useState(userProfile?.district || '');
  const [filterCity, setFilterCity] = useState(userProfile?.city || '');
  const [filterCountry, setFilterCountry] = useState(userProfile?.country || '');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (userProfile) {
      if (userProfile.district) {
        setDistrict(userProfile.district);
        setFilterDistrict(userProfile.district);
      }
      if (userProfile.city) {
        setCity(userProfile.city);
        setFilterCity(userProfile.city);
      }
      if (userProfile.country) {
        setCountry(userProfile.country);
        setFilterCountry(userProfile.country);
      }
    }
  }, [userProfile]);

  const selectedAssociation = associations.find((a) => a.id === associationId);

  const filteredServices = useMemo(() => {
    return logisticsServices.filter((svc) => {
      if (scopeFilter !== 'all' && svc.scope !== scopeFilter) return false;
      if (filterDistrict || filterCity || filterCountry) {
        return matchesLogisticsAreaScope(svc, filterDistrict, filterCity, filterCountry);
      }
      return true;
    });
  }, [logisticsServices, scopeFilter, filterDistrict, filterCity, filterCountry]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    if (title.trim().length < 2 || itemTypes.trim().length < 2) return;
    const rawPrice = Number(priceHours);
    if (!Number.isFinite(rawPrice) || rawPrice < 0) {
      setErrorMsg('Enter a valid non-negative delivery price (in hours).');
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onCreateLogisticsService({
        providerType,
        ...(providerType === 'association' && selectedAssociation
          ? { associationId: selectedAssociation.id, associationName: selectedAssociation.name }
          : {}),
        title: title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        itemTypes: itemTypes.trim().slice(0, 240),
        scope,
        district: district.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        city: city.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        country: country.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        priceHours: Number(rawPrice.toFixed(2)),
        isOnline: true,
      });
      setTitle('');
      setFeedback(`Published delivery capability inside ${scope} scope.`);
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err, 'Unable to publish logistics service.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-24 md:pb-12">
      <div className="border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <h1 className="text-2xl font-bold tracking-tight">Logistics & Area Delivery Services</h1>
        <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
          Individuals and logistics associations publish delivery coverage across District, City, Country, or Global scopes with prices and deliverable item types. Buyers unfold matching carriers directly on Orders.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl px-4 py-3 text-xs font-semibold bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]">
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div className="gold-container rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 text-[#166534]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Add Delivery Capability Form */}
      <section className="gold-container rounded-xl p-5 space-y-4 text-xs">
        <div className="flex items-center gap-2">
          <Truck className="w-5 h-5 text-[#8a681c]" />
          <h2 className="text-base font-semibold">Publish Delivery Capability</h2>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className="block font-semibold mb-1">Logistics Provider Type</label>
            <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-lg border border-[#d8c38a]">
              <button
                type="button"
                onClick={() => setProviderType('individual')}
                className={`py-1.5 rounded font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  providerType === 'individual' ? 'gold-accent-btn' : ''
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Individual</span>
              </button>
              <button
                type="button"
                onClick={() => setProviderType('association')}
                className={`py-1.5 rounded font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  providerType === 'association' ? 'gold-accent-btn' : ''
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Association</span>
              </button>
            </div>
          </div>

          {providerType === 'association' && (
            <div>
              <label className="block font-semibold mb-1">Logistics Association</label>
              <select
                value={associationId}
                onChange={(e) => setAssociationId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              >
                <option value="">Select Association (Optional)</option>
                {associations.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block font-semibold mb-1">Delivery Service Title</label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Same-Day Refrigerated Courier"
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Coverage Area Scope</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as ListScope)}
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
            >
              <option value="district">Inside District</option>
              <option value="city">Inside City</option>
              <option value="country">Inside Country</option>
              <option value="global">Global Delivery</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Price (Hours)</label>
            <input
              type="number"
              min={0}
              max={5000}
              step="0.25"
              value={priceHours}
              onChange={(e) => setPriceHours(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular font-bold"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <div>
              <label className="block font-semibold mb-1">District</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-2 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-2 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-2 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold mb-1">Item Types Delivered</label>
            <input
              type="text"
              required
              maxLength={240}
              value={itemTypes}
              onChange={(e) => setItemTypes(e.target.value)}
              placeholder="Documents, Fragile Electronics, Food & Honey, Heavy Equipment..."
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full gold-accent-btn py-2.5 px-4 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? 'Publishing...' : 'Add Delivery Capability'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Active Delivery Requests & Completion Flow */}
      <section className="gold-container rounded-xl p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-[#8a681c]" />
            <h2 className="text-base font-semibold">Active Delivery Orders & Settlements ({deliveries.length})</h2>
          </div>
        </div>

        {deliveries.length === 0 ? (
          <p className="text-[#5a4e36]">
            No delivery requests yet. Open the Menu & Orders page → Orders tab and click &ldquo;Delivery Service&rdquo; on any order to unfold area carriers.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {deliveries.map((d) => {
              const isBuyer = userProfile?.uid === d.buyerUid;
              const isCarrier = userProfile?.uid === d.carrierUid;
              return (
                <article key={d.id} className="bg-white rounded-xl border border-[#d8c38a] p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono-tabular text-[11px] font-bold text-[#8a681c]">
                        Order Item: {d.itemNumber} · {d.providerType.toUpperCase()}
                      </div>
                      <h3 className="text-sm font-bold">{d.itemTitle}</h3>
                      <div className="text-[11px] text-[#5a4e36]">
                        Area: {[d.district, d.city, d.country].filter(Boolean).join(', ') || 'Global'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-tabular font-bold text-sm">{d.priceHours}h</div>
                      {d.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Service is Completed</span>
                        </span>
                      ) : (
                        <span className="uppercase text-[11px] font-semibold">
                          {d.status.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[#efe7cf]">
                    <UserAvatarBadge
                      uid={d.buyerUid}
                      almodearUid={d.buyerAlmodearUid}
                      name={d.buyerName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      size="xs"
                      subtitle="Buyer"
                    />
                    <span aria-hidden="true">→</span>
                    <UserAvatarBadge
                      uid={d.carrierUid}
                      almodearUid={d.carrierAlmodearUid}
                      name={d.carrierName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      size="xs"
                      subtitle="Carrier"
                    />
                  </div>

                  {d.status !== 'completed' && d.status !== 'cancelled' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {isCarrier && d.status === 'requested' && (
                        <button
                          type="button"
                          onClick={() => void onUpdateDeliveryStatus(d, 'in_transit')}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#d8c38a] font-semibold cursor-pointer"
                        >
                          Start Transit
                        </button>
                      )}
                      {isCarrier && (d.status === 'requested' || d.status === 'in_transit') && (
                        <button
                          type="button"
                          onClick={() => void onUpdateDeliveryStatus(d, 'delivered')}
                          className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                        >
                          Mark Delivered
                        </button>
                      )}
                      {isBuyer &&
                        (d.status === 'requested' || d.status === 'in_transit' || d.status === 'delivered') &&
                        !d.buyerPaid && (
                          <button
                            type="button"
                            onClick={() => void onPayDelivery(d)}
                            className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                          >
                            Pay Delivery ({d.priceHours}h)
                          </button>
                        )}
                      {isCarrier && (d.status === 'delivered' || d.status === 'payment_sent') && (
                        <button
                          type="button"
                          onClick={() => void onConfirmDeliveryPayment(d)}
                          className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirm Payment Received</span>
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Area Logistics Services Directory */}
      <section className="space-y-4">
        <div className="gold-container rounded-xl p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">
              Available Area Delivery Services ({filteredServices.length})
            </h2>
            <div className="flex flex-wrap gap-1 bg-white p-1 rounded-lg border border-[#d8c38a]">
              {(['all', 'district', 'city', 'country', 'global'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScopeFilter(s)}
                  className={`px-2.5 py-1 rounded capitalize font-semibold cursor-pointer ${
                    scopeFilter === s ? 'gold-accent-btn' : ''
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={filterDistrict}
              onChange={(e) => setFilterDistrict(e.target.value)}
              placeholder="Filter District..."
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
            />
            <input
              type="text"
              value={filterCity}
              onChange={(e) => setFilterCity(e.target.value)}
              placeholder="Filter City..."
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
            />
            <input
              type="text"
              value={filterCountry}
              onChange={(e) => setFilterCountry(e.target.value)}
              placeholder="Filter Country..."
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
            />
          </div>
        </div>

        {filteredServices.length === 0 ? (
          <div className="gold-container-muted rounded-xl p-6 text-sm">
            No delivery capabilities match the selected area scope yet. Publish one above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {filteredServices.map((svc) => {
              const isOwn = userProfile?.uid === svc.providerUid;
              const usdEq = Number((svc.priceHours * getTierUsdRate('medium', hourRates)).toFixed(2));
              return (
                <article key={svc.id} className="gold-container rounded-xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase text-[#8a681c]">
                        <span>{svc.scope}</span>
                        <span>·</span>
                        <span>{svc.providerType}</span>
                        {svc.associationName && (
                          <>
                            <span>·</span>
                            <span>{svc.associationName}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-bold mt-0.5">{svc.title}</h3>
                    </div>
                    <span className="font-mono-tabular font-bold text-sm shrink-0">
                      {svc.priceHours}h (${usdEq})
                    </span>
                  </div>

                  <p className="text-[#4b4231]">
                    <strong>Delivers:</strong> {svc.itemTypes}
                  </p>

                  <div className="flex items-center gap-1 text-[11px] text-[#5a4e36]">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{[svc.district, svc.city, svc.country].filter(Boolean).join(', ') || 'Global'}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#d8c38a]">
                    <UserAvatarBadge
                      uid={svc.providerUid}
                      almodearUid={svc.providerAlmodearUid}
                      name={svc.providerName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      size="xs"
                      showOnlineDot
                      subtitle={svc.isOnline ? 'Available' : 'Paused'}
                    />

                    {isOwn && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onToggleServiceOnline(svc)}
                          className="px-2 py-1 rounded bg-white border border-[#d8c38a] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Power className="w-3 h-3" />
                          <span>{svc.isOnline ? 'Pause' : 'Activate'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteService(svc.id)}
                          className="p-1.5 rounded text-[#991b1b] hover:bg-white/70 cursor-pointer"
                          title="Delete capability"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
