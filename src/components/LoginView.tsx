import { useEffect, useRef, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Check, CheckCircle2, LogIn, LogOut, Mail, PhoneCall, ShieldCheck, UserPlus } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  requestAuthOtp,
  setApiAuthToken,
  syncFirebaseProfile,
  verifyAuthOtp,
} from '../services/pothsathiApi';
import type { UserSession } from '../types/pothsathi';

export type AuthMode = 'signin' | 'signup';

interface LoginViewProps {
  step: 1 | 2;
  onChangeStep: (step: 1 | 2) => void;
  authMode: AuthMode;
  onChangeAuthMode: (mode: AuthMode) => void;
  currentUser: UserSession | null;
  onLoginSuccess: (user: UserSession) => void;
  onLogout: () => void;
  onReturnToMap: () => void;
  a11yLarge: boolean;
  onToggleA11yLarge: () => void;
  onAnnounce: (msg: string) => void;
}

const HOME_WARDS = ['মিরপুর-১০', 'ফার্মগেট', 'উত্তরা', 'ধানমন্ডি'] as const;

function toBanglaDigits(numStr: string): string {
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return numStr.replace(/\d/g, (d) => bn[Number(d)] ?? d);
}

function formatSecondsBn(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const padded = `${mins}:${String(rem).padStart(2, '0')}`;
  return `${toBanglaDigits(padded)} সে. বাকি`;
}

function formatDisplayPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return raw;
}

