import {
  ArrowLeft,
  BellRing,
  ChevronDown,
  Map as MapIcon,
  MapPin,
  Navigation,
  TriangleAlert,
  User,
} from 'lucide-react';
import { AREA_PRESETS } from '../data/initialData';
import type { AppTab, TrackAlertsSubTab, UserSession } from '../types/pothsathi';
import type { AuthMode } from './LoginView';

interface AppHeaderProps {
  activeTab: AppTab;
  trackSubTab: TrackAlertsSubTab;
  loginStep: 1 | 2;
  authMode?: AuthMode;
  selectedAreaId: string;
  onSelectArea: (areaId: string) => void;
  onBackToMap: () => void;
  onBackFromLogin: () => void;
  onSelectTab: (tab: AppTab) => void;
  a11yLarge: boolean;
  onToggleA11yLarge: () => void;
  activeReportId: string;
  currentUser: UserSession | null;
}

export function AppHeader({
  activeTab,
  trackSubTab,
  loginStep,
  authMode = 'signin',
  selectedAreaId,
  onSelectArea,
  onBackToMap,
  onBackFromLogin,
  onSelectTab,
  a11yLarge,
  onToggleA11yLarge,
  activeReportId,
  currentUser,
}: AppHeaderProps) {
  const currentArea =
    AREA_PRESETS.find((a) => a.id === selectedAreaId) ?? AREA_PRESETS[0];

  const desktopTabs: Array<{ id: AppTab; labelBn: string; icon: typeof MapIcon }> = [
    { id: 'map', labelBn: 'ম্যাপ', icon: MapIcon },
    { id: 'report', labelBn: 'রিপোর্ট', icon: TriangleAlert },
    { id: 'route', labelBn: 'রুট', icon: Navigation },
    { id: 'track-alerts', labelBn: 'ট্র্যাক ও অ্যালার্ট', icon: BellRing },
  ];

  const getSubViewMeta = (): { titleBn: string; badgeText: string } => {
    if (activeTab === 'login' || !currentUser) {
      if (currentUser) {
        return { titleBn: 'লগইন ও অ্যাকাউন্ট', badgeText: 'OTP লগইন' };
      }
      if (loginStep === 2) {
        return {
          titleBn: authMode === 'signin' ? 'OTP যাচাই (সাইন ইন)' : 'OTP যাচাই ও অ্যাকাউন্ট',
          badgeText: 'ধাপ ২ / ২',
        };
      }
      return {
        titleBn: authMode === 'signin' ? 'সাইন ইন' : 'নতুন অ্যাকাউন্ট তৈরি',
        badgeText: 'ধাপ ১ / ২',
      };
    }
    if (activeTab === 'report') {
      return { titleBn: 'বিপদ রিপোর্ট করুন', badgeText: '১-ট্যাপ MVP' };
    }
    if (activeTab === 'route') {
      return { titleBn: 'নিরাপদ রুট খুঁজুন', badgeText: 'রুট স্কোর' };
    }
    if (trackSubTab === 'tracker') {
      return { titleBn: 'রিপোর্ট ট্র্যাকার', badgeText: activeReportId || '#PS-482' };
    }
    return { titleBn: 'অ্যালার্ট ও আমার যাতায়াত', badgeText: 'অপ্ট-ইন' };
  };

  const subMeta = getSubViewMeta();
  const showMapHeader = Boolean(currentUser) && activeTab === 'map';
  const showBackButton =
    Boolean(currentUser) || (activeTab === 'login' && loginStep === 2);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
        {showMapHeader ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-lg font-bold text-white shadow-sm"
              aria-hidden="true"
            >
              প
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold leading-tight text-slate-900">
                পথসাথী
              </h1>
              <p className="truncate text-xs text-slate-500">
                PothSathi · বাংলা সেফটি
              </p>
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2.5">
            {showBackButton && (
              <button
                type="button"
                onClick={activeTab === 'login' ? onBackFromLogin : onBackToMap}
                aria-label={
                  activeTab === 'login' && loginStep === 2
                    ? 'আগের ধাপে ফিরে যান'
                    : 'ম্যাপে ফিরে যান'
                }
                className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-700 transition-colors hover:bg-slate-100 active:scale-95 ${
                  activeTab === 'login' ? '' : 'md:hidden'
                }`}
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
            <div
              className={`${
                showBackButton ? 'hidden md:flex' : 'flex'
              } h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-base font-bold text-white`}
              aria-hidden="true"
            >
              প
            </div>
            <h1 className="truncate text-lg font-bold text-slate-900">
              {subMeta.titleBn}
            </h1>
          </div>
        )}

        {/* Desktop horizontal navigation (authenticated users only) */}
        {currentUser && (
          <nav
            aria-label="প্রধান নেভিগেশন"
            className="hidden items-center gap-1.5 md:flex"
          >
            {desktopTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#CCFBF1] text-[#0F766E]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      tab.id === 'report' && !isActive ? 'text-[#DC2626]' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>{tab.labelBn}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Right utilities */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {showMapHeader ? (
            <div className="relative">
              <label htmlFor="area-select" className="sr-only">
                এলাকা নির্বাচন করুন
              </label>
              <MapPin
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#0F766E]"
                aria-hidden="true"
              />
              <select
                id="area-select"
                value={currentArea.id}
                onChange={(e) => onSelectArea(e.target.value)}
                className="min-h-[38px] appearance-none rounded-full border border-[#99F6E4] bg-[#CCFBF1]/80 py-1.5 pl-7 pr-6 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1] focus:outline-none"
              >
                {AREA_PRESETS.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.labelBn}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#0F766E]"
                aria-hidden="true"
              />
            </div>
          ) : (
            <span className="font-mono-nums whitespace-nowrap rounded-full bg-[#CCFBF1] px-3 py-1 text-xs font-semibold text-[#0F766E]">
              {subMeta.badgeText}
            </span>
          )}

          {activeTab !== 'login' && (
            <button
              type="button"
              onClick={() => onSelectTab('login')}
              aria-label={
                currentUser
                  ? `অ্যাকাউন্ট: ${currentUser.name}`
                  : 'লগইন ও অ্যাকাউন্ট তৈরি করুন'
              }
              className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                currentUser
                  ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]/70'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-[78px] truncate">
                {currentUser ? currentUser.name.split(' ')[0] : 'লগইন'}
              </span>
            </button>
          )}

          {activeTab !== 'login' && (
            <button
              type="button"
              onClick={onToggleA11yLarge}
              aria-pressed={a11yLarge}
              aria-label="বড় লেখা ও সহজ পাঠ মোড চালু বা বন্ধ করুন"
              title="লেখার আকার বড় করুন (Accessibility)"
              className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border px-2.5 text-xs font-bold transition-colors ${
                a11yLarge
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              A+
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
