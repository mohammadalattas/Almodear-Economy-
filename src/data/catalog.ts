import {
  AssociationMember,
  AssociationScope,
  DemandTier,
  ExchangeOffer,
  HourRatesConfig,
  ListScope,
  LogisticsService,
  MenuItem,
  NetworkListing,
  PaymentBatchRecipient,
  UserProfile,
} from '../types';

export const DEFAULT_HOUR_RATES: HourRatesConfig = {
  closedUsd: 0,
  easyUsd: 10,
  mediumUsd: 50,
  hardUsd: 100,
  platformMonthlyFeeHours: 4,
};

export const SERVICE_DIRECTORY = [
  'Electrical & Solar Maintenance',
  'Plumbing & Water Systems',
  'Full-Stack Software Engineering',
  'Medical & First Aid Consultation',
  'Primary & STEM Tutoring',
  'Legal & Contract Mediation',
  'Carpentry & Home Repair',
  'Graphic & Architectural Design',
  'Linguistic Translation & Interpretation',
  'Elderly & Childcare Support',
  'Agricultural & Urban Farming Advice',
  'Vehicle Mechanics & Diagnostics',
];

export const PRODUCT_DIRECTORY = [
  'Organic Honey & Preserves',
  'Handcrafted Furniture & Woodwork',
  'Artisan Bread & Sourdough',
  'Tailored Garments & Textiles',
  'Solar Power Banks & Micro-Inverters',
  'Fresh Hydroponic Produce',
  'Natural Soap & Botanical Oils',
  '3D Printed Replacement Parts',
  'Ceramics & Stoneware',
  'Herbal Tea Blends',
];

export const JOB_DIRECTORY = [
  'Community Clinic Nurse',
  'Licensed Electrician',
  'Full-Stack Web Developer',
  'Site Civil Engineer',
  'Logistics & Fleet Coordinator',
  'Elementary Science Teacher',
  'Certified Accountant',
  'Precision Machinist',
  'Multilingual Customer Liaison',
  'Urban Agronomist',
];

