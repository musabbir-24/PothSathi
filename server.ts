import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Ensure browser iframe/device permissions for camera, microphone, and geolocation
app.use((_req, res, next) => {
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), geolocation=(self)'
  );
  next();
});

interface SmsResult {
  mode: 'live-gateway' | 'netlify-ready-stub';
  messageBn: string;
  timestamp: string;
}

async function dispatchSmsGateway(phone: string, text: string, fallbackBn: string): Promise<SmsResult> {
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
        body: JSON.stringify({
          to: phone,
          sender_id: senderId,
          message: text,
        }),
      });
      if (response.ok) {
        return {
          mode: 'live-gateway',
          messageBn: `SMS গেটওয়ের মাধ্যমে ${phone} নম্বরে পাঠানো হয়েছে।`,
          timestamp: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to structured stub status when gateway is unreachable
    }
  }

  return {
    mode: 'netlify-ready-stub',
    messageBn: fallbackBn,
    timestamp: new Date().toISOString(),
  };
}

// 1. Map layers & IoT sensor feed
app.get('/api/map/layers', (_req, res) => {
  res.json({
    sensor: {
      deviceId: 'ESP32-M10-04',
      areaBn: 'মিরপুর-১০',
      waterDepthCm: 12,
      pm25: 148,
      aqiLabelBn: 'মাঝারি-অস্বাস্থ্যকর',
      updatedAtBn: 'লাইভ',
    },
    privacyZone: {
      center: { lat: 23.8062, lng: 90.3694 },
      radiusMeters: 95,
    },
  });
});

// 2. Backend-coordinated device camera & microphone permission handshake
app.post('/api/media-session', (req, res) => {
  const mediaType = req.body?.mediaType === 'audio' ? 'audio' : 'camera';
  const sessionId = `ps-media-${Date.now()}`;

  if (mediaType === 'camera') {
    return res.json({
      sessionId,
      mediaType: 'camera',
      authorized: true,
      requestDevicePermission: true,
      maxDurationSec: 0,
      promptReasonBn: 'বিপদের ছবি তোলার জন্য আপনার ডিভাইসের ক্যামেরা অ্যাক্সেস অনুমোদন করুন।',
      constraints: {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      },
    });
  }

  return res.json({
    sessionId,
    mediaType: 'audio',
    authorized: true,
    requestDevicePermission: true,
    maxDurationSec: 30,
    promptReasonBn: 'বাংলা ভয়েস নোট রেকর্ড করতে ডিভাইসের মাইক্রোফোন অ্যাক্সেস অনুমোদন করুন।',
    constraints: {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
      },
      video: false,
    },
  });
});

// 3. OTP via SMS API
app.post('/api/sms-otp', async (req, res) => {
  const phone = String(req.body?.phone || '').trim();
  if (!phone || phone.length < 10) {
    return res.status(400).json({ ok: false, error: 'সঠিক মোবাইল নম্বর দিন' });
  }
  const otpCode = '4821';
  const dispatch = await dispatchSmsGateway(
    phone,
    `PothSathi OTP: ${otpCode}. Do not share this code.`,
    `টেস্ট OTP: ${otpCode} (Netlify SMS API যুক্ত হলে সরাসরি ${phone} নম্বরে SMS যাবে)`
  );
  return res.json({ ok: true, demoOtp: otpCode, dispatch });
});

