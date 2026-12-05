import type {
  HazardPin,
  SubscriptionStatus,
  TrackAlertsSubTab,
  TrackedReport,
  UserSession,
} from '../types/pothsathi';
import { AlertsView } from './AlertsView';
import { TrackerView } from './TrackerView';

interface TrackAlertsHubProps {
  subTab: TrackAlertsSubTab;
  onSelectSubTab: (subTab: TrackAlertsSubTab) => void;
  reports: Record<string, TrackedReport>;
  activeReportId: string;
  onSelectReportId: (id: string) => void;
  onUpdateReport: (updated: TrackedReport) => void;
  currentUser: UserSession | null;
  onSubscriptionChange: (status: SubscriptionStatus) => void;
  onUssdReportCreated: (hazard: HazardPin, report: TrackedReport) => void;
  onAnnounce: (msg: string) => void;
}

export function TrackAlertsHub({
  subTab,
  onSelectSubTab,
  reports,
  activeReportId,
  onSelectReportId,
  onUpdateReport,
  currentUser,
  onSubscriptionChange,
  onUssdReportCreated,
  onAnnounce,
}: TrackAlertsHubProps) {
  return (
    <div className="space-y-4">
      {/* Accessible segmented switcher between Report Tracker & Alerts */}
      <div
        role="tablist"
        aria-label="ট্র্যাক ও অ্যালার্ট বিভাগ"
        className="inline-grid w-full max-w-md grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'tracker'}
          onClick={() => onSelectSubTab('tracker')}
          className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-bold transition-all sm:text-sm ${
            subTab === 'tracker'
              ? 'bg-white text-[#0F766E] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          রিপোর্ট ট্র্যাকার
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'alerts'}
          onClick={() => onSelectSubTab('alerts')}
          className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-bold transition-all sm:text-sm ${
            subTab === 'alerts'
              ? 'bg-white text-[#0F766E] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          অ্যালার্ট ও আমার যাতায়াত
        </button>
      </div>

      {subTab === 'tracker' ? (
        <TrackerView
          reports={reports}
          activeReportId={activeReportId}
          onSelectReportId={onSelectReportId}
          onUpdateReport={onUpdateReport}
          userPhone={currentUser?.phone}
          onAnnounce={onAnnounce}
        />
      ) : (
        <AlertsView
          currentUser={currentUser}
          defaultPhone={currentUser?.phone}
          defaultArea={currentUser?.homeArea}
          defaultWardOptIn={currentUser?.wardSmsConsent}
          onSubscriptionChange={onSubscriptionChange}
          onUssdReportCreated={onUssdReportCreated}
          onAnnounce={onAnnounce}
        />
      )}
    </div>
  );
}
