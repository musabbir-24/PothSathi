import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  buildHazardReportRecord,
  getServiceCredentials,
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
} from './lib/applink.ts';
import {
  buildDynamicRoutesBetween,
  findHazardsAlongRoute,
} from './src/data/initialData.ts';
import {
  createSavedRouteForUser,
  deleteSavedRouteForUser,
  getMediaAssetById,
  getUserByUid,
  incrementHazardConfirmations,
  insertHazardRecord,
  listAllHazardsAndReports,
  listSavedRoutesForUser,
  saveMediaAsset,
  updateHazardReportStatus,
  updateUserSubscriptionByUid,
  upsertUserProfile,
  verifyMediaSignature,
} from './src/db/repository.ts';
import {
  AUTH_SECRET,
  type AuthRequest,
  issueOtpSessionToken,
  requireAuth,
} from './src/middleware/auth.ts';
import type { SubscriptionStatus } from './src/types/pothsathi.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '12mb' }));

// Ensure browser iframe/device permissions for camera, microphone, and geolocation
app.use((_req, res, next) => {
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), geolocation=(self)'
  );
  next();
});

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

// 1. Map layers, ESP32 telemetry & full PostgreSQL hazard + report feed (Protected)
app.get('/api/map/layers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const category =
      typeof req.query.category === 'string' ? req.query.category.trim() : undefined;
    const { hazardsList, reportsMap } = await listAllHazardsAndReports(category);
    return res.json({
      ok: true,
      hazards: hazardsList,
      reportsMap,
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
  } catch (error) {
    console.error('GET /api/map/layers failed:', error);
    return res.status(500).json({ ok: false, error: 'ম্যাপ ডেটা লোড করা যায়নি।' });
  }
});

// Dedicated filterable hazard list endpoint (all problems of a single type)
app.get('/api/hazards', requireAuth, async (req: AuthRequest, res) => {
  try {
    const category =
      typeof req.query.category === 'string' ? req.query.category.trim() : undefined;
    const { hazardsList, reportsMap } = await listAllHazardsAndReports(category);
    return res.json({ ok: true, hazards: hazardsList, reportsMap });
  } catch (error) {
    console.error('GET /api/hazards failed:', error);
    return res.status(500).json({ ok: false, error: 'সমস্যা তালিকা লোড করা যায়নি।' });
  }
});

