import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Play,
  Square,
  Power,
  Clock,
  DollarSign,
  Award,
  AlertCircle,
  Calculator,
} from 'lucide-react';
import {
  DemandTier,
  HourRatesConfig,
  ListScope,
  NetworkListing,
  PaymentBatch,
  ProfileTarget,
  ServiceLog,
  UserProfile,
} from '../types';
import {
  calculateDemandRankAndCredit,
  computeScopeHourValue,
  getTierUsdRate,
} from '../data/catalog';
import { UserAvatarBadge } from './UserAvatarBadge';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';

interface TimeAccountabilityViewProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  members: UserProfile[];
  listings: NetworkListing[];
  serviceLogs: ServiceLog[];
  hourRates: HourRatesConfig;
  purchasedExchangeHours?: number;
  soldExchangeHours?: number;
  batchReceivedHours?: number;
  savedBatches?: PaymentBatch[];
  selectedSessionListing: NetworkListing | null;
  onToggleOnlineStatus: () => Promise<void>;
  onUpdateWeeklyAvailability: (hours: number) => Promise<void>;
  onLogAvailabilityBlock: (minutes: number, idleMinutes: number) => Promise<void>;
  onLogClientSession: (params: {
    role: 'provider' | 'client';
    partnerUid: string;
    partnerAlmodearUid: string;
    partnerName: string;
    listingTitle: string;
    durationMinutes: number;
    demandTier: DemandTier;
    logType: 'client_session' | 'p2p_payment' | 'c2p_payment';
  }) => Promise<void>;
  onOpenBatchModal?: (batchId?: string) => void;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

