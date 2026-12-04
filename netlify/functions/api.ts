// Netlify Serverless Function handling /api/* endpoints for PothSathi
// Deploy to Netlify and set SMS_API_URL, SMS_API_KEY, and SMS_SENDER_ID in Netlify Env Vars.

interface RequestContext {
  params?: Record<string, string>;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(self)',
    },
  });
}

async function dispatchSmsGateway(phone: string, text: string, fallbackBn: string) {
  const apiUrl = process.env.SMS_API_URL;
  const apiKey = process.env.SMS_API_KEY;
  const senderId = process.env.SMS_SENDER_ID || 'POTHSATHI';

  if (apiUrl && apiKey && !apiKey.startsWith('MY_')) {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ to: phone, sender_id: senderId, message: text }),
      });
      if (response.ok) {
        return {
          mode: 'live-gateway' as const,
          messageBn: `SMS গেটওয়ের মাধ্যমে ${phone} নম্বরে পাঠানো হয়েছে।`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch {
      // Fallback when gateway call fails
    }
  }

  return {
    mode: 'netlify-ready-stub' as const,
    messageBn: fallbackBn,
    timestamp: new Date().toISOString(),
  };
}

export default async (req: Request, _context: RequestContext): Promise<Response> => {
  const url = new URL(req.url);
  const route = url.pathname
    .replace(/^\/\.netlify\/functions\/api/, '')
    .replace(/^\/api/, '');

  const method = req.method.toUpperCase();
  const body =
    method === 'POST' || method === 'PUT'
      ? ((await req.json().catch(() => ({}))) as Record<string, unknown>)
      : {};

  if (method === 'GET' && route === '/map/layers') {
    return jsonResponse({
      sensor: {
        deviceId: 'ESP32-M10-04',
        areaBn: 'মিরপুর-১০',
        waterDepthCm: 12,
        pm25: 148,
        aqiLabelBn: 'মাঝারি-অস্বাস্থ্যকর',
        updatedAtBn: 'লাইভ',
      },
    });
  }

  if (method === 'POST' && route === '/media-session') {
    const mediaType = body.mediaType === 'audio' ? 'audio' : 'camera';
    return jsonResponse({
      sessionId: `nf-media-${Date.now()}`,
      mediaType,
      authorized: true,
      requestDevicePermission: true,
      maxDurationSec: mediaType === 'audio' ? 30 : 0,
      promptReasonBn:
        mediaType === 'camera'
          ? 'বিপদের ছবি তোলার জন্য আপনার ডিভাইসের ক্যামেরা অ্যাক্সেস অনুমোদন করুন।'
          : 'বাংলা ভয়েস নোট রেকর্ড করতে ডিভাইসের মাইক্রোফোন অ্যাক্সেস অনুমোদন করুন।',
      constraints:
        mediaType === 'camera'
          ? { video: { facingMode: { ideal: 'environment' } }, audio: false }
          : { audio: { echoCancellation: true, noiseSuppression: true }, video: false },
    });
  }

  if (method === 'POST' && route === '/sms-otp') {
    const phone = String(body.phone || '').trim();
    if (!phone || phone.length < 10) {
      return jsonResponse({ ok: false, error: 'সঠিক মোবাইল নম্বর দিন' }, 400);
    }
    const demoOtp = '4821';
    const dispatch = await dispatchSmsGateway(
      phone,
      `PothSathi OTP: ${demoOtp}`,
      `টেস্ট OTP: ${demoOtp} (SMS API যুক্ত হলে সরাসরি ${phone} নম্বরে যাবে)`
    );
    return jsonResponse({ ok: true, demoOtp, dispatch });
  }

  if (method === 'POST' && route === '/reports') {
    const category = String(body.category || 'open_manhole');
    const locationBn = String(body.locationBn || 'মিরপুর-১০');
    const num = Math.floor(483 + Math.random() * 450);
    const id = `#PS-${num}`;
    const dispatch = await dispatchSmsGateway(
      String(body.phone || '019XXXXXXXX'),
      `PothSathi Report ${id} received for ${locationBn}.`,
      `রিপোর্ট ${id} সফলভাবে গৃহীত হয়েছে ও ম্যাপে যুক্ত হয়েছে।`
    );
    return jsonResponse({
      ok: true,
      hazard: {
        id: `haz-${num}`,
        reportId: id,
        category,
        layer:
          category === 'waterlogging'
            ? 'waterlogging'
            : category === 'broken_light'
              ? 'light'
              : 'hazard',
        titleBn: `${locationBn} · ${category}`,
        shortLabelBn: locationBn,
        locationBn,
        lat: Number(body.lat || 23.8069),
        lng: Number(body.lng || 90.3687),
        severity: category === 'open_manhole' ? 'high' : 'medium',
        severityLabelBn: category === 'open_manhole' ? 'ঝুঁকিপূর্ণ' : 'যাচাইকৃত',
        timeAgoBn: 'এইমাত্র',
        confirmations: 1,
        descriptionBn: String(body.descriptionBn || ''),
        photoUrl: typeof body.photoUrl === 'string' ? body.photoUrl : undefined,
        voiceNoteAttached: Boolean(body.voiceNoteAttached),
      },
      report: {
        id,
        category,
        titleBn: `${id} · (${locationBn})`,
        locationBn,
        statusLabelBn: 'কাজ চলছে',
        statusTone: 'in_progress',
        agencyBn: 'দায়িত্বপ্রাপ্ত সংস্থা: ঢাকা উত্তর সিটি কর্পোরেশন (DNCC)',
        slaBn: 'SLA: ৪ ঘণ্টা',
        lat: Number(body.lat || 23.8069),
        lng: Number(body.lng || 90.3687),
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
            subtitleBn: 'DNCC সংশ্লিষ্ট টিম নির্ধারণ হচ্ছে · SLA চালু',
            status: 'pending',
          },
          {
            stepNumber: 4,
            titleBn: '৪. সমাধান নিশ্চিতকরণ (Fix Confirm)',
            subtitleBn: 'কাজ শেষে SMS আপডেট ও নাগরিক নিশ্চিতকরণ',
            status: 'pending',
          },
        ],
      },
      dispatch,
    });
  }

  if (method === 'GET' && route === '/routes/safe') {
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && route === '/routes/caas-debit') {
    return jsonResponse({
      ok: true,
      chargedBdt: 2,
      etaSummaryBn:
        'বাস নং ৩৬ (মিরপুর-১০ → ফার্মগেট): ৩ মিনিটে মিরপুর-১০ স্টপে পৌঁছাবে · পরবর্তী স্টপ কাজীপাড়া।',
      dispatch: {
        mode: 'netlify-ready-stub',
        messageBn: 'CaaS ব্যালেন্স (BDT ২.০০) ডেবিট — লাইভ বাস ETA আনলক হয়েছে।',
        timestamp: new Date().toISOString(),
      },
    });
  }

  if (method === 'POST' && route.startsWith('/reports/') && route.endsWith('/confirm')) {
    const reportId = decodeURIComponent(
      route.replace(/^\/reports\//, '').replace(/\/confirm$/, '')
    );
    const action = body.action === 'reopen' ? 'reopen' : 'fixed';
    const dispatch = await dispatchSmsGateway(
      String(body.phone || '019XXXXXXXX'),
      action === 'fixed'
        ? `PothSathi: Report ${reportId} marked FIXED.`
        : `PothSathi: Report ${reportId} REOPENED.`,
      action === 'fixed'
        ? `"Report ${reportId} fixed" SMS আপডেট ও নাগরিক নিশ্চিতকরণ সম্পন্ন হয়েছে।`
        : `রিপোর্ট ${reportId} পুনরায় খোলা হয়েছে।`
    );
    return jsonResponse({ ok: true, dispatch });
  }

  if (method === 'POST' && route === '/subscription') {
    const action = Number(body.action) === 0 ? 0 : 1;
    const phone = String(body.phone || '019XXXXXXXX');
    const dispatch = await dispatchSmsGateway(
      phone,
      action === 1
        ? 'PothSathi My Commute (5 BDT/week) activated.'
        : 'PothSathi My Commute opted out.',
      action === 1
        ? 'আমার যাতায়াত প্ল্যান (৫ টাকা/সপ্তাহ) চালু হয়েছে।'
        : 'আমার যাতায়াত প্ল্যান বন্ধ (Opt-out) করা হয়েছে।'
    );
    return jsonResponse({ ok: true, subscribed: action === 1, dispatch });
  }

  if (method === 'POST' && route === '/night-walk-sms') {
    const trustedNumber = String(body.trustedNumber || '').trim();
    const origin = String(body.origin || 'মিরপুর-১০');
    if (!trustedNumber || trustedNumber.length < 10) {
      return jsonResponse({ ok: false, error: 'সঠিক বিশ্বস্ত নম্বর দিন' }, 400);
    }
    const dispatch = await dispatchSmsGateway(
      trustedNumber,
      `PothSathi Night-Walk Check-In from ${origin}.`,
      `${trustedNumber} নম্বরে নাইট-ওয়াক ট্রিপ স্ট্যাটাস SMS পাঠানো হয়েছে।`
    );
    return jsonResponse({ ok: true, dispatch });
  }

  return jsonResponse({ ok: false, error: 'Endpoint not found' }, 404);
};
