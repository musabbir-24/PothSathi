import { Bell, Map as MapIcon, Route as RouteIcon, TriangleAlert } from 'lucide-react';
import type { AppTab } from '../types/pothsathi';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  const items: Array<{ id: AppTab; labelBn: string; icon: typeof MapIcon }> = [
    { id: 'map', labelBn: 'ম্যাপ', icon: MapIcon },
    { id: 'report', labelBn: 'রিপোর্ট', icon: TriangleAlert },
    { id: 'route', labelBn: 'রুট', icon: RouteIcon },
    { id: 'track-alerts', labelBn: 'ট্র্যাক ও অ্যালার্ট', icon: Bell },
  ];

  return (
    <nav
      aria-label="মোবাইল নেভিগেশন"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-4 items-center px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 transition-colors"
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[#CCFBF1] text-[#0F766E]' : 'text-slate-600'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] ${
                    item.id === 'report' && !isActive ? 'text-[#DC2626]' : ''
                  }`}
                  aria-hidden="true"
                />
              </span>
              <span
                className={`text-[11px] leading-tight whitespace-nowrap ${
                  isActive ? 'font-bold text-[#0F766E]' : 'font-medium text-slate-600'
                }`}
              >
                {item.labelBn}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
