import { UserProfile, ProfileTarget } from '../types';
import { isSafeAvatarUrl } from '../data/catalog';

interface UserAvatarBadgeProps {
  uid: string;
  almodearUid?: string;
  name?: string;
  members: UserProfile[];
  onSelectProfile: (target: ProfileTarget) => void;
  mutedUids?: string[];
  size?: 'xs' | 'sm' | 'md';
  showUid?: boolean;
  showOnlineDot?: boolean;
  subtitle?: string;
  className?: string;
}

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function resolveMemberSummary(
  uid: string,
  members: UserProfile[],
  almodearUid?: string,
  fallbackName?: string
) {
  const member = members.find(
    (m) => m.uid === uid || (almodearUid && m.almodearUid === almodearUid)
  );
  const displayName = member?.displayName || fallbackName || almodearUid || 'Almodear Member';
  const resolvedUid = member?.almodearUid || almodearUid || '';
  const avatarUrl = isSafeAvatarUrl(member?.livePhotoDataUrl)
    ? member!.livePhotoDataUrl!.trim()
    : null;
  return {
    member,
    displayName,
    almodearUid: resolvedUid,
    avatarUrl,
  };
}

export function UserAvatarBadge({
  uid,
  almodearUid,
  name,
  members,
  onSelectProfile,
  mutedUids = [],
  size = 'sm',
  showUid = true,
  showOnlineDot = false,
  subtitle,
  className = '',
}: UserAvatarBadgeProps) {
  const resolved = resolveMemberSummary(uid, members, almodearUid, name);
  const isMuted = mutedUids.includes(uid);
  const effectiveOnline = Boolean(resolved.member?.isOnline) && !isMuted;

  const sizeClass =
    size === 'xs'
      ? 'w-5 h-5 text-[9px]'
      : size === 'md'
        ? 'w-9 h-9 text-xs'
        : 'w-7 h-7 text-[10px]';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onSelectProfile({
          uid,
          almodearUid: resolved.almodearUid || almodearUid,
          name: resolved.displayName,
        });
      }}
      title={`View ${resolved.displayName}'s full Almodear profile`}
      className={`group inline-flex items-center gap-2 text-left cursor-pointer max-w-full rounded-lg focus:outline-none focus:ring-2 focus:ring-[#c59b38] ${className}`}
    >
      <span className="relative shrink-0 inline-flex">
        {resolved.avatarUrl ? (
          <img
            src={resolved.avatarUrl}
            alt={resolved.displayName}
            referrerPolicy="no-referrer"
            className={`${sizeClass} rounded-full object-cover border border-[#c59b38] bg-[#f7f2e3] dark:bg-[#24262c]`}
          />
        ) : (
          <span
            className={`${sizeClass} rounded-full flex items-center justify-center font-bold bg-[#f7f2e3] dark:bg-[#24262c] border border-[#c59b38] text-[#1a1610] dark:text-[#f6f6f7]`}
          >
            {getInitials(resolved.displayName)}
          </span>
        )}
        {showOnlineDot && (
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#24262c] ${
              effectiveOnline ? 'bg-[#16a34a]' : 'bg-[#9ca3af]'
            }`}
            aria-label={effectiveOnline ? 'Online' : 'Offline'}
          />
        )}
      </span>

      <span className="min-w-0 leading-tight">
        <span className="block font-semibold truncate group-hover:underline">
          {resolved.displayName}
        </span>
        {(showUid && resolved.almodearUid) || subtitle ? (
          <span className="block text-[10px] text-[#6e5c31] font-mono-tabular truncate">
            {showUid && resolved.almodearUid ? resolved.almodearUid : ''}
            {showUid && resolved.almodearUid && subtitle ? ' · ' : ''}
            {subtitle || ''}
          </span>
        ) : null}
      </span>
    </button>
  );
}
