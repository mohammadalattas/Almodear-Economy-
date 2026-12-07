import { useState } from 'react';
import {
  X,
  MapPin,
  ShieldCheck,
  Clock,
  MessageSquare,
  VolumeX,
  Volume2,
  ShoppingBag,
  AlertTriangle,
  ExternalLink,
  ArrowRightLeft,
  Megaphone,
  Coins,
  UserCheck,
} from 'lucide-react';
import {
  ExchangeOffer,
  HourRatesConfig,
  MenuItem,
  NetworkListing,
  ProfileTarget,
  UserProfile,
} from '../types';
import {
  calculateDemandRankAndCredit,
  getTierUsdRate,
  isSafeAvatarUrl,
  isSafeHttpUrl,
} from '../data/catalog';

interface UserPublicProfileModalProps {
  target: ProfileTarget | null;
  onClose: () => void;
  currentUserProfile: UserProfile | null;
  members: UserProfile[];
  listings: NetworkListing[];
  menuItems: MenuItem[];
  exchangeOffers: ExchangeOffer[];
  hourRates: HourRatesConfig;
  onMessageUser: (uid: string, name: string, almodearUid: string) => void;
  onToggleMuteUid: (uid: string) => Promise<void>;
  onOpenSellerMenu: (uid: string, name: string, almodearUid: string) => void;
  onActionListing: (listing: NetworkListing) => void;
  onOpenExchange: () => void;
  onReportUser: (target: { uid: string; almodearUid: string; name: string }) => void;
}

