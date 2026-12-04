import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Check,
  Crosshair,
  Droplets,
  ExternalLink,
  Lightbulb,
  Plus,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react';
import { AREA_PRESETS, MIRPUR_10_CENTER } from '../data/initialData';
import type { HazardPin, MapLayerKey, SensorTelemetry } from '../types/pothsathi';
import { ApiSlotCard } from './ApiSlotCard';

interface MapViewProps {
  hazards: HazardPin[];
  sensor: SensorTelemetry;
  selectedAreaId: string;
  selectedHazardId: string;
  onSelectHazard: (hazardId: string) => void;
  onOpenReport: () => void;
  onTrackReport: (reportId: string) => void;
  quotaExceeded: boolean;
  onAnnounce: (msg: string) => void;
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
        fillOpacity: 0.22,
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

export function MapView({
  hazards,
  sensor,
  selectedAreaId,
  selectedHazardId,
  onSelectHazard,
  onOpenReport,
  onTrackReport,
  quotaExceeded,
  onAnnounce,
}: MapViewProps) {
  const [activeLayers, setActiveLayers] = useState<Record<MapLayerKey, boolean>>({
    hazard: true,
    waterlogging: true,
    aqi: false,
    light: false,
  });
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [locating, setLocating] = useState(false);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const hasValidKey = Boolean(
    apiKey && apiKey.trim().length > 8 && !apiKey.includes('MY_GOOGLE_MAPS')
  );

  const areaPreset =
    AREA_PRESETS.find((a) => a.id === selectedAreaId) ?? AREA_PRESETS[0];

  const mapCenter = userLocation ?? { lat: areaPreset.lat, lng: areaPreset.lng };

  const visibleHazards = hazards.filter((h) => activeLayers[h.layer]);
  const activeHazard =
    hazards.find((h) => h.id === selectedHazardId) ??
    visibleHazards[0] ??
    hazards[0];

  const toggleLayer = (layer: MapLayerKey, labelBn: string) => {
    setActiveLayers((prev) => {
      const next = { ...prev, [layer]: !prev[layer] };
      onAnnounce(`${labelBn} লেয়ার ${next[layer] ? 'চালু' : 'বন্ধ'} করা হয়েছে`);
      return next;
    });
  };

  const handleCenterOnMe = () => {
    if (!navigator.geolocation) {
      onAnnounce('আপনার ব্রাউজারে জিপিএস সুবিধা পাওয়া যায়নি');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
        onAnnounce('আপনার বর্তমান অবস্থানে ম্যাপ কেন্দ্রিত করা হয়েছে');
      },
      () => {
        setUserLocation(MIRPUR_10_CENTER);
        setLocating(false);
        onAnnounce('জিপিএস অনুমতি না পাওয়ায় মিরপুর-১০ দেখানো হচ্ছে');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const filterButtons: Array<{ key: MapLayerKey; labelBn: string }> = [
    { key: 'hazard', labelBn: 'বিপদ' },
    { key: 'waterlogging', labelBn: 'জলাবদ্ধতা' },
    { key: 'aqi', labelBn: 'বায়ুমান' },
    { key: 'light', labelBn: 'বাতি' },
  ];

  const renderPinBadge = (hazard: HazardPin, isSelected: boolean) => {
    const ring = isSelected ? 'ring-2 ring-[#0F766E] scale-105' : '';
    if (hazard.layer === 'waterlogging') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50/95 px-2.5 py-1 text-xs font-semibold text-sky-900 shadow-md transition-transform ${ring}`}
        >
          <Droplets className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
          <span>{hazard.shortLabelBn}</span>
        </span>
      );
    }
    if (hazard.layer === 'light') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/95 px-2.5 py-1 text-xs font-semibold text-amber-900 shadow-md transition-transform ${ring}`}
        >
          <Lightbulb className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
          <span>{hazard.shortLabelBn}</span>
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50/95 px-2.5 py-1 text-xs font-semibold text-rose-900 shadow-md transition-transform ${ring}`}
      >
        <TriangleAlert className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
        <span>{hazard.shortLabelBn}</span>
      </span>
    );
  };

  const googleMapsDeepLink = `https://www.google.com/maps/search/?api=1&query=${activeHazard.lat},${activeHazard.lng}`;

  return (
    <div className="space-y-4">
      {/* Filter chips row matching Figma */}
      <div
        role="group"
        aria-label="ম্যাপ লেয়ার ফিল্টার"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-xs"
      >
        {filterButtons.map((btn) => {
          const active = activeLayers[btn.key];
          return (
            <button
              key={btn.key}
              type="button"
              onClick={() => toggleLayer(btn.key, btn.labelBn)}
              aria-pressed={active}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'border-[#C4B5FD] bg-[#EDE9FE] text-[#3B0764]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {active && <Check className="h-3.5 w-3.5 text-[#5B21B6]" aria-hidden="true" />}
              <span>{btn.labelBn}</span>
            </button>
          );
        })}
      </div>

      {/* Responsive Desktop 2-column / Mobile stacked layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* Live Google Map Canvas */}
        <div className="lg:col-span-7">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
            {/* Explicit height required for @vis.gl/react-google-maps */}
            <div className="h-[340px] w-full sm:h-[420px] lg:h-[520px]">
              {hasValidKey && !quotaExceeded ? (
                <APIProvider apiKey={apiKey!} language="bn" region="BD">
                  <GoogleMap
                    mapId="DEMO_MAP_ID"
                    defaultCenter={MIRPUR_10_CENTER}
                    defaultZoom={16}
                    gestureHandling="greedy"
                    disableDefaultUI={false}
                    streetViewControl={false}
                    mapTypeControl={false}
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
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
                        onClick={() => {
                          onSelectHazard(hazard.id);
                          onAnnounce(`${hazard.titleBn} নির্বাচিত হয়েছে`);
                        }}
                      >
                        {renderPinBadge(hazard, hazard.id === activeHazard.id)}
                      </AdvancedMarker>
                    ))}
                  </GoogleMap>
                </APIProvider>
              ) : (
                <iframe
                  title="মিরপুর-১০ লাইভ গুগল ম্যাপ"
                  src={`https://maps.google.com/maps?q=${mapCenter.lat},${mapCenter.lng}&z=16&output=embed`}
                  className="h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              )}
            </div>

            {/* Floating ESP32 IoT sensor pill (top-left, faithful to Figma) */}
            <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-[calc(100%-24px)]">
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-800 shadow-sm backdrop-blur-sm">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600"
                  aria-hidden="true"
                />
                <span className="truncate font-mono-nums">
                  ESP32 সেন্সর · পানি {sensor.waterDepthCm} সেমি · PM2.5: {sensor.pm25}
                </span>
              </div>
            </div>

            {/* Top-right GPS locate + Open in maps.google.com */}
            <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCenterOnMe}
                disabled={locating}
                aria-label="আমার বর্তমান অবস্থানে কেন্দ্রিত করুন"
                className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm backdrop-blur-sm hover:bg-white"
              >
                <Crosshair className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {locating ? 'খুঁজছে...' : 'আমার অবস্থান'}
                </span>
              </button>
              <a
                href={googleMapsDeepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[38px] items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#0F766E] shadow-sm backdrop-blur-sm hover:bg-white"
              >
                <span>Google Maps</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>

            {/* Bottom-right privacy blur label matching Figma */}
            <div className="pointer-events-none absolute bottom-3 right-3 z-10">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/85 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                <ShieldAlert className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>প্রাইভেসি: অবস্থান ঝাপসা</span>
              </div>
            </div>
          </div>

          {/* Keyboard-accessible pin quick switcher for full accessibility */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">দৃশ্যমান পিন:</span>
            {visibleHazards.length > 0 ? (
              visibleHazards.map((hazard) => {
                const selected = hazard.id === activeHazard.id;
                return (
                  <button
                    key={hazard.id}
                    type="button"
                    onClick={() => onSelectHazard(hazard.id)}
                    aria-pressed={selected}
                    className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-[#0F766E] bg-[#CCFBF1] text-[#0F766E]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {hazard.shortLabelBn} ({hazard.reportId})
                  </button>
                );
              })
            ) : (
              <span className="text-xs text-slate-500">
                কোনো পিন নির্বাচন করা নেই — উপরের ফিল্টার চালু করুন।
              </span>
            )}
          </div>
        </div>

        {/* Right column: Selected Hazard Summary + Primary CTA + API Slot */}
        <div className="space-y-3.5 lg:col-span-5">
          {activeHazard && (
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-[#DC2626]">
                    <TriangleAlert className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold leading-snug text-slate-900">
                      {activeHazard.titleBn}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      {activeHazard.timeAgoBn} · {activeHazard.confirmations} জন নিশ্চিত করেছে ·{' '}
                      <button
                        type="button"
                        onClick={() => onTrackReport(activeHazard.reportId)}
                        className="font-mono-nums font-semibold text-[#0F766E] underline decoration-[#0F766E]/40 underline-offset-2 hover:text-[#0D5F58]"
                      >
                        ট্র্যাক আইডি {activeHazard.reportId}
                      </button>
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

              {activeHazard.descriptionBn && (
                <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  {activeHazard.descriptionBn}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <span className="font-mono-nums text-[11px] text-slate-500">
                  {activeHazard.lat.toFixed(4)}° N, {activeHazard.lng.toFixed(4)}° E
                </span>
                <button
                  type="button"
                  onClick={() => onTrackReport(activeHazard.reportId)}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  স্ট্যাটাস ট্র্যাক করুন →
                </button>
              </div>
            </article>
          )}

          {/* Primary CTA matching Figma */}
          <button
            type="button"
            onClick={onOpenReport}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#0D5F58] active:scale-[0.99]"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span>এক-ট্যাপে বিপদ জানান (Report Hazard)</span>
          </button>

          {/* AQI summary when বায়ুমান filter is active */}
          {activeLayers.aqi && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
              <p className="font-semibold">
                বায়ুমান পর্যবেক্ষণ ({areaPreset.labelBn}): PM2.5 = {sensor.pm25} µg/m³
              </p>
              <p className="mt-1 text-amber-800">
                অবস্থা: {sensor.aqiLabelBn} · সংবেদনশীল যাত্রীদের মাস্ক ব্যবহারের পরামর্শ দেওয়া হচ্ছে।
              </p>
            </div>
          )}

          <ApiSlotCard
            endpointTitle="API SLOT · GET /map/layers (Single Minimal Feed)"
            subtitleBn="লাইভ পিন ও ESP32 সেন্সর ডেটার জায়গা — API পরে যুক্ত করুন"
          />
        </div>
      </div>
    </div>
  );
}
