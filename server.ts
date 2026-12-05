import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  buildHazardReportRecord,
  getServiceCredentials,
  getTelecomReports,
  initiateAppLinkCaasDebit,
  isExpectedAppId,
  isValidBdPhone,
  maskPhone,
  normalizeBdPhone,
  processUssdInteraction,
  queryAppLinkSubscriberInfo,
  requestAppLinkOtp,
  sendAppLinkSms,
  sendAppLinkSubscriptionAction,
  verifyAppLinkCaasOtp,
  verifyAppLinkOtp,
} from './lib/applink';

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

const AUTH_SECRET =
  process.env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function signOtpChallenge(phone: string, otp: string, expMs: number): string {
  const payload = Buffer.from(JSON.stringify({ phone, expMs }), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(`${phone}:${otp}:${expMs}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyOtpChallenge(phone: string, otp: string, token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  try {
    const parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      phone: string;
      expMs: number;
    };
    if (parsed.phone !== phone || Date.now() > parsed.expMs) return false;
    const expectedSig = crypto
      .createHmac('sha256', AUTH_SECRET)
      .update(`${phone}:${otp}:${parsed.expMs}`)
      .digest('base64url');
    return crypto.timingSafeEqual(Buffer.from(parts[1]), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}

// 1. Map layers, ESP32 telemetry & live telecom-submitted hazard feed
app.get('/api/map/layers', (_req, res) => {
  const telecomRecords = getTelecomReports();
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
    telecomRecords,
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

// 3. Report-level OTP via AppLink OTP API (fallback to SMS stub in preview)
app.post('/api/sms-otp', async (req, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || ''));
  if (!isValidBdPhone(phone)) {
    return res.status(400).json({ ok: false, error: 'সঠিক ১১-ডিজিটের মোবাইল নম্বর দিন' });
  }

  const applinkOtp = await requestAppLinkOtp(phone);
  if (!applinkOtp.ok) {
    return res.status(400).json({
      ok: false,
      error: applinkOtp.errorBn || 'OTP পাঠানো যায়নি।',
    });
  }

  if (applinkOtp.dispatchMode === 'live-gateway' && applinkOtp.referenceNo) {
    return res.json({
      ok: true,
      referenceNo: applinkOtp.referenceNo,
      dispatch: {
        mode: 'live-gateway',
        service: 'otp',
        statusCode: applinkOtp.statusCode,
        referenceNo: applinkOtp.referenceNo,
        messageBn: `AppLink OTP (+88 ${phone}) নম্বরে পাঠানো হয়েছে।`,
        timestamp: new Date().toISOString(),
      },
    });
  }

  const demoOtp = '4821';
  const dispatch = await sendAppLinkSms(
    phone,
    `PothSathi Report OTP: ${demoOtp}. Valid for 5 minutes.`,
    `টেস্ট OTP: ${demoOtp} (Netlify-তে AppLink OTP যুক্ত হলে সরাসরি ${phone} নম্বরে SMS যাবে)`
  );
  return res.json({ ok: true, demoOtp, dispatch });
});

// 4. Submit Hazard Report + AppLink OTP verify (when live) + AppLink SMS notification
app.post('/api/reports', async (req, res) => {
  const {
    category = 'open_manhole',
    locationBn = 'মিরপুর-১০',
    lat = 23.8069,
    lng = 90.3687,
    descriptionBn = '',
    phone = '01912345678',
    otp = '',
    referenceNo = '',
    photoUrl,
    voiceNoteAttached = false,
  } = req.body || {};

  const normalizedPhone = normalizeBdPhone(String(phone));
  if (referenceNo && getServiceCredentials('otp').configured) {
    const verifyRes = await verifyAppLinkOtp(String(referenceNo), String(otp).trim());
    if (!verifyRes.ok) {
      return res.status(401).json({
        ok: false,
        error: verifyRes.errorBn || 'রিপোর্ট OTP যাচাই ব্যর্থ হয়েছে।',
      });
    }
  }

  const record = buildHazardReportRecord({
    categoryKey: String(category),
    areaKey: String(locationBn),
    lat: Number(lat),
    lng: Number(lng),
    descriptionBn: String(descriptionBn).slice(0, 500),
    photoUrl: typeof photoUrl === 'string' ? photoUrl : undefined,
    voiceNoteAttached: Boolean(voiceNoteAttached),
    channel: 'web',
  });

  const dispatch = await sendAppLinkSms(
    isValidBdPhone(normalizedPhone) ? normalizedPhone : '01912345678',
    `PothSathi Report ${record.report.id} received for ${record.report.locationBn}. Track status in app.`,
    `রিপোর্ট ${record.report.id} সফলভাবে গৃহীত হয়েছে ও ম্যাপে যুক্ত হয়েছে।`
  );

  return res.json({
    ok: true,
    hazard: record.hazard,
    report: record.report,
    dispatch,
  });
});

// 5. Safe Routes + AppLink CaaS Pay-Per-Use (Direct Debit + OTP Verify + Charging Webhook)
app.get('/api/routes/safe', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/routes/caas-debit', async (req, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';
  const result = await initiateAppLinkCaasDebit(targetPhone, '2.00');
  return res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/routes/caas-verify', async (req, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';
  const referenceNo = String(req.body?.referenceNo || '').trim();
  const otp = String(req.body?.otp || '').trim();

  if (!referenceNo || !/^\d{4,8}$/.test(otp)) {
    return res.status(400).json({
      ok: false,
      chargedBdt: 0,
      dispatch: {
        mode: getServiceCredentials('caas').configured ? 'live-gateway' : 'netlify-ready-stub',
        service: 'caas',
        messageBn: 'সঠিক CaaS OTP কোড লিখুন।',
        timestamp: new Date().toISOString(),
      },
    });
  }

  const verifyResult = await verifyAppLinkCaasOtp({
    phone: targetPhone,
    referenceNo,
    otp,
  });

  if (verifyResult.ok) {
    // Best-effort SMS receipt notification via AppLink SMS API
    await sendAppLinkSms(
      targetPhone,
      'PothSathi: BDT 2.00 charged via CaaS for Live Bus ETA (Mirpur-10 to Farmgate).',
      'CaaS রসিদ SMS পাঠানো হয়েছে।'
    );
  }

  return res.status(verifyResult.ok ? 200 : 400).json(verifyResult);
});

// AppLink CaaS Charging Notification Webhook (/caas/chargingNotification)
app.post('/api/caas/chargingNotification', (req, res) => {
  const appId = typeof req.body?.applicationId === 'string' ? req.body.applicationId : undefined;
  if (!isExpectedAppId(appId)) {
    return res.status(403).json({ statusCode: 'E1001', statusDetail: 'Unauthorized applicationId' });
  }
  console.log('[AppLink CaaS Notification]', {
    externalTrxId: req.body?.externalTrxId,
    internalTrxId: req.body?.internalTrxId,
    paidAmount: req.body?.paidAmount,
    currency: req.body?.currency,
    statusCode: req.body?.statusCode,
  });
  return res.json({ statusCode: 'S1000', statusDetail: 'Success' });
});

// 6. Report confirmation / reopen + AppLink SMS Notification
app.post('/api/reports/:id/confirm', async (req, res) => {
  const reportId = req.params.id;
  const action = req.body?.action === 'reopen' ? 'reopen' : 'fixed';
  const phone = normalizeBdPhone(String(req.body?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';

  const dispatch = await sendAppLinkSms(
    targetPhone,
    action === 'fixed'
      ? `PothSathi: Report ${reportId} marked FIXED. Thank you for verifying.`
      : `PothSathi: Report ${reportId} REOPENED for DNCC crew review.`,
    action === 'fixed'
      ? `"Report ${reportId} fixed" SMS আপডেট ও নাগরিক নিশ্চিতকরণ সম্পন্ন হয়েছে।`
      : `রিপোর্ট ${reportId} পুনরায় খোলা হয়েছে এবং DNCC টিমকে জানানো হয়েছে।`
  );
  res.json({ ok: true, dispatch });
});

// 7. AppLink Subscription API (Premium My Commute Users)
app.post('/api/subscription', async (req, res) => {
  const action: 1 | 0 = Number(req.body?.action) === 0 ? 0 : 1;
  const phone = normalizeBdPhone(String(req.body?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';

  const subResult = await sendAppLinkSubscriptionAction(targetPhone, action);

  // Send SMS notification confirming subscription status change
  if (subResult.ok) {
    await sendAppLinkSms(
      targetPhone,
      action === 1
        ? 'PothSathi Premium (My Commute 5 BDT/wk) activated! Free Live Bus ETA & Priority AQI/Hazard alerts unlocked.'
        : 'PothSathi My Commute Premium unsubscribed. You still receive free emergency ward alerts.',
      subResult.dispatch.messageBn
    );
  }

  res.status(subResult.ok ? 200 : 400).json(subResult);
});

app.post('/api/subscription/status', async (req, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';
  const info = await queryAppLinkSubscriberInfo(targetPhone);
  return res.json(info);
});

// AppLink Subscription Notification Webhook (/subscription/notify)
app.post('/api/subscription/notify', (req, res) => {
  const appId = typeof req.body?.applicationId === 'string' ? req.body.applicationId : undefined;
  if (!isExpectedAppId(appId)) {
    return res.status(403).json({ statusCode: 'E1001', statusDetail: 'Unauthorized applicationId' });
  }
  console.log('[AppLink Subscription Notify]', {
    subscriberId: maskPhone(String(req.body?.subscriberId || '')),
    status: req.body?.status,
    frequency: req.body?.frequency,
  });
  return res.json({ statusCode: 'S1000', statusDetail: 'Success.' });
});

// 8. Night-Walk Check-In SMS via AppLink SMS API
app.post('/api/night-walk-sms', async (req, res) => {
  const trustedNumber = normalizeBdPhone(String(req.body?.trustedNumber || ''));
  const origin = String(req.body?.origin || 'মিরপুর-১০').slice(0, 60);
  const routeSummary = String(req.body?.routeSummary || 'মিরপুর-১০ থেকে ফার্মগেট').slice(0, 120);

  if (!isValidBdPhone(trustedNumber)) {
    return res.status(400).json({ ok: false, error: 'সঠিক ১১-ডিজিটের বিশ্বস্ত নম্বর দিন' });
  }

  const dispatch = await sendAppLinkSms(
    trustedNumber,
    `PothSathi Night-Walk Check-In: Traveler started from ${origin} (${routeSummary}).`,
    `${trustedNumber} নম্বরে নাইট-ওয়াক ট্রিপ স্ট্যাটাস SMS পাঠানো হয়েছে।`
  );
  return res.json({ ok: true, dispatch });
});

// 9. AppLink SMS MO Receive & Delivery Report Webhooks
app.post('/api/sms/receive', async (req, res) => {
  const appId = typeof req.body?.applicationId === 'string' ? req.body.applicationId : undefined;
  if (!isExpectedAppId(appId)) {
    return res.status(403).json({ statusCode: 'E1001', statusDetail: 'Unauthorized applicationId' });
  }

  const sourceAddress = String(req.body?.sourceAddress || '').trim();
  const rawMessage = String(req.body?.message || '').trim();
  const upperMsg = rawMessage.toUpperCase();

  let createdRecord = undefined;
  if (upperMsg.startsWith('HAZARD')) {
    const parts = rawMessage.split(/\s+/);
    const areaKey = parts[1] || 'mirpur-10';
    const catKey = parts[2] || 'manhole';
    createdRecord = buildHazardReportRecord({
      categoryKey: catKey,
      areaKey,
      channel: 'sms',
    });
    if (sourceAddress) {
      await sendAppLinkSms(
        sourceAddress,
        `PothSathi: Report ${createdRecord.report.id} (${createdRecord.hazard.titleBn}) logged. Thank you!`,
        `SMS রিপোর্ট ${createdRecord.report.id} গৃহীত হয়েছে।`
      );
    }
  } else if (upperMsg.startsWith('JOIN') && sourceAddress) {
    const parts = rawMessage.split(/\s+/);
    const area = parts[1] || 'Mirpur-10';
    await sendAppLinkSms(
      sourceAddress,
      `PothSathi: You are subscribed to free emergency hazard alerts for ${area}.`,
      `${area} এলাকার জরুরি সতর্কতা চালু হয়েছে।`
    );
  }

  return res.json({
    statusCode: 'S1000',
    statusDetail: 'Success.',
    createdRecord,
  });
});

app.post('/api/sms/report', (req, res) => {
  console.log('[AppLink SMS Delivery Report]', {
    destinationAddress: maskPhone(String(req.body?.destinationAddress || '')),
    requestId: req.body?.requestId,
    deliveryStatus: req.body?.deliveryStatus,
  });
  return res.json({ statusCode: 'S1000', statusDetail: 'Success.' });
});

// 10. AppLink USSD Receive Webhook & Interactive USSD Hazard Reporting Simulator
app.post('/api/ussd/receive', async (req, res) => {
  const appId = typeof req.body?.applicationId === 'string' ? req.body.applicationId : undefined;
  if (!isExpectedAppId(appId)) {
    return res.status(403).json({ statusCode: 'E1001', statusDetail: 'Unauthorized applicationId' });
  }

  const sessionId = String(req.body?.sessionId || `ussd-${Date.now()}`);
  const sourceAddress = String(req.body?.sourceAddress || 'tel:+8801912345678');
  const message = String(req.body?.message || '');
  const ussdOperation = String(req.body?.ussdOperation || 'mo-init');

  const result = await processUssdInteraction({
    sessionId,
    sourceAddress,
    message,
    ussdOperation,
  });

  return res.json({
    statusCode: 'S1000',
    statusDetail: 'Success.',
    ...result,
  });
});

app.post('/api/ussd/simulate', async (req, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || '01912345678'));
  const sessionId = String(req.body?.sessionId || `ussd-ui-${Date.now()}`);
  const message = String(req.body?.message || '*770#');
  const ussdOperation = String(req.body?.ussdOperation || 'mo-init');

  const result = await processUssdInteraction({
    sessionId,
    sourceAddress: isValidBdPhone(phone) ? phone : '01912345678',
    message,
    ussdOperation,
  });

  return res.json({
    ok: true,
    sessionId,
    ...result,
  });
});

// 11. Auth OTP Request via AppLink OTP API (/otp/request)
app.post('/api/auth/otp/request', async (req, res) => {
  const normalizedPhone = normalizeBdPhone(String(req.body?.phone || ''));
  if (!isValidBdPhone(normalizedPhone)) {
    return res.status(400).json({
      ok: false,
      error: 'সঠিক ১১-ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01912-345678)',
    });
  }

  const applinkOtp = await requestAppLinkOtp(normalizedPhone);
  if (!applinkOtp.ok) {
    return res.status(400).json({
      ok: false,
      error: applinkOtp.errorBn || 'AppLink OTP পাঠানো যায়নি।',
    });
  }

  if (applinkOtp.dispatchMode === 'live-gateway' && applinkOtp.referenceNo) {
    return res.json({
      ok: true,
      normalizedPhone,
      referenceNo: applinkOtp.referenceNo,
      challengeToken: '',
      otpLength: 6,
      dispatch: {
        mode: 'live-gateway',
        service: 'otp',
        statusCode: applinkOtp.statusCode,
        statusDetail: applinkOtp.statusDetail,
        referenceNo: applinkOtp.referenceNo,
        messageBn: `AppLink OTP (+88 ${normalizedPhone}) নম্বরে পাঠানো হয়েছে।`,
        timestamp: new Date().toISOString(),
      },
    });
  }

  const otpCode = String(crypto.randomInt(1000, 10000));
  const challengeToken = signOtpChallenge(
    normalizedPhone,
    otpCode,
    Date.now() + 5 * 60 * 1000
  );

  const dispatch = await sendAppLinkSms(
    normalizedPhone,
    `PothSathi Login OTP: ${otpCode}. Valid for 5 minutes.`,
    `টেস্ট OTP: ${otpCode} (Netlify-তে AppLink OTP যুক্ত হলে সরাসরি +88 ${normalizedPhone} নম্বরে SMS যাবে)`
  );

  return res.json({
    ok: true,
    normalizedPhone,
    referenceNo: '',
    challengeToken,
    otpLength: 4,
    previewOtpHint: dispatch.mode === 'netlify-ready-stub' ? otpCode : undefined,
    dispatch,
  });
});

// 12. Auth OTP Verify & Account Creation via AppLink OTP API (/otp/verify)
app.post('/api/auth/otp/verify', async (req, res) => {
  const normalizedPhone = normalizeBdPhone(String(req.body?.phone || ''));
  const otp = String(req.body?.otp || '').trim();
  const referenceNo = String(req.body?.referenceNo || '').trim();
  const challengeToken = String(req.body?.challengeToken || '');
  const name = String(req.body?.name || '').trim().slice(0, 60) || 'পথসাথী নাগরিক';
  const homeArea = String(req.body?.homeArea || 'মিরপুর-১০').trim().slice(0, 40);
  const wardSmsConsent = Boolean(req.body?.wardSmsConsent);

  if (!isValidBdPhone(normalizedPhone) || !/^\d{4,8}$/.test(otp)) {
    return res.status(400).json({
      ok: false,
      error: 'সঠিক নম্বর ও ৪-৬ ডিজিটের OTP কোড লিখুন।',
    });
  }

  let subscriptionStatus: string = 'UNREGISTERED';
  let dispatchMode: 'live-gateway' | 'netlify-ready-stub' = 'netlify-ready-stub';

  if (referenceNo && getServiceCredentials('otp').configured) {
    const applinkVerify = await verifyAppLinkOtp(referenceNo, otp);
    if (!applinkVerify.ok) {
      return res.status(401).json({
        ok: false,
        error: applinkVerify.errorBn || 'OTP কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে।',
      });
    }
    dispatchMode = 'live-gateway';
    subscriptionStatus = applinkVerify.subscriptionStatus || 'UNREGISTERED';
  } else {
    const valid = verifyOtpChallenge(normalizedPhone, otp, challengeToken);
    if (!valid) {
      return res.status(401).json({
        ok: false,
        error: 'OTP কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় পাঠান।',
      });
    }
  }

  // Also check AppLink Subscription API status if Subscription credentials exist
  const subInfo = await queryAppLinkSubscriberInfo(normalizedPhone);
  if (subInfo.mode === 'live-gateway') {
    subscriptionStatus = subInfo.subscriptionStatus;
  }

  const sessionPayload = Buffer.from(
    JSON.stringify({ phone: normalizedPhone, iat: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sessionSig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(sessionPayload)
    .digest('base64url');

  return res.json({
    ok: true,
    user: {
      phone: normalizedPhone,
      name,
      homeArea,
      wardSmsConsent,
      subscriptionStatus,
      token: `${sessionPayload}.${sessionSig}`,
    },
    dispatch: {
      mode: dispatchMode,
      service: 'otp',
      messageBn: `${name} — আপনার পথসাথী অ্যাকাউন্ট সফলভাবে যাচাই হয়েছে।`,
      timestamp: new Date().toISOString(),
    },
  });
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