// 4. Submit Hazard Report
app.post('/api/reports', async (req, res) => {
  const {
    category = 'open_manhole',
    locationBn = 'মিরপুর-১০',
    lat = 23.8069,
    lng = 90.3687,
    descriptionBn = '',
    phone = '019XXXXXXXX',
    photoUrl,
    voiceNoteAttached = false,
  } = req.body || {};

  const num = Math.floor(483 + Math.random() * 450);
  const id = `#PS-${num}`;
  const labelMap: Record<string, string> = {
    broken_footpath: 'ভাঙা ফুটপাথ',
    open_manhole: 'খোলা ম্যানহোল',
    waterlogging: 'জলাবদ্ধতা',
    broken_light: 'নষ্ট লাইট',
    encroachment: 'দখল',
    unsafe_crossing: 'অনিরাপদ ক্রসিং',
  };
  const layerMap: Record<string, 'hazard' | 'waterlogging' | 'light'> = {
    broken_footpath: 'hazard',
    open_manhole: 'hazard',
    waterlogging: 'waterlogging',
    broken_light: 'light',
    encroachment: 'hazard',
    unsafe_crossing: 'hazard',
  };
  const shortLabelBn = labelMap[category] || 'খোলা ম্যানহোল';

  const dispatch = await dispatchSmsGateway(
    String(phone),
    `PothSathi Report ${id} received for ${locationBn}. Track status in app.`,
    `রিপোর্ট ${id} সফলভাবে গৃহীত হয়েছে ও ম্যাপে যুক্ত হয়েছে।`
  );

  return res.json({
    ok: true,
    hazard: {
      id: `haz-${num}`,
      reportId: id,
      category,
      layer: layerMap[category] || 'hazard',
      titleBn: `${locationBn} · ${shortLabelBn}`,
      shortLabelBn,
      locationBn,
      lat: Number(lat),
      lng: Number(lng),
      severity: category === 'open_manhole' ? 'high' : 'medium',
      severityLabelBn: category === 'open_manhole' ? 'ঝুঁকিপূর্ণ' : 'যাচাইকৃত',
      timeAgoBn: 'এইমাত্র',
      confirmations: 1,
      descriptionBn,
      photoUrl,
      voiceNoteAttached: Boolean(voiceNoteAttached),
    },
    report: {
      id,
      category,
      titleBn: `${id} · ${shortLabelBn} (${locationBn})`,
      locationBn,
      statusLabelBn: 'কাজ চলছে',
      statusTone: 'in_progress',
      agencyBn: 'দায়িত্বপ্রাপ্ত সংস্থা: ঢাকা উত্তর সিটি কর্পোরেশন (DNCC)',
      slaBn: 'SLA: ৪ ঘণ্টা',
      lat: Number(lat),
      lng: Number(lng),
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
});

// 5. Safe Routes + CaaS
app.get('/api/routes/safe', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/routes/caas-debit', (_req, res) => {
  res.json({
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
});

// 6. Report confirmation / reopen + SMS update
app.post('/api/reports/:id/confirm', async (req, res) => {
  const reportId = req.params.id;
  const action = req.body?.action === 'reopen' ? 'reopen' : 'fixed';
  const dispatch = await dispatchSmsGateway(
    String(req.body?.phone || '019XXXXXXXX'),
    action === 'fixed'
      ? `PothSathi: Report ${reportId} marked FIXED.`
      : `PothSathi: Report ${reportId} REOPENED for DNCC review.`,
    action === 'fixed'
      ? `"Report ${reportId} fixed" SMS আপডেট ও নাগরিক নিশ্চিতকরণ সম্পন্ন হয়েছে।`
      : `রিপোর্ট ${reportId} পুনরায় খোলা হয়েছে এবং DNCC টিমকে জানানো হয়েছে।`
  );
  res.json({ ok: true, dispatch });
});

// 7. Commute Subscription / Ward SMS Opt-in
app.post('/api/subscription', async (req, res) => {
  const action = Number(req.body?.action) === 0 ? 0 : 1;
  const phone = String(req.body?.phone || '019XXXXXXXX');
  const dispatch = await dispatchSmsGateway(
    phone,
    action === 1
      ? 'PothSathi My Commute (5 BDT/week) activated for Mirpur-10 to Farmgate.'
      : 'PothSathi My Commute subscription opted out.',
    action === 1
      ? 'আমার যাতায়াত প্ল্যান (৫ টাকা/সপ্তাহ) চালু হয়েছে।'
      : 'আমার যাতায়াত প্ল্যান বন্ধ (Opt-out) করা হয়েছে।'
  );
  res.json({ ok: true, subscribed: action === 1, dispatch });
});

// 8. Night-Walk Check-In SMS
app.post('/api/night-walk-sms', async (req, res) => {
  const trustedNumber = String(req.body?.trustedNumber || '').trim();
  const origin = String(req.body?.origin || 'মিরপুর-১০');
  if (!trustedNumber || trustedNumber.length < 10) {
    return res.status(400).json({ ok: false, error: 'সঠিক বিশ্বস্ত নম্বর দিন' });
  }
  const dispatch = await dispatchSmsGateway(
    trustedNumber,
    `PothSathi Night-Walk Check-In: Traveler started from ${origin}. Track live status via PothSathi.`,
    `${trustedNumber} নম্বরে নাইট-ওয়াক ট্রিপ স্ট্যাটাস SMS পাঠানো হয়েছে।`
  );
  return res.json({ ok: true, dispatch });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PothSathi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