// 2. Backend-coordinated device camera & microphone permission handshake (Protected)
app.post('/api/media-session', requireAuth, (req: AuthRequest, res) => {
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

// 2b. Save captured photos & recorded voice notes to PostgreSQL (Protected)
app.post('/api/media/upload', requireAuth, async (req: AuthRequest, res) => {
  const mediaType = req.body?.mediaType === 'audio' ? 'audio' : 'image';
  const mimeType = String(req.body?.mimeType || '');
  const dataBase64 = String(req.body?.dataBase64 || '');
  const durationSec = Number(req.body?.durationSec || 0);

  if (!dataBase64 || !mimeType || !req.user?.uid) {
    return res.status(400).json({
      ok: false,
      error: 'মিডিয়া ফাইল ও ধরন সঠিকভাবে পাঠানো হয়নি।',
    });
  }

  try {
    const saved = await saveMediaAsset({
      userUid: req.user.uid,
      mediaType,
      mimeType,
      dataBase64,
      durationSec,
    });
    return res.json({
      ok: true,
      mediaId: saved.mediaId,
      url: saved.url,
      sizeBytes: saved.sizeBytes,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'ছবি বা ভয়েস নোট সংরক্ষণ করা যায়নি।';
    return res.status(400).json({ ok: false, error: message });
  }
});

// 2c. Serve saved photo / voice note binary safely with HMAC signature or Bearer token
app.get('/api/media/:id', async (req, res) => {
  const mediaId = String(req.params.id || '').trim();
  const sig = typeof req.query.s === 'string' ? req.query.s : undefined;
  if (!mediaId || !verifyMediaSignature(mediaId, sig)) {
    return res.status(403).json({ ok: false, error: 'অননুমোদিত মিডিয়া অ্যাক্সেস।' });
  }

  try {
    const asset = await getMediaAssetById(mediaId);
    if (!asset) {
      return res.status(404).json({ ok: false, error: 'মিডিয়া পাওয়া যায়নি।' });
    }
    const buf = Buffer.from(asset.dataBase64, 'base64');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(buf);
  } catch (error) {
    console.error('GET /api/media/:id failed:', error);
    return res.status(500).json({ ok: false, error: 'মিডিয়া লোড করা যায়নি।' });
  }
});

// 3. Report-level OTP via AppLink OTP API (Protected)
app.post('/api/sms-otp', requireAuth, async (req: AuthRequest, res) => {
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

// 4. Submit Hazard Report -> Persist in Cloud SQL PostgreSQL + AppLink SMS notification (Protected)
app.post('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  const {
    category = 'open_manhole',
    locationBn = 'মিরপুর-১০',
    lat = 23.8069,
    lng = 90.3687,
    descriptionBn = '',
    phone = req.user?.phone || '01912345678',
    otp = '',
    referenceNo = '',
    photoMediaId,
    voiceMediaId,
    voiceNoteAttached = false,
  } = req.body || {};

  const normalizedPhone = normalizeBdPhone(String(phone || ''));
  if (referenceNo && getServiceCredentials('otp').configured) {
    const verifyRes = await verifyAppLinkOtp(String(referenceNo), String(otp).trim());
    if (!verifyRes.ok) {
      return res.status(401).json({
        ok: false,
        error: verifyRes.errorBn || 'রিপোর্ট OTP যাচাই ব্যর্থ হয়েছে।',
      });
    }
  }

  const template = buildHazardReportRecord({
    categoryKey: String(category),
    areaKey: String(locationBn),
    lat: Number(lat),
    lng: Number(lng),
    descriptionBn: String(descriptionBn).slice(0, 500),
    photoMediaId: typeof photoMediaId === 'string' ? photoMediaId : undefined,
    voiceMediaId: typeof voiceMediaId === 'string' ? voiceMediaId : undefined,
    voiceNoteAttached: Boolean(voiceNoteAttached || voiceMediaId),
    channel: 'web',
  });

  try {
    const saved = await insertHazardRecord({
      reportCode: template.report.id,
      userUid: req.user?.uid ?? null,
      category: template.hazard.category,
      layer: template.hazard.layer,
      titleBn: template.hazard.titleBn,
      shortLabelBn: template.hazard.shortLabelBn,
      locationBn: template.hazard.locationBn,
      lat: template.hazard.lat,
      lng: template.hazard.lng,
      severity: template.hazard.severity,
      severityLabelBn: template.hazard.severityLabelBn,
      descriptionBn: template.hazard.descriptionBn || '',
      agencyBn: template.report.agencyBn,
      slaBn: template.report.slaBn,
      channel: 'web',
      photoMediaId: typeof photoMediaId === 'string' ? photoMediaId : null,
      voiceMediaId: typeof voiceMediaId === 'string' ? voiceMediaId : null,
      timeline: template.report.timeline,
    });

    const dispatch = await sendAppLinkSms(
      isValidBdPhone(normalizedPhone) ? normalizedPhone : '01912345678',
      `PothSathi Report ${saved.report.id} received for ${saved.report.locationBn}. Track status in app.`,
      `রিপোর্ট ${saved.report.id} ডেটাবেসে সংরক্ষিত হয়েছে ও ম্যাপে যুক্ত হয়েছে।`
    );

    return res.json({
      ok: true,
      hazard: saved.hazard,
      report: saved.report,
      dispatch,
    });
  } catch (error) {
    console.error('POST /api/reports failed:', error);
    return res.status(500).json({
      ok: false,
      error: 'রিপোর্ট ডেটাবেসে সংরক্ষণ করা যায়নি।',
    });
  }
});

// 4b. Community upvote/confirm a hazard in PostgreSQL (Protected)
app.post('/api/hazards/:reportCode/upvote', requireAuth, async (req: AuthRequest, res) => {
  const reportCode = decodeURIComponent(String(req.params.reportCode || '')).trim();
  if (!reportCode) {
    return res.status(400).json({ ok: false, error: 'রিপোর্ট আইডি প্রয়োজন।' });
  }
  try {
    const updated = await incrementHazardConfirmations(reportCode);
    if (!updated) {
      return res.status(404).json({ ok: false, error: 'রিপোর্ট খুঁজে পাওয়া যায়নি।' });
    }
    return res.json({
      ok: true,
      reportId: updated.reportCode,
      confirmations: updated.confirmations,
    });
  } catch (error) {
    console.error('POST /api/hazards/:reportCode/upvote failed:', error);
    return res.status(500).json({ ok: false, error: 'নিশ্চিতকরণ আপডেট করা যায়নি।' });
  }
});

// 5. Custom Safe Routes + Route-Specific Hazards + Saved Routes in PostgreSQL (Protected)
app.get('/api/routes/safe', requireAuth, async (req: AuthRequest, res) => {
  const originLabel = String(req.query.origin || 'মিরপুর-১০ গোলচত্বর');
  const destLabel = String(req.query.destination || 'ফার্মগেট');
  const originLat = Number(req.query.originLat || 23.8069);
  const originLng = Number(req.query.originLng || 90.3687);
  const destLat = Number(req.query.destLat || 23.7561);
  const destLng = Number(req.query.destLng || 90.3872);

  try {
    const { hazardsList } = await listAllHazardsAndReports();
    const routes = buildDynamicRoutesBetween(
      { labelBn: originLabel, lat: originLat, lng: originLng },
      { labelBn: destLabel, lat: destLat, lng: destLng },
      hazardsList
    );
    const routeHazards = findHazardsAlongRoute(hazardsList, routes[0].waypoints, 450);
    return res.json({
      ok: true,
      routes,
      routeHazards,
      hazards: hazardsList,
    });
  } catch (error) {
    console.error('GET /api/routes/safe failed:', error);
    return res.status(500).json({ ok: false, error: 'নিরাপদ রুট হিসাব করা যায়নি।' });
  }
});

app.get('/api/routes/saved', requireAuth, async (req: AuthRequest, res) => {
  if (!req.user?.uid) {
    return res.status(401).json({ ok: false, error: 'সাইন ইন প্রয়োজন।' });
  }
  try {
    const routes = await listSavedRoutesForUser(req.user.uid);
    return res.json({ ok: true, routes });
  } catch (error) {
    console.error('GET /api/routes/saved failed:', error);
    return res.status(500).json({ ok: false, error: 'সংরক্ষিত রুট লোড করা যায়নি।' });
  }
});

app.post('/api/routes/saved', requireAuth, async (req: AuthRequest, res) => {
  if (!req.user?.uid) {
    return res.status(401).json({ ok: false, error: 'সাইন ইন প্রয়োজন।' });
  }
  const {
    nameBn,
    originLabel,
    originLat,
    originLng,
    destLabel,
    destLat,
    destLng,
    travelMode = 'TRANSIT',
    waypoints = [],
  } = req.body || {};

  if (
    !originLabel ||
    !destLabel ||
    Number.isNaN(Number(originLat)) ||
    Number.isNaN(Number(originLng)) ||
    Number.isNaN(Number(destLat)) ||
    Number.isNaN(Number(destLng))
  ) {
    return res.status(400).json({ ok: false, error: 'সঠিক শুরু ও গন্তব্যের তথ্য দিন।' });
  }

  try {
    const saved = await createSavedRouteForUser({
      userUid: req.user.uid,
      nameBn: String(nameBn || `${originLabel} → ${destLabel}`),
      originLabel: String(originLabel),
      originLat: Number(originLat),
      originLng: Number(originLng),
      destLabel: String(destLabel),
      destLat: Number(destLat),
      destLng: Number(destLng),
      travelMode:
        travelMode === 'WALKING' || travelMode === 'BICYCLING' ? travelMode : 'TRANSIT',
      waypoints: Array.isArray(waypoints) && waypoints.length >= 2
        ? waypoints.map((w: { lat: number; lng: number }) => ({
            lat: Number(w.lat),
            lng: Number(w.lng),
          }))
        : [
            { lat: Number(originLat), lng: Number(originLng) },
            { lat: Number(destLat), lng: Number(destLng) },
          ],
    });
    return res.json({ ok: true, route: saved });
  } catch (error) {
    console.error('POST /api/routes/saved failed:', error);
    return res.status(500).json({ ok: false, error: 'রুট সংরক্ষণ করা যায়নি।' });
  }
});

app.delete('/api/routes/saved/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.user?.uid) {
    return res.status(401).json({ ok: false, error: 'সাইন ইন প্রয়োজন।' });
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ ok: false, error: 'সঠিক রুট আইডি নয়।' });
  }
  try {
    const ok = await deleteSavedRouteForUser(id, req.user.uid);
    return res.json({ ok });
  } catch (error) {
    console.error('DELETE /api/routes/saved/:id failed:', error);
    return res.status(500).json({ ok: false, error: 'রুট মুছে ফেলা যায়নি।' });
  }
});

