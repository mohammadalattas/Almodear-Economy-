import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Save,
  Send,
  FolderOpen,
  Scale,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  PaymentBatch,
  PaymentBatchRecipient,
  ProfileTarget,
  UserProfile,
} from '../types';
import { UserAvatarBadge } from './UserAvatarBadge';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';

interface BatchPaymentModalProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile | null;
  members: UserProfile[];
  savedBatches: PaymentBatch[];
  remainingBudgetHours?: number;
  initialTitle?: string;
  initialTotalHours?: number;
  initialAssociationId?: string;
  initialRecipients?: PaymentBatchRecipient[];
  initialSelectedBatchId?: string;
  onSaveBatch: (params: {
    batchId?: string;
    title: string;
    associationId?: string;
    totalHours: number;
    recipients: PaymentBatchRecipient[];
  }) => Promise<string | void>;
  onExecuteBatch: (params: {
    batchId?: string;
    title: string;
    associationId?: string;
    totalHours: number;
    recipients: PaymentBatchRecipient[];
  }) => Promise<void>;
  onDeleteBatch?: (batchId: string) => Promise<void>;
  onSelectProfile: (target: ProfileTarget) => void;
}

export function BatchPaymentModal({
  open,
  onClose,
  userProfile,
  members,
  savedBatches,
  remainingBudgetHours = 0,
  initialTitle = 'Investor & Associate Batch Payout',
  initialTotalHours = 10,
  initialAssociationId,
  initialRecipients,
  initialSelectedBatchId,
  onSaveBatch,
  onExecuteBatch,
  onDeleteBatch,
  onSelectProfile,
}: BatchPaymentModalProps) {
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [title, setTitle] = useState(initialTitle);
  const [associationId, setAssociationId] = useState<string | undefined>(initialAssociationId);
  const [totalHours, setTotalHours] = useState(initialTotalHours);
  const [recipients, setRecipients] = useState<PaymentBatchRecipient[]>(initialRecipients || []);
  const [addMemberUid, setAddMemberUid] = useState('');
  const [addRoleLabel, setAddRoleLabel] = useState('Investor (1x)');
  const [addWeight, setAddWeight] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFeedback(null);

    if (initialSelectedBatchId) {
      const found = savedBatches.find((b) => b.id === initialSelectedBatchId);
      if (found) {
        setSelectedBatchId(found.id);
        setTitle(found.title);
        setAssociationId(found.associationId);
        setTotalHours(found.totalHours);
        setRecipients(found.recipients);
        return;
      }
    }

    setSelectedBatchId('');
    setTitle(initialTitle);
    setAssociationId(initialAssociationId);
    setTotalHours(initialTotalHours);
    setRecipients(initialRecipients || []);
  }, [
    open,
    initialSelectedBatchId,
    initialTitle,
    initialAssociationId,
    initialTotalHours,
    initialRecipients,
    savedBatches,
  ]);

  const totalAllocatedPercent = useMemo(
    () => Number(recipients.reduce((sum, r) => sum + (Number(r.percent) || 0), 0).toFixed(2)),
    [recipients]
  );

  const totalAllocatedHours = useMemo(
    () => Number(recipients.reduce((sum, r) => sum + (Number(r.hours) || 0), 0).toFixed(2)),
    [recipients]
  );

  const externalPayoutHours = useMemo(
    () =>
      Number(
        recipients
          .filter((r) => r.uid !== userProfile?.uid)
          .reduce((sum, r) => sum + (Number(r.hours) || 0), 0)
          .toFixed(2)
      ),
    [recipients, userProfile?.uid]
  );

  if (!open) return null;

  const handleLoadBatch = (batchId: string) => {
    setError(null);
    setFeedback(null);
    if (!batchId) {
      setSelectedBatchId('');
      setTitle(initialTitle);
      setAssociationId(initialAssociationId);
      setTotalHours(initialTotalHours);
      setRecipients(initialRecipients || []);
      return;
    }
    const found = savedBatches.find((b) => b.id === batchId);
    if (found) {
      setSelectedBatchId(found.id);
      setTitle(found.title);
      setAssociationId(found.associationId);
      setTotalHours(found.totalHours);
      setRecipients(found.recipients);
      setFeedback(`Loaded saved batch "${found.title}".`);
    }
  };

  const handleTotalHoursChange = (nextTotal: number) => {
    const clean = Number.isFinite(nextTotal) ? Math.max(0, nextTotal) : 0;
    setTotalHours(clean);
    setRecipients((prev) =>
      prev.map((r) => ({
        ...r,
        hours: Number(((clean * (Number.isFinite(Number(r.percent)) ? Number(r.percent) : 0)) / 100).toFixed(2)),
      }))
    );
  };

  const handleRecalculateByWeights = () => {
    if (recipients.length === 0) return;
    const totalWeight = recipients.reduce((sum, r) => sum + Math.max(0.1, Number(r.weight) || 1), 0) || 1;
    setRecipients((prev) =>
      prev.map((r) => {
        const w = Math.max(0.1, Number(r.weight) || 1);
        const pct = Number(((w / totalWeight) * 100).toFixed(2));
        return {
          ...r,
          weight: w,
          percent: pct,
          hours: Number(((totalHours * pct) / 100).toFixed(2)),
        };
      })
    );
    setFeedback('Recalculated percentages and hours using recipient weights (1x / 2x).');
  };

  const handleAddRecipient = () => {
    setError(null);
    const chosen = members.find((m) => m.uid === addMemberUid) || members.find((m) => !recipients.some((r) => r.uid === m.uid));
    if (!chosen) return;
    if (recipients.some((r) => r.uid === chosen.uid)) {
      setError(`${chosen.displayName} is already in this payout batch.`);
      return;
    }
    if (recipients.length >= 25) {
      setError('Maximum 25 recipients per saved payout batch.');
      return;
    }

    const nextList: PaymentBatchRecipient[] = [
      ...recipients,
      {
        uid: chosen.uid,
        almodearUid: chosen.almodearUid,
        name: chosen.displayName,
        role: addRoleLabel.trim() || (addWeight === 2 ? 'Leader (2x)' : 'Investor (1x)'),
        weight: addWeight,
        percent: 0,
        hours: 0,
      },
    ];
    const totalW = nextList.reduce((sum, r) => sum + Math.max(0.1, Number(r.weight) || 1), 0) || 1;
    setRecipients(
      nextList.map((r) => {
        const pct = Number(((Math.max(0.1, r.weight || 1) / totalW) * 100).toFixed(2));
        return {
          ...r,
          percent: pct,
          hours: Number(((totalHours * pct) / 100).toFixed(2)),
        };
      })
    );
    setAddMemberUid('');
  };

  const handleUpdatePercent = (uid: string, pct: number) => {
    const cleanPct = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
    setRecipients((prev) =>
      prev.map((r) =>
        r.uid === uid
          ? {
              ...r,
              percent: cleanPct,
              hours: Number(((totalHours * cleanPct) / 100).toFixed(2)),
            }
          : r
      )
    );
  };

  const handleUpdateHours = (uid: string, hrs: number) => {
    const cleanHrs = Number.isFinite(hrs) ? Math.max(0, hrs) : 0;
    setRecipients((prev) =>
      prev.map((r) =>
        r.uid === uid
          ? {
              ...r,
              hours: cleanHrs,
              percent: totalHours > 0 ? Number(((cleanHrs / totalHours) * 100).toFixed(2)) : r.percent,
            }
          : r
      )
    );
  };

  const handleRemoveRecipient = (uid: string) => {
    setRecipients((prev) => prev.filter((r) => r.uid !== uid));
  };

  const handleSaveDraft = async () => {
    setError(null);
    setFeedback(null);
    if (!userProfile) return;
    if (title.trim().length < 2) {
      setError('Enter a batch title (at least 2 characters).');
      return;
    }
    setBusy(true);
    try {
      const savedId = await onSaveBatch({
        batchId: selectedBatchId || undefined,
        title: title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        associationId,
        totalHours,
        recipients,
      });
      if (savedId) setSelectedBatchId(savedId);
      setFeedback(`Saved batch "${title.trim()}" for future reuse.`);
    } catch (err) {
      setError(extractFriendlyErrorMessage(err, 'Unable to save payout batch.'));
    } finally {
      setBusy(false);
    }
  };

  const handleExecute = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!userProfile) return;
    if (title.trim().length < 2) {
      setError('Enter a batch title.');
      return;
    }
    if (recipients.length === 0 || externalPayoutHours <= 0) {
      setError('Add at least one external recipient with hours > 0 to execute payout.');
      return;
    }
    setBusy(true);
    try {
      await onExecuteBatch({
        batchId: selectedBatchId || undefined,
        title: title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        associationId,
        totalHours,
        recipients,
      });
      setFeedback(
        `Saved batch and executed ${externalPayoutHours.toFixed(2)}h payout across external recipients.`
      );
    } catch (err) {
      setError(extractFriendlyErrorMessage(err, 'Unable to execute batch payout.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Savable Batch Payment Dialog"
    >
      <div
        className="gold-container rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-5 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#d8c38a] pb-3.5">
          <div>
            <h2 className="text-lg font-bold">Savable Batch Payment · Investors & Associates</h2>
            <p className="text-[#5a4e36] mt-0.5">
              Save reusable payout templates, share association profits (2x leaders / 1x associates), or pay investors in one batch.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close batch payment dialog"
            className="p-1.5 rounded-lg bg-white border border-[#d8c38a] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Load Saved Batch Selector */}
        <div className="bg-white rounded-xl border border-[#d8c38a] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <FolderOpen className="w-4 h-4 text-[#8a681c] shrink-0" />
            <select
              value={selectedBatchId}
              onChange={(e) => handleLoadBatch(e.target.value)}
              className="flex-1 px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
            >
              <option value="">-- New / Unsaved Batch Draft --</option>
              {savedBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.totalHours}h · {b.recipients.length} recipients · Paid {b.executionCount}x)
                </option>
              ))}
            </select>
          </div>

          {selectedBatchId && onDeleteBatch && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setError(null);
                setBusy(true);
                try {
                  await onDeleteBatch(selectedBatchId);
                  setSelectedBatchId('');
                  setFeedback('Deleted saved batch draft.');
                } catch (err) {
                  setError(extractFriendlyErrorMessage(err, 'Unable to delete batch draft.'));
                } finally {
                  setBusy(false);
                }
              }}
              className="px-3 py-2 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Saved</span>
            </button>
          )}
        </div>

        <form onSubmit={handleExecute} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Batch Title / Purpose</label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monthly Investor Distribution / Solar Project Split"
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Total Pool (Hours)</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={100000}
                  step="0.25"
                  value={totalHours}
                  onChange={(e) => handleTotalHoursChange(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular font-bold"
                />
                <button
                  type="button"
                  onClick={handleRecalculateByWeights}
                  title="Distribute total hours automatically by weights"
                  className="px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Auto Split</span>
                </button>
              </div>
            </div>
          </div>

          {/* Add Recipient Bar */}
          <div className="bg-white rounded-xl border border-[#d8c38a] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold mb-1">Add Investor / Associate</label>
              <select
                value={addMemberUid}
                onChange={(e) => setAddMemberUid(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
              >
                <option value="">Select Member...</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName} ({m.almodearUid}){m.nationality ? ` · ${m.nationality}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold mb-1">Role Label</label>
              <input
                type="text"
                value={addRoleLabel}
                onChange={(e) => setAddRoleLabel(e.target.value)}
                placeholder="Investor / Associate"
                className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">Weight</label>
              <select
                value={addWeight}
                onChange={(e) => setAddWeight(Number(e.target.value))}
                className="w-full px-2 py-2 rounded-lg bg-white border border-[#d8c38a]"
              >
                <option value={1}>1x Standard</option>
                <option value={2}>2x Leader Double</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={handleAddRecipient}
                className="w-full gold-accent-btn py-2 px-3 rounded-lg font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Recipients Table */}
          <div className="bg-white rounded-xl border border-[#d8c38a] overflow-x-auto">
            {recipients.length === 0 ? (
              <div className="p-5 text-center text-[#5a4e36]">
                No recipients added yet. Add investors or associates above, or load a saved batch.
              </div>
            ) : (
              <table className="w-full text-left">
                <thead className="border-b border-[#d8c38a] text-[11px] uppercase text-[#5a4e36]">
                  <tr>
                    <th className="px-3 py-2.5">Recipient</th>
                    <th className="px-3 py-2.5">Role / Share Tier</th>
                    <th className="px-3 py-2.5">Percent (%)</th>
                    <th className="px-3 py-2.5">Hours</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe7cf]">
                  {recipients.map((rec) => {
                    const isSelf = rec.uid === userProfile?.uid;
                    return (
                      <tr key={rec.uid}>
                        <td className="px-3 py-2.5">
                          <UserAvatarBadge
                            uid={rec.uid}
                            almodearUid={rec.almodearUid}
                            name={rec.name}
                            members={members}
                            onSelectProfile={onSelectProfile}
                            size="xs"
                            subtitle={isSelf ? 'Retained Payer / Leader Share' : undefined}
                          />
                        </td>
                        <td className="px-3 py-2.5 font-medium">{rec.role || 'Associate'}</td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.1"
                            value={rec.percent}
                            onChange={(e) => handleUpdatePercent(rec.uid, Number(e.target.value))}
                            className="w-20 px-2 py-1 rounded border border-[#d8c38a] font-mono-tabular"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min={0}
                            max={100000}
                            step="0.05"
                            value={rec.hours}
                            onChange={(e) => handleUpdateHours(rec.uid, Number(e.target.value))}
                            className="w-24 px-2 py-1 rounded border border-[#d8c38a] font-mono-tabular font-semibold"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveRecipient(rec.uid)}
                            className="p-1 text-[#991b1b] hover:bg-[#fef2f2] rounded cursor-pointer"
                            title="Remove recipient"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-[#d8c38a] p-3">
            <div className="space-y-0.5">
              <div>
                Allocated: <strong className="font-mono-tabular">{totalAllocatedPercent}%</strong> ·{' '}
                <strong className="font-mono-tabular">{totalAllocatedHours}h</strong> total (
                <strong className="font-mono-tabular">{externalPayoutHours}h</strong> outgoing transfers)
              </div>
              <div className="text-[11px] text-[#5a4e36]">
                Your Available Service Budget: <strong className="font-mono-tabular">{remainingBudgetHours.toFixed(2)}h</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveDraft()}
                className="px-4 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Batch Draft</span>
              </button>
              <button
                type="submit"
                disabled={busy}
                className="gold-accent-btn px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{busy ? 'Processing...' : 'Save & Pay Batch'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg px-3 py-2 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {feedback && (
            <div className="flex items-center gap-2 rounded-lg px-3 py-2 bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
