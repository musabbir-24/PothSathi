import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getUserByUid, upsertUserProfile } from '../db/repository.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export const AUTH_SECRET =
  process.env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface AuthenticatedUser {
  uid: string;
  email?: string | null;
  phone: string;
  name: string;
  homeArea: string;
  wardSmsConsent: boolean;
  subscriptionStatus: string;
  authProvider: 'google' | 'otp';
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export function issueOtpSessionToken(uid: string, phone: string): string {
  const sessionPayload = Buffer.from(
    JSON.stringify({ uid, phone, iat: Date.now(), exp: Date.now() + SESSION_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const sessionSig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(sessionPayload)
    .digest('base64url');
  return `${sessionPayload}.${sessionSig}`;
}

export function verifyOtpSessionToken(
  token: string
): { uid: string; phone: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  try {
    const expectedSig = crypto
      .createHmac('sha256', AUTH_SECRET)
      .update(parts[0])
      .digest('base64url');
    const actualBuf = Buffer.from(parts[1]);
    const expectedBuf = Buffer.from(expectedSig);
    if (
      actualBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(actualBuf, expectedBuf)
    ) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      uid?: string;
      phone?: string;
      exp?: number;
    };
    if (!parsed.phone || (parsed.exp && Date.now() > parsed.exp)) return null;
    return {
      uid: parsed.uid || `phone:${parsed.phone}`,
      phone: parsed.phone,
    };
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      ok: false,
      error: 'অনুগ্রহ করে প্রথমে আপনার অ্যাকাউন্টে সাইন ইন করুন।',
    });
  }

  const token = authHeader.slice(7).trim();

  // 1. Check HMAC Phone-OTP session token first (fast, deterministic)
  const otpSession = verifyOtpSessionToken(token);
  if (otpSession) {
    try {
      let dbUser = await getUserByUid(otpSession.uid);
      if (!dbUser) {
        dbUser = await upsertUserProfile({
          uid: otpSession.uid,
          phone: otpSession.phone,
          name: 'পথসাথী সদস্য',
          authProvider: 'otp',
        });
      }
      req.user = {
        uid: dbUser.uid,
        email: dbUser.email,
        phone: dbUser.phone || otpSession.phone,
        name: dbUser.name,
        homeArea: dbUser.homeArea,
        wardSmsConsent: dbUser.wardSmsConsent,
        subscriptionStatus: dbUser.subscriptionStatus,
        authProvider: 'otp',
      };
      return next();
    } catch (error) {
      console.error('Auth user lookup error:', error);
      return res.status(500).json({ ok: false, error: 'সার্ভার ডেটাবেস ত্রুটি।' });
    }
  }

  // 2. Verify Firebase ID Token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await upsertUserProfile({
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: decoded.name || decoded.email?.split('@')[0] || 'পথসাথী ব্যবহারকারী',
      authProvider: 'google',
    });
    req.user = {
      uid: dbUser.uid,
      email: dbUser.email,
      phone: dbUser.phone || '',
      name: dbUser.name,
      homeArea: dbUser.homeArea,
      wardSmsConsent: dbUser.wardSmsConsent,
      subscriptionStatus: dbUser.subscriptionStatus,
      authProvider: 'google',
    };
    return next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({
      ok: false,
      error: 'অননুমোদিত বা মেয়াদোত্তীর্ণ সেশন। অনুগ্রহ করে আবার সাইন ইন করুন।',
    });
  }
};