// AppLink CaaS Pay-Per-Use (Protected)
app.post('/api/routes/caas-debit', requireAuth, async (req: AuthRequest, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || req.user?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';
  const result = await initiateAppLinkCaasDebit(targetPhone, '2.00');
  return res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/routes/caas-verify', requireAuth, async (req: AuthRequest, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || req.user?.phone || '01912345678'));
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
    await sendAppLinkSms(
      targetPhone,
      'PothSathi: BDT 2.00 charged via CaaS for Live Bus ETA (Mirpur-10 to Farmgate).',
      'CaaS রসিদ SMS পাঠানো হয়েছে।'
    );
  }

  return res.status(verifyResult.ok ? 200 : 400).json(verifyResult);
});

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

// 6. Report confirmation / reopen -> Persist in PostgreSQL + AppLink SMS Notification (Protected)
app.post('/api/reports/:id/confirm', requireAuth, async (req: AuthRequest, res) => {
  const reportId = decodeURIComponent(String(req.params.id || '')).trim();
  const action = req.body?.action === 'reopen' ? 'reopen' : 'fixed';
  const phone = normalizeBdPhone(String(req.body?.phone || req.user?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';

  try {
    await updateHazardReportStatus(reportId, action);
  } catch (error) {
    console.error('updateHazardReportStatus error:', error);
  }

  const dispatch = await sendAppLinkSms(
    targetPhone,
    action === 'fixed'
      ? `PothSathi: Report ${reportId} marked FIXED. Thank you for verifying.`
      : `PothSathi: Report ${reportId} REOPENED for DNCC crew review.`,
    action === 'fixed'
      ? `"Report ${reportId} fixed" SMS আপডেট ও নাগরিক নিশ্চিতকরণ সম্পন্ন হয়েছে।`
      : `রিপোর্ট ${reportId} পুনরায় খোলা হয়েছে এবং DNCC টিমকে জানানো হয়েছে।`
  );
  return res.json({ ok: true, dispatch });
});

// 7. AppLink Subscription API -> Persist status in PostgreSQL (Protected)
app.post('/api/subscription', requireAuth, async (req: AuthRequest, res) => {
  const action: 1 | 0 = Number(req.body?.action) === 0 ? 0 : 1;
  const phone = normalizeBdPhone(String(req.body?.phone || req.user?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';

  const subResult = await sendAppLinkSubscriptionAction(targetPhone, action);

  if (subResult.ok && req.user?.uid) {
    const nextStatus = (subResult.subscriptionStatus ||
      (subResult.subscribed ? 'REGISTERED' : 'UNREGISTERED')) as SubscriptionStatus;
    await updateUserSubscriptionByUid(req.user.uid, nextStatus).catch(() => undefined);

    await sendAppLinkSms(
      targetPhone,
      action === 1
        ? 'PothSathi Premium (My Commute 5 BDT/wk) activated! Free Live Bus ETA & Priority AQI/Hazard alerts unlocked.'
        : 'PothSathi My Commute Premium unsubscribed. You still receive free emergency ward alerts.',
      subResult.dispatch.messageBn
    );
  }

  return res.status(subResult.ok ? 200 : 400).json(subResult);
});

app.post('/api/subscription/status', requireAuth, async (req: AuthRequest, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || req.user?.phone || '01912345678'));
  const targetPhone = isValidBdPhone(phone) ? phone : '01912345678';
  const info = await queryAppLinkSubscriberInfo(targetPhone);
  return res.json(info);
});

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

// 8. Night-Walk Check-In SMS via AppLink SMS API (Protected)
app.post('/api/night-walk-sms', requireAuth, async (req: AuthRequest, res) => {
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

// 9. AppLink SMS MO Receive & Delivery Report Webhooks -> Persist SMS reports in PostgreSQL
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
    const template = buildHazardReportRecord({
      categoryKey: catKey,
      areaKey,
      channel: 'sms',
    });
    createdRecord = await insertHazardRecord({
      reportCode: template.report.id,
      userUid: null,
      category: template.hazard.category,
      layer: template.hazard.layer,
      titleBn: template.hazard.titleBn,
      shortLabelBn: template.hazard.shortLabelBn,
      locationBn: template.hazard.locationBn,
      lat: template.hazard.lat,
      lng: template.hazard.lng,
      severity: template.hazard.severity,
      severityLabelBn: template.hazard.severityLabelBn,
      descriptionBn: template.hazard.descriptionBn || '',
      agencyBn: template.report.agencyBn,
      slaBn: template.report.slaBn,
      channel: 'sms',
      timeline: template.report.timeline,
    }).catch(() => template);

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

  if (result.createdRecord) {
    const rec = result.createdRecord;
    await insertHazardRecord({
      reportCode: rec.report.id,
      userUid: null,
      category: rec.hazard.category,
      layer: rec.hazard.layer,
      titleBn: rec.hazard.titleBn,
      shortLabelBn: rec.hazard.shortLabelBn,
      locationBn: rec.hazard.locationBn,
      lat: rec.hazard.lat,
      lng: rec.hazard.lng,
      severity: rec.hazard.severity,
      severityLabelBn: rec.hazard.severityLabelBn,
      descriptionBn: rec.hazard.descriptionBn || '',
      agencyBn: rec.report.agencyBn,
      slaBn: rec.report.slaBn,
      channel: 'ussd',
      timeline: rec.report.timeline,
    }).catch(() => undefined);
  }

  return res.json({
    statusCode: 'S1000',
    statusDetail: 'Success.',
    ...result,
  });
});

app.post('/api/ussd/simulate', requireAuth, async (req: AuthRequest, res) => {
  const phone = normalizeBdPhone(String(req.body?.phone || req.user?.phone || '01912345678'));
  const sessionId = String(req.body?.sessionId || `ussd-ui-${Date.now()}`);
  const message = String(req.body?.message || '*770#');
  const ussdOperation = String(req.body?.ussdOperation || 'mo-init');

  const result = await processUssdInteraction({
    sessionId,
    sourceAddress: isValidBdPhone(phone) ? phone : '01912345678',
    message,
    ussdOperation,
  });

  if (result.createdRecord) {
    const rec = result.createdRecord;
    const saved = await insertHazardRecord({
      reportCode: rec.report.id,
      userUid: req.user?.uid ?? null,
      category: rec.hazard.category,
      layer: rec.hazard.layer,
      titleBn: rec.hazard.titleBn,
      shortLabelBn: rec.hazard.shortLabelBn,
      locationBn: rec.hazard.locationBn,
      lat: rec.hazard.lat,
      lng: rec.hazard.lng,
      severity: rec.hazard.severity,
      severityLabelBn: rec.hazard.severityLabelBn,
      descriptionBn: rec.hazard.descriptionBn || '',
      agencyBn: rec.report.agencyBn,
      slaBn: rec.report.slaBn,
      channel: 'ussd',
      timeline: rec.report.timeline,
    }).catch(() => undefined);

    if (saved) {
      result.createdRecord = saved;
    }
  }

  return res.json({
    ok: true,
    sessionId,
    ...result,
  });
});

// 11. Firebase Google Sign-In profile sync -> Persist in Cloud SQL users table (Protected)
app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res) => {
  if (!req.user) {
    return res.status(401).json({ ok: false, error: 'অ্যাকাউন্ট যাচাই হয়নি।' });
  }

  const inputName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const inputHomeArea =
    typeof req.body?.homeArea === 'string' ? req.body.homeArea.trim() : '';
  const inputPhone =
    typeof req.body?.phone === 'string' ? normalizeBdPhone(req.body.phone) : '';
  const wardSmsConsent =
    typeof req.body?.wardSmsConsent === 'boolean'
      ? req.body.wardSmsConsent
      : req.user.wardSmsConsent;

  try {
    const updated = await upsertUserProfile({
      uid: req.user.uid,
      email: req.user.email,
      name: inputName || req.user.name,
      homeArea: inputHomeArea || req.user.homeArea || 'মিরপুর-১০',
      phone: isValidBdPhone(inputPhone) ? inputPhone : req.user.phone || undefined,
      wardSmsConsent,
      authProvider: req.user.authProvider,
    });

    return res.json({
      ok: true,
      user: {
        uid: updated.uid,
        email: updated.email ?? undefined,
        phone: updated.phone || '',
        name: updated.name,
        homeArea: updated.homeArea,
        wardSmsConsent: updated.wardSmsConsent,
        subscriptionStatus: updated.subscriptionStatus as SubscriptionStatus,
        authProvider: updated.authProvider as 'google' | 'otp',
      },
    });
  } catch (error) {
    console.error('POST /api/auth/firebase-sync failed:', error);
    return res.status(500).json({ ok: false, error: 'প্রোফাইল সংরক্ষণ করা যায়নি।' });
  }
});