export function TimeAccountabilityView({
  userProfile,
  isSignedIn,
  members,
  listings,
  serviceLogs,
  hourRates,
  purchasedExchangeHours = 0,
  soldExchangeHours = 0,
  batchReceivedHours = 0,
  savedBatches = [],
  selectedSessionListing,
  onToggleOnlineStatus,
  onUpdateWeeklyAvailability,
  onLogAvailabilityBlock,
  onLogClientSession,
  onOpenBatchModal,
  onSelectProfile,
  onRequireSignIn,
}: TimeAccountabilityViewProps) {
  const [weeklyHours, setWeeklyHours] = useState(userProfile?.availabilityHoursPerWeek ?? 20);
  const [availRunning, setAvailRunning] = useState(false);
  const [availSeconds, setAvailSeconds] = useState(0);

  const [sessionRunning, setSessionRunning] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [sessionRole, setSessionRole] = useState<'provider' | 'client'>('provider');
  const [partnerName, setPartnerName] = useState(selectedSessionListing?.ownerName || 'Tariq Al-Mansoor');
  const [partnerAlmodearUid, setPartnerAlmodearUid] = useState(
    selectedSessionListing?.ownerAlmodearUid || 'ALM-1'
  );
  const [partnerUid, setPartnerUid] = useState(selectedSessionListing?.ownerUid || 'seed_user_1');
  const [listingTitle, setListingTitle] = useState(
    selectedSessionListing?.title || 'Electrical & Solar Maintenance'
  );
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [demandTier, setDemandTier] = useState<DemandTier>(selectedSessionListing?.demandTier || 'hard');
  const [logType, setLogType] = useState<'client_session' | 'p2p_payment' | 'c2p_payment'>('client_session');
  const [formulaScope, setFormulaScope] = useState<ListScope>('district');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof userProfile?.availabilityHoursPerWeek === 'number') {
      setWeeklyHours(userProfile.availabilityHoursPerWeek);
    }
  }, [userProfile?.availabilityHoursPerWeek]);

  useEffect(() => {
    if (selectedSessionListing) {
      setPartnerName(selectedSessionListing.ownerName);
      setPartnerAlmodearUid(selectedSessionListing.ownerAlmodearUid);
      setPartnerUid(selectedSessionListing.ownerUid);
      setListingTitle(selectedSessionListing.title);
      setDemandTier(selectedSessionListing.demandTier);
      setSessionRole(selectedSessionListing.direction === 'supply' ? 'client' : 'provider');
      return;
    }

    if (
      userProfile &&
      (partnerAlmodearUid === userProfile.almodearUid || partnerUid === userProfile.uid)
    ) {
      const other = members.find(
        (m) => m.uid !== userProfile.uid && m.almodearUid !== userProfile.almodearUid
      );
      if (other) {
        setPartnerUid(other.uid);
        setPartnerAlmodearUid(other.almodearUid);
        setPartnerName(other.displayName);
      } else {
        const fallbackUid = userProfile.almodearUid === 'ALM-1' ? 'ALM-2' : 'ALM-1';
        setPartnerAlmodearUid(fallbackUid);
        setPartnerUid(fallbackUid === 'ALM-2' ? 'seed_user_2' : 'seed_user_1');
        setPartnerName(fallbackUid === 'ALM-2' ? 'Layla Haddad' : 'Tariq Al-Mansoor');
      }
    }
  }, [selectedSessionListing, userProfile, members, partnerAlmodearUid, partnerUid]);

  useEffect(() => {
    if (!availRunning) return;
    const id = window.setInterval(() => setAvailSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [availRunning]);

  useEffect(() => {
    if (!sessionRunning) return;
    const id = window.setInterval(() => setSessionSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [sessionRunning]);

  const metrics = userProfile
    ? calculateDemandRankAndCredit(userProfile, {
        purchasedHours: purchasedExchangeHours,
        soldHours: soldExchangeHours,
        batchReceivedHours,
      } as { purchasedHours?: number; soldHours?: number; batchReceivedHours?: number })
    : {
        activeClientMinutes: 0,
        utilizationPercent: 0,
        demandRankLabel: 'Sign in to track demand rank',
        suggestedTier: 'medium' as DemandTier,
        netEarnedHours: 0,
        remainingServiceBudgetHours: 0,
        exchangePurchasedHours: 0,
        exchangeSoldHours: 0,
      };

  const scopeFormula = useMemo(
    () =>
      computeScopeHourValue(
        listings,
        formulaScope,
        userProfile?.district || 'Al Olaya',
        userProfile?.city || 'Riyadh',
        userProfile?.country || 'Saudi Arabia',
        hourRates,
        userProfile?.mutedUids || []
      ),
    [listings, formulaScope, userProfile, hourRates]
  );

  const handleFinishAvailabilityShift = async () => {
    setAvailRunning(false);
    const loggedMins = Math.max(15, Math.round(availSeconds / 60));
    setAvailSeconds(0);
    setErrorMessage(null);
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    try {
      await onLogAvailabilityBlock(loggedMins, loggedMins);
      setStatusMessage(`Logged ${loggedMins} available minutes to your availability ledger.`);
    } catch (err) {
      setErrorMessage(extractFriendlyErrorMessage(err, 'Unable to log availability shift.'));
    }
  };

  const handleStopClientTimer = () => {
    setSessionRunning(false);
    const mins = Math.max(15, Math.round(sessionSeconds / 60));
    setDurationMinutes(mins);
    setSessionSeconds(0);
  };

  const handlePartnerUidChange = (rawUid: string) => {
    setPartnerAlmodearUid(rawUid);
    const normalized = rawUid.trim().toUpperCase();
    const matchedMember = members.find((m) => m.almodearUid.toUpperCase() === normalized);
    if (matchedMember) {
      setPartnerUid(matchedMember.uid);
      setPartnerName(matchedMember.displayName);
      return;
    }
    const matchedListing = listings.find(
      (l) => l.ownerAlmodearUid.toUpperCase() === normalized
    );
    if (matchedListing) {
      setPartnerUid(matchedListing.ownerUid);
      setPartnerName(matchedListing.ownerName);
      return;
    }
    if (normalized) {
      setPartnerUid(normalized);
    }
  };

  const handleSubmitSession = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }

    const cleanPartnerAlmodearUid = partnerAlmodearUid.trim().toUpperCase();
    const resolvedMember = members.find(
      (m) => m.almodearUid.toUpperCase() === cleanPartnerAlmodearUid
    );
    const resolvedPartnerUid = resolvedMember?.uid || partnerUid.trim() || cleanPartnerAlmodearUid;

    // Strict check: prevent same UID from serving or paying itself
    if (
      cleanPartnerAlmodearUid === userProfile.almodearUid ||
      resolvedPartnerUid === userProfile.uid
    ) {
      setErrorMessage(
        `Self-serving blocked: Your UID (${userProfile.almodearUid}) cannot serve, request from, or pay the same Almodear UID.`
      );
      return;
    }

    const mins = Number(durationMinutes);
    if (!Number.isFinite(mins) || mins < 5 || mins > 1440) {
      setErrorMessage('Enter a valid session duration between 5 and 1440 minutes.');
      return;
    }

    const hours = mins / 60;
    if (sessionRole === 'client' && hours > metrics.remainingServiceBudgetHours + 0.001) {
      setErrorMessage(
        `Accountability lock: Requested ${hours.toFixed(2)}h exceeds your remaining earned credit (${metrics.remainingServiceBudgetHours.toFixed(2)}h). Serve clients first or submit an exemption with witness statement.`
      );
      return;
    }

    try {
      await onLogClientSession({
        role: sessionRole,
        partnerUid: resolvedPartnerUid,
        partnerAlmodearUid: cleanPartnerAlmodearUid,
        partnerName: partnerName.trim() || resolvedMember?.displayName || cleanPartnerAlmodearUid,
        listingTitle: listingTitle.trim(),
        durationMinutes: Math.round(mins),
        demandTier,
        logType,
      });

      const usdRate = getTierUsdRate(demandTier, hourRates);
      const usdEq = (hours * usdRate).toFixed(2);
      setStatusMessage(
        sessionRole === 'provider'
          ? `Recorded ${Math.round(mins)}m serving ${partnerName} ($${usdEq} eq.).`
          : `Recorded ${Math.round(mins)}m served by ${partnerName} ($${usdEq} eq.).`
      );
    } catch (err) {
      setErrorMessage(extractFriendlyErrorMessage(err, 'Unable to record service session.'));
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const totalUsdValue = userProfile
    ? (
        metrics.netEarnedHours * getTierUsdRate(metrics.suggestedTier, hourRates)
      ).toFixed(2)
    : '0.00';

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-24 md:pb-12">
      {/* Header & Online/Offline Availability Switch */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Time, Client Count & Accountability</h1>
          <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
            Track availability hours, compute Demand Ratio value per scope, prevent self-UID serving, and convert served time to USD equivalent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenBatchModal && (
            <button
              type="button"
              onClick={() => (isSignedIn ? onOpenBatchModal() : onRequireSignIn())}
              className="gold-accent-btn px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <DollarSign className="w-4 h-4" />
              <span>Batch Payment (Investors / Associates)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (isSignedIn ? void onToggleOnlineStatus() : onRequireSignIn())}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
              userProfile?.isOnline ? 'gold-accent-btn' : 'gold-container'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>
              {userProfile?.isOnline ? 'Online · Accepting Requests' : 'Offline · Service Paused'}
            </span>
          </button>
        </div>
      </div>

      {/* Saved Batch Payout Templates */}
      {onOpenBatchModal && savedBatches.length > 0 && (
        <section className="gold-container rounded-xl p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Saved Batch Payment Templates ({savedBatches.length})</span>
            <button
              type="button"
              onClick={() => onOpenBatchModal()}
              className="underline font-semibold cursor-pointer"
            >
              + New Batch Payout
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {savedBatches.slice(0, 6).map((b) => (
              <div key={b.id} className="bg-white rounded-lg p-3 border border-[#d8c38a] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold truncate">{b.title}</div>
                  <div className="text-[11px] text-[#5a4e36]">
                    {b.totalHours}h · {b.recipients.length} recipients · Paid {b.executionCount}x
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenBatchModal(b.id)}
                  className="gold-accent-btn px-2.5 py-1 rounded font-semibold cursor-pointer shrink-0"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="gold-container rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#5a4e36]">Clients Served / Received</div>
          <div className="text-2xl font-bold font-mono-tabular">
            {userProfile?.clientsServedCount ?? 0} / {userProfile?.servicesReceivedCount ?? 0}
          </div>
          <div className="text-[11px] text-[#6e5c31]">Mutual client network count</div>
        </div>

        <div className="gold-container rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#5a4e36]">Net Earned / Received Hours</div>
          <div className="text-2xl font-bold font-mono-tabular">
            {metrics.netEarnedHours.toFixed(1)}h / {(userProfile?.receivedHours ?? 0).toFixed(1)}h
          </div>
          <div className="text-[11px] text-[#6e5c31]">
            Budget left: {metrics.remainingServiceBudgetHours.toFixed(1)}h
          </div>
        </div>

        <div className="gold-container rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#5a4e36]">Retirement & Vacation Bonus</div>
          <div className="text-2xl font-bold font-mono-tabular">
            +{(userProfile?.retirementBonusHours ?? 0).toFixed(1)}h
          </div>
          <div className="text-[11px] text-[#6e5c31]">{metrics.demandRankLabel}</div>
        </div>

        <div className="gold-container rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#5a4e36]">Served Time USD Equivalent</div>
          <div className="text-2xl font-bold font-mono-tabular">${totalUsdValue}</div>
          <div className="text-[11px] text-[#6e5c31]">
            Utilization {metrics.utilizationPercent}% · Deducted {(userProfile?.deductedHours ?? 0).toFixed(1)}h
          </div>
        </div>
      </div>

      {/* ALMODEAR HOUR VALUE FORMULA INTERACTIVE PANEL */}
      <section className="gold-container rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#8a681c]" />
            <div>
              <h2 className="text-base font-semibold">Almodear Hour Value Formula (Scope Demand Ratio)</h2>
              <p className="text-xs text-[#5a4e36]">
                Demand Ratio = Service Requests in Scope ÷ Available Providers in Scope · Total Value = Hours Served × Hour Equivalent
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-[#d8c38a]">
            {(['district', 'city', 'country', 'global'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setFormulaScope(s)}
                className={`px-2.5 py-1 rounded text-xs font-semibold capitalize cursor-pointer ${
                  formulaScope === s ? 'gold-accent-btn' : 'text-[#1a1610]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="bg-white rounded-lg p-3 border border-[#d8c38a]">
            <div className="text-[#5a4e36]">Requests in {formulaScope}</div>
            <div className="text-lg font-bold font-mono-tabular">{scopeFormula.requestsCount}</div>
          </div>
          <div className="bg-white rounded-lg p-3 border border-[#d8c38a]">
            <div className="text-[#5a4e36]">Available Providers</div>
            <div className="text-lg font-bold font-mono-tabular">{scopeFormula.availableProvidersCount}</div>
          </div>
          <div className="bg-white rounded-lg p-3 border border-[#d8c38a]">
            <div className="text-[#5a4e36]">Demand Ratio & Class</div>
            <div className="text-lg font-bold font-mono-tabular">
              {scopeFormula.demandRatio} · {scopeFormula.serviceClass}
            </div>
          </div>
          <div className="bg-white rounded-lg p-3 border border-[#d8c38a]">
            <div className="text-[#5a4e36]">Live Hour Equivalent</div>
            <div className="text-lg font-bold font-mono-tabular">
              ${scopeFormula.hourEquivalentUsd} USD/hr
            </div>
          </div>
        </div>
      </section>

      {/* Hour Equivalent Rates Strip */}
      <section className="rounded-xl border border-[#e5decb] dark:border-[#34363c] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-[#c59b38]" />
          <h2 className="text-sm font-semibold">Hour Equivalent Classification Thresholds (Reference Values)</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="gold-container-muted rounded-lg p-3">
            <div className="font-semibold">Closed (Ratio = 0)</div>
            <div className="text-lg font-bold font-mono-tabular mt-0.5">${hourRates.closedUsd} USD / hr</div>
            <p className="text-[#5a4e36] mt-0.5">No demand in scope; zero exchange value.</p>
          </div>
          <div className="gold-container-muted rounded-lg p-3">
            <div className="font-semibold">Easy (0 &lt; Ratio &lt; 1)</div>
            <div className="text-lg font-bold font-mono-tabular mt-0.5">${hourRates.easyUsd} USD / hr</div>
            <p className="text-[#5a4e36] mt-0.5">Low demand and high provider availability.</p>
          </div>
          <div className="gold-container-muted rounded-lg p-3">
            <div className="font-semibold">Medium (1 ≤ Ratio &lt; 5)</div>
            <div className="text-lg font-bold font-mono-tabular mt-0.5">${hourRates.mediumUsd} USD / hr</div>
            <p className="text-[#5a4e36] mt-0.5">Balanced demand and availability.</p>
          </div>
          <div className="gold-container rounded-lg p-3">
            <div className="font-semibold">Hard (Ratio ≥ 5)</div>
            <div className="text-lg font-bold font-mono-tabular mt-0.5">${hourRates.hardUsd} USD / hr</div>
            <p className="text-[#5a4e36] mt-0.5">High demand & scarce providers; builds retirement surplus.</p>
          </div>
        </div>
      </section>

      {/* Availability Tracker & Client Service Session Logger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="gold-container rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#8a681c]" />
            <h2 className="text-base font-semibold">Availability Time & Demand Ranking</h2>
          </div>

          <p className="text-xs text-[#5a4e36] leading-relaxed">
            Log your active availability window. Time spent available without client requests indicates low demand, while active client requests unlock retirement and vacation surplus hours.
          </p>

          <div className="bg-white rounded-lg p-4 border border-[#d8c38a] flex items-center justify-between gap-4">
            <div>
              <div className="text-[11px] text-[#5a4e36]">Live Availability Stopwatch</div>
              <div className="text-2xl font-bold font-mono-tabular">{formatTimer(availSeconds)}</div>
            </div>
            <div className="flex items-center gap-2">
              {!availRunning ? (
                <button
                  type="button"
                  onClick={() => setAvailRunning(true)}
                  className="gold-accent-btn px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Start Available</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleFinishAvailabilityShift()}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#991b1b] hover:bg-[#b91c1c] text-white border border-[#7f1d1d] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Log Shift</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-end gap-3 pt-1">
            <div className="flex-1">
              <label className="block text-xs font-semibold mb-1">Weekly Availability Target (Hours)</label>
              <input
                type="number"
                min={0}
                max={168}
                value={Number.isFinite(weeklyHours) ? weeklyHours : ''}
                onChange={(e) => setWeeklyHours(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isSignedIn) {
                  onRequireSignIn();
                  return;
                }
                const safeHrs = Number.isFinite(weeklyHours)
                  ? Math.max(0, Math.min(168, weeklyHours))
                  : 20;
                void onUpdateWeeklyAvailability(safeHrs)
                  .then(() => setStatusMessage(`Saved weekly availability target (${safeHrs}h/week).`))
                  .catch((err) =>
                    setErrorMessage(extractFriendlyErrorMessage(err, 'Unable to update weekly target.'))
                  );
              }}
              className="gold-accent-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Save Schedule
            </button>
          </div>

          <div className="text-xs text-[#5a4e36] flex items-center justify-between border-t border-[#d8c38a] pt-3">
            <span>Total Logged Available: <strong className="font-mono-tabular">{userProfile?.totalAvailableMinutes ?? 0}m</strong></span>
            <span>Idle Without Requests: <strong className="font-mono-tabular">{userProfile?.idleAvailableMinutes ?? 0}m</strong></span>
          </div>
        </section>

        {/* Client Service Session & P2P/C2P Time Transfer */}
        <section className="gold-container rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#8a681c]" />
              <h2 className="text-base font-semibold">Client Time Log & Spend Earned Credit</h2>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-mono-tabular text-xs font-semibold">{formatTimer(sessionSeconds)}</span>
              {!sessionRunning ? (
                <button
                  type="button"
                  onClick={() => setSessionRunning(true)}
                  className="px-2.5 py-1 rounded-md bg-white border border-[#d8c38a] text-xs font-semibold cursor-pointer"
                >
                  Start Timer
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopClientTimer}
                  className="px-2.5 py-1 rounded-md bg-[#991b1b] hover:bg-[#b91c1c] text-white border border-[#7f1d1d] text-xs font-semibold cursor-pointer"
                >
                  Apply Time
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmitSession} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSessionRole('provider')}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  sessionRole === 'provider' ? 'gold-accent-btn' : 'bg-white border border-[#d8c38a]'
                }`}
              >
                I Served a Client (Earn Time)
              </button>
              <button
                type="button"
                onClick={() => setSessionRole('client')}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  sessionRole === 'client' ? 'gold-accent-btn' : 'bg-white border border-[#d8c38a]'
                }`}
              >
                I Received Service (Spend Credit)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Partner / Client Name</label>
                <input
                  type="text"
                  required
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Partner Almodear UID (Cannot match yours)</label>
                <input
                  type="text"
                  required
                  list="almodear-partner-uids"
                  value={partnerAlmodearUid}
                  onChange={(e) => handlePartnerUidChange(e.target.value)}
                  placeholder="ALM-2"
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610]"
                />
                <datalist id="almodear-partner-uids">
                  {members
                    .filter((m) => m.uid !== userProfile?.uid)
                    .map((m) => (
                      <option key={m.uid} value={m.almodearUid}>
                        {m.displayName} ({m.almodearUid})
                      </option>
                    ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Service / Product</label>
                <input
                  type="text"
                  required
                  value={listingTitle}
                  onChange={(e) => setListingTitle(e.target.value)}
                  list="almodear-listing-titles"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
                />
                <datalist id="almodear-listing-titles">
                  {listings.map((l) => (
                    <option key={l.id} value={l.title} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Duration (Minutes)</label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={Number.isFinite(durationMinutes) ? durationMinutes : ''}
                  onChange={(e) => setDurationMinutes(e.target.value === '' ? 5 : Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Tier & Mode</label>
                <select
                  value={`${demandTier}:${logType}`}
                  onChange={(e) => {
                    const [t, m] = e.target.value.split(':');
                    setDemandTier(t as DemandTier);
                    setLogType(m as 'client_session' | 'p2p_payment' | 'c2p_payment');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
                >
                  <option value="hard:client_session">Hard (${hourRates.hardUsd}/hr) · Session</option>
                  <option value="medium:client_session">Medium (${hourRates.mediumUsd}/hr) · Session</option>
                  <option value="easy:client_session">Easy (${hourRates.easyUsd}/hr) · Session</option>
                  <option value="medium:p2p_payment">Medium · P2P Time Payment</option>
                  <option value="hard:c2p_payment">Hard · Clients-to-Person Batch</option>
                </select>
              </div>
            </div>

            {errorMessage && (
              <div className="flex items-start gap-2 text-xs text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-lg p-3">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {statusMessage && (
              <div className="text-xs font-semibold text-[#166534] bg-white border border-[#d8c38a] rounded-lg p-2.5">
                {statusMessage}
              </div>
            )}

            <button
              type="submit"
              className="w-full gold-accent-btn py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              Record Service Time & Update Accountability Ledger
            </button>
          </form>
        </section>
      </div>

      {/* Recent Time & Payment Ledger */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent Service & Availability Ledger</h2>
        {serviceLogs.length === 0 ? (
          <div className="gold-container-muted rounded-xl p-6 text-sm">
            No time logs recorded yet. Start an availability shift or record a client session above.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#e5decb] dark:border-[#34363c]">
            <table className="w-full text-left text-xs">
              <thead className="gold-container text-[11px] uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Service / Task</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3 text-right">Duration</th>
                  <th className="px-4 py-3 text-right">Surplus</th>
                  <th className="px-4 py-3 text-right">USD Eq.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb] dark:divide-[#34363c]">
                {serviceLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#fbf8ef] dark:hover:bg-[#26282c]">
                    <td className="px-4 py-3 font-medium capitalize">{log.logType.replace('_', ' ')}</td>
                    <td className="px-4 py-3">{log.listingTitle || 'Availability Window'}</td>
                    <td className="px-4 py-3">
                      <UserAvatarBadge
                        uid={log.providerUid}
                        almodearUid={log.providerAlmodearUid}
                        name={log.providerName || log.providerUid}
                        members={members}
                        onSelectProfile={onSelectProfile}
                        size="xs"
                      />
                    </td>
                    <td className="px-4 py-3">
                      {log.logType === 'availability' ? (
                        <span className="text-[#6e5c31]">Available Network Pool</span>
                      ) : (
                        <UserAvatarBadge
                          uid={log.clientUid}
                          almodearUid={log.clientAlmodearUid}
                          name={log.clientName || log.clientUid}
                          members={members}
                          onSelectProfile={onSelectProfile}
                          size="xs"
                        />
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular">{log.durationMinutes}m</td>
                    <td className="px-4 py-3 text-right font-mono-tabular">
                      +{log.retirementBonusMinutes ?? 0}m
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-semibold">
                      ${log.usdEquivalent.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
