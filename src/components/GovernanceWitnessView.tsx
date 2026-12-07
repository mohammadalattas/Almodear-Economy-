import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Video,
  ShieldCheck,
  FileCheck2,
  AlertTriangle,
  UserCheck,
  UserCog,
  Megaphone,
  HeartHandshake,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  ExemptionClaim,
  MediaType,
  PictureHistoryEntry,
  ProfileTarget,
  ServiceReport,
  UserProfile,
  WealthSuccessorPlan,
  WealthSuccessorRecipient,
} from '../types';
import { isSafeHttpUrl } from '../data/catalog';
import { UserAvatarBadge } from './UserAvatarBadge';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';

interface GovernanceWitnessViewProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  members: UserProfile[];
  exemptions: ExemptionClaim[];
  reports: ServiceReport[];
  pictureHistory: PictureHistoryEntry[];
  wealthSuccessorPlan: WealthSuccessorPlan | null;
  prefillReportTarget?: { uid: string; almodearUid: string; name: string } | null;
  onUpdateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onSaveLivePhoto: (photoDataUrl: string) => Promise<void>;
  onRequestVideoCall: () => Promise<void>;
  onSaveWealthSuccessors: (plan: {
    absenceMonths: number;
    successors: WealthSuccessorRecipient[];
  }) => Promise<void>;
  onSubmitExemption: (reason: string, evidenceSummary: string) => Promise<void>;
  onSubmitWitnessStatement: (exemptionId: string, statement: string) => Promise<void>;
  onSubmitReport: (params: {
    targetUid: string;
    targetAlmodearUid: string;
    targetName: string;
    reason: string;
    requestedDeductionHours: number;
    roleContext: 'client_to_provider' | 'provider_to_client';
  }) => Promise<void>;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

