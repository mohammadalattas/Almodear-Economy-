import { useState } from 'react';
import { Search, Sun, Moon, LogIn, LogOut, UserCheck, ShieldAlert } from 'lucide-react';
import { ProfileTarget, UserProfile } from '../types';
import { isSafeAvatarUrl } from '../data/catalog';
import { LanguageSelector } from './LanguageSelector';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenProfile: () => void;
  onSelectProfile?: (target: ProfileTarget) => void;
}

export function Header({
  searchQuery,
  onSearchChange,
  theme,
  onToggleTheme,
  userProfile,
  isSignedIn,
  onSignIn,
  onSignOut,
  onOpenProfile,
  onSelectProfile,
}: HeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  const userAvatar = isSafeAvatarUrl(userProfile?.livePhotoDataUrl)
    ? userProfile!.livePhotoDataUrl!.trim()
    : null;
  const userInitials = (userProfile?.displayName || 'AM')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 h-16 px-4 lg:px-6 border-b border-[#e5decb] dark:border-[#3a3d45] bg-white dark:bg-[#18191c] flex items-center justify-between gap-4">
      {/* Brand Lockup */}
      <div className="flex items-center gap-3 shrink-0 min-w-0">
        {!logoFailed ? (
          <img
            src="https://i.imgur.com/WDUXcHB.png"
            alt="Almodear Logo"
            referrerPolicy="no-referrer"
            onError={() => setLogoFailed(true)}
            className="w-10 h-10 object-contain shrink-0"
          />
        ) : (
          <svg
            viewBox="0 0 40 40"
            className="w-10 h-10 shrink-0"
            aria-label="Almodear Emblem"
          >
            <circle cx="20" cy="20" r="18" fill="none" stroke="#c59b38" strokeWidth="2" />
            <path d="M20 7 L29 29 H24.5 L20 18 L15.5 29 H11 Z" fill="#c59b38" />
            <circle cx="20" cy="24" r="2.2" fill="#9e7b2f" />
          </svg>
        )}
        <div className="flex items-baseline gap-2.5 whitespace-nowrap">
          <span className="font-almodear text-3xl leading-none tracking-wide text-[#111111] dark:text-[#f6f6f7] select-none">
            Almodear
          </span>
          <span className="hidden sm:inline text-xs font-medium text-[#6e6552] dark:text-[#c7bd9f] tracking-wide">
            Network Economy
          </span>
        </div>
      </div>

      {/* Center Search */}
      <div className="flex-1 max-w-md hidden md:flex items-center">
        <div className="relative w-full">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#7e7257]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search services, products, jobs, or Almodear UID..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg text-sm gold-container focus:outline-none focus:ring-2 focus:ring-[#c59b38]"
          />
        </div>
      </div>

      {/* Right Controls: Language, Theme Toggle, Login / Profile */}
      <div className="flex items-center gap-2.5 shrink-0">
        <LanguageSelector />

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          className="gold-accent-btn p-2 rounded-lg transition-colors cursor-pointer shrink-0"
          title={theme === 'light' ? 'Dark Natural Gray Theme' : 'Light White Theme'}
        >
          {theme === 'light' ? (
            <Moon className="w-4 h-4" />
          ) : (
            <Sun className="w-4 h-4" />
          )}
        </button>

        {isSignedIn && userProfile ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onSelectProfile
                  ? onSelectProfile({
                      uid: userProfile.uid,
                      almodearUid: userProfile.almodearUid,
                      name: userProfile.displayName,
                    })
                  : onOpenProfile()
              }
              className="gold-container px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-xs font-semibold hover:bg-[#efe7cf] dark:hover:bg-[#31343d] transition-colors cursor-pointer whitespace-nowrap"
              title="Open Your Almodear Public Profile & Items"
            >
              {userAvatar ? (
                <img
                  src={userAvatar}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover border border-[#c59b38] shrink-0"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-white dark:bg-[#1e1f22] border border-[#c59b38] flex items-center justify-center text-[10px] font-bold shrink-0">
                  {userInitials}
                </span>
              )}
              <span className="max-w-[100px] truncate">{userProfile.displayName}</span>
              <span className="hidden lg:inline font-mono-tabular text-[11px] text-[#6e5c31]">
                {userProfile.almodearUid}
              </span>
              {userProfile.verificationStatus === 'verified' ? (
                <UserCheck className="w-3.5 h-3.5 text-[#16a34a]" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 text-[#a77f22]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-[#f3ead0] dark:bg-[#3b321e] border border-[#c59b38] text-[#1a1610] dark:text-[#f8edd2] text-[11px] font-semibold hover:bg-[#eadbb3] dark:hover:bg-[#4d4026] cursor-pointer"
              title="Edit Profile & Verify"
            >
              Edit
            </button>

            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="p-2 rounded-lg bg-[#f3ead0] dark:bg-[#3b321e] border border-[#c59b38] text-[#1a1610] dark:text-[#f8edd2] hover:bg-[#eadbb3] dark:hover:bg-[#4d4026] transition-colors cursor-pointer shrink-0"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="gold-accent-btn px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
}
