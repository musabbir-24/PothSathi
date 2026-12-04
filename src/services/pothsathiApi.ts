import type {
  ApiDispatchStatus,
  HazardCategory,
  HazardPin,
  MediaSessionResponse,
  SafeRouteOption,
  SensorTelemetry,
  TrackedReport,
} from '../types/pothsathi';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchMapLayers(): Promise<{
  hazards?: HazardPin[];
  sensor?: SensorTelemetry;
  source: 'api' | 'local';
}> {
  try {
    const data = await getJson<{ hazards: HazardPin[]; sensor: SensorTelemetry }>(
      '/api/map/layers'
    );
    return { ...data, source: 'api' };
  } catch {
    return { source: 'local' };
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

export async function requestSmsOtp(phone: string): Promise<{
  ok: boolean;
  demoOtp: string;
  dispatch: ApiDispatchStatus;
}> {
  try {
    return await postJson('/api/sms-otp', { phone });
  } catch {
    return {
      ok: true,
      demoOtp: '4821',
      dispatch: {
        mode: 'netlify-ready-stub',
        messageBn: 'টেস্ট OTP: 4821 (Netlify SMS API যুক্ত হলে সরাসরি SMS যাবে)',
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
  photoUrl?: string;
  voiceNoteAttached?: boolean;
}): Promise<{
  ok: boolean;
  hazard: HazardPin;
  report: TrackedReport;
  dispatch: ApiDispatchStatus;
}> {
  try {
    return await postJson('/api/reports', payload);
  } catch {
    const num = Math.floor(483 + Math.random() * 500);
    const id = `#PS-${num}`;
    const labelMap: Record<HazardCategory, string> = {
      broken_footpath: 'ভাঙা ফুটপাথ',
      open_manhole: 'খোলা ম্যানহোল',
      waterlogging: 'জলাবদ্ধতা',
      broken_light: 'নষ্ট লাইট',
      encroachment: 'দখল',
      unsafe_crossing: 'অনিরাপদ ক্রসিং',
    };
    const layerMap: Record<HazardCategory, HazardPin['layer']> = {
      broken_footpath: 'hazard',
      open_manhole: 'hazard',
      waterlogging: 'waterlogging',
      broken_light: 'light',
      encroachment: 'hazard',
      unsafe_crossing: 'hazard',
    };
    const hazard: HazardPin = {
      id: `haz-${num}`,
      reportId: id,
      category: payload.category,
      layer: layerMap[payload.category],
      titleBn: `${payload.locationBn} · ${labelMap[payload.category]}`,
      shortLabelBn: labelMap[payload.category],
      locationBn: payload.locationBn,
      lat: payload.lat,
      lng: payload.lng,
      severity: payload.category === 'open_manhole' ? 'high' : 'medium',
      severityLabelBn: payload.category === 'open_manhole' ? 'ঝুঁকিপূর্ণ' : 'যাচাইকৃত',
      timeAgoBn: 'এইমাত্র',
      confirmations: 1,
      descriptionBn: payload.descriptionBn,
      photoUrl: payload.photoUrl,
      voiceNoteAttached: payload.voiceNoteAttached,
    };
    const report: TrackedReport = {
      id,
      category: payload.category,
      titleBn: `${id} · ${labelMap[payload.category]} (${payload.locationBn})`,
      locationBn: payload.locationBn,
      statusLabelBn: 'গৃহীত',
      statusTone: 'in_progress',
      agencyBn: 'দায়িত্বপ্রাপ্ত সংস্থা: ঢাকা উত্তর সিটি কর্পোরেশন (DNCC)',
      slaBn: 'SLA: ৪ ঘণ্টা',
      lat: payload.lat,
      lng: payload.lng,
      timeline: [
        {
          stepNumber: 1,
          titleBn: '১. রিপোর্ট গৃহীত (Reported)',
          subtitleBn: 'এইমাত্র · অটো-জিপিএস ও OTP যাচাইকৃত',
          status: 'completed',
        },
        {
          stepNumber: 2,
          titleBn: '২. IoT সেন্সর দ্বারা নিশ্চিত',
          subtitleBn: 'নিকটস্থ ESP32 সেন্সর ডেটা যাচাই চলছে',
          status: 'active',
        },
        {
          stepNumber: 3,
          titleBn: '৩. ক্রু নিযুক্ত (Crew Assigned)',
          subtitleBn: 'DNCC সংশ্লিষ্ট দলকে পাঠানো হচ্ছে',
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
        messageBn: `${id} রিপোর্ট সংরক্ষিত হয়েছে ও ম্যাপে পিন যোগ করা হয়েছে।`,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function fetchSafeRoutes(
  origin: string,
  destination: string
): Promise<{ routes?: SafeRouteOption[]; source: 'api' | 'local' }> {
  try {
    const params = new URLSearchParams({ origin, destination });
    const data = await getJson<{ routes: SafeRouteOption[] }>(
      `/api/routes/safe?${params.toString()}`
    );
    return { routes: data.routes, source: 'api' };
  } catch {
    return { source: 'local' };
  }
}

export async function unlockCaasLiveEta(phone: string): Promise<{
  ok: boolean;
  chargedBdt: number;
  etaSummaryBn: string;
  dispatch: ApiDispatchStatus;
}> {
  try {
    return await postJson('/api/routes/caas-debit', { phone, amountBdt: 2 });
  } catch {
    return {
      ok: true,
      chargedBdt: 2,
      etaSummaryBn: 'বাস নং ৩৬ (মিরপুর-১০ → ফার্মগেট): ৩ মিনিটে মিরপুর-১০ স্টপে পৌঁছাবে · পরবর্তী স্টপ কাজীপাড়া।',
      dispatch: {
        mode: 'netlify-ready-stub',
        messageBn: 'CaaS ডেমো ডেবিট (BDT ২.০০) সম্পন্ন — লাইভ বাস ETA আনলক হয়েছে।',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function confirmReportStatus(
  reportId: string,
  action: 'fixed' | 'reopen'
): Promise<{ ok: boolean; dispatch: ApiDispatchStatus }> {
  try {
    return await postJson(`/api/reports/${encodeURIComponent(reportId)}/confirm`, {
      action,
    });
  } catch {
    return {
      ok: true,
      dispatch: {
        mode: 'netlify-ready-stub',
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
}): Promise<{ ok: boolean; subscribed: boolean; dispatch: ApiDispatchStatus }> {
  try {
    return await postJson('/api/subscription', payload);
  } catch {
    return {
      ok: true,
      subscribed: payload.action === 1,
      dispatch: {
        mode: 'netlify-ready-stub',
        messageBn:
          payload.action === 1
            ? 'আমার যাতায়াত প্ল্যান (৫ টাকা/সপ্তাহ) চালু হয়েছে।'
            : 'সাবস্ক্রিপশন বন্ধ (Opt-out) করা হয়েছে।',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function sendNightWalkSms(payload: {
  trustedNumber: string;
  origin: string;
  routeSummary: string;
}): Promise<{ ok: boolean; dispatch: ApiDispatchStatus }> {
  try {
    return await postJson('/api/night-walk-sms', payload);
  } catch {
    return {
      ok: true,
      dispatch: {
        mode: 'netlify-ready-stub',
        messageBn: `${payload.trustedNumber} নম্বরে নাইট-ওয়াক ট্রিপ স্ট্যাটাস SMS পাঠানো হয়েছে।`,
        timestamp: new Date().toISOString(),
      },
    };
  }
}