export function GovernanceWitnessView({
  userProfile,
  isSignedIn,
  members,
  exemptions,
  reports,
  pictureHistory,
  wealthSuccessorPlan,
  prefillReportTarget,
  onUpdateProfile,
  onSaveLivePhoto,
  onRequestVideoCall,
  onSaveWealthSuccessors,
  onSubmitExemption,
  onSubmitWitnessStatement,
  onSubmitReport,
  onSelectProfile,
  onRequireSignIn,
}: GovernanceWitnessViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(
    userProfile?.livePhotoDataUrl || null
  );
  const [videoCallOpen, setVideoCallOpen] = useState(false);

  // Editable Profile & Map Card Ad State
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [nationality, setNationality] = useState(userProfile?.nationality || '');
  const [country, setCountry] = useState(userProfile?.country || 'Saudi Arabia');
  const [city, setCity] = useState(userProfile?.city || 'Riyadh');
  const [district, setDistrict] = useState(userProfile?.district || 'Al Olaya');
  const [dailyWorkingHours, setDailyWorkingHours] = useState(userProfile?.dailyWorkingHours ?? 8);
  const [publicContact, setPublicContact] = useState(userProfile?.publicContact || '');
  const [socialLink, setSocialLink] = useState(userProfile?.socialLink || '');
  const [serviceProfile, setServiceProfile] = useState(userProfile?.serviceProfile || '');
  const [adTitle, setAdTitle] = useState(userProfile?.adTitle || '');
  const [adDescription, setAdDescription] = useState(userProfile?.adDescription || '');
  const [adMediaUrl, setAdMediaUrl] = useState(userProfile?.adMediaUrl || '');
  const [adMediaType, setAdMediaType] = useState<MediaType>(userProfile?.adMediaType || 'image');

  // Wealth Successors (1–multiple, 1–24 months absence)
  const [absenceMonths, setAbsenceMonths] = useState(wealthSuccessorPlan?.absenceMonths ?? 6);
  const [successors, setSuccessors] = useState<WealthSuccessorRecipient[]>(
    wealthSuccessorPlan?.successors || [{ almodearUid: '', name: '', sharePercent: 100 }]
  );

  // Exemption state
  const [exemptionReason, setExemptionReason] = useState('');
  const [exemptionEvidence, setExemptionEvidence] = useState('');
  const [witnessStatements, setWitnessStatements] = useState<Record<string, string>>({});

  // Report state
  const [targetUid, setTargetUid] = useState(prefillReportTarget?.uid || 'seed_user_1');
  const [targetAlmodearUid, setTargetAlmodearUid] = useState(
    prefillReportTarget?.almodearUid || 'ALM-1'
  );
  const [targetName, setTargetName] = useState(prefillReportTarget?.name || 'Tariq Al-Mansoor');
  const [reportReason, setReportReason] = useState('');
  const [deductionHours, setDeductionHours] = useState(1);
  const [roleContext, setRoleContext] = useState<'client_to_provider' | 'provider_to_client'>(
    'client_to_provider'
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (prefillReportTarget) {
      setTargetUid(prefillReportTarget.uid);
      setTargetAlmodearUid(prefillReportTarget.almodearUid);
      setTargetName(prefillReportTarget.name);
    }
  }, [prefillReportTarget]);

  useEffect(() => {
    if (userProfile) {
      setCapturedPhoto(userProfile.livePhotoDataUrl || null);
      setDisplayName(userProfile.displayName || '');
      setNationality(userProfile.nationality || '');
      setCountry(userProfile.country || 'Saudi Arabia');
      setCity(userProfile.city || 'Riyadh');
      setDistrict(userProfile.district || 'Al Olaya');
      setDailyWorkingHours(userProfile.dailyWorkingHours ?? 8);
      setPublicContact(userProfile.publicContact || '');
      setSocialLink(userProfile.socialLink || '');
      setServiceProfile(userProfile.serviceProfile || '');
      setAdTitle(userProfile.adTitle || '');
      setAdDescription(userProfile.adDescription || '');
      setAdMediaUrl(userProfile.adMediaUrl || '');
      setAdMediaType(userProfile.adMediaType || 'image');
    }
  }, [userProfile]);

  useEffect(() => {
    if (wealthSuccessorPlan) {
      setAbsenceMonths(wealthSuccessorPlan.absenceMonths);
      if (wealthSuccessorPlan.successors.length > 0) {
        setSuccessors(wealthSuccessorPlan.successors);
      }
    }
  }, [wealthSuccessorPlan]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleSaveProfileAndAd = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    const cleanSocial = isSafeHttpUrl(socialLink) ? socialLink.trim().slice(0, 200) : '';
    const cleanAdMedia = isSafeHttpUrl(adMediaUrl)
      ? adMediaUrl.trim().slice(0, BLUEPRINT_LIMITS.MEDIA_URL_MAX)
      : '';
    const hoursNum = Number(dailyWorkingHours);
    const safeDailyHours = Number.isFinite(hoursNum)
      ? Math.max(1, Math.min(24, hoursNum))
      : 8;
    try {
      await onUpdateProfile({
        displayName: (displayName.trim() || userProfile.displayName).slice(
          0,
          BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
        ),
        nationality: nationality.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        country: country.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        city: city.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        district: district.trim().slice(0, BLUEPRINT_LIMITS.GEO_NAME_MAX),
        dailyWorkingHours: safeDailyHours,
        publicContact: publicContact.trim().slice(0, 120),
        socialLink: cleanSocial,
        serviceProfile: serviceProfile.trim().slice(0, 400),
        adTitle: adTitle.trim().slice(0, BLUEPRINT_LIMITS.AD_TITLE_MAX),
        adDescription: adDescription.trim().slice(0, BLUEPRINT_LIMITS.AD_DESC_MAX),
        adMediaUrl: cleanAdMedia,
        adMediaType,
      });
      setFeedback('Profile details, service bio, and map card Ad updated.');
    } catch (err) {
      setFeedback(extractFriendlyErrorMessage(err, 'Unable to update profile details.'));
    }
  };

  const handleSaveSuccessors = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    const valid = successors
      .filter((s) => s.almodearUid.trim() && s.name.trim())
      .map((s) => ({
        ...s,
        sharePercent: Number.isFinite(Number(s.sharePercent))
          ? Math.max(1, Math.min(100, Number(s.sharePercent)))
          : 1,
      }));
    if (valid.length === 0) return;
    try {
      await onSaveWealthSuccessors({
        absenceMonths: Number.isFinite(Number(absenceMonths))
          ? Math.max(1, Math.min(24, Math.floor(Number(absenceMonths))))
          : 6,
        successors: valid.slice(0, 10),
      });
      setFeedback(`Saved ${valid.length} wealth successor(s) for ${absenceMonths}-month absence continuity.`);
    } catch (err) {
      setFeedback(extractFriendlyErrorMessage(err, 'Unable to save wealth successors.'));
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera access is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setCameraError('Camera permission denied. Allow camera access to capture your live Almodear verification photo.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const captureSnapshot = async () => {
    if (!videoRef.current) return;
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    setCapturedPhoto(dataUrl);
    stopCamera();
    try {
      await onSaveLivePhoto(dataUrl);
      setFeedback('Live photo saved and appended to your immutable Picture History Log.');
    } catch (err) {
      setFeedback(extractFriendlyErrorMessage(err, 'Unable to save live verification photo.'));
    }
  };

  const handleRequestVideoCall = async () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setVideoCallOpen(true);
    try {
      await onRequestVideoCall();
      setFeedback('Admin verification video call session queued.');
    } catch (err) {
      setFeedback(extractFriendlyErrorMessage(err, 'Unable to queue video call request.'));
    }
  };

  const handleExemptionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (exemptionReason.trim().length < 4 || exemptionEvidence.trim().length < 4) return;
    try {
      await onSubmitExemption(
        exemptionReason.trim().slice(0, BLUEPRINT_LIMITS.REASON_MAX),
        exemptionEvidence.trim().slice(0, BLUEPRINT_LIMITS.EVIDENCE_MAX)
      );
      setExemptionReason('');
      setExemptionEvidence('');
      setFeedback('Exemption request submitted. A peer or provider can now attach their witness statement.');
    } catch (err) {
      setFeedback(extractFriendlyErrorMessage(err, 'Unable to submit exemption request.'));
    }
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (reportReason.trim().length < 4) return;
    if (userProfile && targetAlmodearUid.trim() === userProfile.almodearUid) {
      setFeedback('You cannot file a report against your own Almodear UID.');
      return;
    }
    const rawDed = Number(deductionHours);
    if (!Number.isFinite(rawDed) || rawDed < 0 || rawDed > 100) {
      setFeedback('Enter a valid deduction amount between 0 and 100 hours.');
      return;
    }
    try {
      await onSubmitReport({
        targetUid: targetUid.trim() || 'seed_user_1',
        targetAlmodearUid: targetAlmodearUid.trim() || 'ALM-1',
        targetName: targetName.trim() || 'Network Member',
        reason: reportReason.trim().slice(0, BLUEPRINT_LIMITS.REASON_MAX),
        requestedDeductionHours: Number(rawDed.toFixed(2)),
        roleContext,
      });
      setReportReason('');
      setFeedback('Accountability report logged for review and potential hour deduction.');
    } catch (err) {
      setFeedback(extractFriendlyErrorMessage(err, 'Unable to submit accountability report.'));
    }
  };

  const myPictureHistory = pictureHistory.filter((p) => p.uid === userProfile?.uid);

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-24 md:pb-12">
      <div className="border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <h1 className="text-2xl font-bold tracking-tight">Profile, Live Picture Log, Map Ad & Witnesses</h1>
        <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
          Manage your profile, editable map card Ad, immutable live picture history log, wealth successors (1–24 months), and witness-backed exemptions.
        </p>
      </div>

      {feedback && (
        <div className="gold-container rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#166534]" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Profile Info + Map Card Ad Editor */}
      <form onSubmit={handleSaveProfileAndAd} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="gold-container rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCog className="w-5 h-5 text-[#8a681c]" />
              <h2 className="text-base font-semibold">Member Profile & Service Bio</h2>
            </div>
            <span className="font-mono-tabular font-bold px-2 py-0.5 rounded bg-white border border-[#d8c38a]">
              {userProfile?.almodearUid || 'Sign in'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold mb-1">Display Name</label>
              <input
                type="text"
                value={displayName}
                maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Daily Working Hours (1–24)</label>
              <input
                type="number"
                min={1}
                max={24}
                value={dailyWorkingHours}
                onChange={(e) => setDailyWorkingHours(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-mono-tabular"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block font-semibold mb-1">Nationality</label>
              <input
                type="text"
                value={nationality}
                maxLength={BLUEPRINT_LIMITS.GEO_NAME_MAX}
                onChange={(e) => setNationality(e.target.value)}
                placeholder="e.g. Saudi Arabian"
                className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">District</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold mb-1">Public Contact Info</label>
              <input
                type="text"
                value={publicContact}
                maxLength={120}
                onChange={(e) => setPublicContact(e.target.value)}
                placeholder="Phone / handle / Telegram..."
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Social Link (https://)</label>
              <input
                type="url"
                value={socialLink}
                maxLength={200}
                onChange={(e) => setSocialLink(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Service Profile Summary</label>
            <textarea
              rows={2}
              value={serviceProfile}
              maxLength={400}
              onChange={(e) => setServiceProfile(e.target.value)}
              placeholder="Certifications, core skills, tools, languages spoken..."
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
            />
          </div>
        </section>

        {/* Editable Map Card Ad */}
        <section className="gold-container rounded-xl p-5 space-y-3 text-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#8a681c]" />
              <h2 className="text-base font-semibold">Editable Map Pin Hover Ad Card</h2>
            </div>
            <p className="text-[#5a4e36]">
              Members hovering over your map pin or opening your service profile see this framed Picture or Video Ad.
            </p>

            <div>
              <label className="block font-semibold mb-1">Ad Headline</label>
              <input
                type="text"
                value={adTitle}
                maxLength={BLUEPRINT_LIMITS.AD_TITLE_MAX}
                onChange={(e) => setAdTitle(e.target.value)}
                placeholder="e.g. Same-Day Consultation & Inspection"
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Ad Picture or Video Link (https://)</label>
                <input
                  type="url"
                  value={adMediaUrl}
                  maxLength={BLUEPRINT_LIMITS.MEDIA_URL_MAX}
                  onChange={(e) => setAdMediaUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Media Type</label>
                <select
                  value={adMediaType}
                  onChange={(e) => setAdMediaType(e.target.value as MediaType)}
                  className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                >
                  <option value="image">Picture</option>
                  <option value="video">Video</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Ad Description</label>
              <textarea
                rows={2}
                value={adDescription}
                maxLength={BLUEPRINT_LIMITS.AD_DESC_MAX}
                onChange={(e) => setAdDescription(e.target.value)}
                placeholder="Short pitch shown inside map pin hover frame..."
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>

            {isSafeHttpUrl(adMediaUrl) && (
              <div className="w-full h-28 rounded-lg overflow-hidden border border-[#d8c38a] bg-black/5">
                {adMediaType === 'video' ? (
                  <video src={adMediaUrl} controls muted className="w-full h-full object-cover" />
                ) : (
                  <img
                    src={adMediaUrl}
                    alt="Ad Preview"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full gold-accent-btn py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Save Profile & Map Card Ad
          </button>
        </section>
      </form>

      {/* Live Camera Verification & Picture History Log + Wealth Successors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="gold-container rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#8a681c]" />
              <h2 className="text-base font-semibold">Live Camera & Picture History Log</h2>
            </div>
            <span className="text-xs font-semibold uppercase">
              {userProfile?.verificationStatus || 'unverified'}
            </span>
          </div>

          <p className="text-xs text-[#5a4e36]">
            Every live picture captured is permanently recorded in your Picture History Log so admins can prevent account takeover or duplicate accounts.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="bg-white rounded-lg border border-[#d8c38a] aspect-[4/3] overflow-hidden flex items-center justify-center">
              {cameraActive ? (
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              ) : capturedPhoto ? (
                <img
                  src={capturedPhoto}
                  alt="Live verification capture"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-4 text-xs text-[#6e5c31] space-y-1">
                  <Camera className="w-6 h-6 mx-auto" />
                  <p>No live photo captured yet</p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="w-full gold-accent-btn py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Open Live Camera</span>
                </button>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void captureSnapshot()}
                    className="w-full gold-accent-btn py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Capture & Log to History
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-white border border-[#d8c38a] cursor-pointer"
                  >
                    Cancel Camera
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleRequestVideoCall()}
                className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-white border border-[#d8c38a] hover:bg-[#fbf8ef] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Video className="w-4 h-4 text-[#8a681c]" />
                <span>Request Admin Video Call</span>
              </button>

              {cameraError && <p className="text-[11px] text-[#991b1b]">{cameraError}</p>}
            </div>
          </div>

          {videoCallOpen && (
            <div className="bg-white rounded-lg border border-[#d8c38a] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between font-semibold">
                <span>Live Admin Verification Call Room</span>
                <button
                  type="button"
                  onClick={() => setVideoCallOpen(false)}
                  className="underline cursor-pointer"
                >
                  End Room
                </button>
              </div>
              <p className="text-[#5a4e36]">
                Room ID: <span className="font-mono-tabular">VERIFY-{userProfile?.almodearUid || 'GUEST'}</span>
              </p>
            </div>
          )}

          {/* Picture History Thumbnails */}
          <div className="pt-2 border-t border-[#d8c38a] space-y-2">
            <div className="text-xs font-semibold">
              Picture History Log ({myPictureHistory.length} snapshots)
            </div>
            {myPictureHistory.length === 0 ? (
              <p className="text-[11px] text-[#5a4e36]">
                No snapshots recorded yet. Capture a live photo above to initialize your identity log.
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {myPictureHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-md overflow-hidden border border-[#d8c38a] bg-white"
                  >
                    <img
                      src={entry.photoDataUrl}
                      alt={`${entry.almodearUid} snapshot`}
                      className="w-full h-16 object-cover"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Wealth Successors (1 or multiple, 1–24 months absence) */}
        <section className="gold-container rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-[#8a681c]" />
            <div>
              <h2 className="text-base font-semibold">Successors of Earned Wealth (1–24 Months Absence)</h2>
              <p className="text-[#5a4e36]">
                Assign 1 or multiple Almodear successors to inherit your accumulated service hours if you are absent for the chosen duration.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveSuccessors} className="space-y-3">
            <div>
              <label className="block font-semibold mb-1">
                Inactivity / Absence Period Before Transfer (1–24 Months):{' '}
                <strong className="font-mono-tabular">{absenceMonths} months</strong>
              </label>
              <input
                type="range"
                min={1}
                max={24}
                value={absenceMonths}
                onChange={(e) => setAbsenceMonths(Number(e.target.value))}
                className="w-full accent-[#c59b38]"
              />
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {successors.map((succ, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-lg border border-[#d8c38a]">
                  <input
                    type="text"
                    placeholder="ALM-2"
                    value={succ.almodearUid}
                    onChange={(e) =>
                      setSuccessors((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, almodearUid: e.target.value } : item
                        )
                      )
                    }
                    className="col-span-3 px-2 py-1.5 rounded border border-[#e4d5ab] font-mono-tabular"
                  />
                  <input
                    type="text"
                    placeholder="Successor Name"
                    value={succ.name}
                    onChange={(e) =>
                      setSuccessors((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                      )
                    }
                    className="col-span-5 px-2 py-1.5 rounded border border-[#e4d5ab]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    placeholder="%"
                    value={Number.isFinite(succ.sharePercent) ? succ.sharePercent : ''}
                    onChange={(e) =>
                      setSuccessors((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                sharePercent:
                                  e.target.value === '' ? 1 : Number(e.target.value),
                              }
                            : item
                        )
                      )
                    }
                    className="col-span-3 px-2 py-1.5 rounded border border-[#e4d5ab] font-mono-tabular"
                  />
                  {successors.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSuccessors((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-[#991b1b] flex justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  setSuccessors((prev) =>
                    prev.length < 10 ? [...prev, { almodearUid: '', name: '', sharePercent: 0 }] : prev
                  )
                }
                className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Successor</span>
              </button>
              <button
                type="submit"
                className="flex-1 gold-accent-btn py-2 rounded-lg font-semibold cursor-pointer"
              >
                Save Wealth Successor Plan
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Mutual Reporting & Witness Exemptions */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gold-container rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#991b1b]" />
            <h2 className="text-base font-semibold">Service Accountability & Mutual Report</h2>
          </div>

          <form onSubmit={handleReportSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRoleContext('client_to_provider')}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  roleContext === 'client_to_provider'
                    ? 'gold-accent-btn'
                    : 'bg-white border border-[#d8c38a]'
                }`}
              >
                Report Provider
              </button>
              <button
                type="button"
                onClick={() => setRoleContext('provider_to_client')}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  roleContext === 'provider_to_client'
                    ? 'gold-accent-btn'
                    : 'bg-white border border-[#d8c38a]'
                }`}
              >
                Report Client
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="Member Name"
                className="px-2.5 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
              />
              <input
                type="text"
                required
                value={targetAlmodearUid}
                onChange={(e) => setTargetAlmodearUid(e.target.value)}
                placeholder="ALM-1"
                className="px-2.5 py-2 rounded-lg text-xs font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610]"
              />
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={deductionHours}
                onChange={(e) => setDeductionHours(Number(e.target.value))}
                placeholder="Deduct hrs"
                className="px-2.5 py-2 rounded-lg text-xs font-mono-tabular bg-white border border-[#d8c38a] text-[#1a1610]"
              />
            </div>

            <textarea
              rows={2}
              required
              maxLength={BLUEPRINT_LIMITS.REASON_MAX}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the missed appointment, incomplete service, or conduct claim..."
              className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
            />

            <button
              type="submit"
              className="w-full gold-accent-btn py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Submit Accountability Report
            </button>
          </form>

          {reports.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#d8c38a] max-h-44 overflow-y-auto">
              {reports.slice(0, 4).map((r) => (
                <div key={r.id} className="bg-white rounded-md p-2 text-[11px] flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <UserAvatarBadge
                      uid={r.targetUid}
                      almodearUid={r.targetAlmodearUid}
                      name={r.targetName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      size="xs"
                    />
                    <span className="truncate text-[#4b4231]">{r.reason}</span>
                  </div>
                  <span className="font-mono-tabular shrink-0 uppercase">{r.status} (-{r.requestedDeductionHours}h)</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Who Can't Serve & Witness Statements */}
        <div className="gold-container rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[#8a681c]" />
            <h2 className="text-base font-semibold">Who Can&apos;t Serve · Exemption & Witnesses</h2>
          </div>

          <form onSubmit={handleExemptionSubmit} className="space-y-3">
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.REASON_MAX}
              value={exemptionReason}
              onChange={(e) => setExemptionReason(e.target.value)}
              placeholder="Reason unable to serve (e.g., medical, caregiving, emergency)"
              className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
            />
            <textarea
              rows={2}
              required
              maxLength={BLUEPRINT_LIMITS.EVIDENCE_MAX}
              value={exemptionEvidence}
              onChange={(e) => setExemptionEvidence(e.target.value)}
              placeholder="Evidence reference or documentation summary..."
              className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-[#d8c38a] text-[#1a1610]"
            />
            <button
              type="submit"
              className="w-full gold-accent-btn py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Submit Excuse & Evidence
            </button>
          </form>

          <div className="space-y-2 max-h-48 overflow-y-auto pt-2 border-t border-[#d8c38a]">
            {exemptions.map((claim) => {
              const isOwn = userProfile?.uid === claim.requesterUid;
              const canWitness = isSignedIn && !isOwn && claim.status === 'pending';
              return (
                <article key={claim.id} className="bg-white rounded-lg p-3 border border-[#e4d5ab] text-xs space-y-1.5">
                  <div className="flex justify-between items-center font-semibold gap-2">
                    <UserAvatarBadge
                      uid={claim.requesterUid}
                      almodearUid={claim.requesterAlmodearUid}
                      name={claim.requesterName}
                      members={members}
                      onSelectProfile={onSelectProfile}
                      size="xs"
                    />
                    <span className="uppercase text-[10px]">{claim.status}</span>
                  </div>
                  <p>{claim.reason}</p>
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
                  {canWitness && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={witnessStatements[claim.id] || ''}
                        onChange={(e) =>
                          setWitnessStatements((prev) => ({
                            ...prev,
                            [claim.id]: e.target.value,
                          }))
                        }
                        placeholder="Confirm witness statement..."
                        className="flex-1 px-2 py-1 rounded border border-[#d8c38a]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const stmt = (witnessStatements[claim.id] || '').trim();
                          if (stmt.length >= 4) {
                            void onSubmitWitnessStatement(claim.id, stmt);
                          }
                        }}
                        className="gold-accent-btn px-2.5 py-1 rounded font-semibold cursor-pointer"
                      >
                        Witness
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
