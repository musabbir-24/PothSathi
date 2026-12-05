import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Accessibility,
  ArrowUpDown,
  ExternalLink,
  Volume2,
} from 'lucide-react';
import {
  FARMGATE_CENTER,
  INITIAL_SAFE_ROUTES,
  MIRPUR_10_CENTER,
} from '../data/initialData';
import { fetchSafeRoutes, initiateCaasLiveEta, verifyCaasLiveEtaOtp } from '../services/pothsathiApi';
import type { SafeRouteOption, UserSession } from '../types/pothsathi';
import { ApiSlotCard } from './ApiSlotCard';

interface RouteViewProps {
  accessibilityMode: boolean;
  onToggleAccessibilityMode: () => void;
  quotaExceeded: boolean;
  currentUser: UserSession | null;
  onAnnounce: (msg: string) => void;
}

function SafeRoutePolyline({
  waypoints,
  color,
}: {
  waypoints: Array<{ lat: number; lng: number }>;
  color: string;
}) {
  const map = useMap();
  const polyRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.Polyline) return;

    if (!polyRef.current) {
      polyRef.current = new google.maps.Polyline({
        path: waypoints,
        strokeColor: color,
        strokeOpacity: 0.9,
        strokeWeight: 5,
        map,
      });
    } else {
      polyRef.current.setPath(waypoints);
      polyRef.current.setOptions({ strokeColor: color });
      polyRef.current.setMap(map);
    }

    const bounds = new google.maps.LatLngBounds();
    waypoints.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, 40);

    return () => {
      if (polyRef.current) {
        polyRef.current.setMap(null);
      }
    };
  }, [map, waypoints, color]);

  return null;
}

