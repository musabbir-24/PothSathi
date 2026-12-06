import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Car,
  Crosshair,
  Droplets,
  ExternalLink,
  Flame,
  Layers,
  Lightbulb,
  Megaphone,
  Mic,
  Plus,
  Route as RouteIcon,
  Shield,
  ShieldAlert,
  ShieldBan,
  ThumbsUp,
  Trees,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import {
  AREA_PRESETS,
  HAZARD_CATEGORIES,
  MIRPUR_10_CENTER,
} from '../data/initialData';
import { upvoteHazard } from '../services/pothsathiApi';
import type { HazardCategory, HazardPin, SensorTelemetry } from '../types/pothsathi';

interface MapViewProps {
  hazards: HazardPin[];
  sensor: SensorTelemetry;
  selectedAreaId: string;
  selectedHazardId: string;
  onSelectHazard: (hazardId: string) => void;
  onUpvoteHazard?: (reportId: string, confirmations: number) => void;
  onOpenReport: () => void;
  onTrackReport: (reportId: string) => void;
  quotaExceeded: boolean;
  onAnnounce: (msg: string) => void;
}

function toBnDigits(val: number | string): string {
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val).replace(/\d/g, (d) => bn[Number(d)] ?? d);
}

function PrivacyBlurCircle({
  center,
  radius,
}: {
  center: { lat: number; lng: number };
  radius: number;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.Circle) return;
    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center,
        radius,
        strokeColor: '#0284C7',
        strokeOpacity: 0.75,
        strokeWeight: 1.5,
        fillColor: '#38BDF8',
        fillOpacity: 0.2,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter(center);
      circleRef.current.setRadius(radius);
      circleRef.current.setMap(map);
    }

    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
      }
    };
  }, [map, center.lat, center.lng, radius]);

  return null;
}

function CameraController({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
  }, [map, center.lat, center.lng]);
  return null;
}

function renderCategoryMiniIcon(category: HazardCategory, className = 'h-3.5 w-3.5') {
  switch (category) {
    case 'fire':
      return <Flame className={`${className} text-red-600`} aria-hidden="true" />;
    case 'road_accident':
      return <Car className={`${className} text-rose-600`} aria-hidden="true" />;
    case 'movement_protest':
      return <Megaphone className={`${className} text-purple-700`} aria-hidden="true" />;
    case 'police_blockade':
      return <ShieldBan className={`${className} text-indigo-700`} aria-hidden="true" />;
    case 'open_manhole':
      return <AlertTriangle className={`${className} text-rose-600`} aria-hidden="true" />;
    case 'waterlogging':
      return <Droplets className={`${className} text-sky-600`} aria-hidden="true" />;
    case 'broken_footpath':
      return <Layers className={`${className} text-amber-700`} aria-hidden="true" />;
    case 'broken_light':
      return <Lightbulb className={`${className} text-amber-600`} aria-hidden="true" />;
    case 'encroachment':
      return <Shield className={`${className} text-teal-700`} aria-hidden="true" />;
    case 'unsafe_crossing':
      return <RouteIcon className={`${className} text-teal-700`} aria-hidden="true" />;
    case 'fallen_tree':
      return <Trees className={`${className} text-emerald-700`} aria-hidden="true" />;
    case 'gas_power_hazard':
      return <Zap className={`${className} text-orange-600`} aria-hidden="true" />;
  }
}