export function LoginView({
  step,
  onChangeStep,
  authMode,
  onChangeAuthMode,
  currentUser,
  onLoginSuccess,
  onLogout,
  onReturnToMap,
  a11yLarge,
  onToggleA11yLarge,
  onAnnounce,
}: LoginViewProps) {
  const [phoneInput, setPhoneInput] = useState(
    currentUser?.phone ? formatDisplayPhone(currentUser.phone) : '01912-345678'
  );
  const [termsConsent, setTermsConsent] = useState(true);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorBn, setErrorBn] = useState<string | null>(null);

  // Step 2 state
  const [normalizedPhone, setNormalizedPhone] = useState('01912345678');
  const [referenceNo, setReferenceNo] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [otpLength, setOtpLength] = useState<number>(4);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '']);
  const [otpHintBn, setOtpHintBn] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState(42);
  const [fullName, setFullName] = useState(currentUser?.name || '');
  const [homeWard, setHomeWard] = useState<string>(currentUser?.homeArea || 'মিরপুর-১০');
  const [wardAlertConsent, setWardAlertConsent] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (step !== 2 || countdownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, countdownSec]);

  const handleSwitchMode = (mode: AuthMode) => {
    setErrorBn(null);
    onChangeAuthMode(mode);
    onAnnounce(
      mode === 'signin'
        ? 'সাইন ইন মোড নির্বাচিত হয়েছে'
        : 'নতুন অ্যাকাউন্ট তৈরি মোড নির্বাচিত হয়েছে'
    );
  };

  const handleGoogleSignIn = async () => {
    setErrorBn(null);
    setGoogleLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      setApiAuthToken(idToken);
      const syncRes = await syncFirebaseProfile({
        name: cred.user.displayName || undefined,
        homeArea: homeWard,
        wardSmsConsent: wardAlertConsent,
      });

      const sessionUser: UserSession = syncRes.ok && syncRes.user
        ? { ...syncRes.user, token: idToken }
        : {
            uid: cred.user.uid,
            email: cred.user.email || undefined,
            phone: '',
            name: cred.user.displayName || 'পথসাথী ব্যবহারকারী',
            homeArea: homeWard,
            wardSmsConsent: wardAlertConsent,
            subscriptionStatus: 'UNREGISTERED',
            authProvider: 'google',
            token: idToken,
          };

      setSwitchingAccount(false);
      onLoginSuccess(sessionUser);
      onAnnounce(`${sessionUser.name} — Google অ্যাকাউন্টে লগইন সম্পন্ন হয়েছে`);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorBn('Google সাইন ইন পপআপ বন্ধ করা হয়েছে।');
      } else {
        setErrorBn('Google সাইন ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন বা OTP ব্যবহার করুন।');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorBn(null);

    if (authMode === 'signup' && !termsConsent) {
      setErrorBn('অনুগ্রহ করে শর্তাবলী ও গোপনীয়তা নীতিতে সম্মতি দিন।');
      return;
    }

    const digits = phoneInput.replace(/[^\d]/g, '');
    if (!/^01[3-9]\d{8}$/.test(digits)) {
      setErrorBn('সঠিক ১১-ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 01912-345678)।');
      return;
    }

    setRequestingOtp(true);
    const res = await requestAuthOtp(digits);
    setRequestingOtp(false);

    if (!res.ok) {
      setErrorBn(res.error || 'OTP পাঠানো যায়নি। আবার চেষ্টা করুন।');
      return;
    }

    const nextLen = res.otpLength && res.otpLength >= 4 && res.otpLength <= 8 ? res.otpLength : 4;
    setNormalizedPhone(res.normalizedPhone);
    setReferenceNo(res.referenceNo || '');
    setChallengeToken(res.challengeToken);
    setOtpLength(nextLen);
    setOtpHintBn(
      res.previewOtpHint
        ? `টেস্ট OTP কোড: ${res.previewOtpHint} (AppLink OTP যুক্ত হলে সরাসরি SMS যাবে)`
        : res.dispatch.messageBn
    );
    setOtpDigits(Array.from({ length: nextLen }, () => ''));
    setCountdownSec(42);
    onChangeStep(2);
    onAnnounce(
      `+88 ${formatDisplayPhone(res.normalizedPhone)} নম্বরে ${toBanglaDigits(String(nextLen))}-ডিজিটের OTP পাঠানো হয়েছে`
    );
    window.setTimeout(() => {
      otpInputRefs.current[0]?.focus();
    }, 50);
  };

  const handleOtpDigitChange = (idx: number, rawVal: string) => {
    const clean = rawVal.replace(/[^\d]/g, '');
    if (clean.length > 1) {
      const chars = clean.slice(0, otpLength).split('');
      const next = Array.from({ length: otpLength }, (_, i) => chars[i] || '');
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, otpLength - 1);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < otpLength - 1) {
      otpInputRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpInputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      otpInputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < otpLength - 1) {
      otpInputRefs.current[idx + 1]?.focus();
    }
  };

  const handleVerifyAndCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBn(null);
    const otp = otpDigits.join('');
    if (!new RegExp(`^\\d{4,${otpLength}}$`).test(otp)) {
      setErrorBn(`অনুগ্রহ করে ${toBanglaDigits(String(otpLength))}-ডিজিটের সম্পূর্ণ OTP কোড লিখুন।`);
      return;
    }

    if (authMode === 'signup' && fullName.trim().length < 2) {
      setErrorBn('নতুন অ্যাকাউন্ট তৈরি করতে অনুগ্রহ করে আপনার নাম লিখুন।');
      return;
    }

    setVerifying(true);
    const res = await verifyAuthOtp({
      phone: normalizedPhone,
      otp,
      mode: authMode,
      referenceNo,
      challengeToken,
      name: fullName.trim(),
      homeArea: homeWard,
      wardSmsConsent: wardAlertConsent,
    });
    setVerifying(false);

    if (!res.ok || !res.user) {
      setErrorBn(res.error || 'OTP যাচাই ব্যর্থ হয়েছে।');
      return;
    }

    setSwitchingAccount(false);
    onLoginSuccess(res.user);
    onAnnounce(`${res.user.name} — লগইন সফল হয়েছে`);
  };

  const isPremiumUser =
    currentUser?.subscriptionStatus === 'REGISTERED' ||
    currentUser?.subscriptionStatus === 'TRIAL';

  if (currentUser && !switchingAccount) {
    return (
      <div className="mx-auto max-w-xl">
        <section
          aria-labelledby="account-profile-heading"
          className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E] text-xl font-bold text-white shadow-xs"
                aria-hidden="true"
              >
                প
              </div>
              <div>
                <h2 id="account-profile-heading" className="text-lg font-bold text-slate-900">
                  {currentUser.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {currentUser.authProvider === 'google' ? 'Google অ্যাকাউন্ট' : 'OTP যাচাইকৃত অ্যাকাউন্ট'}
                  {isPremiumUser ? ' · প্রিমিয়াম সদস্য' : ''}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#15803D]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>যাচাইকৃত</span>
            </span>
          </div>

          <div className="mt-5 rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-4 space-y-1.5 text-xs text-slate-700">
            {currentUser.email && (
              <p className="flex items-center gap-2 font-medium">
                <Mail className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                <span>{currentUser.email}</span>
              </p>
            )}
            {currentUser.phone && (
              <p className="font-mono-nums flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                <span>+88 {formatDisplayPhone(currentUser.phone)}</span>
              </p>
            )}
            <p>
              হোম ওয়ার্ড: <span className="font-semibold text-[#0F766E]">{currentUser.homeArea}</span>{' '}
              · জরুরি SMS সতর্কতা: {currentUser.wardSmsConsent ? 'চালু' : 'বন্ধ'}
            </p>
          </div>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={onReturnToMap}
              className="flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#0F766E] px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#0D5F58]"
            >
              ম্যাপ ও সেফ রুটে যান
            </button>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setSwitchingAccount(true);
                  onChangeStep(1);
                }}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                <PhoneCall className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                <span>অ্যাকাউন্ট পরিবর্তন</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onChangeStep(1);
                  onAnnounce('অ্যাকাউন্ট থেকে লগআউট করা হয়েছে');
                }}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-2.5 text-sm font-semibold text-[#DC2626] transition-colors hover:bg-rose-100/70"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>লগআউট করুন</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (step === 1) {
    return (
      <div className="mx-auto max-w-5xl grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Clean Brand Intro + Google Quick Sign-In + USSD Tip */}
        <div className="space-y-4 lg:col-span-5">
          <section
            aria-label="পথসাথী পরিচিতি"
            className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E] text-xl font-bold text-white shadow-xs"
                  aria-hidden="true"
                >
                  প
                </div>
                <div>
                  <h2 className="text-lg font-bold leading-tight text-slate-900">পথসাথী</h2>
                  <p className="text-xs text-slate-500">ঢাকা নিরাপদ যাতায়াত ও নাগরিক রিপোর্ট</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleA11yLarge}
                aria-pressed={a11yLarge}
                aria-label="বড় লেখা চালু বা বন্ধ করুন"
                className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border px-2.5 text-xs font-bold transition-colors ${
                  a11yLarge
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                A+
              </button>
            </div>

            <p className="mt-3.5 text-sm leading-relaxed text-slate-600">
              লাইভ বিপদ ম্যাপ, এক-ট্যাপে ছবি ও ভয়েস রিপোর্ট, এবং নিরাপদ রুট পেতে আপনার অ্যাকাউন্টে প্রবেশ করুন।
            </p>

            {/* Primary Google Auth Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>
                {googleLoading
                  ? 'Google সংযোগ হচ্ছে...'
                  : 'Google দিয়ে সাইন ইন / অ্যাকাউন্ট তৈরি'}
              </span>
            </button>
          </section>

          <section
            aria-labelledby="login-ussd-heading"
            className="rounded-3xl border border-[#99F6E4] bg-[#F0FDFA] p-4"
          >
            <h3 id="login-ussd-heading" className="text-sm font-bold text-[#0F766E]">
              বাটন ফোন ব্যবহারকারী? ডায়াল করুন *770# (USSD)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              ইন্টারনেট ছাড়াই <span className="font-mono-nums font-semibold">JOIN &lt;area&gt;</span> SMS পাঠিয়ে জরুরি সতর্কতা চালু করতে পারবেন।
            </p>
          </section>
        </div>

        {/* Right Column: Segmented Sign In / Create Account + Mobile OTP */}
        <div className="space-y-4 lg:col-span-7">
          <div
            role="tablist"
            aria-label="সাইন ইন বা নতুন অ্যাকাউন্ট নির্বাচন"
            className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'signin'}
              onClick={() => handleSwitchMode('signin')}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-all sm:text-sm ${
                authMode === 'signin'
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>সাইন ইন (Sign In)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'signup'}
              onClick={() => handleSwitchMode('signup')}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-all sm:text-sm ${
                authMode === 'signup'
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>নতুন অ্যাকাউন্ট তৈরি</span>
            </button>
          </div>

          <form
            onSubmit={handleSendOtp}
            className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                {authMode === 'signin'
                  ? 'মোবাইল নম্বর ও SMS OTP দিয়ে সাইন ইন'
                  : 'মোবাইল নম্বর যাচাই করে নতুন অ্যাকাউন্ট'}
              </h3>
              <span className="shrink-0 text-xs font-semibold text-[#0F766E]">SMS OTP</span>
            </div>

            <label
              htmlFor="login-phone-input"
              className="mt-3 block text-xs font-medium text-slate-600"
            >
              ১১-ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন
            </label>

            <div className="mt-2 flex min-h-[52px] items-center rounded-2xl border-2 border-[#0F766E] bg-white px-3 transition-shadow focus-within:ring-2 focus-within:ring-[#CCFBF1]">
              <div className="flex shrink-0 items-center gap-2 pr-3 border-r border-slate-200">
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 rounded-full" aria-hidden="true">
                  <circle cx="12" cy="12" r="12" fill="#006A4E" />
                  <circle cx="11" cy="12" r="5.2" fill="#F42A41" />
                </svg>
                <span className="font-mono-nums text-sm font-bold text-slate-800">+88</span>
              </div>

              <input
                id="login-phone-input"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="01912-345678"
                className="font-mono-nums w-full bg-transparent pl-3 text-base font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            <p className="font-mono-nums mt-2 text-xs text-slate-500">
              সাপোর্টেড: 019 · 017 · 018 · 016 · 015 · 013 · 014
            </p>

            {authMode === 'signup' ? (
              <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
                <input
                  type="checkbox"
                  checked={termsConsent}
                  onChange={(e) => setTermsConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0F766E]"
                />
                <span>
                  শর্তাবলী ও গোপনীয়তা নীতিতে সম্মতি দিচ্ছি — নতুন অ্যাকাউন্ট তৈরির জন্য এককালীন OTP SMS পাঠানো হবে।
                </span>
              </label>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                নিবন্ধিত নম্বর হলে পরের ধাপে শুধু OTP কোড দিলেই সাইন ইন সম্পন্ন হবে।
              </p>
            )}

            {errorBn && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-[#DC2626]"
              >
                {errorBn}
              </p>
            )}

            <button
              type="submit"
              disabled={requestingOtp}
              className="mt-4 flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#0F766E] px-5 py-3 text-base font-bold text-white shadow-xs transition-colors hover:bg-[#0D5F58] active:scale-[0.99] disabled:opacity-60"
            >
              {requestingOtp
                ? 'OTP পাঠানো হচ্ছে...'
                : authMode === 'signin'
                  ? 'সাইন ইন OTP পাঠান'
                  : 'অ্যাকাউন্টের জন্য OTP পাঠান'}
            </button>

            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => handleSwitchMode(authMode === 'signin' ? 'signup' : 'signin')}
                className="text-xs font-semibold text-[#0F766E] hover:underline"
              >
                {authMode === 'signin'
                  ? 'নতুন ব্যবহারকারী? এখানে নতুন অ্যাকাউন্ট তৈরি করুন →'
                  : 'আগেই অ্যাকাউন্ট আছে? সাইন ইন করুন →'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleVerifyAndCreate}
      className="mx-auto max-w-4xl grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start"
    >
      <div className="space-y-4 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] p-4">
          <div>
            <p className="text-xs font-medium text-[#0F766E]">
              {toBanglaDigits(String(otpLength))}-ডিজিটের OTP পাঠানো হয়েছে
            </p>
            <p className="font-mono-nums mt-0.5 text-base font-bold text-slate-900">
              +88 {formatDisplayPhone(normalizedPhone)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorBn(null);
              onChangeStep(1);
            }}
            className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
          >
            নম্বর বদলান
          </button>
        </div>

        <section
          aria-labelledby="otp-code-heading"
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="otp-code-heading" className="text-sm font-bold text-slate-900">
              ২. OTP কোড লিখুন
            </h2>
            <span className="text-xs font-semibold text-[#0F766E]">SMS কোড</span>
          </div>

          <div
            className={`mt-4 grid gap-2.5 ${
              otpLength === 6 ? 'grid-cols-6' : otpLength === 5 ? 'grid-cols-5' : 'grid-cols-4 gap-3'
            }`}
            role="group"
            aria-label={`${toBanglaDigits(String(otpLength))}-ডিজিটের OTP কোড`}
          >
            {otpDigits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  otpInputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={otpLength}
                aria-label={`OTP অঙ্ক ${idx + 1}`}
                value={digit}
                onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                className={`font-mono-nums h-14 w-full rounded-2xl border-2 text-center text-xl font-bold text-slate-900 transition-colors focus:outline-none ${
                  digit
                    ? 'border-[#0F766E] bg-white'
                    : 'border-slate-200 bg-slate-50 focus:border-[#0F766E] focus:bg-white'
                }`}
              />
            ))}
          </div>

          {otpHintBn && (
            <p className="mt-3 rounded-xl bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E]">
              {otpHintBn}
            </p>
          )}

          <div className="mt-3.5 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={countdownSec > 0 || requestingOtp}
              onClick={() => void handleSendOtp()}
              className={`font-semibold ${
                countdownSec > 0
                  ? 'cursor-not-allowed text-slate-400'
                  : 'text-[#0F766E] underline hover:text-[#0D5F58]'
              }`}
            >
              কোড পাননি? পুনরায় পাঠান
            </button>
            <span className="font-mono-nums font-bold text-[#0F766E]">
              {formatSecondsBn(countdownSec)}
            </span>
          </div>
        </section>
      </div>

      <div className="space-y-4 lg:col-span-6">
        {authMode === 'signup' ? (
          <section
            aria-labelledby="new-account-heading"
            className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 id="new-account-heading" className="text-sm font-bold text-slate-900">
              ৩. নতুন অ্যাকাউন্ট তথ্য
            </h2>

            <label htmlFor="account-name-input" className="sr-only">
              আপনার নাম
            </label>
            <input
              id="account-name-input"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="আপনার নাম (যেমন: মুসাব্বির হোসেন)"
              className="mt-3 min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />

            <p className="mt-3.5 text-xs font-medium text-slate-600">প্রিয় এলাকা / হোম ওয়ার্ড</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="হোম ওয়ার্ড নির্বাচন">
              {HOME_WARDS.map((ward) => {
                const selected = homeWard === ward;
                return (
                  <button
                    key={ward}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setHomeWard(ward)}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-[#0F766E] bg-[#CCFBF1] text-[#0F766E]'
                        : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{ward}</span>
                  </button>
                );
              })}
            </div>

            <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
              <input
                type="checkbox"
                checked={wardAlertConsent}
                onChange={(e) => setWardAlertConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0F766E]"
              />
              <span>আমার এলাকায় বিপদ ও জলাবদ্ধতার ফ্রি জরুরি SMS সতর্কতা পেতে সম্মতি দিচ্ছি</span>
            </label>
          </section>
        ) : (
          <section
            aria-labelledby="signin-confirm-heading"
            className="rounded-3xl border border-[#CCFBF1] bg-[#F0FDFA] p-5 shadow-xs"
          >
            <h2 id="signin-confirm-heading" className="text-sm font-bold text-[#0F766E]">
              সাইন ইন নিশ্চিতকরণ
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
              OTP যাচাই সম্পন্ন হলেই আপনার সংরক্ষিত প্রোফাইল, রিপোর্ট এবং নিরাপদ রুট ড্যাশবোর্ড খুলে যাবে।
            </p>
            <button
              type="button"
              onClick={() => handleSwitchMode('signup')}
              className="mt-2.5 text-xs font-semibold text-[#0F766E] underline hover:text-[#0D5F58]"
            >
              নাম ও হোম ওয়ার্ড যুক্ত করতে চান? নতুন অ্যাকাউন্ট মোডে যান →
            </button>
          </section>
        )}

        {errorBn && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
          >
            {errorBn}
          </p>
        )}

        <button
          type="submit"
          disabled={verifying}
          className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-[#0F766E] px-5 py-3.5 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#0D5F58] active:scale-[0.99] disabled:opacity-60"
        >
          {verifying
            ? 'যাচাই হচ্ছে...'
            : authMode === 'signin'
              ? 'যাচাই করে সাইন ইন করুন'
              : 'যাচাই করে অ্যাকাউন্ট তৈরি করুন'}
        </button>
      </div>
    </form>
  );
}
