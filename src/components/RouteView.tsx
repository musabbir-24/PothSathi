import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  type MapMouseEvent,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Accessibility,
  AlertTriangle,
  ArrowUpDown,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  buildDynamicRoutesBetween,
  DHAKA_ROUTE_LOCATIONS,
  findHazardsAlongRoute,
} from '../data/initialData';
import {
  deleteSavedRoute,
  fetchSafeRoutes,
  fetchSavedRoutes,
  initiateCaasLiveEta,
  saveCustomRoute,
  verifyCaasLiveEtaOtp,
} from '../services/pothsathiApi';
import type {
  HazardPin,
  RoutePoint,
  SafeRouteOption,
  SavedCustomRoute,
  UserSession,
} from '../types/pothsathi';

interface RouteViewProps {
  hazards: HazardPin[];
  accessibilityMode: boolean;
  onToggleAccessibilityMode: () => void;
  quotaExceeded: boolean;
  currentUser: UserSession | null;
  onTrackReport: (reportId: string) => void;
  onAnnounce: (msg: string) => void;
}

function toBnDigits(val: number | string): string {
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val).replace(/\d/g, (d) => bn[Number(d)] ?? d);
}

interface RealRouteLayerProps {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  travelMode: 'TRANSIT' | 'BICYCLING' | 'WALKING';
  color: string;
  fallbackWaypoints: Array<{ lat: number; lng: number }>;
  onResolvedPath: (path: Array<{ lat: number; lng: number }>) => void;
}

function RealRouteLayer({
  originLat,
  originLng,
  destLat,
  destLng,
  travelMode,
  color,
  fallbackWaypoints,
  onResolvedPath,
}: RealRouteLayerProps) {
  const map = useMap();
  const routesLibrary = useMapsLibrary('routes');
  const polyRef = useRef<google.maps.Polyline | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const drawPolyline = (path: Array<{ lat: number; lng: number }>) => {
    if (!map || typeof google === 'undefined' || !google.maps?.Polyline || path.length < 2) {
      return;
    }
    if (!polyRef.current) {
      polyRef.current = new google.maps.Polyline({
        path,
        strokeColor: color,
        strokeOpacity: 0.92,
        strokeWeight: 5,
        map,
      });
    } else {
      polyRef.current.setPath(path);
      polyRef.current.setOptions({ strokeColor: color });
      polyRef.current.setMap(map);
    }
    const bounds = new google.maps.LatLngBounds();
    path.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, 48);
  };

  useEffect(() => {
    drawPolyline(fallbackWaypoints);
    return () => {
      if (polyRef.current) {
        polyRef.current.setMap(null);
      }
    };
  }, [map, color, originLat, originLng, destLat, destLng, travelMode]);

  useEffect(() => {
    if (!map || !routesLibrary || typeof google === 'undefined') return;
    const RouteCls = (routesLibrary as unknown as {
      Route?: {
        computeRoutes: (req: Record<string, unknown>) => Promise<{
          routes?: Array<{
            path?: Array<google.maps.LatLng>;
          }>;
        }>;
      };
    }).Route;

    if (!RouteCls?.computeRoutes) return;

    const key = `${originLat.toFixed(5)},${originLng.toFixed(5)}->${destLat.toFixed(5)},${destLng.toFixed(5)}:${travelMode}`;
    if (lastFetchedKeyRef.current === key || inFlightRef.current?.key === key) {
      return;
    }

    const mappedMode =
      travelMode === 'WALKING'
        ? 'WALKING'
        : travelMode === 'BICYCLING'
          ? 'BICYCLING'
          : 'DRIVING';

    const p = RouteCls.computeRoutes({
      origin: { lat: originLat, lng: originLng },
      destination: { lat: destLat, lng: destLng },
      travelMode: mappedMode,
      fields: ['path', 'distanceMeters', 'durationMillis'],
    })
      .then((res) => {
        lastFetchedKeyRef.current = key;
        const firstRoute = res.routes?.[0];
        if (firstRoute?.path && firstRoute.path.length >= 2) {
          const pts = firstRoute.path.map((ll) => ({
            lat: ll.lat(),
            lng: ll.lng(),
          }));
          drawPolyline(pts);
          onResolvedPath(pts);
        }
      })
      .catch(() => {
        lastFetchedKeyRef.current = key;
      })
      .finally(() => {
        if (inFlightRef.current?.key === key) {
          inFlightRef.current = null;
        }
      });

    inFlightRef.current = { key, promise: p };
  }, [map, routesLibrary, originLat, originLng, destLat, destLng, travelMode]);

  return null;
}

