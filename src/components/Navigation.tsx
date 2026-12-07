import { useState } from 'react';
import {
  MapPin,
  ArrowLeftRight,
  ShoppingBag,
  Clock,
  MessageSquare,
  ShieldCheck,
  Crown,
  Code2,
  Coins,
  Building2,
  Truck,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { NavSection } from '../types';

interface NavigationProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  desktopCollapsed: boolean;
  onToggleDesktopCollapse: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; shortLabel: string; icon: typeof MapPin }[] = [
  { id: 'map', label: 'Map & Scopes', shortLabel: 'Map', icon: MapPin },
  { id: 'supply-demand', label: 'Supply & Demand', shortLabel: 'Supply', icon: ArrowLeftRight },
  { id: 'menu-orders', label: 'Menu & Orders', shortLabel: 'Menu', icon: ShoppingBag },
  { id: 'exchange', label: 'Almodear Exchange', shortLabel: 'Exchange', icon: Coins },
  { id: 'associations', label: 'Associations & Projects', shortLabel: 'Assoc', icon: Building2 },
  { id: 'logistics', label: 'Logistics & Delivery', shortLabel: 'Logistics', icon: Truck },
  { id: 'time-accountability', label: 'Time & Credit', shortLabel: 'Time', icon: Clock },
  { id: 'messages', label: 'Messages & Mute', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'governance', label: 'Profile & Verify', shortLabel: 'Profile', icon: ShieldCheck },
  { id: 'admin', label: 'Admin & Grants', shortLabel: 'Admin', icon: Crown },
  { id: 'api', label: 'Almodear API', shortLabel: 'API', icon: Code2 },
];

export function Navigation({
  activeSection,
  onSelectSection,
  desktopCollapsed,
  onToggleDesktopCollapse,
}: NavigationProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  return (
    <>
      {/* Desktop Left Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[#e5decb] dark:border-[#3a3d45] bg-white dark:bg-[#18191c] transition-all duration-200 ${
          desktopCollapsed ? 'w-16' : 'w-60'
        }`}
        aria-label="Primary Sidebar Navigation"
      >
        <div className="p-3 flex items-center justify-between border-b border-[#e5decb] dark:border-[#3a3d45]">
          {!desktopCollapsed && (
            <span className="text-xs font-semibold text-[#6e6552] dark:text-[#bdb49f] px-1 whitespace-nowrap">
              Platform Sections
            </span>
          )}
          <button
            type="button"
            onClick={onToggleDesktopCollapse}
            aria-label={desktopCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="bg-[#f3ead0] dark:bg-[#3b321e] border border-[#c59b38] text-[#1a1610] dark:text-[#f8edd2] p-1.5 rounded-lg hover:bg-[#eadbb3] dark:hover:bg-[#4d4026] transition-colors cursor-pointer ml-auto"
          >
            {desktopCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={item.label}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'gold-accent-btn font-semibold'
                    : 'text-[#111111] dark:text-[#f6f6f7] hover:bg-[#f7f2e3] dark:hover:bg-[#24262c]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#1a1610]' : 'text-[#7e7257] dark:text-[#c8bfa8]'}`}
                  aria-hidden="true"
                />
                {!desktopCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!desktopCollapsed && (
          <div className="p-3 m-2 rounded-lg gold-container-muted text-xs leading-relaxed">
            <p className="font-semibold">Serve to Be Served</p>
            <p className="text-[#5a4e36] mt-0.5">
              Earn time value by serving others; redeem across District, City, Country, and Global scopes.
            </p>
          </div>
        )}
      </aside>

      {/* Mobile Collapsible Bottom Navigation Bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#e5decb] dark:border-[#3a3d45] bg-white dark:bg-[#18191c]">
        {mobileExpanded && (
          <div className="p-3 border-b border-[#e5decb] dark:border-[#3a3d45] grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    setMobileExpanded(false);
                  }}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    active
                      ? 'gold-accent-btn'
                      : 'border border-[#e5decb] dark:border-[#4f4222] bg-[#f7f2e3] dark:bg-[#24262c] text-[#111111] dark:text-[#f6f6f7]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="h-14 px-2 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 flex-1 overflow-x-auto">
            {NAV_ITEMS.slice(0, 4).map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`flex-1 min-w-[60px] flex flex-col items-center justify-center py-1 px-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                    active
                      ? 'gold-accent-btn font-semibold'
                      : 'text-[#111111] dark:text-[#f6f6f7] hover:bg-[#f7f2e3] dark:hover:bg-[#24262c]'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-0.5" aria-hidden="true" />
                  <span className="truncate max-w-full">{item.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            aria-label={mobileExpanded ? 'Collapse mobile menu' : 'Expand all sections'}
            className="gold-accent-btn px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            {mobileExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            <span>All</span>
          </button>
        </div>
      </div>
    </>
  );
}