export function MapView({
  hazards,
  sensor,
  selectedAreaId,
  selectedHazardId,
  onSelectHazard,
  onUpvoteHazard,
  onOpenReport,
  onTrackReport,
  quotaExceeded,
  onAnnounce,
}: MapViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<HazardCategory | 'all'>('all');
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [focusPinCenter, setFocusPinCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [upvotingId, setUpvotingId] = useState<string | null>(null);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const hasValidKey = Boolean(
    apiKey && apiKey.trim().length > 8 && !apiKey.includes('MY_GOOGLE_MAPS')
  );

  const areaPreset = AREA_PRESETS.find((a) => a.id === selectedAreaId) ?? AREA_PRESETS[0];

  const categoryCounts = useMemo(() => {
    const counts = new Map<HazardCategory, number>();
    for (const h of hazards) {
      counts.set(h.category, (counts.get(h.category) ?? 0) + 1);
    }
    return counts;
  }, [hazards]);

  const visibleHazards = useMemo(() => {
    if (selectedCategory === 'all') return hazards;
    return hazards.filter((h) => h.category === selectedCategory);
  }, [hazards, selectedCategory]);

  const activeHazard =
    visibleHazards.find((h) => h.id === selectedHazardId) ??
    visibleHazards[0] ??
    hazards[0];

  const mapCenter =
    focusPinCenter ??
    userLocation ??
    (selectedCategory !== 'all' && visibleHazards[0]
      ? { lat: visibleHazards[0].lat, lng: visibleHazards[0].lng }
      : { lat: areaPreset.lat, lng: areaPreset.lng });

  const handleSelectCategory = (cat: HazardCategory | 'all', labelBn: string) => {
    setSelectedCategory(cat);
    setFocusPinCenter(null);
    if (cat !== 'all') {
      const firstMatch = hazards.find((h) => h.category === cat);
      if (firstMatch) {
        onSelectHazard(firstMatch.id);
        setFocusPinCenter({ lat: firstMatch.lat, lng: firstMatch.lng });
      }
    }
    onAnnounce(`${labelBn} ফিল্টার চালু হয়েছে`);
  };

  const handleSelectSingleHazard = (hazard: HazardPin) => {
    onSelectHazard(hazard.id);
    setFocusPinCenter({ lat: hazard.lat, lng: hazard.lng });
    onAnnounce(`${hazard.titleBn} নির্বাচিত হয়েছে`);
  };

  const handleUpvote = async (hazard: HazardPin) => {
    setUpvotingId(hazard.reportId);
    const res = await upvoteHazard(hazard.reportId);
    setUpvotingId(null);
    if (res.ok && typeof res.confirmations === 'number') {
      onUpvoteHazard?.(hazard.reportId, res.confirmations);
      onAnnounce(`${hazard.reportId} নিশ্চিতকরণ (${toBnDigits(res.confirmations)}) যুক্ত হয়েছে`);
    } else {
      onUpvoteHazard?.(hazard.reportId, hazard.confirmations + 1);
    }
  };

  const handleCenterOnMe = () => {
    if (!navigator.geolocation) {
      onAnnounce('আপনার ব্রাউজারে জিপিএস সুবিধা পাওয়া যায়নি');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(pt);
        setFocusPinCenter(pt);
        setLocating(false);
        onAnnounce('আপনার বর্তমান অবস্থানে ম্যাপ কেন্দ্রিত করা হয়েছে');
      },
      () => {
        setUserLocation(MIRPUR_10_CENTER);
        setFocusPinCenter(MIRPUR_10_CENTER);
        setLocating(false);
        onAnnounce('জিপিএস অনুমতি না পাওয়ায় মিরপুর-১০ দেখানো হচ্ছে');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const renderPinBadge = (hazard: HazardPin, isSelected: boolean) => {
    const ring = isSelected ? 'ring-2 ring-[#0F766E] scale-105 shadow-lg' : 'shadow-md';
    const bgClass =
      hazard.layer === 'waterlogging'
        ? 'border-sky-200 bg-sky-50/95 text-sky-900'
        : hazard.layer === 'light'
          ? 'border-amber-200 bg-amber-50/95 text-amber-900'
          : hazard.layer === 'traffic'
            ? 'border-purple-200 bg-purple-50/95 text-purple-950'
            : hazard.layer === 'emergency'
              ? 'border-red-300 bg-red-50/95 text-red-950'
              : 'border-rose-200 bg-rose-50/95 text-rose-900';

    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-transform ${bgClass} ${ring}`}
      >
        {renderCategoryMiniIcon(hazard.category)}
        <span>{hazard.shortLabelBn}</span>
      </span>
    );
  };

  const googleMapsDeepLink = activeHazard
    ? `https://www.google.com/maps/search/?api=1&query=${activeHazard.lat},${activeHazard.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${mapCenter.lat},${mapCenter.lng}`;

  const selectedCategoryMeta =
    selectedCategory === 'all'
      ? null
      : HAZARD_CATEGORIES.find((c) => c.id === selectedCategory);

  return (
    <div className="space-y-4">
      {/* Clean Single-Type Category Explorer Bar */}
      <section
        aria-label="একটি ধরনের সব সমস্যা ফিল্টার"
        className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <p className="text-xs font-bold text-slate-700">
            সমস্যার ধরন অনুযায়ী সব রিপোর্ট দেখুন
          </p>
          <span className="font-mono-nums text-xs font-medium text-slate-500">
            দেখানো হচ্ছে {toBnDigits(visibleHazards.length)}টি সমস্যা
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => handleSelectCategory('all', 'সব সমস্যা')}
            aria-pressed={selectedCategory === 'all'}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
              selectedCategory === 'all'
                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>সব সমস্যা</span>
            <span className="font-mono-nums opacity-90">({toBnDigits(hazards.length)})</span>
          </button>

          {HAZARD_CATEGORIES.map((cat) => {
            const count = categoryCounts.get(cat.id) ?? 0;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id, cat.labelBn)}
                aria-pressed={active}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#0F766E] bg-[#CCFBF1] text-[#0F766E] ring-1 ring-[#0F766E]'
                    : count > 0
                      ? 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      : 'border-slate-100 bg-slate-50/70 text-slate-500 hover:bg-slate-100'
                }`}
              >
                {renderCategoryMiniIcon(cat.id)}
                <span>{cat.labelBn}</span>
                <span className="font-mono-nums text-[11px] opacity-80">
                  ({toBnDigits(count)})
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main 2-column Layout: Live Map + Selected Detail + Full Category Problem List */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-sm">
            <div className="h-[340px] w-full sm:h-[430px] lg:h-[540px]">
              {hasValidKey && !quotaExceeded ? (
                <APIProvider apiKey={apiKey!} language="bn" region="BD">
                  <GoogleMap
                    mapId="DEMO_MAP_ID"
                    defaultCenter={MIRPUR_10_CENTER}
                    defaultZoom={selectedCategory === 'all' ? 14 : 13}
                    gestureHandling="greedy"
                    disableDefaultUI={false}
                    streetViewControl={false}
                    mapTypeControl={false}
                    internalUsageAttributionIds={['gmp_git_agentskills_v1']}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <CameraController center={mapCenter} />
                    <PrivacyBlurCircle
                      center={{ lat: areaPreset.lat - 0.0007, lng: areaPreset.lng + 0.0007 }}
                      radius={95}
                    />
                    {visibleHazards.map((hazard) => (
                      <AdvancedMarker
                        key={hazard.id}
                        position={{ lat: hazard.lat, lng: hazard.lng }}
                        title={hazard.titleBn}
                        onClick={() => handleSelectSingleHazard(hazard)}
                      >
                        {renderPinBadge(hazard, activeHazard?.id === hazard.id)}
                      </AdvancedMarker>
                    ))}
                  </GoogleMap>
                </APIProvider>
              ) : (
                <iframe
                  title="ঢাকা লাইভ গুগল ম্যাপ"
                  src={`https://maps.google.com/maps?q=${mapCenter.lat},${mapCenter.lng}&z=14&output=embed`}
                  className="h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              )}
            </div>

            {/* Clean Sensor Overlay */}
            <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-[calc(100%-170px)]">
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-800 shadow-sm backdrop-blur-sm">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
                <span className="truncate font-mono-nums">
                  {sensor.areaBn} · পানি {toBnDigits(sensor.waterDepthCm)} সেমি · PM2.5: {toBnDigits(sensor.pm25)}
                </span>
              </div>
            </div>

            {/* GPS & Open in Google Maps */}
            <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCenterOnMe}
                disabled={locating}
                aria-label="আমার বর্তমান অবস্থানে কেন্দ্রিত করুন"
                className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm backdrop-blur-sm hover:bg-white"
              >
                <Crosshair className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                <span className="hidden sm:inline">{locating ? 'খুঁজছে...' : 'আমার অবস্থান'}</span>
              </button>
              <a
                href={googleMapsDeepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[38px] items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#0F766E] shadow-sm backdrop-blur-sm hover:bg-white"
              >
                <span>Maps</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>

            <div className="pointer-events-none absolute bottom-3 right-3 z-10">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/85 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                <ShieldAlert className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>প্রাইভেসি: অবস্থান ঝাপসা</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Active Hazard Card + Full Scrollable List of Selected Type + Primary CTA */}
        <div className="space-y-3.5 lg:col-span-5">
          {activeHazard ? (
            <article className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50">
                    {renderCategoryMiniIcon(activeHazard.category, 'h-5 w-5')}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold leading-snug text-slate-900">
                      {activeHazard.titleBn}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      {activeHazard.timeAgoBn} · {toBnDigits(activeHazard.confirmations)} জন নিশ্চিত করেছে ·{' '}
                      <span className="font-mono-nums font-semibold text-[#0F766E]">
                        {activeHazard.reportId}
                      </span>
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    activeHazard.severity === 'high'
                      ? 'bg-rose-50 text-[#DC2626]'
                      : 'bg-amber-50 text-[#B45309]'
                  }`}
                >
                  {activeHazard.severityLabelBn}
                </span>
              </div>

              {activeHazard.photoUrl && (
                <div className="mt-3 overflow-hidden rounded-2xl border border-slate-100 bg-slate-50">
                  <img
                    src={activeHazard.photoUrl}
                    alt={activeHazard.titleBn}
                    referrerPolicy="no-referrer"
                    className="max-h-44 w-full object-cover"
                  />
                </div>
              )}

              {activeHazard.voiceNoteUrl && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E]">
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>সংরক্ষিত বাংলা ভয়েস নোট</span>
                  </p>
                  <audio controls src={activeHazard.voiceNoteUrl} className="h-8 w-full" />
                </div>
              )}

              {activeHazard.descriptionBn && (
                <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700">
                  {activeHazard.descriptionBn}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  disabled={upvotingId === activeHazard.reportId}
                  onClick={() => void handleUpvote(activeHazard)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-[#F0FDFA] hover:border-[#0F766E] hover:text-[#0F766E]"
                >
                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>+১ নিশ্চিত করুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTrackReport(activeHazard.reportId)}
                  className="text-xs font-bold text-[#0F766E] hover:underline"
                >
                  স্ট্যাটাস ট্র্যাক করুন →
                </button>
              </div>
            </article>
          ) : (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-600">
              এই ধরনের কোনো সক্রিয় সমস্যা এখনো রিপোর্ট করা হয়নি।
            </div>
          )}

          {/* Full List of ALL Problems of the Selected Type at Once */}
          <section
            aria-labelledby="all-category-problems-heading"
            className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <h3 id="all-category-problems-heading" className="text-sm font-bold text-slate-900">
                {selectedCategoryMeta
                  ? `সব "${selectedCategoryMeta.labelBn}" সমস্যা (${toBnDigits(visibleHazards.length)}টি)`
                  : `সকল সক্রিয় সমস্যা (${toBnDigits(visibleHazards.length)}টি)`}
              </h3>
              {selectedCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleSelectCategory('all', 'সব সমস্যা')}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  সব দেখুন
                </button>
              )}
            </div>

            {visibleHazards.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500">
                এই ধরনে কোনো সমস্যা নেই। নতুন সমস্যা জানাতে নিচের বোতামে ট্যাপ করুন।
              </p>
            ) : (
              <div className="mt-2.5 max-h-[260px] space-y-2 overflow-y-auto pr-1">
                {visibleHazards.map((item) => {
                  const isSelected = activeHazard?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSingleHazard(item)}
                      className={`flex w-full items-start justify-between gap-2.5 rounded-2xl border p-3 text-left transition-colors ${
                        isSelected
                          ? 'border-[#0F766E] bg-[#F0FDFA]'
                          : 'border-slate-100 bg-slate-50/70 hover:border-slate-200 hover:bg-white'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 shrink-0">
                          {renderCategoryMiniIcon(item.category, 'h-4 w-4')}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {item.locationBn}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {item.shortLabelBn} · {item.timeAgoBn} ·{' '}
                            <span className="font-mono-nums">{item.reportId}</span>
                            {item.photoUrl ? ' · ছবি' : ''}
                            {item.voiceNoteUrl || item.voiceNoteAttached ? ' · ভয়েস' : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-bold ${
                          item.severity === 'high' ? 'text-[#DC2626]' : 'text-[#B45309]'
                        }`}
                      >
                        {item.severityLabelBn}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <button
            type="button"
            onClick={onOpenReport}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#0D5F58] active:scale-[0.99]"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span>এক-ট্যাপে বিপদ জানান (Report Hazard)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