export function RouteView({
  accessibilityMode,
  onToggleAccessibilityMode,
  quotaExceeded,
  currentUser,
  onAnnounce,
}: RouteViewProps) {
  const [originText, setOriginText] = useState('মিরপুর-১০ (বর্তমান অবস্থান)');
  const [destinationText, setDestinationText] = useState('ফার্মগেট, ঢাকা');
  const [routes, setRoutes] = useState<SafeRouteOption[]>(INITIAL_SAFE_ROUTES);
  const [selectedRouteId, setSelectedRouteId] = useState<'bus' | 'rickshaw' | 'walk'>(
    'bus'
  );
  const [caasOpen, setCaasOpen] = useState(false);
  const [caasPhone, setCaasPhone] = useState(currentUser?.phone || '01912345678');
  const [caasRefNo, setCaasRefNo] = useState('');
  const [caasOtp, setCaasOtp] = useState('');
  const [caasStep, setCaasStep] = useState<'idle' | 'otp' | 'unlocked'>('idle');
  const [caasLoading, setCaasLoading] = useState(false);
  const [caasHintBn, setCaasHintBn] = useState<string | null>(null);
  const [caasResultBn, setCaasResultBn] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const isPremium =
    currentUser?.subscriptionStatus === 'REGISTERED' ||
    currentUser?.subscriptionStatus === 'TRIAL';

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const hasValidKey = Boolean(
    apiKey && apiKey.trim().length > 8 && !apiKey.includes('MY_GOOGLE_MAPS')
  );

  useEffect(() => {
    if (currentUser?.phone) {
      setCaasPhone(currentUser.phone);
    }
  }, [currentUser?.phone]);

  useEffect(() => {
    void fetchSafeRoutes(originText, destinationText).then((res) => {
      if (res.routes && res.routes.length > 0) {
        setRoutes(res.routes);
      }
    });
  }, [originText, destinationText]);

  const activeRoute =
    routes.find((r) => r.id === selectedRouteId) ?? routes[0];

  const handleSwapEndpoints = () => {
    setOriginText(destinationText);
    setDestinationText(originText);
    onAnnounce('শুরুর স্থান ও গন্তব্য পরিবর্তন করা হয়েছে');
  };

  const handleUnlockCaas = async () => {
    if (isPremium) {
      setCaasStep('unlocked');
      setCaasResultBn(
        'বাস নং ৩৬ (মিরপুর-১০ → ফার্মগেট): ৩ মিনিটে মিরপুর-১০ স্টপে পৌঁছাবে · প্রিমিয়াম সদস্য হিসেবে ফ্রি আনলক!'
      );
      onAnnounce('প্রিমিয়াম সদস্য হিসেবে লাইভ বাস ETA ফ্রি আনলক হয়েছে');
      return;
    }

    if (!caasOpen) {
      setCaasOpen(true);
      setCaasHintBn(null);
      return;
    }

    setCaasLoading(true);
    setCaasHintBn(null);
    const res = await initiateCaasLiveEta(caasPhone);
    setCaasLoading(false);

    if (!res.ok) {
      setCaasHintBn(res.dispatch.messageBn);
      return;
    }

    if (!res.requiresOtp && res.etaSummaryBn) {
      setCaasStep('unlocked');
      setCaasOpen(false);
      setCaasResultBn(res.etaSummaryBn);
      onAnnounce(res.dispatch.messageBn);
      return;
    }

    setCaasRefNo(res.referenceNo || '');
    setCaasStep('otp');
    setCaasHintBn(res.dispatch.messageBn);
    if (res.previewOtpHint && !caasOtp) {
      setCaasOtp(res.previewOtpHint);
    }
    onAnnounce(res.dispatch.messageBn);
  };

  const handleVerifyCaasOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caasRefNo || !/^\d{4,8}$/.test(caasOtp.trim())) {
      setCaasHintBn('অনুগ্রহ করে ৪-৬ ডিজিটের CaaS OTP কোড লিখুন।');
      return;
    }

    setCaasLoading(true);
    const res = await verifyCaasLiveEtaOtp({
      phone: caasPhone,
      referenceNo: caasRefNo,
      otp: caasOtp.trim(),
    });
    setCaasLoading(false);

    if (!res.ok) {
      setCaasHintBn(res.dispatch.messageBn);
      return;
    }

    setCaasStep('unlocked');
    setCaasOpen(false);
    setCaasHintBn(null);
    setCaasResultBn(
      res.etaSummaryBn ||
        'বাস নং ৩৬ (মিরপুর-১০ → ফার্মগেট): ৩ মিনিটে মিরপুর-১০ স্টপে পৌঁছাবে।'
    );
    onAnnounce(res.dispatch.messageBn);
  };

  const handleSpeakRoute = () => {
    if (!('speechSynthesis' in window)) {
      onAnnounce('এই ব্রাউজারে ভয়েস গাইড সুবিধা নেই');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${originText} থেকে ${destinationText}। নির্বাচিত রুট: ${activeRoute.modeBn}। নিরাপত্তা স্কোর ${activeRoute.score}। ${activeRoute.accessibilityNoteBn}`
    );
    utterance.lang = 'bn-BD';
    utterance.onend = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const googleMapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${MIRPUR_10_CENTER.lat},${MIRPUR_10_CENTER.lng}&destination=${FARMGATE_CENTER.lat},${FARMGATE_CENTER.lng}&travelmode=${
    activeRoute.id === 'walk'
      ? 'walking'
      : activeRoute.id === 'bus'
        ? 'transit'
        : 'bicycling'
  }`;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Origin/Dest + Accessibility Toggle + Route Cards + CaaS + API Slot */}
      <div className="space-y-4 lg:col-span-7">
        {/* Origin & Destination Card */}
        <section
          aria-label="যাত্রার শুরু ও গন্তব্য"
          className="relative rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
        >
          <div className="flex items-center gap-3 border-b border-slate-100 pb-2.5 pr-10">
            <span
              className="h-3 w-3 shrink-0 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
            <label htmlFor="route-origin" className="shrink-0 text-xs font-medium text-slate-500">
              থেকে:
            </label>
            <input
              id="route-origin"
              type="text"
              value={originText}
              onChange={(e) => setOriginText(e.target.value)}
              className="w-full bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 pt-2.5 pr-10">
            <span
              className="h-3 w-3 shrink-0 rounded-full bg-[#0F766E]"
              aria-hidden="true"
            />
            <label htmlFor="route-destination" className="shrink-0 text-xs font-medium text-slate-500">
              গন্তব্য:
            </label>
            <input
              id="route-destination"
              type="text"
              value={destinationText}
              onChange={(e) => setDestinationText(e.target.value)}
              className="w-full bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleSwapEndpoints}
            aria-label="শুরু ও গন্তব্য অদলবদল করুন"
            className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100"
          >
            <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>

        {/* Accessibility & Step-Free Switch */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Accessibility className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-900">
                সহজ পাঠ ও ধাপ-মুক্ত রুট (Accessibility)
              </p>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              বড় লেখা, ভয়েস গাইড এবং সিঁড়ি-মুক্ত পথ
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={accessibilityMode}
            aria-label="সহজ পাঠ ও ধাপ-মুক্ত রুট চালু বা বন্ধ করুন"
            onClick={onToggleAccessibilityMode}
            className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
              accessibilityMode ? 'bg-[#0F766E]' : 'bg-slate-200'
            }`}
          >
            <span
              className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                accessibilityMode ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Route Options List */}
        <section aria-labelledby="route-options-heading" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="route-options-heading"
              className="text-sm font-bold text-slate-900"
            >
              নিরাপদ রুট অপশন (আলো, পানি, AQI ও বিপদ স্কোর)
            </h2>
            {accessibilityMode && (
              <button
                type="button"
                onClick={handleSpeakRoute}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#CCFBF1] px-3 py-1 text-xs font-semibold text-[#0F766E]"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{speaking ? 'পড়ছে...' : 'ভয়েস গাইড'}</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5" role="radiogroup" aria-label="রুট নির্বাচন">
            {routes.map((route) => {
              const isSelected = route.id === selectedRouteId;
              return (
                <button
                  key={route.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => {
                    setSelectedRouteId(route.id);
                    onAnnounce(`${route.modeBn} নির্বাচিত হয়েছে`);
                  }}
                  className={`w-full rounded-2xl border bg-white p-4 text-left transition-all ${
                    isSelected
                      ? 'border-[#0F766E] ring-1 ring-[#0F766E] shadow-sm'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`font-bold text-slate-900 ${
                        accessibilityMode ? 'text-base' : 'text-sm'
                      }`}
                    >
                      {route.modeBn}
                    </span>
                    <span
                      className={`font-mono-nums shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        route.scoreTone === 'good'
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-[#FEF3C7] text-[#B45309]'
                      }`}
                    >
                      {route.scoreLabelBn}
                    </span>
                  </div>
                  <p
                    className={`mt-1.5 text-slate-600 ${
                      accessibilityMode ? 'text-sm leading-relaxed' : 'text-xs'
                    }`}
                  >
                    {route.detailsBn}
                  </p>
                  {accessibilityMode && (
                    <p className="mt-2 rounded-xl bg-[#F0FDFA] px-3 py-1.5 text-xs font-medium text-[#0F766E]">
                      ধাপ-মুক্ত তথ্য: {route.accessibilityNoteBn}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Optional CaaS Card matching Figma + 2-Step AppLink CaaS OTP Flow */}
        <div className="rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#92400E]">
                লাইভ বাস ETA ও বিস্তারিত সেফ রুট (ঐচ্ছিক)
              </p>
              <p className="mt-0.5 text-xs text-[#B45309]">
                {isPremium
                  ? 'প্রিমিয়াম মেম্বার (৫ টাকা/সপ্তাহ) · লাইভ বাস ETA ফ্রি আনলক'
                  : 'BDT ২.০০ · মোবাইল ব্যালেন্স চার্জ (AppLink CaaS)'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleUnlockCaas}
              disabled={caasLoading}
              className="min-h-[42px] shrink-0 rounded-xl bg-[#D97706] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#B45309] disabled:opacity-60"
            >
              {caasLoading
                ? 'লোড হচ্ছে...'
                : caasStep === 'unlocked'
                  ? 'আপডেট দেখুন'
                  : 'দেখুন'}
            </button>
          </div>

          {caasOpen && !isPremium && caasStep !== 'unlocked' && (
            <div className="mt-3 space-y-2.5 rounded-xl border border-amber-200 bg-white/95 p-3">
              {caasStep === 'idle' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="caas-phone-input" className="sr-only">
                    মোবাইল ব্যালেন্স নম্বর
                  </label>
                  <input
                    id="caas-phone-input"
                    type="tel"
                    inputMode="tel"
                    value={caasPhone}
                    onChange={(e) => setCaasPhone(e.target.value)}
                    placeholder="01912345678"
                    className="font-mono-nums min-h-[40px] min-w-[150px] flex-1 rounded-xl border border-amber-200 bg-amber-50/40 px-3 text-xs font-bold text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleUnlockCaas}
                    disabled={caasLoading}
                    className="min-h-[40px] rounded-xl bg-[#D97706] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#B45309] disabled:opacity-60"
                  >
                    {caasLoading ? 'প্রক্রিয়াধীন...' : 'BDT ২.০০ চার্জ শুরু করুন'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleVerifyCaasOtp} className="flex flex-wrap items-center gap-2">
                  <label htmlFor="caas-otp-input" className="sr-only">
                    CaaS OTP কোড
                  </label>
                  <input
                    id="caas-otp-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={caasOtp}
                    onChange={(e) => setCaasOtp(e.target.value)}
                    placeholder="CaaS OTP কোড"
                    className="font-mono-nums min-h-[40px] w-36 rounded-xl border border-amber-300 bg-white px-3 text-center text-xs font-bold text-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={caasLoading}
                    className="min-h-[40px] rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0D5F58] disabled:opacity-60"
                  >
                    {caasLoading ? 'যাচাই হচ্ছে...' : 'যাচাই করে আনলক করুন'}
                  </button>
                </form>
              )}

              {caasHintBn && (
                <p className="text-xs font-semibold text-[#92400E]">{caasHintBn}</p>
              )}
            </div>
          )}

          {caasResultBn && (
            <p className="mt-2.5 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-[#0F766E]">
              {caasResultBn}
            </p>
          )}
        </div>

        <ApiSlotCard
          endpointTitle="API SLOT · GET /routes/safe & CaaS Balance/Debit"
          subtitleBn="রুট স্কোরিং ও CaaS পে-পার-ইউজ (BDT ২.০০ OTP চার্জিং) ব্যাকএন্ড API"
        />
      </div>

      {/* Right Column: Live Google Map Route Preview */}
      <div className="space-y-3 lg:col-span-5">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                লাইভ রুট প্রিভিউ (Google Maps)
              </h3>
              <p className="text-xs text-slate-500">
                {activeRoute.modeBn} · {activeRoute.scoreLabelBn}
              </p>
            </div>
            <a
              href={googleMapsDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#CCFBF1] px-3 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#99F6E4]/70"
            >
              <span>Directions</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="h-[260px] w-full sm:h-[320px] lg:h-[400px]">
            {hasValidKey && !quotaExceeded ? (
              <APIProvider apiKey={apiKey!} language="bn" region="BD">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={{ lat: 23.7815, lng: 90.378 }}
                  defaultZoom={13}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  <SafeRoutePolyline
                    waypoints={activeRoute.waypoints}
                    color={
                      activeRoute.id === 'walk' ? '#D97706' : '#0F766E'
                    }
                  />
                  <AdvancedMarker
                    position={MIRPUR_10_CENTER}
                    title="মিরপুর-১০"
                  >
                    <span className="rounded-full border border-emerald-600 bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shadow">
                      শুরু
                    </span>
                  </AdvancedMarker>
                  <AdvancedMarker
                    position={FARMGATE_CENTER}
                    title="ফার্মগেট, ঢাকা"
                  >
                    <span className="rounded-full border border-[#0F766E] bg-[#0F766E] px-2.5 py-1 text-xs font-bold text-white shadow">
                      গন্তব্য
                    </span>
                  </AdvancedMarker>
                </GoogleMap>
              </APIProvider>
            ) : (
              <iframe
                title="নিরাপদ রুট গুগল ম্যাপ"
                src={`https://maps.google.com/maps?saddr=${MIRPUR_10_CENTER.lat},${MIRPUR_10_CENTER.lng}&daddr=${FARMGATE_CENTER.lat},${FARMGATE_CENTER.lng}&output=embed`}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
