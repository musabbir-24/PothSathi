import crypto from 'crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  INITIAL_HAZARDS,
  INITIAL_REPORTS,
  getHazardCategoryMeta,
} from '../data/initialData.ts';
import type {
  HazardCategory,
  HazardPin,
  MapLayerKey,
  SavedCustomRoute,
  SeverityLevel,
  SubscriptionStatus,
  TimelineStep,
  TrackedReport,
} from '../types/pothsathi.ts';
import { db } from './index.ts';
import { hazards, mediaAssets, savedRoutes, users } from './schema.ts';

const MEDIA_SIGN_SECRET =
  process.env.AUTH_SESSION_SECRET ||
  process.env.SQL_PASSWORD ||
  crypto.randomBytes(32).toString('hex');

export function signMediaId(mediaId: string): string {
  return crypto
    .createHmac('sha256', MEDIA_SIGN_SECRET)
    .update(`media:${mediaId}`)
    .digest('base64url');
}

export function verifyMediaSignature(mediaId: string, sig: string | undefined): boolean {
  if (!sig) return false;
  try {
    const expected = signMediaId(mediaId);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function buildMediaUrl(mediaId: string | null | undefined): string | undefined {
  if (!mediaId) return undefined;
  return `/api/media/${encodeURIComponent(mediaId)}?s=${encodeURIComponent(signMediaId(mediaId))}`;
}

function formatRelativeTimeBn(date: Date): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  const toBn = (n: number) =>
    String(n).replace(/\d/g, (d) => ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'][Number(d)] ?? d);
  if (diffSec < 60) return 'এইমাত্র';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${toBn(mins)} মিনিট আগে`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${toBn(hrs)} ঘণ্টা আগে`;
  const days = Math.floor(hrs / 24);
  return `${toBn(days)} দিন আগে`;
}

export interface UpsertUserInput {
  uid: string;
  email?: string | null;
  phone?: string | null;
  name: string;
  homeArea?: string;
  wardSmsConsent?: boolean;
  subscriptionStatus?: string;
  authProvider: 'google' | 'otp';
}

export async function upsertUserProfile(input: UpsertUserInput) {
  try {
    const cleanName = input.name.trim().slice(0, 80) || 'পথসাথী নাগরিক';
    const cleanArea = (input.homeArea || 'মিরপুর-১০').trim().slice(0, 40);
    const updateSet: Partial<typeof users.$inferInsert> = {
      name: cleanName,
      updatedAt: new Date(),
    };
    if (input.email !== undefined) updateSet.email = input.email;
    if (input.phone !== undefined && input.phone) updateSet.phone = input.phone;
    if (input.homeArea) updateSet.homeArea = cleanArea;
    if (input.wardSmsConsent !== undefined) updateSet.wardSmsConsent = input.wardSmsConsent;
    if (input.subscriptionStatus) updateSet.subscriptionStatus = input.subscriptionStatus;

    const rows = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: input.email ?? null,
        phone: input.phone ?? null,
        name: cleanName,
        homeArea: cleanArea,
        wardSmsConsent: input.wardSmsConsent ?? true,
        subscriptionStatus: input.subscriptionStatus || 'UNREGISTERED',
        authProvider: input.authProvider,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: updateSet,
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Database upsertUserProfile failed:', error);
    throw new Error('অ্যাকাউন্ট তথ্য সংরক্ষণ করা যায়নি।', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database getUserByUid failed:', error);
    throw new Error('অ্যাকাউন্ট লোড করা যায়নি।', { cause: error });
  }
}

export async function updateUserSubscriptionByUid(
  uid: string,
  subscriptionStatus: SubscriptionStatus
) {
  try {
    const rows = await db
      .update(users)
      .set({ subscriptionStatus, updatedAt: new Date() })
      .where(eq(users.uid, uid))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database updateUserSubscriptionByUid failed:', error);
    throw new Error('সাবস্ক্রিপশন আপডেট করা যায়নি।', { cause: error });
  }
}

export async function ensureStarterHazardsSeeded(): Promise<void> {
  try {
    const existing = await db.select({ id: hazards.id }).from(hazards).limit(1);
    if (existing.length > 0) return;

    for (const haz of INITIAL_HAZARDS) {
      const meta = getHazardCategoryMeta(haz.category);
      const matchingReport = INITIAL_REPORTS[haz.reportId];
      const defaultTimeline: TimelineStep[] = matchingReport?.timeline ?? [
        {
          stepNumber: 1,
          titleBn: '১. রিপোর্ট গৃহীত (Reported)',
          subtitleBn: `${haz.timeAgoBn} · অটো-জিপিএস যাচাইকৃত`,
          status: 'completed',
        },
        {
          stepNumber: 2,
          titleBn: '২. তথ্য ও সেন্সর যাচাই',
          subtitleBn: 'কমিউনিটি ও সেন্সর দ্বারা নিশ্চিতকৃত',
          status: 'completed',
        },
        {
          stepNumber: 3,
          titleBn: '৩. ক্রু নিযুক্ত (Crew Assigned)',
          subtitleBn: `${meta.agencyBn} · ${meta.slaBn}`,
          status: 'active',
        },
        {
          stepNumber: 4,
          titleBn: '৪. সমাধান নিশ্চিতকরণ (Fix Confirm)',
          subtitleBn: 'কাজ শেষে নাগরিক নিশ্চিতকরণ',
          status: 'pending',
        },
      ];

      await db
        .insert(hazards)
        .values({
          reportCode: haz.reportId,
          userUid: null,
          category: haz.category,
          layer: haz.layer,
          titleBn: haz.titleBn,
          shortLabelBn: haz.shortLabelBn,
          locationBn: haz.locationBn,
          lat: haz.lat,
          lng: haz.lng,
          severity: haz.severity,
          severityLabelBn: haz.severityLabelBn,
          confirmations: haz.confirmations,
          descriptionBn: haz.descriptionBn ?? null,
          statusLabelBn: matchingReport?.statusLabelBn ?? 'কাজ চলছে',
          statusTone: matchingReport?.statusTone ?? 'in_progress',
          agencyBn: matchingReport?.agencyBn ?? `দায়িত্বপ্রাপ্ত সংস্থা: ${meta.agencyBn}`,
          slaBn: matchingReport?.slaBn ?? meta.slaBn,
          channel: 'web',
          photoMediaId: null,
          voiceMediaId: null,
          timelineJson: defaultTimeline,
        })
        .onConflictDoNothing({ target: hazards.reportCode });
    }
  } catch (error) {
    console.error('Database ensureStarterHazardsSeeded failed:', error);
    throw new Error('প্রাথমিক বিপদ ডেটা লোড করা যায়নি।', { cause: error });
  }
}

export async function listAllHazardsAndReports(categoryFilter?: string): Promise<{
  hazardsList: HazardPin[];
  reportsMap: Record<string, TrackedReport>;
}> {
  try {
    await ensureStarterHazardsSeeded();
    const rows =
      categoryFilter && categoryFilter !== 'all'
        ? await db
            .select()
            .from(hazards)
            .where(eq(hazards.category, categoryFilter))
            .orderBy(desc(hazards.createdAt), desc(hazards.id))
        : await db
            .select()
            .from(hazards)
            .orderBy(desc(hazards.createdAt), desc(hazards.id));

    const hazardsList: HazardPin[] = [];
    const reportsMap: Record<string, TrackedReport> = {};

    for (const row of rows) {
      const starterMatch = INITIAL_HAZARDS.find((h) => h.reportId === row.reportCode);
      const photoUrl = buildMediaUrl(row.photoMediaId) ?? starterMatch?.photoUrl;
      const voiceNoteUrl = buildMediaUrl(row.voiceMediaId);

      const pin: HazardPin = {
        id: `haz-db-${row.id}`,
        reportId: row.reportCode,
        category: row.category as HazardCategory,
        layer: row.layer as MapLayerKey,
        titleBn: row.titleBn,
        shortLabelBn: row.shortLabelBn,
        locationBn: row.locationBn,
        lat: row.lat,
        lng: row.lng,
        severity: row.severity as SeverityLevel,
        severityLabelBn: row.severityLabelBn,
        timeAgoBn: formatRelativeTimeBn(row.createdAt),
        confirmations: row.confirmations,
        descriptionBn: row.descriptionBn ?? undefined,
        photoUrl,
        photoMediaId: row.photoMediaId ?? undefined,
        voiceNoteAttached: Boolean(row.voiceMediaId),
        voiceNoteUrl,
        voiceMediaId: row.voiceMediaId ?? undefined,
        channel: (row.channel as 'web' | 'ussd' | 'sms') || 'web',
      };
      hazardsList.push(pin);

      reportsMap[row.reportCode] = {
        id: row.reportCode,
        category: row.category as HazardCategory,
        titleBn: `${row.reportCode} · ${row.shortLabelBn} (${row.locationBn})`,
        locationBn: row.locationBn,
        statusLabelBn: row.statusLabelBn,
        statusTone: row.statusTone as 'in_progress' | 'resolved' | 'reopened',
        agencyBn: row.agencyBn,
        slaBn: row.slaBn,
        lat: row.lat,
        lng: row.lng,
        photoUrl,
        voiceNoteUrl,
        timeline: row.timelineJson,
      };
    }

    return { hazardsList, reportsMap };
  } catch (error) {
    console.error('Database listAllHazardsAndReports failed:', error);
    throw new Error('বিপদের তালিকা লোড করা যায়নি।', { cause: error });
  }
}

export async function insertHazardRecord(params: {
  reportCode: string;
  userUid: string | null;
  category: HazardCategory;
  layer: MapLayerKey;
  titleBn: string;
  shortLabelBn: string;
  locationBn: string;
  lat: number;
  lng: number;
  severity: SeverityLevel;
  severityLabelBn: string;
  descriptionBn: string;
  agencyBn: string;
  slaBn: string;
  channel: 'web' | 'ussd' | 'sms';
  photoMediaId?: string | null;
  voiceMediaId?: string | null;
  timeline: TimelineStep[];
}): Promise<{ hazard: HazardPin; report: TrackedReport }> {
  try {
    const inserted = await db
      .insert(hazards)
      .values({
        reportCode: params.reportCode,
        userUid: params.userUid,
        category: params.category,
        layer: params.layer,
        titleBn: params.titleBn,
        shortLabelBn: params.shortLabelBn,
        locationBn: params.locationBn,
        lat: params.lat,
        lng: params.lng,
        severity: params.severity,
        severityLabelBn: params.severityLabelBn,
        confirmations: 1,
        descriptionBn: params.descriptionBn,
        statusLabelBn: 'কাজ চলছে',
        statusTone: 'in_progress',
        agencyBn: params.agencyBn,
        slaBn: params.slaBn,
        channel: params.channel,
        photoMediaId: params.photoMediaId ?? null,
        voiceMediaId: params.voiceMediaId ?? null,
        timelineJson: params.timeline,
      })
      .returning();

    const row = inserted[0];
    const photoUrl = buildMediaUrl(row.photoMediaId);
    const voiceNoteUrl = buildMediaUrl(row.voiceMediaId);

    const hazard: HazardPin = {
      id: `haz-db-${row.id}`,
      reportId: row.reportCode,
      category: row.category as HazardCategory,
      layer: row.layer as MapLayerKey,
      titleBn: row.titleBn,
      shortLabelBn: row.shortLabelBn,
      locationBn: row.locationBn,
      lat: row.lat,
      lng: row.lng,
      severity: row.severity as SeverityLevel,
      severityLabelBn: row.severityLabelBn,
      timeAgoBn: 'এইমাত্র',
      confirmations: row.confirmations,
      descriptionBn: row.descriptionBn ?? undefined,
      photoUrl,
      photoMediaId: row.photoMediaId ?? undefined,
      voiceNoteAttached: Boolean(row.voiceMediaId),
      voiceNoteUrl,
      voiceMediaId: row.voiceMediaId ?? undefined,
      channel: params.channel,
    };

    const report: TrackedReport = {
      id: row.reportCode,
      category: row.category as HazardCategory,
      titleBn: `${row.reportCode} · ${row.shortLabelBn} (${row.locationBn})`,
      locationBn: row.locationBn,
      statusLabelBn: row.statusLabelBn,
      statusTone: row.statusTone as 'in_progress' | 'resolved' | 'reopened',
      agencyBn: row.agencyBn,
      slaBn: row.slaBn,
      lat: row.lat,
      lng: row.lng,
      photoUrl,
      voiceNoteUrl,
      timeline: row.timelineJson,
    };

    return { hazard, report };
  } catch (error) {
    console.error('Database insertHazardRecord failed:', error);
    throw new Error('রিপোর্ট ডেটাবেসে সংরক্ষণ করা যায়নি।', { cause: error });
  }
}

export async function incrementHazardConfirmations(reportCode: string) {
  try {
    const rows = await db
      .update(hazards)
      .set({ confirmations: sql`${hazards.confirmations} + 1` })
      .where(eq(hazards.reportCode, reportCode))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database incrementHazardConfirmations failed:', error);
    throw new Error('নিশ্চিতকরণ আপডেট করা যায়নি।', { cause: error });
  }
}

export async function updateHazardReportStatus(
  reportCode: string,
  action: 'fixed' | 'reopen'
) {
  try {
    const existingRows = await db
      .select()
      .from(hazards)
      .where(eq(hazards.reportCode, reportCode))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return null;

    const updatedTimeline: TimelineStep[] = existing.timelineJson.map((step) => {
      if (action === 'fixed') {
        return {
          ...step,
          status: 'completed' as const,
          subtitleBn:
            step.stepNumber === 4
              ? 'নাগরিক নিশ্চিতকৃত ও SMS আপডেট পাঠানো হয়েছে'
              : step.subtitleBn,
        };
      }
      return {
        ...step,
        status:
          step.stepNumber <= 2
            ? ('completed' as const)
            : step.stepNumber === 3
              ? ('active' as const)
              : ('pending' as const),
      };
    });

    const updated = await db
      .update(hazards)
      .set({
        statusLabelBn: action === 'fixed' ? 'সমাধান হয়েছে' : 'পুনরায় খোলা',
        statusTone: action === 'fixed' ? 'resolved' : 'reopened',
        timelineJson: updatedTimeline,
      })
      .where(eq(hazards.reportCode, reportCode))
      .returning();

    return updated[0] ?? null;
  } catch (error) {
    console.error('Database updateHazardReportStatus failed:', error);
    throw new Error('রিপোর্টের অবস্থান আপডেট করা যায়নি।', { cause: error });
  }
}

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIME = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
]);

export async function saveMediaAsset(params: {
  userUid: string;
  mediaType: 'image' | 'audio';
  mimeType: string;
  dataBase64: string;
  durationSec?: number;
}): Promise<{ mediaId: string; url: string; sizeBytes: number }> {
  const cleanMime = params.mimeType.split(';')[0].trim().toLowerCase();
  if (params.mediaType === 'image' && !ALLOWED_IMAGE_MIME.has(cleanMime)) {
    throw new Error('অসমর্থিত ছবির ফরম্যাট। অনুগ্রহ করে JPG, PNG বা WebP দিন।');
  }
  if (params.mediaType === 'audio' && !ALLOWED_AUDIO_MIME.has(cleanMime)) {
    throw new Error('অসমর্থিত অডিও ফরম্যাট।');
  }

  const cleanB64 = params.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  const byteLength = Buffer.byteLength(cleanB64, 'base64');
  if (byteLength === 0 || byteLength > 6 * 1024 * 1024) {
    throw new Error('ফাইলের আকার ৬ মেগাবাইটের বেশি হতে পারবে না।');
  }

  const mediaId = crypto.randomUUID();
  try {
    await db.insert(mediaAssets).values({
      id: mediaId,
      userUid: params.userUid,
      mediaType: params.mediaType,
      mimeType: cleanMime,
      dataBase64: cleanB64,
      sizeBytes: byteLength,
      durationSec: Math.max(0, Math.min(120, Number(params.durationSec || 0))),
    });
    return {
      mediaId,
      url: buildMediaUrl(mediaId)!,
      sizeBytes: byteLength,
    };
  } catch (error) {
    console.error('Database saveMediaAsset failed:', error);
    throw new Error('ছবি বা ভয়েস নোট ডেটাবেসে সংরক্ষণ করা যায়নি।', { cause: error });
  }
}

export async function getMediaAssetById(mediaId: string) {
  try {
    const rows = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.id, mediaId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database getMediaAssetById failed:', error);
    throw new Error('মিডিয়া লোড করা যায়নি।', { cause: error });
  }
}

export async function listSavedRoutesForUser(userUid: string): Promise<SavedCustomRoute[]> {
  try {
    const rows = await db
      .select()
      .from(savedRoutes)
      .where(eq(savedRoutes.userUid, userUid))
      .orderBy(desc(savedRoutes.createdAt));

    return rows.map((r) => ({
      id: r.id,
      nameBn: r.nameBn,
      originLabel: r.originLabel,
      originLat: r.originLat,
      originLng: r.originLng,
      destLabel: r.destLabel,
      destLat: r.destLat,
      destLng: r.destLng,
      travelMode: r.travelMode as 'TRANSIT' | 'BICYCLING' | 'WALKING',
      waypoints: r.waypointsJson,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database listSavedRoutesForUser failed:', error);
    throw new Error('সংরক্ষিত রুট লোড করা যায়নি।', { cause: error });
  }
}

export async function createSavedRouteForUser(params: {
  userUid: string;
  nameBn: string;
  originLabel: string;
  originLat: number;
  originLng: number;
  destLabel: string;
  destLat: number;
  destLng: number;
  travelMode: 'TRANSIT' | 'BICYCLING' | 'WALKING';
  waypoints: Array<{ lat: number; lng: number }>;
}): Promise<SavedCustomRoute> {
  try {
    const rows = await db
      .insert(savedRoutes)
      .values({
        userUid: params.userUid,
        nameBn: params.nameBn.slice(0, 80),
        originLabel: params.originLabel.slice(0, 80),
        originLat: params.originLat,
        originLng: params.originLng,
        destLabel: params.destLabel.slice(0, 80),
        destLat: params.destLat,
        destLng: params.destLng,
        travelMode: params.travelMode,
        waypointsJson: params.waypoints,
      })
      .returning();

    const r = rows[0];
    return {
      id: r.id,
      nameBn: r.nameBn,
      originLabel: r.originLabel,
      originLat: r.originLat,
      originLng: r.originLng,
      destLabel: r.destLabel,
      destLat: r.destLat,
      destLng: r.destLng,
      travelMode: r.travelMode as 'TRANSIT' | 'BICYCLING' | 'WALKING',
      waypoints: r.waypointsJson,
      createdAt: r.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Database createSavedRouteForUser failed:', error);
    throw new Error('কাস্টম রুট সংরক্ষণ করা যায়নি।', { cause: error });
  }
}

export async function deleteSavedRouteForUser(id: number, userUid: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(savedRoutes)
      .where(and(eq(savedRoutes.id, id), eq(savedRoutes.userUid, userUid)))
      .returning({ id: savedRoutes.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteSavedRouteForUser failed:', error);
    throw new Error('রুট মুছে ফেলা যায়নি।', { cause: error });
  }
}