export const GOOGLE_TRANSLATE_LANGUAGES: { code: string; name: string; native: string }[] = [
  { code: 'en', name: 'English (Default)', native: 'English' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'zh-CN', name: 'Chinese (Simplified)', native: '简体中文' },
  { code: 'zh-TW', name: 'Chinese (Traditional)', native: '繁體中文' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
  { code: 'ko', name: 'Korean', native: '한국어' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'ur', name: 'Urdu', native: 'اردو' },
  { code: 'tr', name: 'Turkish', native: 'Türkçe' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
  { code: 'it', name: 'Italian', native: 'Italiano' },
  { code: 'id', name: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'ms', name: 'Malay', native: 'Bahasa Melayu' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'fa', name: 'Persian', native: 'فارسی' },
  { code: 'sw', name: 'Swahili', native: 'Kiswahili' },
  { code: 'nl', name: 'Dutch', native: 'Nederlands' },
  { code: 'pl', name: 'Polish', native: 'Polski' },
  { code: 'th', name: 'Thai', native: 'ไทย' },
  { code: 'vi', name: 'Vietnamese', native: 'Tiếng Việt' },
  { code: 'uk', name: 'Ukrainian', native: 'Українська' },
  { code: 'el', name: 'Greek', native: 'Ελληνικά' },
  { code: 'sv', name: 'Swedish', native: 'Svenska' },
  { code: 'ro', name: 'Romanian', native: 'Română' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'am', name: 'Amharic', native: 'አማርኛ' },
];

export function isSafeHttpUrl(url?: string): boolean {
  if (!url || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeAvatarUrl(url?: string): boolean {
  if (!url || !url.trim()) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/jpeg;base64,') || trimmed.startsWith('data:image/png;base64,') || trimmed.startsWith('data:image/webp;base64,')) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

export function formatSequentialAlmodearUid(num: number): string {
  return `ALM-${Math.max(1, Math.floor(num))}`;
}

export function formatSequentialItemNumber(num: number): string {
  return `ITEM-${Math.max(1, Math.floor(num))}`;
}

export function getTierUsdRate(tier: DemandTier, rates: HourRatesConfig): number {
  switch (tier) {
    case 'closed':
      return rates.closedUsd;
    case 'easy':
      return rates.easyUsd;
    case 'medium':
      return rates.mediumUsd;
    case 'hard':
      return rates.hardUsd;
  }
}

export function getTierLabel(tier: DemandTier): string {
  switch (tier) {
    case 'closed':
      return 'Closed · No Demand';
    case 'easy':
      return 'Easy · Low Demand';
    case 'medium':
      return 'Medium · Balanced Demand';
    case 'hard':
      return 'Hard · High Demand';
  }
}

/**
 * Scope filter for Network Listings across District, City, Country, and Global:
 * - District: listing scope is 'district' matching reference district/city/country (if provided)
 * - City: listing scope is 'city' matching reference city/country (if provided)
 * - Country: listing scope is 'country' matching reference country (if provided)
 * - Global: listing scope is 'global'
 */
export function matchesListScope(
  listing: Pick<NetworkListing, 'scope' | 'district' | 'city' | 'country'>,
  selectedScope: 'all' | ListScope,
  userDistrict: string,
  userCity: string,
  userCountry: string
): boolean {
  if (selectedScope === 'all') return true;

  const norm = (val?: string) => (val || '').trim().toLowerCase();
  const lDistrict = norm(listing.district);
  const lCity = norm(listing.city);
  const lCountry = norm(listing.country);
  const uDistrict = norm(userDistrict);
  const uCity = norm(userCity);
  const uCountry = norm(userCountry);

  if (selectedScope === 'district') {
    return (
      listing.scope === 'district' &&
      (!uDistrict || lDistrict === uDistrict) &&
      (!uCity || lCity === uCity) &&
      (!uCountry || lCountry === uCountry)
    );
  }
  if (selectedScope === 'city') {
    return (
      listing.scope === 'city' &&
      (!uCity || lCity === uCity) &&
      (!uCountry || lCountry === uCountry)
    );
  }
  if (selectedScope === 'country') {
    return listing.scope === 'country' && (!uCountry || lCountry === uCountry);
  }
  return listing.scope === 'global';
}

export function matchesLogisticsAreaScope(
  service: Pick<LogisticsService, 'scope' | 'district' | 'city' | 'country'>,
  areaDistrict: string,
  areaCity: string,
  areaCountry: string
): boolean {
  const norm = (v?: string) => (v || '').trim().toLowerCase();
  const sD = norm(service.district);
  const sC = norm(service.city);
  const sCo = norm(service.country);
  const uD = norm(areaDistrict);
  const uC = norm(areaCity);
  const uCo = norm(areaCountry);

  if (service.scope === 'global') return true;
  if (service.scope === 'country') return !uCo || !sCo || sCo === uCo;
  if (service.scope === 'city') return (!uCo || !sCo || sCo === uCo) && (!uC || !sC || sC === uC);
  return (
    (!uCo || !sCo || sCo === uCo) &&
    (!uC || !sC || sC === uC) &&
    (!uD || !sD || sD === uD)
  );
}

export function computeAssociationProfitSplit(
  members: AssociationMember[],
  scopes: AssociationScope[],
  leaderUid: string,
  totalProfitHours: number
): PaymentBatchRecipient[] {
  const active = members.filter((m) => m.status === 'active');
  if (active.length === 0) return [];

  const scopeLeaderUids = new Set(scopes.map((s) => s.leaderUid).filter(Boolean));
  const weighted = active.map((m) => {
    const isLeader =
      m.uid === leaderUid || m.role === 'leader' || m.role === 'scope_leader' || scopeLeaderUids.has(m.uid);
    return {
      member: m,
      roleLabel: m.uid === leaderUid ? 'Association Leader (2x)' : isLeader ? 'Scope Leader (2x)' : 'Associate (1x)',
      weight: isLeader ? 2 : 1,
    };
  });

  const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0) || 1;
  return weighted.map((w) => {
    const ratio = w.weight / totalWeight;
    return {
      uid: w.member.uid,
      almodearUid: w.member.almodearUid,
      name: w.member.displayName,
      role: w.roleLabel,
      weight: w.weight,
      percent: Number((ratio * 100).toFixed(2)),
      hours: Number((totalProfitHours * ratio).toFixed(2)),
    };
  });
}

/**
 * Hierarchical Area Scope filter for member-owned items (Menu items, Exchange offers):
 * - District: seller is inside the viewer's District
 * - City: seller is inside the viewer's City (excluding District)
 * - Country: seller is inside the viewer's Country (excluding City & District)
 * - Global: seller is outside the viewer's Country, City, and District
 */
export function matchesMemberAreaScope(
  location: { district?: string; city?: string; country?: string } | undefined,
  selectedScope: 'all' | ListScope,
  userDistrict: string,
  userCity: string,
  userCountry: string
): boolean {
  if (selectedScope === 'all') return true;
  if (!location) return selectedScope === 'global';

  const norm = (val?: string) => (val || '').trim().toLowerCase();
  const mDistrict = norm(location.district);
  const mCity = norm(location.city);
  const mCountry = norm(location.country);
  const uDistrict = norm(userDistrict);
  const uCity = norm(userCity);
  const uCountry = norm(userCountry);

  const inDistrict = Boolean(uDistrict) && mDistrict === uDistrict && (!uCity || mCity === uCity);
  const inCity = Boolean(uCity) && mCity === uCity && (!uCountry || mCountry === uCountry);
  const inCountry = Boolean(uCountry) && mCountry === uCountry;

  if (selectedScope === 'district') return inDistrict;
  if (selectedScope === 'city') return inCity && !inDistrict;
  if (selectedScope === 'country') return inCountry && !inCity && !inDistrict;
  return !inCountry && !inCity && !inDistrict;
}

export interface ScopeHourFormulaResult {
  scope: 'all' | ListScope;
  requestsCount: number;
  availableProvidersCount: number;
  demandRatio: number;
  tier: DemandTier;
  serviceClass: 'Closed' | 'Easy' | 'Medium' | 'Hard';
  hourEquivalentUsd: number;
}

/**
 * ALMODEAR HOUR VALUE FORMULA
 * Demand Ratio = Number of Service Requests in Scope ÷ Number of Available Service Providers in Scope
 * - Ratio == 0 -> Closed (0 USD)
 * - Ratio > 0 && < 1 -> Easy (10 USD)
 * - Ratio >= 1 && < 5 -> Medium (50 USD)
 * - Ratio >= 5 -> Hard (100 USD)
 */
export function computeScopeHourValue(
  listings: NetworkListing[],
  scope: 'all' | ListScope,
  userDistrict: string,
  userCity: string,
  userCountry: string,
  rates: HourRatesConfig,
  mutedUids: string[] = []
): ScopeHourFormulaResult {
  const scoped = listings.filter((l) =>
    matchesListScope(l, scope, userDistrict, userCity, userCountry)
  );
  const requestsCount = scoped.filter((l) => l.direction === 'demand').length;
  const availableProvidersCount = scoped.filter(
    (l) => l.direction === 'supply' && l.isOnline && !mutedUids.includes(l.ownerUid)
  ).length;

  let demandRatio = 0;
  let tier: DemandTier = 'closed';
  let serviceClass: ScopeHourFormulaResult['serviceClass'] = 'Closed';

  if (requestsCount === 0) {
    demandRatio = 0;
    tier = 'closed';
    serviceClass = 'Closed';
  } else if (availableProvidersCount === 0) {
    demandRatio = requestsCount;
    tier = 'hard';
    serviceClass = 'Hard';
  } else {
    demandRatio = Number((requestsCount / availableProvidersCount).toFixed(2));
    if (demandRatio < 1) {
      tier = 'easy';
      serviceClass = 'Easy';
    } else if (demandRatio < 5) {
      tier = 'medium';
      serviceClass = 'Medium';
    } else {
      tier = 'hard';
      serviceClass = 'Hard';
    }
  }

  return {
    scope,
    requestsCount,
    availableProvidersCount,
    demandRatio,
    tier,
    serviceClass,
    hourEquivalentUsd: getTierUsdRate(tier, rates),
  };
}

export function calculateDemandRankAndCredit(
  profile: Pick<
    UserProfile,
    'totalAvailableMinutes' | 'idleAvailableMinutes' | 'earnedHours' | 'receivedHours' | 'retirementBonusHours' | 'deductedHours'
  >,
  exchangeAdjustment?: { purchasedHours?: number; soldHours?: number }
) {
  const totalAvail = Math.max(0, profile.totalAvailableMinutes);
  const idle = Math.min(totalAvail, Math.max(0, profile.idleAvailableMinutes));
  const activeClientMinutes = Math.max(0, totalAvail - idle);
  const utilizationRatio = totalAvail > 0 ? activeClientMinutes / totalAvail : 0;

  let demandRankLabel = 'Balanced Demand';
  let suggestedTier: DemandTier = 'medium';
  if (totalAvail === 0) {
    demandRankLabel = 'No Availability Logged';
    suggestedTier = 'easy';
  } else if (utilizationRatio >= 0.65) {
    demandRankLabel = 'High Demand · Retirement Surplus Active';
    suggestedTier = 'hard';
  } else if (utilizationRatio >= 0.3) {
    demandRankLabel = 'Medium Demand · Steady Client Flow';
    suggestedTier = 'medium';
  } else {
    demandRankLabel = 'Low Demand · Base Time Only';
    suggestedTier = 'easy';
  }

  const purchased = Math.max(0, exchangeAdjustment?.purchasedHours ?? 0);
  const sold = Math.max(0, exchangeAdjustment?.soldHours ?? 0);
  const batchCredited = Math.max(0, (exchangeAdjustment as { batchReceivedHours?: number } | undefined)?.batchReceivedHours ?? 0);

  const netEarnedHours = Math.max(
    0,
    profile.earnedHours + profile.retirementBonusHours + purchased + batchCredited - profile.deductedHours - sold
  );
  const remainingServiceBudgetHours = Math.max(0, netEarnedHours - profile.receivedHours);

  return {
    activeClientMinutes,
    utilizationPercent: Math.round(utilizationRatio * 100),
    demandRankLabel,
    suggestedTier,
    netEarnedHours,
    remainingServiceBudgetHours,
    exchangePurchasedHours: purchased,
    exchangeSoldHours: sold,
  };
}

export const STARTER_NETWORK_LISTINGS: NetworkListing[] = [
  {
    id: 'seed_srv_1',
    ownerUid: 'seed_user_1',
    ownerAlmodearUid: 'ALM-1',
    ownerName: 'Tariq Al-Mansoor',
    kind: 'service',
    direction: 'supply',
    title: 'Electrical & Solar Maintenance',
    description: 'Certified residential solar inverter diagnostics and emergency wiring repair.',
    category: 'Infrastructure',
    scope: 'district',
    district: 'Al Olaya',
    city: 'Riyadh',
    country: 'Saudi Arabia',
    lat: 24.6989,
    lng: 46.6853,
    demandTier: 'hard',
    isOnline: true,
    availabilitySchedule: 'Sun–Thu · 08:00–16:00',
    adTitle: '24h Solar Inverter Tune-Up',
    adDescription: 'Same-day residential solar battery health check and thermal diagnostics.',
    adMediaUrl: 'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=640&q=80',
    adMediaType: 'image',
  },
  {
    id: 'seed_prd_1',
    ownerUid: 'seed_user_2',
    ownerAlmodearUid: 'ALM-2',
    ownerName: 'Nadia Haddad',
    kind: 'product',
    direction: 'supply',
    title: 'Organic Honey & Preserves',
    description: 'Small-batch wildflower honey and artisanal fig preserves harvested weekly.',
    category: 'Food & Craft',
    scope: 'city',
    district: 'Al Malaz',
    city: 'Riyadh',
    country: 'Saudi Arabia',
    lat: 24.6667,
    lng: 46.7278,
    demandTier: 'medium',
    isOnline: true,
    availabilitySchedule: 'Daily · 10:00–18:00',
    adTitle: 'Fresh Autumn Wildflower Harvest',
    adDescription: 'Raw unfiltered jars available for community time exchange.',
    adMediaUrl: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=640&q=80',
    adMediaType: 'image',
  },
  {
    id: 'seed_job_1',
    ownerUid: 'seed_user_3',
    ownerAlmodearUid: 'ALM-3',
    ownerName: 'Omar Al-Zahrani',
    kind: 'job',
    direction: 'demand',
    title: 'Community Clinic Nurse',
    description: 'Seeking experienced nurse for evening neighborhood wellness triage.',
    category: 'Healthcare',
    scope: 'country',
    district: 'Al Rawdah',
    city: 'Jeddah',
    country: 'Saudi Arabia',
    lat: 21.5619,
    lng: 39.1525,
    demandTier: 'hard',
    isOnline: true,
    availabilitySchedule: 'Mon–Fri · 16:00–22:00',
  },
  {
    id: 'seed_srv_2',
    ownerUid: 'seed_user_4',
    ownerAlmodearUid: 'ALM-4',
    ownerName: 'Elena Rostova',
    kind: 'service',
    direction: 'supply',
    title: 'Full-Stack Software Engineering',
    description: 'TypeScript web architecture, API integrations, and database audits.',
    category: 'Technology',
    scope: 'global',
    district: 'Mitte',
    city: 'Berlin',
    country: 'Germany',
    lat: 52.52,
    lng: 13.405,
    demandTier: 'hard',
    isOnline: true,
    availabilitySchedule: 'Mon–Fri · 09:00–17:00 UTC',
    adTitle: 'Architecture & Security Audit',
    adDescription: 'Book 2-hour system sprints or monthly advisory hours.',
    adMediaUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=640&q=80',
    adMediaType: 'image',
  },
  {
    id: 'seed_prd_2',
    ownerUid: 'seed_user_5',
    ownerAlmodearUid: 'ALM-5',
    ownerName: 'Yusuf Demir',
    kind: 'product',
    direction: 'demand',
    title: 'Solar Power Banks & Micro-Inverters',
    description: 'Need portable 200W solar kits for local agricultural sensor stations.',
    category: 'Energy',
    scope: 'global',
    district: 'Kadikoy',
    city: 'Istanbul',
    country: 'Turkey',
    lat: 40.9903,
    lng: 29.0293,
    demandTier: 'medium',
    isOnline: true,
    availabilitySchedule: 'Flexible pickup / shipping',
  },
  {
    id: 'seed_job_2',
    ownerUid: 'seed_user_6',
    ownerAlmodearUid: 'ALM-6',
    ownerName: 'Amina Diallo',
    kind: 'job',
    direction: 'supply',
    title: 'Multilingual Customer Liaison',
    description: 'Available for Arabic, French, and English community onboarding & support.',
    category: 'Operations',
    scope: 'city',
    district: 'Al Nakheel',
    city: 'Riyadh',
    country: 'Saudi Arabia',
    lat: 24.7426,
    lng: 46.6214,
    demandTier: 'easy',
    isOnline: false,
    availabilitySchedule: 'Sat–Wed · 12:00–19:00',
  },
];

export const STARTER_MENU_ITEMS: MenuItem[] = [
  {
    id: 'seed_item_1',
    itemNumber: 'ITEM-1',
    ownerUid: 'seed_user_1',
    ownerAlmodearUid: 'ALM-1',
    ownerName: 'Tariq Al-Mansoor',
    kind: 'service',
    title: 'Solar Panel & Inverter Inspection',
    specification: 'Full thermal sweep, DC/AC terminal torque check, and battery health certificate.',
    mediaUrl: 'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=640&q=80',
    mediaType: 'image',
    priceHours: 2,
    demandTier: 'hard',
    inventory: 14,
    salesCount: 6,
    allowInstallments: true,
    installmentCount: 2,
    subscriptionInterval: 'monthly',
  },
  {
    id: 'seed_item_2',
    itemNumber: 'ITEM-2',
    ownerUid: 'seed_user_2',
    ownerAlmodearUid: 'ALM-2',
    ownerName: 'Nadia Haddad',
    kind: 'product',
    title: 'Raw Wildflower Honey (1kg Glass Jar)',
    specification: 'Cold-extracted unfiltered Sidr & wildflower blend sealed in reusable glass.',
    mediaUrl: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=640&q=80',
    mediaType: 'image',
    priceHours: 1.5,
    demandTier: 'medium',
    inventory: 24,
    salesCount: 11,
    allowInstallments: true,
    installmentCount: 3,
    subscriptionInterval: 'monthly',
  },
  {
    id: 'seed_item_3',
    itemNumber: 'ITEM-3',
    ownerUid: 'seed_user_4',
    ownerAlmodearUid: 'ALM-4',
    ownerName: 'Elena Rostova',
    kind: 'service',
    title: 'Codebase Architecture & Security Review',
    specification: 'Comprehensive full-stack audit with written remediation checklist.',
    mediaUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=640&q=80',
    mediaType: 'image',
    priceHours: 4,
    demandTier: 'hard',
    inventory: 8,
    salesCount: 4,
    allowInstallments: true,
    installmentCount: 4,
    subscriptionInterval: 'monthly',
  },
];

export const STARTER_MEMBER_PROFILES: UserProfile[] = [
  {
    uid: 'seed_user_1',
    almodearUid: 'ALM-1',
    displayName: 'Tariq Al-Mansoor',
    role: 'member',
    accountStatus: 'active',
    isOnline: true,
    dailyWorkingHours: 8,
    availabilityHoursPerWeek: 36,
    totalAvailableMinutes: 1840,
    idleAvailableMinutes: 220,
    clientsServedCount: 24,
    servicesReceivedCount: 9,
    earnedHours: 42,
    receivedHours: 14,
    retirementBonusHours: 6.5,
    deductedHours: 0,
    verificationStatus: 'verified',
    livePhotoDataUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    serviceProfile: 'Certified solar inverter specialist & residential electrical troubleshooter serving Riyadh districts.',
    publicContact: '@tariq.solar.alm',
    district: 'Al Olaya',
    city: 'Riyadh',
    country: 'Saudi Arabia',
    nationality: 'Saudi Arabian',
    lat: 24.6989,
    lng: 46.6853,
  },
  {
    uid: 'seed_user_2',
    almodearUid: 'ALM-2',
    displayName: 'Nadia Haddad',
    role: 'member',
    accountStatus: 'active',
    isOnline: true,
    dailyWorkingHours: 6,
    availabilityHoursPerWeek: 24,
    totalAvailableMinutes: 1200,
    idleAvailableMinutes: 180,
    clientsServedCount: 18,
    servicesReceivedCount: 7,
    earnedHours: 29,
    receivedHours: 10,
    retirementBonusHours: 3,
    deductedHours: 0,
    verificationStatus: 'verified',
    livePhotoDataUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80',
    serviceProfile: 'Artisan apiarist & organic food producer supplying raw honey and preserves across Riyadh.',
    publicContact: '@nadia.harvest',
    district: 'Al Malaz',
    city: 'Riyadh',
    country: 'Saudi Arabia',
    nationality: 'Lebanese',
    lat: 24.6667,
    lng: 46.7278,
  },
  {
    uid: 'seed_user_3',
    almodearUid: 'ALM-3',
    displayName: 'Omar Al-Zahrani',
    role: 'member',
    accountStatus: 'active',
    isOnline: true,
    dailyWorkingHours: 8,
    availabilityHoursPerWeek: 30,
    totalAvailableMinutes: 960,
    idleAvailableMinutes: 200,
    clientsServedCount: 11,
    servicesReceivedCount: 5,
    earnedHours: 19,
    receivedHours: 6,
    retirementBonusHours: 2,
    deductedHours: 0,
    verificationStatus: 'verified',
    livePhotoDataUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
    serviceProfile: 'Neighborhood community health organizer coordinating evening clinical nursing schedules.',
    publicContact: '@omar.care.jed',
    district: 'Al Rawdah',
    city: 'Jeddah',
    country: 'Saudi Arabia',
    nationality: 'Saudi Arabian',
    lat: 21.5619,
    lng: 39.1525,
  },
  {
    uid: 'seed_user_4',
    almodearUid: 'ALM-4',
    displayName: 'Elena Rostova',
    role: 'member',
    accountStatus: 'active',
    isOnline: true,
    dailyWorkingHours: 8,
    availabilityHoursPerWeek: 40,
    totalAvailableMinutes: 2100,
    idleAvailableMinutes: 190,
    clientsServedCount: 31,
    servicesReceivedCount: 12,
    earnedHours: 58,
    receivedHours: 18,
    retirementBonusHours: 8,
    deductedHours: 0,
    verificationStatus: 'verified',
    livePhotoDataUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
    serviceProfile: 'Principal TypeScript architect offering distributed systems design and security reviews globally.',
    publicContact: '@elena.arch.berlin',
    district: 'Mitte',
    city: 'Berlin',
    country: 'Germany',
    nationality: 'German',
    lat: 52.52,
    lng: 13.405,
  },
  {
    uid: 'seed_user_5',
    almodearUid: 'ALM-5',
    displayName: 'Yusuf Demir',
    role: 'member',
    accountStatus: 'active',
    isOnline: true,
    dailyWorkingHours: 7,
    availabilityHoursPerWeek: 28,
    totalAvailableMinutes: 840,
    idleAvailableMinutes: 150,
    clientsServedCount: 9,
    servicesReceivedCount: 4,
    earnedHours: 16,
    receivedHours: 5,
    retirementBonusHours: 1.5,
    deductedHours: 0,
    verificationStatus: 'verified',
    livePhotoDataUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80',
    serviceProfile: 'Agritech engineer building solar-powered micro-irrigation telemetry across Istanbul.',
    publicContact: '@yusuf.agritech',
    district: 'Kadikoy',
    city: 'Istanbul',
    country: 'Turkey',
    nationality: 'Turkish',
    lat: 40.9903,
    lng: 29.0293,
  },
  {
    uid: 'seed_user_6',
    almodearUid: 'ALM-6',
    displayName: 'Amina Diallo',
    role: 'member',
    accountStatus: 'active',
    isOnline: false,
    dailyWorkingHours: 7,
    availabilityHoursPerWeek: 25,
    totalAvailableMinutes: 720,
    idleAvailableMinutes: 240,
    clientsServedCount: 14,
    servicesReceivedCount: 6,
    earnedHours: 21,
    receivedHours: 8,
    retirementBonusHours: 1,
    deductedHours: 0,
    verificationStatus: 'verified',
    livePhotoDataUrl: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=200&q=80',
    serviceProfile: 'Multilingual Arabic/French/English community coordinator and member onboarding specialist.',
    publicContact: '@amina.liaison',
    district: 'Al Nakheel',
    city: 'Riyadh',
    country: 'Saudi Arabia',
    nationality: 'Senegalese',
    lat: 24.7426,
    lng: 46.6214,
  },
];

export const STARTER_EXCHANGE_OFFERS: ExchangeOffer[] = [
  {
    id: 'seed_offer_1',
    sellerUid: 'seed_user_1',
    sellerAlmodearUid: 'ALM-1',
    sellerName: 'Tariq Al-Mansoor',
    hoursForSale: 12,
    hoursRemaining: 12,
    pricePerHour: 45,
    currency: 'USD',
    paymentMethod: 'Bank Transfer / Instant Pay',
    paymentDetails: 'Transfer after trade lock and enter reference ID; hours release immediately upon receipt confirmation.',
    status: 'open',
  },
  {
    id: 'seed_offer_2',
    sellerUid: 'seed_user_2',
    sellerAlmodearUid: 'ALM-2',
    sellerName: 'Nadia Haddad',
    hoursForSale: 8,
    hoursRemaining: 8,
    pricePerHour: 150,
    currency: 'SAR',
    paymentMethod: 'STC Pay / Local Bank',
    paymentDetails: 'Instant SAR settlement; hours remain locked until money receipt is verified.',
    status: 'open',
  },
  {
    id: 'seed_offer_3',
    sellerUid: 'seed_user_4',
    sellerAlmodearUid: 'ALM-4',
    sellerName: 'Elena Rostova',
    hoursForSale: 15,
    hoursRemaining: 15,
    pricePerHour: 85,
    currency: 'EUR',
    paymentMethod: 'SEPA Instant / Wise',
    paymentDetails: 'Include your ALM-# UID in payment memo so I can verify and release your hours.',
    status: 'open',
  },
];