// 12. Auth OTP Request via AppLink OTP API (/otp/request)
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
    `টেস্ট OTP: ${otpCode} (AppLink OTP যুক্ত হলে সরাসরি +88 ${normalizedPhone} নম্বরে SMS যাবে)`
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

// 13. Auth OTP Verify & Sign In / Account Creation -> Persist in PostgreSQL users table
app.post('/api/auth/otp/verify', async (req, res) => {
  const normalizedPhone = normalizeBdPhone(String(req.body?.phone || ''));
  const otp = String(req.body?.otp || '').trim();
  const referenceNo = String(req.body?.referenceNo || '').trim();
  const challengeToken = String(req.body?.challengeToken || '');
  const mode = req.body?.mode === 'signin' ? 'signin' : 'signup';
  const inputName = String(req.body?.name || '').trim().slice(0, 60);
  const inputHomeArea = String(req.body?.homeArea || 'মিরপুর-১০').trim().slice(0, 40);
  const inputWardSmsConsent = Boolean(req.body?.wardSmsConsent);

  if (!isValidBdPhone(normalizedPhone) || !/^\d{4,8}$/.test(otp)) {
    return res.status(400).json({
      ok: false,
      error: 'সঠিক নম্বর ও ৪-৬ ডিজিটের OTP কোড লিখুন।',
    });
  }

  let subscriptionStatus = 'UNREGISTERED';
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

  const subInfo = await queryAppLinkSubscriberInfo(normalizedPhone);
  if (subInfo.mode === 'live-gateway') {
    subscriptionStatus = subInfo.subscriptionStatus;
  }

  const uid = `phone:${normalizedPhone}`;
  try {
    let savedUser = await getUserByUid(uid);
    if (mode === 'signup' || !savedUser) {
      savedUser = await upsertUserProfile({
        uid,
        phone: normalizedPhone,
        name: inputName || savedUser?.name || 'পথসাথী নাগরিক',
        homeArea: inputHomeArea || savedUser?.homeArea || 'মিরপুর-১০',
        wardSmsConsent: inputWardSmsConsent,
        subscriptionStatus,
        authProvider: 'otp',
      });
    } else if (subInfo.mode === 'live-gateway') {
      await updateUserSubscriptionByUid(uid, subscriptionStatus as SubscriptionStatus);
    }

    const token = issueOtpSessionToken(uid, normalizedPhone);

    return res.json({
      ok: true,
      user: {
        uid: savedUser.uid,
        phone: savedUser.phone || normalizedPhone,
        name: savedUser.name,
        homeArea: savedUser.homeArea,
        wardSmsConsent: savedUser.wardSmsConsent,
        subscriptionStatus: savedUser.subscriptionStatus,
        authProvider: 'otp',
        token,
      },
      dispatch: {
        mode: dispatchMode,
        service: 'otp',
        messageBn:
          mode === 'signup'
            ? `${savedUser.name} — আপনার নতুন পথসাথী অ্যাকাউন্ট তৈরি ও ডেটাবেসে সংরক্ষিত হয়েছে।`
            : `${savedUser.name} — সফলভাবে সাইন ইন সম্পন্ন হয়েছে।`,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('POST /api/auth/otp/verify failed:', error);
    return res.status(500).json({
      ok: false,
      error: 'অ্যাকাউন্ট ডেটাবেসে সংরক্ষণ করা যায়নি।',
    });
  }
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
