import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, LogOut, PhoneCall, ShieldCheck } from 'lucide-react';
import { requestAuthOtp, verifyAuthOtp } from '../services/pothsathiApi';
import type { UserSession } from '../types/pothsathi';
import { ApiSlotCard } from './ApiSlotCard';

interface LoginViewProps {
  step: 1 | 2;
  onChangeStep: (step: 1 | 2) => void;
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
  const [homeWard, setHomeWard] = useState<string>(
    currentUser?.homeArea || 'মিরপুর-১০'
  );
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

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorBn(null);

    if (!termsConsent) {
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

  const handleOtpKeyDown = (
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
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

    setVerifying(true);
    const res = await verifyAuthOtp({
      phone: normalizedPhone,
      otp,
      referenceNo,
      challengeToken,
      name: fullName.trim() || 'পথসাথী নাগরিক',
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

  // Signed-in account summary card (matches image_62f2733b.png actions)
  if (currentUser && !switchingAccount) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <section
          aria-labelledby="account-profile-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E] text-xl font-bold text-white"
                aria-hidden="true"
              >
                প
              </div>
              <div>
                <h2
                  id="account-profile-heading"
                  className="text-lg font-bold text-slate-900"
                >
                  পথসাথী
                </h2>
                <p className="text-xs text-slate-500">PothSathi · বাংলা সেফটি</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {isPremiumUser && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#B45309]">
                  প্রিমিয়াম সদস্য
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#15803D]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>যাচাইকৃত</span>
              </span>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
              <span>{currentUser.name}</span>
            </div>
            <p className="font-mono-nums text-xs font-semibold text-slate-700">
              মোবাইল: +88 {formatDisplayPhone(currentUser.phone)}
            </p>
            <p className="text-xs text-slate-600">
              হোম ওয়ার্ড: <span className="font-semibold text-[#0F766E]">{currentUser.homeArea}</span>{' '}
              · জরুরি SMS সতর্কতা: {currentUser.wardSmsConsent ? 'চালু' : 'বন্ধ'}
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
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
                <span>নম্বর পরিবর্তন করুন</span>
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

        <ApiSlotCard
          endpointTitle="API SLOT · POST /auth/otp/verify"
          subtitleBn="OTP যাচাই, নতুন ইউজার তৈরি ও লোকাল সেশন টোকেন ইস্যু করার API"
        />
      </div>
    );
  }

  // Step 1: Mobile number input (matches image_eebaf73e.png)
  if (step === 1) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Brand Intro Card + USSD Tip */}
        <div className="space-y-4 lg:col-span-5">
          <section
            aria-label="পথসাথী পরিচিতি"
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E] text-xl font-bold text-white"
                  aria-hidden="true"
                >
                  প
                </div>
                <div>
                  <h2 className="text-lg font-bold leading-tight text-slate-900">
                    পথসাথী
                  </h2>
                  <p className="text-xs text-slate-500">PothSathi · বাংলা সেফটি</p>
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

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              নিরাপদ রুট খুঁজতে ও ১-ট্যাপে বিপদ রিপোর্ট করতে আপনার মোবাইল নম্বর দিন। নতুন নম্বর হলে OTP যাচাইয়ের মাধ্যমেই অ্যাকাউন্ট তৈরি হবে।
            </p>
          </section>

          {/* Feature phone USSD card */}
          <section
            aria-labelledby="login-ussd-heading"
            className="rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] p-4"
          >
            <h3 id="login-ussd-heading" className="text-sm font-bold text-[#0F766E]">
              বাটন ফোন ব্যবহারকারী? ডায়াল করুন *XXX# (USSD)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              অথবা SMS পাঠান: <span className="font-mono-nums font-semibold">JOIN &lt;area&gt;</span> — ইন্টারনেট ছাড়াই অ্যাকাউন্ট ও সতর্কতা চালু করুন
            </p>
          </section>
        </div>

        {/* Right Column: Step 1 Phone OTP Form + API Slot */}
        <div className="space-y-4 lg:col-span-7">
          <form
            onSubmit={handleSendOtp}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                ১. মোবাইল নম্বর যাচাই
              </h3>
              <span className="shrink-0 rounded-full bg-[#CCFBF1] px-3 py-1 text-xs font-semibold text-[#0F766E]">
                SMS OTP লগইন
              </span>
            </div>

            <label
              htmlFor="login-phone-input"
              className="mt-3 block text-xs font-medium text-slate-600"
            >
              ১১-ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন
            </label>

            <div className="mt-2 flex min-h-[52px] items-center rounded-2xl border-2 border-[#0F766E] bg-white px-3 transition-shadow focus-within:ring-2 focus-within:ring-[#CCFBF1]">
              {/* Bangladesh Flag + +88 prefix */}
              <div className="flex shrink-0 items-center gap-2 pr-3 border-r border-slate-200">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 shrink-0 rounded-full"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="12" fill="#006A4E" />
                  <circle cx="11" cy="12" r="5.2" fill="#F42A41" />
                </svg>
                <span className="font-mono-nums text-sm font-bold text-slate-800">
                  +88
                </span>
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

            {/* Consent checkbox */}
            <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
              <input
                type="checkbox"
                checked={termsConsent}
                onChange={(e) => setTermsConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0F766E]"
              />
              <span>
                শর্তাবলী ও গোপনীয়তা নীতিতে সম্মতি দিচ্ছি — অ্যাকাউন্ট তৈরি ও লগইনের জন্য এককালীন OTP SMS পাঠানো হবে (ফ্রি)।
              </span>
            </label>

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
              {requestingOtp ? 'OTP পাঠানো হচ্ছে...' : 'OTP পাঠান (Send OTP)'}
            </button>
          </form>

          <ApiSlotCard
            endpointTitle="API SLOT · POST /auth/otp/request"
            subtitleBn="মোবাইল নম্বরে এককালীন OTP SMS পাঠানোর ব্যাকএন্ড API (Applink OTP)"
          />
        </div>
      </div>
    );
  }

  // Step 2: 4-Digit OTP + New Account Info (matches image_a20739d6.png)
  return (
    <form
      onSubmit={handleVerifyAndCreate}
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start"
    >
      {/* Left Column: Sent Confirmation + OTP 4-Box Input */}
      <div className="space-y-4 lg:col-span-6">
        {/* Top mint sent confirmation banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] p-3.5">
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

        {/* Section 2: OTP Input Boxes */}
        <section
          aria-labelledby="otp-code-heading"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="otp-code-heading" className="text-sm font-bold text-slate-900">
              ২. OTP কোড লিখুন
            </h2>
            <span className="rounded-full bg-[#CCFBF1] px-2.5 py-0.5 text-xs font-semibold text-[#0F766E]">
              SMS কোড
            </span>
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
            <p className="mt-2.5 rounded-xl bg-[#F0FDFA] px-3 py-1.5 text-xs font-semibold text-[#0F766E]">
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

      {/* Right Column: Section 3 New Account Info + Verify CTA + API Slot */}
      <div className="space-y-4 lg:col-span-6">
        <section
          aria-labelledby="new-account-heading"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <h2 id="new-account-heading" className="text-sm font-bold text-slate-900">
            ৩. নতুন অ্যাকাউন্ট তথ্য (প্রথমবার)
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

          <p className="mt-3.5 text-xs font-medium text-slate-600">
            প্রিয় এলাকা / হোম ওয়ার্ড
          </p>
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
            <span>
              আমার এলাকায় বিপদ ও জলাবদ্ধতার ফ্রি জরুরি SMS সতর্কতা পেতে সম্মতি দিচ্ছি
            </span>
          </label>
        </section>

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
          {verifying ? 'যাচাই হচ্ছে...' : 'যাচাই করে অ্যাকাউন্ট তৈরি করুন'}
        </button>

        <ApiSlotCard
          endpointTitle="API SLOT · POST /auth/otp/verify"
          subtitleBn="OTP যাচাই, নতুন ইউজার তৈরি ও লোকাল সেশন টোকেন ইস্যু করার API"
        />
      </div>
    </form>
  );
}
