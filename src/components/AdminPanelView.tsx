import { FormEvent, useEffect, useMemo, useState } from 'react';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';
import {
  Crown,
  DollarSign,
  UserPlus,
  Vote,
  CalendarClock,
  Check,
  X,
  Video,
  ShieldAlert,
  Lock,
  Unlock,
  Snowflake,
  Gift,
} from 'lucide-react';
import {
  AdminDelegate,
  AdminGrant,
  AdminPermission,
  BLUEPRINT_LIMITS,
  CeoVote,
  ExemptionClaim,
  GovernanceSuccessor,
  HourRatesConfig,
  PictureHistoryEntry,
  ProfileTarget,
  ServiceReport,
  UserProfile,
} from '../types';
import { UserAvatarBadge } from './UserAvatarBadge';

interface AdminPanelViewProps {
  userProfile: UserProfile | null;
  userEmail: string | null;
  isPrimaryAdmin: boolean;
  currentDelegate: AdminDelegate | null;
  hourRates: HourRatesConfig;
  successorConfig: GovernanceSuccessor;
  delegates: AdminDelegate[];
  ceoVotes: CeoVote[];
  members: UserProfile[];
  pictureHistory: PictureHistoryEntry[];
  grants: AdminGrant[];
  reports: ServiceReport[];
  exemptions: ExemptionClaim[];
  onSaveHourRates: (rates: HourRatesConfig) => Promise<void>;
  onSaveDelegate: (params: {
    uid: string;
    almodearUid: string;
    displayName: string;
    email: string;
    permissions: AdminPermission[];
  }) => Promise<void>;
  onVoteCeo: (candidateUid: string, candidateName: string) => Promise<void>;
  onSaveSuccessor: (successor: GovernanceSuccessor) => Promise<void>;
  onVerifyMember: (
    uid: string,
    status: 'verified' | 'unverified' | 'video_call_requested'
  ) => Promise<void>;
  onUpdateMemberStatus: (params: {
    uid: string;
    accountStatus: 'active' | 'blocked' | 'frozen';
    freezeUntil?: string;
    fraudFlag?: boolean;
    fraudNote?: string;
  }) => Promise<void>;
  onIssueGrant: (params: {
    targetUid: string;
    targetAlmodearUid: string;
    targetName: string;
    grantType: 'one_time' | 'monthly';
    hoursAmount: number;
    endDate?: string;
    note?: string;
  }) => Promise<void>;
  onCancelGrant: (grantId: string) => Promise<void>;
  onResolveReport: (report: ServiceReport, approve: boolean) => Promise<void>;
  onResolveExemption: (claim: ExemptionClaim, approve: boolean) => Promise<void>;
  onSelectProfile: (target: ProfileTarget) => void;
}

const ALL_PERMISSIONS: { id: AdminPermission; label: string }[] = [
  { id: 'hourRates', label: 'Adjust Hour USD Rates & Platform Fee' },
  { id: 'userVerification', label: 'Verify Photos, Fraud & Block/Freeze' },
  { id: 'disputesAndReports', label: 'Approve Reports & Deductions' },
  { id: 'witnessExemptions', label: 'Approve Witness Exemptions' },
  { id: 'apiGovernance', label: 'API Governance' },
  { id: 'ceoVoting', label: 'CEO Vote Eligibility' },
];

