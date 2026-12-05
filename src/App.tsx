/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { BottomNav } from './components/BottomNav';
import { LoginView } from './components/LoginView';
import { MapView } from './components/MapView';
import { ReportView } from './components/ReportView';
import { RouteView } from './components/RouteView';
import { SplashIntro } from './components/SplashIntro';
import { TrackAlertsHub } from './components/TrackAlertsHub';
import {
  AREA_PRESETS,
  INITIAL_HAZARDS,
  INITIAL_REPORTS,
  INITIAL_SENSOR,
} from './data/initialData';
import { fetchMapLayers } from './services/pothsathiApi';
import type {
  AppTab,
  HazardPin,
  SensorTelemetry,
  SubscriptionStatus,
  TrackAlertsSubTab,
  TrackedReport,
  UserSession,
} from './types/pothsathi';

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<AppTab>('login');
  const [trackSubTab, setTrackSubTab] = useState<TrackAlertsSubTab>('tracker');
  const [loginStep, setLoginStep] = useState<1 | 2>(1);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('mirpur-10');

  const [hazards, setHazards] = useState<HazardPin[]>(INITIAL_HAZARDS);
  const [sensor, setSensor] = useState<SensorTelemetry>(INITIAL_SENSOR);
  const [selectedHazardId, setSelectedHazardId] = useState<string>(
    INITIAL_HAZARDS[0].id
  );

  const [reports, setReports] =
    useState<Record<string, TrackedReport>>(INITIAL_REPORTS);
  const [activeReportId, setActiveReportId] = useState<string>('#PS-482');

  const [a11yLarge, setA11yLarge] = useState<boolean>(false);
  const [routeA11yMode, setRouteA11yMode] = useState<boolean>(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);

  // Sync A+ accessibility scale to root <html>
  useEffect(() => {
    const root = document.documentElement;
    if (a11yLarge || routeA11yMode) {
      root.classList.add('a11y-large');
    } else {
      root.classList.remove('a11y-large');
    }
  }, [a11yLarge, routeA11yMode]);

  // 1-second logo intro on launch, then land on login page
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowIntro(false);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, []);

  // Listen for Google Maps Platform quota events
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Load initial sensor/map feed & any USSD/SMS-reported hazards from backend API slot
  useEffect(() => {
    void fetchMapLayers().then((res) => {
      if (res.sensor) {
        setSensor(res.sensor);
      }
      if (res.telecomRecords && res.telecomRecords.length > 0) {
        const extraHazards = res.telecomRecords.map((r) => r.hazard);
        setHazards((prev) => {
          const existingIds = new Set(prev.map((h) => h.reportId));
          const fresh = extraHazards.filter((h) => !existingIds.has(h.reportId));
          return [...fresh, ...prev];
        });
        setReports((prev) => {
          const next = { ...prev };
          res.telecomRecords?.forEach((r) => {
            if (!next[r.report.id]) {
              next[r.report.id] = r.report;
            }
          });
          return next;
        });
      }
    });
  }, []);

  const announce = (msg: string) => {
    setLiveAnnouncement(msg);
  };

  const handleTrackReport = (reportId: string) => {
    setActiveReportId(reportId);
    setTrackSubTab('tracker');
    setActiveTab('track-alerts');
    announce(`${reportId} রিপোর্ট ট্র্যাকার খোলা হয়েছে`);
  };

  const handleReportCreated = (hazard: HazardPin, report: TrackedReport) => {
    setHazards((prev) => [hazard, ...prev]);
    setSelectedHazardId(hazard.id);
    setReports((prev) => ({ ...prev, [report.id]: report }));
    setActiveReportId(report.id);
  };

  const handleUpdateReport = (updated: TrackedReport) => {
    setReports((prev) => ({ ...prev, [updated.id]: updated }));
  };

  const handleSubscriptionChange = (status: SubscriptionStatus) => {
    setCurrentUser((prev) => (prev ? { ...prev, subscriptionStatus: status } : prev));
  };

  const handleLoginSuccess = (user: UserSession) => {
    setCurrentUser(user);
    const matchedArea = AREA_PRESETS.find((a) => a.labelBn === user.homeArea);
    if (matchedArea) {
      setSelectedAreaId(matchedArea.id);
    }
  };

  const handleBackFromLogin = () => {
    if (!currentUser && loginStep === 2) {
      setLoginStep(1);
    } else {
      setActiveTab('map');
    }
  };

  const toggleA11y = () => {
    const next = !a11yLarge;
    setA11yLarge(next);
    announce(next ? 'বড় লেখা চালু করা হয়েছে' : 'স্বাভাবিক লেখা চালু করা হয়েছে');
  };

  if (showIntro) {
    return <SplashIntro />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Skip-to-content accessibility link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#0F766E] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        মূল বিষয়বস্তুতে যান
      </a>

      {/* Google Maps Platform Quota Notice (shown only if triggered) */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Screen reader live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <AppHeader
        activeTab={activeTab}
        trackSubTab={trackSubTab}
        loginStep={loginStep}
        selectedAreaId={selectedAreaId}
        onSelectArea={(id) => {
          setSelectedAreaId(id);
          announce('এলাকা পরিবর্তন করা হয়েছে');
        }}
        onBackToMap={() => setActiveTab('map')}
        onBackFromLogin={handleBackFromLogin}
        onSelectTab={(tab) => {
          if (tab === 'login' && !currentUser) {
            setLoginStep(1);
          }
          setActiveTab(tab);
        }}
        a11yLarge={a11yLarge}
        onToggleA11yLarge={toggleA11y}
        activeReportId={activeReportId}
        currentUser={currentUser}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl px-4 pb-24 pt-4 sm:px-6 md:pb-10 md:pt-6"
      >
        {activeTab === 'map' && (
          <MapView
            hazards={hazards}
            sensor={sensor}
            selectedAreaId={selectedAreaId}
            selectedHazardId={selectedHazardId}
            onSelectHazard={setSelectedHazardId}
            onOpenReport={() => setActiveTab('report')}
            onTrackReport={handleTrackReport}
            quotaExceeded={quotaExceeded}
            onAnnounce={announce}
          />
        )}

        {activeTab === 'report' && (
          <ReportView
            defaultPhone={currentUser?.phone}
            onReportCreated={handleReportCreated}
            onTrackReport={handleTrackReport}
            onAnnounce={announce}
          />
        )}

        {activeTab === 'route' && (
          <RouteView
            accessibilityMode={routeA11yMode}
            onToggleAccessibilityMode={() => {
              const next = !routeA11yMode;
              setRouteA11yMode(next);
              announce(
                next
                  ? 'সহজ পাঠ ও ধাপ-মুক্ত রুট মোড চালু হয়েছে'
                  : 'সহজ পাঠ মোড বন্ধ করা হয়েছে'
              );
            }}
            quotaExceeded={quotaExceeded}
            currentUser={currentUser}
            onAnnounce={announce}
          />
        )}

        {activeTab === 'track-alerts' && (
          <TrackAlertsHub
            subTab={trackSubTab}
            onSelectSubTab={setTrackSubTab}
            reports={reports}
            activeReportId={activeReportId}
            onSelectReportId={setActiveReportId}
            onUpdateReport={handleUpdateReport}
            currentUser={currentUser}
            onSubscriptionChange={handleSubscriptionChange}
            onUssdReportCreated={handleReportCreated}
            onAnnounce={announce}
          />
        )}

        {activeTab === 'login' && (
          <LoginView
            step={loginStep}
            onChangeStep={setLoginStep}
            currentUser={currentUser}
            onLoginSuccess={handleLoginSuccess}
            onLogout={() => setCurrentUser(null)}
            onReturnToMap={() => setActiveTab('map')}
            a11yLarge={a11yLarge}
            onToggleA11yLarge={toggleA11y}
            onAnnounce={announce}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab === 'login' ? 'map' : activeTab}
        onSelectTab={setActiveTab}
      />
    </div>
  );
}