export function RouteView({
  hazards,
  accessibilityMode,
  onToggleAccessibilityMode,
  quotaExceeded,
  currentUser,
  onTrackReport,
  onAnnounce,
}: RouteViewProps) {
  const [originPoint, setOriginPoint] = useState<RoutePoint>(DHAKA_ROUTE_LOCATIONS[0]);
  const [destPoint, setDestPoint] = useState<RoutePoint>(DHAKA_ROUTE_LOCATIONS[6]);
  const [pickTarget, setPickTarget] = useState<'origin' | 'destination' | null>(null);

  const [routes, setRoutes] = useState<SafeRouteOption[]>(() =>
    buildDynamicRoutesBetween(DHAKA_ROUTE_LOCATIONS[0], DHAKA_ROUTE_LOCATIONS[6], hazards)
  );
  const [selectedRouteId, setSelectedRouteId] = useState<'bus' | 'rickshaw' | 'walk'>('bus');
  const [computedGooglePath, setComputedGooglePath] = useState<Array<{
    lat: number;
    lng: number;
  }> | null>(null);

  const [savedRoutes, setSavedRoutes] = useState<SavedCustomRoute[]>([]);
  const [savingRoute, setSavingRoute] = useState(false);
  const [routeSaveMsgBn, setRouteSaveMsgBn] = useState<string | null>(null);

  // CaaS Live Bus ETA state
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
    void fetchSavedRoutes().then((res) => {
      if (res.ok) {
        setSavedRoutes(res.routes);
      }
    });
  }, []);

  useEffect(() => {
    setComputedGooglePath(null);
    const localOptions = buildDynamicRoutesBetween(originPoint, destPoint, hazards);
    setRoutes(localOptions);

    let cancelled = false;
    void fetchSafeRoutes({
      origin: originPoint.labelBn,
      destination: destPoint.labelBn,
      originLat: originPoint.lat,
      originLng: originPoint.lng,
      destLat: destPoint.lat,
      destLng: destPoint.lng,
    }).then((res) => {
      if (cancelled) return;
      if (res.routes && res.routes.length > 0) {
        setRoutes(res.routes);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [originPoint.lat, originPoint.lng, originPoint.labelBn, destPoint.lat, destPoint.lng, destPoint.labelBn, hazards]);

  const activeRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0];

  const activePolyline = useMemo(() => {
    if (computedGooglePath && computedGooglePath.length >= 2) {
      return computedGooglePath;
    }
    return activeRoute.waypoints;
  }, [computedGooglePath, activeRoute.waypoints]);

  const hazardsOnRoute = useMemo(
    () => findHazardsAlongRoute(hazards, activePolyline, 450),
    [hazards, activePolyline]
  );

  const handleSwapEndpoints = () => {
    const prevOrigin = originPoint;
    setOriginPoint(destPoint);
    setDestPoint(prevOrigin);
    onAnnounce('শুরুর স্থান ও গন্তব্য অদলবদল করা হয়েছে');
  };

  const handleMapClick = (e: MapMouseEvent) => {
    if (!pickTarget || !e.detail.latLng) return;
    const lat = Number(e.detail.latLng.lat.toFixed(5));
    const lng = Number(e.detail.latLng.lng.toFixed(5));
    const customLabel =
      pickTarget === 'origin'
        ? `নির্বাচিত শুরু (${lat.toFixed(3)}, ${lng.toFixed(3)})`
        : `নির্বাচিত গন্তব্য (${lat.toFixed(3)}, ${lng.toFixed(3)})`;

    if (pickTarget === 'origin') {
      setOriginPoint({ labelBn: customLabel, lat, lng });
      onAnnounce('ম্যাপ থেকে শুরুর স্থান নির্ধারণ করা হয়েছে');
    } else {
      setDestPoint({ labelBn: customLabel, lat, lng });
      onAnnounce('ম্যাপ থেকে গন্তব্য নির্ধারণ করা হয়েছে');
    }
    setPickTarget(null);
  };

  const handleSaveCurrentRoute = async () => {
    setSavingRoute(true);
    setRouteSaveMsgBn(null);
    const res = await saveCustomRoute({
      nameBn: `${originPoint.labelBn} → ${destPoint.labelBn}`,
      originLabel: originPoint.labelBn,
      originLat: originPoint.lat,
      originLng: originPoint.lng,
      destLabel: destPoint.labelBn,
      destLat: destPoint.lat,
      destLng: destPoint.lng,
      travelMode: activeRoute.travelMode,
      waypoints: activePolyline,
    });
    setSavingRoute(false);
    if (res.ok && res.route) {
      setSavedRoutes((prev) => [res.route!, ...prev]);
      setRouteSaveMsgBn('রুটটি আপনার অ্যাকাউন্টে সংরক্ষিত হয়েছে।');
      onAnnounce('কাস্টম রুট সংরক্ষিত হয়েছে');
    } else {
      setRouteSaveMsgBn(res.error || 'রুট সংরক্ষণ করা যায়নি।');
    }
  };

  const handleLoadSavedRoute = (sr: SavedCustomRoute) => {
    setOriginPoint({ labelBn: sr.originLabel, lat: sr.originLat, lng: sr.originLng });
    setDestPoint({ labelBn: sr.destLabel, lat: sr.destLat, lng: sr.destLng });
    if (sr.travelMode === 'WALKING') setSelectedRouteId('walk');
    else if (sr.travelMode === 'BICYCLING') setSelectedRouteId('rickshaw');
    else setSelectedRouteId('bus');
    onAnnounce(`${sr.nameBn} রুট লোড হয়েছে`);
  };

  const handleDeleteSaved = async (id: number) => {
    const res = await deleteSavedRoute(id);
    if (res.ok) {
      setSavedRoutes((prev) => prev.filter((r) => r.id !== id));
      onAnnounce('সংরক্ষিত রুট মুছে ফেলা হয়েছে');
    }
  };

  const handleUnlockCaas = async () => {
    if (isPremium) {
      setCaasStep('unlocked');
      setCaasResultBn(
        `বাস রুট (${originPoint.labelBn} → ${destPoint.labelBn}): ৪ মিনিটে নিকটস্থ স্টপে পৌঁছাবে · প্রিমিয়াম সদস্য হিসেবে ফ্রি!`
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
        `${originPoint.labelBn} → ${destPoint.labelBn}: পরবর্তী বাস ৩ মিনিটে স্টপে পৌঁছাবে।`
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
      `${originPoint.labelBn} থেকে ${destPoint.labelBn}। নির্বাচিত রুট: ${activeRoute.modeBn}। নিরাপত্তা স্কোর ${activeRoute.score}। এই রুটে ${hazardsOnRoute.length}টি সমস্যা শনাক্ত হয়েছে।`
    );
    utterance.lang = 'bn-BD';
    utterance.onend = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const googleMapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${originPoint.lat},${originPoint.lng}&destination=${destPoint.lat},${destPoint.lng}&travelmode=${
    activeRoute.id === 'walk'
      ? 'walking'
      : activeRoute.id === 'bus'
        ? 'transit'
        : 'bicycling'
  }`;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Custom Route Chooser + Saved Routes + Route Options + CaaS */}
      <div className="space-y-4 lg:col-span-6">
        {/* Custom Origin & Destination Chooser */}
        <section
          aria-label="নিজের রুট বেছে নিন"
          className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              নিজের রুট বেছে নিন (Origin ও Destination)
            </h2>
            <button
              type="button"
              onClick={handleSwapEndpoints}
              aria-label="শুরু ও গন্তব্য অদলবদল করুন"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>অদলবদল</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="route-origin-select" className="block text-[11px] font-semibold text-slate-500">
                শুরুর স্থান (থেকে)
              </label>
              <select
                id="route-origin-select"
                value={DHAKA_ROUTE_LOCATIONS.find((l) => l.labelBn === originPoint.labelBn)?.labelBn || 'custom'}
                onChange={(e) => {
                  const found = DHAKA_ROUTE_LOCATIONS.find((l) => l.labelBn === e.target.value);
                  if (found) setOriginPoint(found);
                }}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
              >
                {!DHAKA_ROUTE_LOCATIONS.some((l) => l.labelBn === originPoint.labelBn) && (
                  <option value="custom">{originPoint.labelBn}</option>
                )}
                {DHAKA_ROUTE_LOCATIONS.map((loc) => (
                  <option key={loc.labelBn} value={loc.labelBn}>
                    {loc.labelBn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="route-dest-select" className="block text-[11px] font-semibold text-slate-500">
                গন্তব্য (পর্যন্ত)
              </label>
              <select
                id="route-dest-select"
                value={DHAKA_ROUTE_LOCATIONS.find((l) => l.labelBn === destPoint.labelBn)?.labelBn || 'custom'}
                onChange={(e) => {
                  const found = DHAKA_ROUTE_LOCATIONS.find((l) => l.labelBn === e.target.value);
                  if (found) setDestPoint(found);
                }}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
              >
                {!DHAKA_ROUTE_LOCATIONS.some((l) => l.labelBn === destPoint.labelBn) && (
                  <option value="custom">{destPoint.labelBn}</option>
                )}
                {DHAKA_ROUTE_LOCATIONS.map((loc) => (
                  <option key={loc.labelBn} value={loc.labelBn}>
                    {loc.labelBn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Map-Pick & Save Route Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {hasValidKey && !quotaExceeded && (
              <>
                <button
                  type="button"
                  onClick={() => setPickTarget(pickTarget === 'origin' ? null : 'origin')}
                  aria-pressed={pickTarget === 'origin'}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold transition-colors ${
                    pickTarget === 'origin'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pickTarget === 'origin' ? 'ম্যাপে ট্যাপ করুন...' : 'ম্যাপ থেকে শুরু বাছুন'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPickTarget(pickTarget === 'destination' ? null : 'destination')
                  }
                  aria-pressed={pickTarget === 'destination'}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold transition-colors ${
                    pickTarget === 'destination'
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {pickTarget === 'destination' ? 'ম্যাপে ট্যাপ করুন...' : 'ম্যাপ থেকে গন্তব্য বাছুন'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleSaveCurrentRoute}
              disabled={savingRoute}
              className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#CCFBF1] px-3 py-1 text-xs font-bold text-[#0F766E] hover:bg-[#99F6E4]/80"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{savingRoute ? 'সংরক্ষণ হচ্ছে...' : 'রুট সংরক্ষণ করুন'}</span>
            </button>
          </div>

          {routeSaveMsgBn && (
            <p className="text-xs font-semibold text-[#0F766E]">{routeSaveMsgBn}</p>
          )}

          {savedRoutes.length > 0 && (
            <div className="border-t border-slate-100 pt-2.5">
              <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                আপনার সংরক্ষিত রুট
              </p>
              <div className="flex flex-wrap gap-1.5">
                {savedRoutes.map((sr) => (
                  <div
                    key={sr.id}
                    className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSavedRoute(sr)}
                      className="px-2.5 py-1.5 font-semibold text-slate-800 hover:text-[#0F766E]"
                    >
                      {sr.nameBn}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSaved(sr.id)}
                      aria-label={`${sr.nameBn} মুছুন`}
                      className="pr-2 pl-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Accessibility & Step-Free Switch */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Accessibility className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-900">
                সহজ পাঠ ও ধাপ-মুক্ত রুট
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
            <h2 id="route-options-heading" className="text-sm font-bold text-slate-900">
              রুট অপশন ও নিরাপত্তা স্কোর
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

        {/* Optional AppLink CaaS Card */}
        <div className="rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#92400E]">
                লাইভ বাস ETA ও বিস্তারিত সেফ রুট
              </p>
              <p className="mt-0.5 text-xs text-[#B45309]">
                {isPremium
                  ? 'প্রিমিয়াম মেম্বার (৫ টাকা/সপ্তাহ) · লাইভ বাস ETA ফ্রি আনলক'
                  : 'BDT ২.০০ · মোবাইল ব্যালেন্স পে-পার-ইউজ (AppLink CaaS)'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleUnlockCaas}
              disabled={caasLoading}
              className="min-h-[42px] shrink-0 rounded-xl bg-[#D97706] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#B45309] disabled:opacity-60"
            >
              {caasLoading ? 'লোড হচ্ছে...' : caasStep === 'unlocked' ? 'আপডেট দেখুন' : 'দেখুন'}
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
      </div>

      {/* Right Column: Live Route Map + ALL Hazards Prevailing on This Single Route */}
      <div className="space-y-4 lg:col-span-6">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-900">
                {originPoint.labelBn} → {destPoint.labelBn}
              </h3>
              <p className="text-xs text-slate-500">
                {activeRoute.modeBn} · {activeRoute.scoreLabelBn}
              </p>
            </div>
            <a
              href={googleMapsDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-[#CCFBF1] px-3 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#99F6E4]/70"
            >
              <span>Directions</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          {pickTarget && (
            <div className="bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white">
              {pickTarget === 'origin'
                ? 'শুরুর স্থান নির্ধারণ করতে নিচের ম্যাপে ট্যাপ করুন'
                : 'গন্তব্য নির্ধারণ করতে নিচের ম্যাপে ট্যাপ করুন'}
            </div>
          )}

          <div className="h-[290px] w-full sm:h-[340px] lg:h-[380px]">
            {hasValidKey && !quotaExceeded ? (
              <APIProvider apiKey={apiKey!} language="bn" region="BD">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={{
                    lat: (originPoint.lat + destPoint.lat) / 2,
                    lng: (originPoint.lng + destPoint.lng) / 2,
                  }}
                  defaultZoom={13}
                  gestureHandling="greedy"
                  onClick={handleMapClick}
                  internalUsageAttributionIds={['gmp_git_agentskills_v1']}
                  style={{ width: '100%', height: '100%' }}
                >
                  <RealRouteLayer
                    originLat={originPoint.lat}
                    originLng={originPoint.lng}
                    destLat={destPoint.lat}
                    destLng={destPoint.lng}
                    travelMode={activeRoute.travelMode}
                    color={activeRoute.id === 'walk' ? '#D97706' : '#0F766E'}
                    fallbackWaypoints={activeRoute.waypoints}
                    onResolvedPath={(pts) => setComputedGooglePath(pts)}
                  />
                  <AdvancedMarker
                    position={{ lat: originPoint.lat, lng: originPoint.lng }}
                    title={originPoint.labelBn}
                  >
                    <span className="rounded-full border border-emerald-600 bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shadow">
                      শুরু
                    </span>
                  </AdvancedMarker>
                  <AdvancedMarker
                    position={{ lat: destPoint.lat, lng: destPoint.lng }}
                    title={destPoint.labelBn}
                  >
                    <span className="rounded-full border border-[#0F766E] bg-[#0F766E] px-2.5 py-1 text-xs font-bold text-white shadow">
                      গন্তব্য
                    </span>
                  </AdvancedMarker>

                  {hazardsOnRoute.map((h) => (
                    <AdvancedMarker
                      key={h.id}
                      position={{ lat: h.lat, lng: h.lng }}
                      title={h.titleBn}
                      onClick={() => onTrackReport(h.reportId)}
                    >
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50/95 px-2 py-0.5 text-[11px] font-bold text-rose-900 shadow">
                        <AlertTriangle className="h-3 w-3 text-rose-600" aria-hidden="true" />
                        <span>{h.shortLabelBn}</span>
                      </span>
                    </AdvancedMarker>
                  ))}
                </GoogleMap>
              </APIProvider>
            ) : (
              <iframe
                title="নিরাপদ রুট গুগল ম্যাপ"
                src={`https://maps.google.com/maps?saddr=${originPoint.lat},${originPoint.lng}&daddr=${destPoint.lat},${destPoint.lng}&output=embed`}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            )}
          </div>
        </div>

        {/* Dedicated Panel: ALL Problems Prevailing in This Single Route */}
        <section
          aria-labelledby="route-hazards-heading"
          className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <h3 id="route-hazards-heading" className="text-sm font-bold text-slate-900">
              এই রুটে বিদ্যমান সমস্যা ({toBnDigits(hazardsOnRoute.length)}টি)
            </h3>
            <span className="text-xs font-medium text-slate-500">রুট করিডোর (৪৫০ মিটার)</span>
          </div>

          {hazardsOnRoute.length === 0 ? (
            <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>এই রুটে কোনো সক্রিয় বিপদ শনাক্ত হয়নি — যাত্রার জন্য নিরাপদ।</span>
            </div>
          ) : (
            <div className="mt-3 max-h-[280px] space-y-2.5 overflow-y-auto pr-1">
              {hazardsOnRoute.map((h) => (
                <div
                  key={h.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-bold text-slate-900">
                      {h.shortLabelBn} · {h.locationBn}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {typeof h.distanceMeters === 'number'
                        ? `রুট থেকে ${toBnDigits(h.distanceMeters)} মিটার`
                        : 'রুটের পথে'}{' '}
                      · {h.severityLabelBn} · <span className="font-mono-nums">{h.reportId}</span>
                      {h.photoUrl ? ' · ছবি' : ''}
                      {h.voiceNoteUrl || h.voiceNoteAttached ? ' · ভয়েস' : ''}
                    </p>
                    {h.descriptionBn && (
                      <p className="text-[11px] text-slate-500 line-clamp-2">{h.descriptionBn}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onTrackReport(h.reportId)}
                    className="shrink-0 rounded-xl border border-[#CCFBF1] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0F766E] hover:bg-[#F0FDFA]"
                  >
                    ট্র্যাক করুন
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