export function AdminPanelView({
  userProfile,
  userEmail,
  isPrimaryAdmin,
  currentDelegate,
  hourRates,
  successorConfig,
  delegates,
  ceoVotes,
  members,
  pictureHistory,
  grants,
  reports,
  exemptions,
  onSaveHourRates,
  onSaveDelegate,
  onVoteCeo,
  onSaveSuccessor,
  onVerifyMember,
  onUpdateMemberStatus,
  onIssueGrant,
  onCancelGrant,
  onResolveReport,
  onResolveExemption,
  onSelectProfile,
}: AdminPanelViewProps) {
  const [ratesDraft, setRatesDraft] = useState<HourRatesConfig>({
    ...hourRates,
    platformMonthlyFeeHours: hourRates.platformMonthlyFeeHours ?? 4,
  });
  const [delegateUid, setDelegateUid] = useState('');
  const [delegateAlmodearUid, setDelegateAlmodearUid] = useState('');
  const [delegateName, setDelegateName] = useState('');
  const [delegateEmail, setDelegateEmail] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<AdminPermission[]>([
    'userVerification',
    'witnessExemptions',
  ]);

  const [successorDraft, setSuccessorDraft] = useState<GovernanceSuccessor>(successorConfig);
  const [freezeDates, setFreezeDates] = useState<Record<string, string>>({});
  const [fraudNotes, setFraudNotes] = useState<Record<string, string>>({});

  // Grant management state
  const [grantTargetUid, setGrantTargetUid] = useState('');
  const [grantType, setGrantType] = useState<'one_time' | 'monthly'>('one_time');
  const [grantHours, setGrantHours] = useState(5);
  const [grantEndDate, setGrantEndDate] = useState('');
  const [grantNote, setGrantNote] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRatesDraft({
      ...hourRates,
      platformMonthlyFeeHours: hourRates.platformMonthlyFeeHours ?? 4,
    });
  }, [hourRates]);

  useEffect(() => {
    setSuccessorDraft(successorConfig);
  }, [successorConfig]);

  const isActiveSuccessor = useMemo(() => {
    if (!successorConfig.adminAbsent || !userEmail || !successorConfig.successorEmail) return false;
    if (userEmail.toLowerCase() !== successorConfig.successorEmail.toLowerCase()) return false;
    const today = new Date().toISOString().slice(0, 10);
    const afterStart =
      !successorConfig.successorStartDate || today >= successorConfig.successorStartDate;
    const beforeEnd =
      !successorConfig.successorEndDate || today <= successorConfig.successorEndDate;
    return afterStart && beforeEnd;
  }, [successorConfig, userEmail]);

  const voteTallies = useMemo(() => {
    const counts: Record<string, { name: string; count: number }> = {};
    for (const v of ceoVotes) {
      if (!counts[v.candidateUid]) {
        counts[v.candidateUid] = { name: v.candidateName, count: 0 };
      }
      counts[v.candidateUid].count += 1;
    }
    return Object.entries(counts).sort((a, b) => b[1].count - a[1].count);
  }, [ceoVotes]);

  const electedCeoUid = voteTallies[0]?.[0] || null;
  const isElectedCeoActing = Boolean(
    successorConfig.adminAbsent && userProfile && electedCeoUid === userProfile.uid
  );

  const hasFullAdmin = isPrimaryAdmin || isActiveSuccessor || isElectedCeoActing;
  const canDo = (perm: AdminPermission) =>
    hasFullAdmin || Boolean(currentDelegate?.permissions.includes(perm));

  const togglePermission = (perm: AdminPermission) => {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm].slice(0, 6)
    );
  };

  const handleSaveRates = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const values = [
      ratesDraft.closedUsd,
      ratesDraft.easyUsd,
      ratesDraft.mediumUsd,
      ratesDraft.hardUsd,
      ratesDraft.platformMonthlyFeeHours ?? 4,
    ];
    if (values.some((v) => !Number.isFinite(Number(v)) || Number(v) < 0)) {
      setErrorMsg('Please enter valid non-negative numbers for all hour rates and monthly fee.');
      return;
    }
    try {
      await onSaveHourRates({
        closedUsd: Number(ratesDraft.closedUsd),
        easyUsd: Number(ratesDraft.easyUsd),
        mediumUsd: Number(ratesDraft.mediumUsd),
        hardUsd: Number(ratesDraft.hardUsd),
        platformMonthlyFeeHours: Number(ratesDraft.platformMonthlyFeeHours ?? 4),
      });
      setFeedback('Hour equivalent USD rates and monthly platform fee updated.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err, 'Unable to update hour rates.'));
    }
  };

  const handleAssignDelegate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    if (!delegateUid.trim() || !delegateName.trim()) return;
    try {
      await onSaveDelegate({
        uid: delegateUid.trim(),
        almodearUid: delegateAlmodearUid.trim() || 'ALM-DELEG1',
        displayName: delegateName.trim().slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        email: delegateEmail.trim().slice(0, BLUEPRINT_LIMITS.EMAIL_MAX),
        permissions: selectedPerms,
      });
      setDelegateUid('');
      setDelegateAlmodearUid('');
      setDelegateName('');
      setDelegateEmail('');
      setFeedback('Delegate permissions saved.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err, 'Unable to save delegate permissions.'));
    }
  };

  const handleSaveSuccessor = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onSaveSuccessor(successorDraft);
      setFeedback('Successor schedule and absence status updated.');
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err, 'Unable to save successor configuration.'));
    }
  };

  const handleCreateGrant = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const member = members.find((m) => m.uid === grantTargetUid) || members[0];
    if (!member) return;
    const hrs = Number(grantHours);
    if (!Number.isFinite(hrs) || hrs < 0.5) {
      setErrorMsg('Enter a valid grant hours credit (>= 0.5h).');
      return;
    }
    try {
      await onIssueGrant({
        targetUid: member.uid,
        targetAlmodearUid: member.almodearUid,
        targetName: member.displayName,
        grantType,
        hoursAmount: Number(hrs.toFixed(2)),
        endDate: grantType === 'monthly' ? grantEndDate : undefined,
        note: grantNote.trim().slice(0, 240),
      });
      setGrantNote('');
      setFeedback(`Issued ${grantType} grant of ${hrs}h to ${member.displayName} (${member.almodearUid}).`);
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err, 'Unable to issue grant.'));
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-24 md:pb-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin Control, Fraud Detection & Grants</h1>
          <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
            Adjust hour rates & monthly platform fee, inspect live Picture History logs, block or freeze accounts, issue one-time or recurring grants, and manage governance.
          </p>
        </div>

        <div className="gold-container rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-2 self-start">
          <Crown className="w-4 h-4 text-[#8a681c]" />
          <span>
            {isPrimaryAdmin
              ? 'Primary Admin'
              : isActiveSuccessor
                ? 'Active Successor'
                : isElectedCeoActing
                  ? 'Elected Acting CEO'
                  : currentDelegate
                    ? `Delegate (${currentDelegate.permissions.length} scopes)`
                    : 'Member Read-Only View'}
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl px-4 py-3 text-xs font-semibold bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]">
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div className="gold-container rounded-xl px-4 py-3 text-xs font-semibold">{feedback}</div>
      )}

      {/* Hour Equivalent USD Rates & Monthly Platform Fee */}
      <section className="gold-container rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <DollarSign className="w-5 h-5 text-[#8a681c]" />
          <h2 className="text-base font-semibold">Hour Equivalent Rates & Platform Monthly Fee</h2>
        </div>

        <form onSubmit={handleSaveRates} className="grid grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold mb-1">Closed ($/hr)</label>
            <input
              type="number"
              min={0}
              max={10000}
              disabled={!canDo('hourRates')}
              value={ratesDraft.closedUsd}
              onChange={(e) => setRatesDraft((r) => ({ ...r, closedUsd: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-lg text-sm font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Easy ($/hr)</label>
            <input
              type="number"
              min={0}
              max={10000}
              disabled={!canDo('hourRates')}
              value={ratesDraft.easyUsd}
              onChange={(e) => setRatesDraft((r) => ({ ...r, easyUsd: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-lg text-sm font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Medium ($/hr)</label>
            <input
              type="number"
              min={0}
              max={10000}
              disabled={!canDo('hourRates')}
              value={ratesDraft.mediumUsd}
              onChange={(e) => setRatesDraft((r) => ({ ...r, mediumUsd: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-lg text-sm font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Hard ($/hr)</label>
            <input
              type="number"
              min={0}
              max={10000}
              disabled={!canDo('hourRates')}
              value={ratesDraft.hardUsd}
              onChange={(e) => setRatesDraft((r) => ({ ...r, hardUsd: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-lg text-sm font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Monthly Fee (Hours)</label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              disabled={!canDo('hourRates')}
              value={ratesDraft.platformMonthlyFeeHours ?? 4}
              onChange={(e) =>
                setRatesDraft((r) => ({ ...r, platformMonthlyFeeHours: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 rounded-lg text-sm font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610] disabled:opacity-60"
            />
          </div>
          <button
            type="submit"
            disabled={!canDo('hourRates')}
            className="gold-accent-btn py-2.5 px-4 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Update Config
          </button>
        </form>
      </section>

      {/* Grant Management (One-Time or Monthly until End Date) */}
      <section className="gold-container rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Gift className="w-5 h-5 text-[#8a681c]" />
          <h2 className="text-base font-semibold">Grant Management (One-Time & Monthly Grants)</h2>
        </div>

        <form onSubmit={handleCreateGrant} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs">
          <div>
            <label className="block font-semibold mb-1">Recipient Member</label>
            <select
              disabled={!hasFullAdmin}
              value={grantTargetUid || members[0]?.uid || ''}
              onChange={(e) => setGrantTargetUid(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
            >
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName} ({m.almodearUid})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Grant Schedule</label>
            <select
              disabled={!hasFullAdmin}
              value={grantType}
              onChange={(e) => setGrantType(e.target.value as 'one_time' | 'monthly')}
              className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
            >
              <option value="one_time">One-Time Payment</option>
              <option value="monthly">Monthly Until End Date</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Hours Credit</label>
            <input
              type="number"
              min={0.5}
              max={10000}
              step="0.5"
              disabled={!hasFullAdmin}
              value={grantHours}
              onChange={(e) => setGrantHours(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">
              {grantType === 'monthly' ? 'Monthly End Date' : 'Note / Purpose'}
            </label>
            {grantType === 'monthly' ? (
              <input
                type="date"
                disabled={!hasFullAdmin}
                value={grantEndDate}
                onChange={(e) => setGrantEndDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            ) : (
              <input
                type="text"
                disabled={!hasFullAdmin}
                value={grantNote}
                onChange={(e) => setGrantNote(e.target.value)}
                placeholder="Medical / hardship support..."
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            )}
          </div>
          <button
            type="submit"
            disabled={!hasFullAdmin || members.length === 0}
            className="gold-accent-btn py-2.5 px-4 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
          >
            Issue Grant
          </button>
        </form>

        {grants.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-[#d8c38a] text-xs">
            {grants.map((g) => (
              <div key={g.id} className="bg-white rounded-lg p-3 border border-[#d8c38a] flex items-center justify-between gap-2">
                <div className="space-y-1">
                  <UserAvatarBadge
                    uid={g.targetUid}
                    almodearUid={g.targetAlmodearUid}
                    name={g.targetName}
                    members={members}
                    onSelectProfile={onSelectProfile}
                    size="sm"
                  />
                  <div className="text-[11px] text-[#5a4e36]">
                    {g.grantType === 'monthly' ? `Monthly until ${g.endDate || 'specified date'}` : 'One-Time'} ·{' '}
                    <strong className="font-mono-tabular">+{g.hoursAmount}h</strong> · {g.status}
                  </div>
                </div>
                {hasFullAdmin && g.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => void onCancelGrant(g.id)}
                    className="px-2.5 py-1 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] font-semibold cursor-pointer"
                  >
                    Stop Grant
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Member User Management: Picture History Fraud Detection, Block, Freeze */}
      <section className="gold-container rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[#8a681c]" />
          <h2 className="text-base font-semibold">User Verification, Picture History Fraud Log & Block / Freeze Controls</h2>
        </div>

        {members.length === 0 ? (
          <p className="text-xs text-[#5a4e36]">No member records loaded yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {members.map((m) => {
              const historyPics = pictureHistory.filter((p) => p.uid === m.uid);
              const accountStatus = m.accountStatus || 'active';
              return (
                <article key={m.uid} className="bg-white rounded-xl border border-[#d8c38a] p-4 text-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <UserAvatarBadge
                        uid={m.uid}
                        almodearUid={m.almodearUid}
                        name={m.displayName}
                        members={members}
                        onSelectProfile={onSelectProfile}
                        size="md"
                        showOnlineDot
                        subtitle={`Verification: ${m.verificationStatus.toUpperCase()}${m.nationality ? ` · ${m.nationality}` : ''}`}
                      />
                      <div className="text-[11px] text-[#5a4e36]">
                        Account Status: <strong className="uppercase">{accountStatus}</strong>
                        {accountStatus === 'frozen' && m.freezeUntil ? ` (until ${m.freezeUntil})` : ''}
                        {m.fraudFlag && (
                          <span className="ml-2 text-[#991b1b] font-bold">· FRAUD FLAGGED</span>
                        )}
                      </div>
                    </div>

                    {canDo('userVerification') && (
                      <div className="flex flex-wrap gap-1.5 justify-end">
                        <button
                          type="button"
                          onClick={() => void onVerifyMember(m.uid, 'verified')}
                          disabled={m.verificationStatus === 'verified'}
                          className="gold-accent-btn px-2 py-1 rounded font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3 h-3" />
                          <span>Verify</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onVerifyMember(m.uid, 'unverified')}
                          disabled={m.verificationStatus === 'unverified'}
                          className="px-2 py-1 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3 h-3" />
                          <span>Unverify</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onVerifyMember(m.uid, 'video_call_requested')}
                          className="px-2 py-1 rounded bg-[#f7f2e3] border border-[#d8c38a] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Video className="w-3 h-3" />
                          <span>Call</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Picture History Log for Multi-Account / Impersonation Review */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-[#5a4e36]">
                      Live Picture History ({historyPics.length} snapshots)
                    </div>
                    {historyPics.length > 0 ? (
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {historyPics.map((pic) => (
                          <img
                            key={pic.id}
                            src={pic.photoDataUrl}
                            alt={`${m.displayName} history`}
                            className="w-16 h-12 object-cover rounded border border-[#d8c38a] shrink-0"
                          />
                        ))}
                      </div>
                    ) : m.livePhotoDataUrl ? (
                      <img
                        src={m.livePhotoDataUrl}
                        alt={`${m.displayName} live photo`}
                        className="w-20 h-14 object-cover rounded border border-[#d8c38a]"
                      />
                    ) : (
                      <p className="text-[11px] text-[#7a6d52]">No snapshots captured yet.</p>
                    )}
                  </div>

                  {canDo('userVerification') && (
                    <div className="space-y-2 pt-2 border-t border-[#efe7cf]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {accountStatus !== 'blocked' ? (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateMemberStatus({ uid: m.uid, accountStatus: 'blocked' })
                            }
                            className="px-2.5 py-1 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Block</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateMemberStatus({ uid: m.uid, accountStatus: 'active', freezeUntil: '' })
                            }
                            className="px-2.5 py-1 rounded bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>Unblock</span>
                          </button>
                        )}

                        {accountStatus !== 'frozen' ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="date"
                              value={freezeDates[m.uid] || ''}
                              onChange={(e) =>
                                setFreezeDates((prev) => ({ ...prev, [m.uid]: e.target.value }))
                              }
                              className="px-1.5 py-1 rounded border border-[#d8c38a] text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateMemberStatus({
                                  uid: m.uid,
                                  accountStatus: 'frozen',
                                  freezeUntil: freezeDates[m.uid] || '2027-01-01',
                                })
                              }
                              className="px-2.5 py-1 rounded bg-[#eff6ff] border border-[#bfdbfe] text-[#1e40af] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Snowflake className="w-3 h-3" />
                              <span>Freeze</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateMemberStatus({ uid: m.uid, accountStatus: 'active', freezeUntil: '' })
                            }
                            className="px-2.5 py-1 rounded bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>Unfreeze</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={fraudNotes[m.uid] ?? m.fraudNote ?? ''}
                          onChange={(e) =>
                            setFraudNotes((prev) => ({ ...prev, [m.uid]: e.target.value }))
                          }
                          placeholder="Fraud check note..."
                          className="flex-1 px-2 py-1 rounded border border-[#d8c38a] text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateMemberStatus({
                              uid: m.uid,
                              accountStatus,
                              fraudFlag: !m.fraudFlag,
                              fraudNote: (fraudNotes[m.uid] ?? m.fraudNote ?? '').slice(0, 240),
                            })
                          }
                          className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                            m.fraudFlag
                              ? 'bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46]'
                              : 'bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]'
                          }`}
                        >
                          {m.fraudFlag ? 'Clear Fraud' : 'Flag Fraud'}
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

      {/* Delegation + CEO Voting + Successor */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="gold-container rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#8a681c]" />
            <h2 className="text-base font-semibold">Delegate Admin Tasks</h2>
          </div>

          <form onSubmit={handleAssignDelegate} className="space-y-2.5 text-xs">
            {members.length > 0 && (
              <select
                value={delegateUid}
                onChange={(e) => {
                  const m = members.find((x) => x.uid === e.target.value);
                  setDelegateUid(e.target.value);
                  if (m) {
                    setDelegateAlmodearUid(m.almodearUid);
                    setDelegateName(m.displayName);
                  }
                }}
                disabled={!hasFullAdmin}
                className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
              >
                <option value="">Select Registered Member...</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName} ({m.almodearUid})
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              required
              disabled={!hasFullAdmin}
              value={delegateUid}
              onChange={(e) => setDelegateUid(e.target.value)}
              placeholder="Member Auth UID"
              className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610] font-mono-tabular"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                disabled={!hasFullAdmin}
                value={delegateName}
                onChange={(e) => setDelegateName(e.target.value)}
                placeholder="Name"
                className="px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
              />
              <input
                type="text"
                disabled={!hasFullAdmin}
                value={delegateAlmodearUid}
                onChange={(e) => setDelegateAlmodearUid(e.target.value)}
                placeholder="ALM-1"
                className="px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610] font-mono-tabular"
              />
            </div>
            <input
              type="email"
              disabled={!hasFullAdmin}
              value={delegateEmail}
              onChange={(e) => setDelegateEmail(e.target.value)}
              placeholder="Delegate Email"
              className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
            />

            <div className="space-y-1 pt-1">
              <span className="font-semibold">Specify Panel Control Scope:</span>
              <div className="grid grid-cols-1 gap-1">
                {ALL_PERMISSIONS.map((perm) => (
                  <label key={perm.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!hasFullAdmin}
                      checked={selectedPerms.includes(perm.id)}
                      onChange={() => togglePermission(perm.id)}
                      className="accent-[#c59b38]"
                    />
                    <span>{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={!hasFullAdmin}
              className="w-full gold-accent-btn py-2 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
            >
              Grant Delegated Control
            </button>
          </form>
        </section>

        {/* Delegates CEO Election */}
        <section className="gold-container rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Vote className="w-4 h-4 text-[#8a681c]" />
            <h2 className="text-base font-semibold">Delegates Vote for Acting CEO</h2>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {delegates.length === 0 ? (
              <p className="text-xs text-[#5a4e36]">No delegates assigned yet.</p>
            ) : (
              delegates.map((d) => {
                const count = ceoVotes.filter((v) => v.candidateUid === d.uid).length;
                const isWinner = electedCeoUid === d.uid && count > 0;
                return (
                  <div
                    key={d.uid}
                    className="bg-white rounded-lg p-3 border border-[#d8c38a] text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <UserAvatarBadge
                        uid={d.uid}
                        almodearUid={d.almodearUid}
                        name={d.displayName}
                        members={members}
                        onSelectProfile={onSelectProfile}
                        size="sm"
                      />
                      <span className="font-mono-tabular font-bold shrink-0">
                        {count} votes {isWinner ? '· Leading CEO' : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5a4e36]">
                      Scopes: {d.permissions.join(', ')}
                    </div>
                    {currentDelegate && (
                      <button
                        type="button"
                        onClick={() => void onVoteCeo(d.uid, d.displayName)}
                        className="gold-accent-btn px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer"
                      >
                        Vote for {d.displayName}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Successor by Email */}
        <section className="gold-container rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#8a681c]" />
            <h2 className="text-base font-semibold">Admin Successor by Email</h2>
          </div>

          <form onSubmit={handleSaveSuccessor} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Successor Email</label>
              <input
                type="email"
                disabled={!hasFullAdmin}
                value={successorDraft.successorEmail}
                onChange={(e) =>
                  setSuccessorDraft((s) => ({ ...s, successorEmail: e.target.value }))
                }
                placeholder="successor@example.com"
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Absence Start</label>
                <input
                  type="date"
                  disabled={!hasFullAdmin}
                  value={successorDraft.successorStartDate}
                  onChange={(e) =>
                    setSuccessorDraft((s) => ({ ...s, successorStartDate: e.target.value }))
                  }
                  className="w-full px-2 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Absence End</label>
                <input
                  type="date"
                  disabled={!hasFullAdmin}
                  value={successorDraft.successorEndDate}
                  onChange={(e) =>
                    setSuccessorDraft((s) => ({ ...s, successorEndDate: e.target.value }))
                  }
                  className="w-full px-2 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#1a1610]"
                />
              </div>
            </div>

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="font-semibold">Admin Currently Absent</span>
              <input
                type="checkbox"
                disabled={!hasFullAdmin}
                checked={successorDraft.adminAbsent}
                onChange={(e) =>
                  setSuccessorDraft((s) => ({ ...s, adminAbsent: e.target.checked }))
                }
                className="w-4 h-4 accent-[#c59b38]"
              />
            </label>

            <button
              type="submit"
              disabled={!hasFullAdmin}
              className="w-full gold-accent-btn py-2 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
            >
              Save Successor Designation
            </button>
          </form>
        </section>
      </div>

      {/* Reports & Witness Exemption Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#e5decb] dark:border-[#34363c] p-4 space-y-3">
          <h3 className="text-sm font-semibold">Service Accountability Reports</h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {reports.length === 0 ? (
              <p className="text-xs text-[#5a554c] dark:text-[#b8b3a8]">No pending accountability reports.</p>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="gold-container-muted rounded-lg p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <UserAvatarBadge
                      uid={rep.targetUid}
                      almodearUid={rep.targetAlmodearUid}
                      name={rep.targetName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      size="xs"
                    />
                    <span className="font-mono-tabular shrink-0">-{rep.requestedDeductionHours}h ({rep.status})</span>
                  </div>
                  <p className="text-[11px] text-[#5a4e36]">{rep.reason}</p>
                  {rep.status === 'pending' && canDo('disputesAndReports') && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void onResolveReport(rep, true)}
                        className="flex-1 gold-accent-btn py-1 rounded-md font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Deduct Hours</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onResolveReport(rep, false)}
                        className="flex-1 bg-white border border-[#d8c38a] py-1 rounded-md font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#e5decb] dark:border-[#34363c] p-4 space-y-3">
          <h3 className="text-sm font-semibold">Witnessed Exemption Approvals</h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {exemptions.length === 0 ? (
              <p className="text-xs text-[#5a554c] dark:text-[#b8b3a8]">No exemption requests.</p>
            ) : (
              exemptions.map((claim) => (
                <div key={claim.id} className="gold-container-muted rounded-lg p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <UserAvatarBadge
                      uid={claim.requesterUid}
                      almodearUid={claim.requesterAlmodearUid}
                      name={claim.requesterName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      size="xs"
                    />
                    <span className="uppercase shrink-0">{claim.status}</span>
                  </div>
                  <p className="text-[11px]">{claim.reason}</p>
                  {claim.witnessStatement && (
                    <div className="text-[11px] text-[#5a4e36] flex flex-wrap items-center gap-1.5">
                      <span>Witness:</span>
                      {claim.witnessUid ? (
                        <UserAvatarBadge
                          uid={claim.witnessUid}
                          almodearUid={claim.witnessAlmodearUid}
                          name={claim.witnessName}
                          members={members}
                          onSelectProfile={onSelectProfile}
                          size="xs"
                          showUid={false}
                        />
                      ) : (
                        <strong>{claim.witnessName}</strong>
                      )}
                      <span>— {claim.witnessStatement}</span>
                    </div>
                  )}
                  {(claim.status === 'pending' || claim.status === 'witnessed') && canDo('witnessExemptions') && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void onResolveExemption(claim, true)}
                        className="flex-1 gold-accent-btn py-1 rounded-md font-semibold cursor-pointer"
                      >
                        Approve Excuse
                      </button>
                      <button
                        type="button"
                        onClick={() => void onResolveExemption(claim, false)}
                        className="flex-1 bg-white border border-[#d8c38a] py-1 rounded-md font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