export function UserPublicProfileModal({
  target,
  onClose,
  currentUserProfile,
  members,
  listings,
  menuItems,
  exchangeOffers,
  hourRates,
  onMessageUser,
  onToggleMuteUid,
  onOpenSellerMenu,
  onActionListing,
  onOpenExchange,
  onReportUser,
}: UserPublicProfileModalProps) {
  const [activeTab, setActiveTab] = useState<'listings' | 'menu' | 'exchange'>('listings');

  if (!target) return null;

  const member = members.find(
    (m) => m.uid === target.uid || (target.almodearUid && m.almodearUid === target.almodearUid)
  );

  const memberListings = listings.filter(
    (l) => l.ownerUid === target.uid || (target.almodearUid && l.ownerAlmodearUid === target.almodearUid)
  );
  const memberMenuItems = menuItems.filter(
    (m) => m.ownerUid === target.uid || (target.almodearUid && m.ownerAlmodearUid === target.almodearUid)
  );
  const memberOffers = exchangeOffers.filter(
    (o) =>
      (o.sellerUid === target.uid || (target.almodearUid && o.sellerAlmodearUid === target.almodearUid)) &&
      o.status !== 'completed'
  );

  const primaryListing = memberListings[0];
  const displayName =
    member?.displayName ||
    target.name ||
    primaryListing?.ownerName ||
    memberMenuItems[0]?.ownerName ||
    memberOffers[0]?.sellerName ||
    'Almodear Member';
  const almodearUid =
    member?.almodearUid ||
    target.almodearUid ||
    primaryListing?.ownerAlmodearUid ||
    memberMenuItems[0]?.ownerAlmodearUid ||
    memberOffers[0]?.sellerAlmodearUid ||
    'ALM-MEMBER';

  const avatarUrl = isSafeAvatarUrl(member?.livePhotoDataUrl)
    ? member!.livePhotoDataUrl!.trim()
    : null;

  const isSelf = currentUserProfile?.uid === target.uid;
  const mutedUids = currentUserProfile?.mutedUids || [];
  const isMuted = mutedUids.includes(target.uid);
  const effectiveOnline =
    !isMuted && (member ? member.isOnline : Boolean(primaryListing?.isOnline));

  const district = member?.district || primaryListing?.district || '';
  const city = member?.city || primaryListing?.city || '';
  const country = member?.country || primaryListing?.country || '';
  const locationText = [district, city, country].filter(Boolean).join(', ') || 'Global Network';

  const adTitle = member?.adTitle || primaryListing?.adTitle;
  const adDescription = member?.adDescription || primaryListing?.adDescription;
  const adMediaUrl = member?.adMediaUrl || primaryListing?.adMediaUrl;
  const adMediaType = member?.adMediaType || primaryListing?.adMediaType;
  const safeAdMedia = isSafeHttpUrl(adMediaUrl) ? adMediaUrl!.trim() : null;

  const metrics = member ? calculateDemandRankAndCredit(member) : null;
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} Profile`}
    >
      <div
        className="gold-container rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Profile Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#d8c38a] pb-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover border-2 border-[#b4892c] bg-white"
                />
              ) : (
                <div className="w-16 h-16 rounded-full flex items-center justify-center text-lg font-bold bg-white border-2 border-[#b4892c] text-[#1a1610]">
                  {initials || 'AM'}
                </div>
              )}
              <span
                className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-[#f7f2e3] dark:border-[#24262c] ${
                  effectiveOnline ? 'bg-[#16a34a]' : 'bg-[#6b7280]'
                }`}
                title={isMuted ? 'Offline (Muted)' : effectiveOnline ? 'Online' : 'Offline'}
              />
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-[#1a1610] truncate">
                  {displayName}
                </h2>
                <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-white border border-[#d8c38a]">
                  {almodearUid}
                </span>
                {member?.verificationStatus === 'verified' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0]">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Verified</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5a4e36]">
                {member?.nationality && (
                  <span className="px-2 py-0.5 rounded bg-white border border-[#e4d5ab] font-semibold">
                    Nationality: {member.nationality}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{locationText}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {isMuted
                      ? 'Offline to you (Muted)'
                      : effectiveOnline
                        ? 'Online Now'
                        : 'Offline'}
                    {member?.dailyWorkingHours ? ` · ${member.dailyWorkingHours}h/day` : ''}
                  </span>
                </span>
              </div>

              {member?.serviceProfile && (
                <p className="text-xs text-[#3b3322] leading-relaxed pt-1">
                  {member.serviceProfile}
                </p>
              )}

              {(member?.publicContact || isSafeHttpUrl(member?.socialLink)) && (
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                  {member?.publicContact && (
                    <span className="px-2 py-0.5 rounded bg-white border border-[#e4d5ab]">
                      Contact: <strong>{member.publicContact}</strong>
                    </span>
                  )}
                  {isSafeHttpUrl(member?.socialLink) && (
                    <a
                      href={member!.socialLink!.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline text-[#8a681c] hover:text-[#1a1610] dark:hover:text-[#f6f6f7]"
                    >
                      <span>Social Profile</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="p-1.5 rounded-lg bg-white border border-[#d8c38a] hover:bg-[#efe7cf] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Network Contribution Stats */}
        {member && metrics && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="bg-white rounded-lg p-2.5 border border-[#d8c38a]">
              <div className="text-[11px] text-[#5a4e36]">Clients Served</div>
              <div className="text-base font-bold font-mono-tabular">
                {member.clientsServedCount}
              </div>
            </div>
            <div className="bg-white rounded-lg p-2.5 border border-[#d8c38a]">
              <div className="text-[11px] text-[#5a4e36]">Earned Hours</div>
              <div className="text-base font-bold font-mono-tabular">
                {metrics.netEarnedHours.toFixed(1)}h
              </div>
            </div>
            <div className="bg-white rounded-lg p-2.5 border border-[#d8c38a]">
              <div className="text-[11px] text-[#5a4e36]">Received Hours</div>
              <div className="text-base font-bold font-mono-tabular">
                {(member.receivedHours || 0).toFixed(1)}h
              </div>
            </div>
            <div className="bg-white rounded-lg p-2.5 border border-[#d8c38a]">
              <div className="text-[11px] text-[#5a4e36]">Retirement Surplus</div>
              <div className="text-base font-bold font-mono-tabular">
                +{(member.retirementBonusHours || 0).toFixed(1)}h
              </div>
            </div>
          </div>
        )}

        {/* Member Map Ad Frame (if present) */}
        {(adTitle || adDescription || safeAdMedia) && (
          <div className="bg-white rounded-xl border border-[#d8c38a] p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8a681c]">
              <Megaphone className="w-3.5 h-3.5" />
              <span>Featured Member Ad</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 items-start">
              {safeAdMedia && (
                <div className="w-full sm:w-44 h-28 rounded-lg overflow-hidden border border-[#e4d5ab] bg-black/5 shrink-0">
                  {adMediaType === 'video' ? (
                    <video
                      src={safeAdMedia}
                      controls
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={safeAdMedia}
                      alt={adTitle || `${displayName} ad`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
              )}
              <div className="text-xs space-y-1">
                {adTitle && <div className="font-bold text-sm">{adTitle}</div>}
                {adDescription && <p className="text-[#4b4231] leading-relaxed">{adDescription}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Quick Actions Strip */}
        {!isSelf && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onMessageUser(target.uid, displayName, almodearUid);
                onClose();
              }}
              className="gold-accent-btn px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Message {displayName.split(' ')[0]}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenSellerMenu(target.uid, displayName, almodearUid);
                onClose();
              }}
              className="px-3.5 py-2 rounded-lg bg-white border border-[#d8c38a] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#fbf8ef]"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>View Menu ({memberMenuItems.length})</span>
            </button>

            {currentUserProfile && (
              <button
                type="button"
                onClick={() => void onToggleMuteUid(target.uid)}
                className="px-3.5 py-2 rounded-lg bg-white border border-[#d8c38a] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#fbf8ef]"
              >
                {isMuted ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#166534]" />
                    <span>Unmute</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#991b1b]" />
                    <span>Mute</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onReportUser({ uid: target.uid, almodearUid, name: displayName });
                onClose();
              }}
              className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-xs font-semibold text-[#991b1b] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#fef2f2] ml-auto"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Report</span>
            </button>
          </div>
        )}

        {/* Everything Belonging to This Member: Tabs */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-[#d8c38a]">
            <button
              type="button"
              onClick={() => setActiveTab('listings')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'listings' ? 'gold-accent-btn' : 'text-[#1a1610] hover:bg-[#fbf8ef]'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Supply & Demand ({memberListings.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'menu' ? 'gold-accent-btn' : 'text-[#1a1610] hover:bg-[#fbf8ef]'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Menu Items ({memberMenuItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('exchange')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'exchange' ? 'gold-accent-btn' : 'text-[#1a1610] hover:bg-[#fbf8ef]'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Exchange Offers ({memberOffers.length})</span>
            </button>
          </div>

          {activeTab === 'listings' && (
            <div className="space-y-2.5">
              {memberListings.length === 0 ? (
                <div className="bg-white rounded-xl p-4 border border-[#d8c38a] text-xs text-[#5a4e36]">
                  No active supply or demand listings published by this member yet.
                </div>
              ) : (
                memberListings.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl p-3.5 border border-[#d8c38a] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#8a681c] uppercase">
                        <span>{item.kind}</span>
                        <span>·</span>
                        <span>{item.direction}</span>
                        <span>·</span>
                        <span>{item.scope}</span>
                        <span>·</span>
                        <span className="font-mono-tabular">
                          ${getTierUsdRate(item.demandTier, hourRates)}/hr
                        </span>
                      </div>
                      <div className="text-sm font-bold">{item.title}</div>
                      {item.description && <p className="text-[#4b4231]">{item.description}</p>}
                    </div>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => {
                          onActionListing(item);
                          onClose();
                        }}
                        className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer shrink-0"
                      >
                        {item.direction === 'supply' ? 'Request & Log' : 'Serve Client'}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'menu' && (
            <div className="space-y-2.5">
              {memberMenuItems.length === 0 ? (
                <div className="bg-white rounded-xl p-4 border border-[#d8c38a] text-xs text-[#5a4e36]">
                  No menu items published by this member yet.
                </div>
              ) : (
                memberMenuItems.map((item) => {
                  const safeThumb = isSafeHttpUrl(item.mediaUrl) ? item.mediaUrl!.trim() : null;
                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-xl p-3.5 border border-[#d8c38a] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-start gap-3">
                        {safeThumb && item.mediaType !== 'video' && (
                          <img
                            src={safeThumb}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-14 rounded-lg object-cover border border-[#e4d5ab] shrink-0"
                          />
                        )}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular font-bold text-[#8a681c]">
                              {item.itemNumber}
                            </span>
                            <span className="uppercase text-[11px] font-semibold">{item.kind}</span>
                          </div>
                          <div className="text-sm font-bold">{item.title}</div>
                          <div className="text-[11px] text-[#5a4e36]">
                            <strong className="font-mono-tabular">{item.priceHours}h</strong> · Inventory:{' '}
                            <strong className="font-mono-tabular">{item.inventory}</strong> · Sold:{' '}
                            <strong className="font-mono-tabular">{item.salesCount}</strong>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSellerMenu(target.uid, displayName, almodearUid);
                          onClose();
                        }}
                        className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer shrink-0"
                      >
                        Open in Menu
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'exchange' && (
            <div className="space-y-2.5">
              {memberOffers.length === 0 ? (
                <div className="bg-white rounded-xl p-4 border border-[#d8c38a] text-xs text-[#5a4e36]">
                  This member has no open P2P time-for-money exchange offers right now.
                </div>
              ) : (
                memberOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="bg-white rounded-xl p-3.5 border border-[#d8c38a] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular font-bold text-sm">
                          {offer.hoursRemaining}h available
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#f7f2e3] border border-[#d8c38a] font-mono-tabular font-semibold">
                          {offer.pricePerHour} {offer.currency} / hr
                        </span>
                      </div>
                      <div className="text-[#5a4e36]">
                        Payment: <strong>{offer.paymentMethod}</strong>
                        {offer.paymentDetails ? ` · ${offer.paymentDetails}` : ''}
                      </div>
                    </div>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenExchange();
                          onClose();
                        }}
                        className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer shrink-0 inline-flex items-center gap-1"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Trade on Exchange</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
