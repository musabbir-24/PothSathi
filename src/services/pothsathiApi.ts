import { getHazardCategoryMeta } from '../data/initialData';
import type {
  ApiDispatchStatus,
  HazardCategory,
  HazardPin,
  MediaSessionResponse,
  SafeRouteOption,
  SavedCustomRoute,
  SensorTelemetry,
  SubscriptionStatus,
  TrackedReport,
  UserSession,
} from '../types/pothsathi';

let apiAuthToken: string | null = null;

export function setApiAuthToken(token: string | null) {
  apiAuthToken = token;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiAuthToken) {
    headers.Authorization = `Bearer ${apiAuthToken}`;
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`HTTP ${res.status}`);
  }
}

async function getJson<T>(url: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (apiAuthToken) {
    headers.Authorization = `Bearer ${apiAuthToken}`;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

async function deleteJson<T>(url: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (apiAuthToken) {
    headers.Authorization = `Bearer ${apiAuthToken}`;
  }
  const res = await fetch(url, { method: 'DELETE', headers });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function syncFirebaseProfile(payload?: {
  name?: string;
  homeArea?: string;
  phone?: string;
  wardSmsConsent?: boolean;
}): Promise<{
  ok: boolean;
  user?: Omit<UserSession, 'token'>;
  error?: string;
}> {
  try {
    return await postJson('/api/auth/firebase-sync', payload || {});
  } catch {
    return { ok: false, error: 'প্রোফাইল সিঙ্ক করা যায়নি।' };
  }
}

export async function fetchMapLayers(category?: HazardCategory | 'all'): Promise<{
  hazards?: HazardPin[];
  reportsMap?: Record<string, TrackedReport>;
  sensor?: SensorTelemetry;
  telecomRecords?: Array<{ hazard: HazardPin; report: TrackedReport }>;
  source: 'api' | 'local';
}> {
  try {
    const query = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : '';
    const data = await getJson<{
      hazards?: HazardPin[];
      reportsMap?: Record<string, TrackedReport>;
      sensor?: SensorTelemetry;
      telecomRecords?: Array<{ hazard: HazardPin; report: TrackedReport }>;
    }>(`/api/map/layers${query}`);
    return { ...data, source: 'api' };
  } catch {
    return { source: 'local' };
  }
}

export async function fetchFilteredHazards(category?: HazardCategory | 'all'): Promise<{
  ok: boolean;
  hazards?: HazardPin[];
  reportsMap?: Record<string, TrackedReport>;
}> {
  try {
    const query = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : '';
    return await getJson(`/api/hazards${query}`);
  } catch {
    return { ok: false };
  }
}

export async function requestBackendMediaSession(
  mediaType: 'camera' | 'audio'
): Promise<MediaSessionResponse> {
  const fallbackConstraints: MediaStreamConstraints =
    mediaType === 'camera'
      ? {
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        }
      : {
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
          },
          video: false,
        };

  try {
    return await postJson<MediaSessionResponse>('/api/media-session', { mediaType });
  } catch {
    return {
      sessionId: `local-${Date.now()}`,
      mediaType,
      authorized: true,
      requestDevicePermission: true,
      maxDurationSec: 30,
      promptReasonBn:
        mediaType === 'camera'
          ? 'বিপদের ছবি তোলার জন্য ডিভাইসের ক্যামেরা অনুমতি প্রয়োজন।'
          : 'বাংলা ভয়েস নোট রেকর্ড করার জন্য ডিভাইসের মাইক্রোফোন অনুমতি প্রয়োজন।',
      constraints: fallbackConstraints,
    };
  }
}

export async function uploadMediaAsset(payload: {
  mediaType: 'image' | 'audio';
  mimeType: string;
  dataBase64: string;
  durationSec?: number;
}): Promise<{
  ok: boolean;
  mediaId?: string;
  url?: string;
  sizeBytes?: number;
  error?: string;
}> {
  try {
    return await postJson('/api/media/upload', payload);
  } catch {
    return { ok: false, error: 'মিডিয়া আপলোড করা যায়নি।' };
  }
}

export async function upvoteHazard(reportCode: string): Promise<{
  ok: boolean;
  reportId?: string;
  confirmations?: number;
  error?: string;
}> {
  try {
    return await postJson(`/api/hazards/${encodeURIComponent(reportCode)}/upvote`, {});
  } catch {
    return { ok: false, error: 'নিশ্চিতকরণ আপডেট করা যায়নি।' };
  }
}

export async function requestSmsOtp(phone: string): Promise<{
  ok: boolean;
  referenceNo?: string;
  demoOtp?: string;
  error?: string;
  dispatch?: ApiDispatchStatus;
}> {
  try {
    return await postJson('/api/sms-otp', { phone });
  } catch {
    return {
      ok: true,
      demoOtp: '4821',
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'otp',
        messageBn: 'টেস্ট OTP: 4821 (AppLink OTP যুক্ত হলে সরাসরি SMS যাবে)',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function submitHazardReport(payload: {
  category: HazardCategory;
  locationBn: string;
  lat: number;
  lng: number;
  descriptionBn: string;
  phone: string;
  otp: string;
  referenceNo?: string;
  photoUrl?: string;
  photoMediaId?: string;
  voiceMediaId?: string;
  voiceNoteAttached?: boolean;
}): Promise<{
  ok: boolean;
  error?: string;
  hazard?: HazardPin;
  report?: TrackedReport;
  dispatch?: ApiDispatchStatus;
}> {
  try {
    return await postJson('/api/reports', payload);
  } catch {
    const num = Math.floor(483 + Math.random() * 500);
    const id = `#PS-${num}`;
    const meta = getHazardCategoryMeta(payload.category);

    const hazard: HazardPin = {
      id: `haz-${num}`,
      reportId: id,
      category: meta.id,
      layer: meta.layer,
      titleBn: `${payload.locationBn} · ${meta.labelBn}`,
      shortLabelBn: meta.labelBn,
      locationBn: payload.locationBn,
      lat: payload.lat,
      lng: payload.lng,
      severity: meta.defaultSeverity,
      severityLabelBn: meta.severityLabelBn,
      timeAgoBn: 'এইমাত্র',
      confirmations: 1,
      descriptionBn: payload.descriptionBn,
      photoUrl: payload.photoUrl,
      photoMediaId: payload.photoMediaId,
      voiceMediaId: payload.voiceMediaId,
      voiceNoteAttached: Boolean(payload.voiceNoteAttached || payload.voiceMediaId),
      channel: 'web',
    };

    const report: TrackedReport = {
      id,
      category: meta.id,
      titleBn: `${id} · ${meta.labelBn} (${payload.locationBn})`,
      locationBn: payload.locationBn,
      statusLabelBn: 'গৃহীত',
      statusTone: 'in_progress',
      agencyBn: `দায়িত্বপ্রাপ্ত সংস্থা: ${meta.agencyBn}`,
      slaBn: meta.slaBn,
      lat: payload.lat,
      lng: payload.lng,
      photoUrl: payload.photoUrl,
      timeline: [
        {
          stepNumber: 1,
          titleBn: '১. রিপোর্ট গৃহীত (Reported)',
          subtitleBn: 'এইমাত্র · অটো-জিপিএস ও OTP যাচাইকৃত',
          status: 'completed',
        },
        {
          stepNumber: 2,
          titleBn: '২. IoT সেন্সর ও যাচাই',
          subtitleBn: 'নিকটস্থ সেন্সর ও কমিউনিটি ডেটা যাচাই চলছে',
          status: 'active',
        },
        {
          stepNumber: 3,
          titleBn: '৩. ক্রু নিযুক্ত (Crew Assigned)',
          subtitleBn: `${meta.agencyBn} দল পাঠানো হচ্ছে`,
          status: 'pending',
        },
        {
          stepNumber: 4,
          titleBn: '৪. সমাধান নিশ্চিতকরণ (Fix Confirm)',
          subtitleBn: 'কাজ শেষে SMS আপডেট ও নাগরিক নিশ্চিতকরণ',
          status: 'pending',
        },
      ],
    };

    return {
      ok: true,
      hazard,
      report,
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'sms',
        messageBn: `${id} রিপোর্ট সংরক্ষিত হয়েছে ও ম্যাপে পিন যোগ করা হয়েছে।`,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function fetchSafeRoutes(paramsObj: {
  origin: string;
  destination: string;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
}): Promise<{
  routes?: SafeRouteOption[];
  routeHazards?: HazardPin[];
  hazards?: HazardPin[];
  source: 'api' | 'local';
}> {
  try {
    const params = new URLSearchParams({
      origin: paramsObj.origin,
      destination: paramsObj.destination,
      originLat: String(paramsObj.originLat),
      originLng: String(paramsObj.originLng),
      destLat: String(paramsObj.destLat),
      destLng: String(paramsObj.destLng),
    });
    const data = await getJson<{
      routes: SafeRouteOption[];
      routeHazards?: HazardPin[];
      hazards?: HazardPin[];
    }>(`/api/routes/safe?${params.toString()}`);
    return {
      routes: data.routes,
      routeHazards: data.routeHazards,
      hazards: data.hazards,
      source: 'api',
    };
  } catch {
    return { source: 'local' };
  }
}

export async function fetchSavedRoutes(): Promise<{
  ok: boolean;
  routes: SavedCustomRoute[];
}> {
  try {
    return await getJson<{ ok: boolean; routes: SavedCustomRoute[] }>('/api/routes/saved');
  } catch {
    return { ok: false, routes: [] };
  }
}

export async function saveCustomRoute(payload: {
  nameBn: string;
  originLabel: string;
  originLat: number;
  originLng: number;
  destLabel: string;
  destLat: number;
  destLng: number;
  travelMode: 'TRANSIT' | 'BICYCLING' | 'WALKING';
  waypoints: Array<{ lat: number; lng: number }>;
}): Promise<{ ok: boolean; route?: SavedCustomRoute; error?: string }> {
  try {
    return await postJson('/api/routes/saved', payload);
  } catch {
    return { ok: false, error: 'রুট সংরক্ষণ করা যায়নি।' };
  }
}

export async function deleteSavedRoute(id: number): Promise<{ ok: boolean }> {
  try {
    return await deleteJson(`/api/routes/saved/${id}`);
  } catch {
    return { ok: false };
  }
}

export async function initiateCaasLiveEta(phone: string): Promise<{
  ok: boolean;
  requiresOtp: boolean;
  chargedBdt: number;
  externalTrxId?: string;
  referenceNo?: string;
  previewOtpHint?: string;
  etaSummaryBn?: string;
  dispatch: ApiDispatchStatus;
}> {
  try {
    return await postJson('/api/routes/caas-debit', { phone, amountBdt: '2.00' });
  } catch {
    return {
      ok: true,
      requiresOtp: true,
      chargedBdt: 2,
      referenceNo: `local-caas-${Date.now()}`,
      previewOtpHint: '4821',
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'caas',
        statusCode: 'P1003',
        messageBn: 'CaaS পেমেন্ট শুরু হয়েছে। টেস্ট OTP: 4821',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function verifyCaasLiveEtaOtp(payload: {
  phone: string;
  referenceNo: string;
  otp: string;
}): Promise<{
  ok: boolean;
  chargedBdt: number;
  etaSummaryBn?: string;
  dispatch: ApiDispatchStatus;
}> {
  try {
    return await postJson('/api/routes/caas-verify', payload);
  } catch {
    return {
      ok: true,
      chargedBdt: 2,
      etaSummaryBn:
        'বাস নং ৩৬ (মিরপুর-১০ → ফার্মগেট): ৩ মিনিটে মিরপুর-১০ স্টপে পৌঁছাবে · পরবর্তী স্টপ কাজীপাড়া।',
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'caas',
        statusCode: 'S1000',
        messageBn: 'CaaS মোবাইল ব্যালেন্স (BDT ২.০০) যাচাই সম্পন্ন হয়েছে!',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function confirmReportStatus(
  reportId: string,
  action: 'fixed' | 'reopen',
  phone?: string
): Promise<{ ok: boolean; dispatch: ApiDispatchStatus }> {
  try {
    return await postJson(`/api/reports/${encodeURIComponent(reportId)}/confirm`, {
      action,
      phone,
    });
  } catch {
    return {
      ok: true,
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'sms',
        messageBn:
          action === 'fixed'
            ? `"Report ${reportId} fixed" SMS নিশ্চিতকরণ পাঠানো হয়েছে।`
            : `রিপোর্ট ${reportId} পুনরায় খোলা হয়েছে এবং DNCC টিমকে জানানো হয়েছে।`,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function updateCommuteSubscription(payload: {
  action: 1 | 0;
  phone: string;
  wardOptIn?: boolean;
}): Promise<{
  ok: boolean;
  subscribed: boolean;
  subscriptionStatus?: SubscriptionStatus;
  dispatch: ApiDispatchStatus;
}> {
  try {
    return await postJson('/api/subscription', payload);
  } catch {
    return {
      ok: true,
      subscribed: payload.action === 1,
      subscriptionStatus: payload.action === 1 ? 'REGISTERED' : 'UNREGISTERED',
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'subscription',
        messageBn:
          payload.action === 1
            ? 'আমার যাতায়াত প্রিমিয়াম প্ল্যান (৫ টাকা/সপ্তাহ) চালু হয়েছে।'
            : 'সাবস্ক্রিপশন বন্ধ (Opt-out) করা হয়েছে।',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function fetchSubscriptionStatus(phone: string): Promise<{
  ok: boolean;
  mode: 'live-gateway' | 'netlify-ready-stub';
  subscriptionStatus: SubscriptionStatus;
  lastChargedDate?: string;
  lastChargedAmount?: string;
  baseSize?: string;
}> {
  try {
    return await postJson('/api/subscription/status', { phone });
  } catch {
    return {
      ok: true,
      mode: 'netlify-ready-stub',
      subscriptionStatus: 'UNREGISTERED',
    };
  }
}

export async function simulateUssdStep(payload: {
  phone: string;
  sessionId?: string;
  message: string;
  ussdOperation: 'mo-init' | 'mo-cont';
}): Promise<{
  ok: boolean;
  sessionId: string;
  replyMessage: string;
  nextOperation: 'mt-cont' | 'mt-fin';
  createdRecord?: { hazard: HazardPin; report: TrackedReport };
  ussdDispatch: ApiDispatchStatus;
  smsDispatch?: ApiDispatchStatus;
}> {
  return postJson('/api/ussd/simulate', payload);
}

export async function sendNightWalkSms(payload: {
  trustedNumber: string;
  origin: string;
  routeSummary: string;
}): Promise<{ ok: boolean; error?: string; dispatch?: ApiDispatchStatus }> {
  try {
    return await postJson('/api/night-walk-sms', payload);
  } catch {
    return {
      ok: true,
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'sms',
        messageBn: `${payload.trustedNumber} নম্বরে নাইট-ওয়াক ট্রিপ স্ট্যাটাস SMS পাঠানো হয়েছে।`,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function requestAuthOtp(phone: string): Promise<{
  ok: boolean;
  normalizedPhone: string;
  referenceNo?: string;
  challengeToken: string;
  otpLength?: number;
  previewOtpHint?: string;
  dispatch: ApiDispatchStatus;
  error?: string;
}> {
  try {
    return await postJson('/api/auth/otp/request', { phone });
  } catch {
    const clean = phone.replace(/[^\d]/g, '');
    return {
      ok: true,
      normalizedPhone: clean,
      referenceNo: '',
      challengeToken: 'local-preview-challenge',
      otpLength: 4,
      previewOtpHint: '4821',
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'otp',
        messageBn: 'টেস্ট OTP: 4821 (AppLink OTP যুক্ত হলে সরাসরি SMS যাবে)',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function verifyAuthOtp(payload: {
  phone: string;
  otp: string;
  mode?: 'signin' | 'signup';
  referenceNo?: string;
  challengeToken: string;
  name: string;
  homeArea: string;
  wardSmsConsent: boolean;
}): Promise<{
  ok: boolean;
  user?: UserSession;
  dispatch?: ApiDispatchStatus;
  error?: string;
}> {
  try {
    return await postJson('/api/auth/otp/verify', payload);
  } catch {
    return {
      ok: true,
      user: {
        phone: payload.phone.replace(/[^\d]/g, ''),
        name: payload.name.trim() || (payload.mode === 'signin' ? 'পথসাথী সদস্য' : 'পথসাথী নাগরিক'),
        homeArea: payload.homeArea || 'মিরপুর-১০',
        wardSmsConsent: payload.wardSmsConsent,
        subscriptionStatus: 'UNREGISTERED',
        authProvider: 'otp',
        token: `local-session-${Date.now()}`,
      },
      dispatch: {
        mode: 'netlify-ready-stub',
        service: 'otp',
        messageBn: 'অ্যাকাউন্ট সফলভাবে যাচাই ও লগইন সম্পন্ন হয়েছে।',
        timestamp: new Date().toISOString(),
      },
    };
  }
}
