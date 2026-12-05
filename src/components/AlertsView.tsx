import { useEffect, useState } from 'react';
import { Check, Copy, Crown, Phone, RefreshCw, Shield } from 'lucide-react';
import {
  fetchSubscriptionStatus,
  sendNightWalkSms,
  simulateUssdStep,
  updateCommuteSubscription,
} from '../services/pothsathiApi';
import type {
  HazardPin,
  SubscriptionStatus,
  TrackedReport,
  UserSession,
} from '../types/pothsathi';
import { ApiSlotCard } from './ApiSlotCard';

interface AlertsViewProps {
  currentUser: UserSession | null;
  defaultPhone?: string;
  defaultArea?: string;
  defaultWardOptIn?: boolean;
  onSubscriptionChange?: (status: SubscriptionStatus) => void;
  onUssdReportCreated?: (hazard: HazardPin, report: TrackedReport) => void;
  onAnnounce: (msg: string) => void;
}

const SUB_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  REGISTERED: 'প্রিমিয়াম চালু',
  TRIAL: 'ট্রায়াল চালু',
  REG_PENDING: 'অপেক্ষমাণ',
  INITIAL: 'প্রস্তুত',
  UNREGISTERED: 'চালু নয়',
  TEMPORARY_BLOCKED: 'সাময়িক স্থগিত',
};

export function AlertsView({
  currentUser,
  defaultPhone,
  defaultArea,
  defaultWardOptIn,
  onSubscriptionChange,
  onUssdReportCreated,
  onAnnounce,
}: AlertsViewProps) {
  const [wardSmsOptIn, setWardSmsOptIn] = useState(defaultWardOptIn ?? true);
  const [phone, setPhone] = useState(defaultPhone || '01912345678');
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>(
    currentUser?.subscriptionStatus || 'UNREGISTERED'
  );
  const [baseSize, setBaseSize] = useState<string | undefined>(undefined);
  const [subLoading, setSubLoading] = useState(false);
  const [subMessageBn, setSubMessageBn] = useState<string | null>(null);

  const [trustedNumber, setTrustedNumber] = useState('01712345678');
  const [nightWalkLoading, setNightWalkLoading] = useState(false);
  const [nightWalkMsgBn, setNightWalkMsgBn] = useState<string | null>(null);
  const [copiedUssd, setCopiedUssd] = useState(false);

  // Interactive USSD (*XXX#) simulator drawer state
  const [ussdOpen, setUssdOpen] = useState(false);
  const [ussdSessionId, setUssdSessionId] = useState<string>('');
  const [ussdScreenText, setUssdScreenText] = useState<string>('');
  const [ussdInput, setUssdInput] = useState<string>('');
  const [ussdStepType, setUssdStepType] = useState<'idle' | 'mt-cont' | 'mt-fin'>('idle');
  const [ussdLoading, setUssdLoading] = useState(false);

  useEffect(() => {
    if (defaultPhone) {
      setPhone(defaultPhone);
    }
  }, [defaultPhone]);

  useEffect(() => {
    if (currentUser?.subscriptionStatus) {
      setSubStatus(currentUser.subscriptionStatus);
    }
  }, [currentUser?.subscriptionStatus]);

  const subscribed = subStatus === 'REGISTERED' || subStatus === 'TRIAL';

  const handleToggleWardOptIn = async () => {
    const next = !wardSmsOptIn;
    setWardSmsOptIn(next);
    onAnnounce(
      next
        ? 'জরুরি ওয়ার্ড SMS সতর্কতা চালু করা হয়েছে'
        : 'জরুরি ওয়ার্ড SMS সতর্কতা বন্ধ করা হয়েছে'
    );
  };

  const handleCheckSubscriptionStatus = async () => {
    setSubLoading(true);
    const info = await fetchSubscriptionStatus(phone);
    setSubLoading(false);
    setSubStatus(info.subscriptionStatus);
    if (info.baseSize) setBaseSize(info.baseSize);
    onSubscriptionChange?.(info.subscriptionStatus);
    setSubMessageBn(
      `সাবস্ক্রিপশন স্ট্যাটাস: ${SUB_STATUS_LABELS[info.subscriptionStatus]}${
        info.lastChargedAmount ? ` · শেষ চার্জ: ${info.lastChargedAmount} টাকা` : ''
      }`
    );
  };

  const handleSubscriptionAction = async (action: 1 | 0) => {
    setSubLoading(true);
    const res = await updateCommuteSubscription({
      action,
      phone,
      wardOptIn: wardSmsOptIn,
    });
    setSubLoading(false);
    const nextStatus: SubscriptionStatus =
      res.subscriptionStatus || (res.subscribed ? 'REGISTERED' : 'UNREGISTERED');
    setSubStatus(nextStatus);
    onSubscriptionChange?.(nextStatus);
    setSubMessageBn(res.dispatch.messageBn);
    onAnnounce(res.dispatch.messageBn);
  };

  const handleNightWalkShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setNightWalkLoading(true);
    const res = await sendNightWalkSms({
      trustedNumber,
      origin: defaultArea || 'মিরপুর-১০',
      routeSummary: `${defaultArea || 'মিরপুর-১০'} থেকে ফার্মগেট`,
    });
    setNightWalkLoading(false);
    if (!res.ok) {
      setNightWalkMsgBn(res.error || 'SMS পাঠানো যায়নি');
      return;
    }
    const msg = res.dispatch?.messageBn || 'ট্রিপ স্ট্যাটাস SMS পাঠানো হয়েছে';
    setNightWalkMsgBn(msg);
    onAnnounce(msg);
  };

  const handleCopyUssd = async () => {
    try {
      await navigator.clipboard.writeText('*XXX#');
      setCopiedUssd(true);
      onAnnounce('USSD কোড কপি হয়েছে');
      window.setTimeout(() => setCopiedUssd(false), 2000);
    } catch {
      onAnnounce('ডায়াল করুন *XXX#');
    }
  };

  const handleStartUssd = async () => {
    setUssdOpen(true);
    setUssdLoading(true);
    const res = await simulateUssdStep({
      phone,
      message: '*770#',
      ussdOperation: 'mo-init',
    });
    setUssdLoading(false);
    setUssdSessionId(res.sessionId);
    setUssdScreenText(res.replyMessage);
    setUssdStepType(res.nextOperation);
    setUssdInput('');
  };

  const handleSendUssdReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ussdInput.trim()) return;
    setUssdLoading(true);
    const res = await simulateUssdStep({
      phone,
      sessionId: ussdSessionId,
      message: ussdInput.trim(),
      ussdOperation: 'mo-cont',
    });
    setUssdLoading(false);
    setUssdScreenText(res.replyMessage);
    setUssdStepType(res.nextOperation);
    setUssdInput('');
    if (res.createdRecord) {
      onUssdReportCreated?.(res.createdRecord.hazard, res.createdRecord.report);
      onAnnounce(`USSD রিপোর্ট ${res.createdRecord.report.id} যুক্ত হয়েছে`);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Left column: Free Ward SMS + My Commute Plan (AppLink Subscription) + API Slot */}
      <div className="space-y-4 lg:col-span-6">
        {/* Card 1: Free Emergency Ward SMS */}
        <section
          aria-labelledby="ward-sms-heading"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="ward-sms-heading" className="text-sm font-bold text-slate-900">
                ফ্রি জরুরি ওয়ার্ড সতর্কতা (SMS)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                জরুরি সতর্কতা SMS পেতে আমি সম্মতি দিচ্ছি (Opt-in)
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={wardSmsOptIn}
              aria-label="ফ্রি জরুরি ওয়ার্ড সতর্কতা SMS চালু বা বন্ধ করুন"
              onClick={handleToggleWardOptIn}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                wardSmsOptIn ? 'bg-[#5B47C7]' : 'bg-slate-200'
              }`}
            >
              <span
                className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                  wardSmsOptIn ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-slate-100/90 px-3 py-2 text-xs text-slate-700">
            <label htmlFor="ward-phone" className="font-medium">
              নম্বর:
            </label>
            <input
              id="ward-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="font-mono-nums w-32 bg-transparent font-semibold text-slate-900 focus:outline-none"
            />
            <span aria-hidden="true">·</span>
            <span>এলাকা: {defaultArea || 'মিরপুর-১০'}</span>
          </div>
        </section>

        {/* Card 2: My Commute Plan (AppLink Subscription API for Premium Users) */}
        <section
          aria-labelledby="commute-plan-heading"
          className={`rounded-2xl border bg-white p-4 shadow-xs ${
            subscribed ? 'border-[#0F766E] ring-1 ring-[#0F766E]' : 'border-[#99F6E4]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="commute-plan-heading" className="text-sm font-bold text-slate-900">
                  আমার যাতায়াত প্ল্যান (My Commute)
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    subscribed
                      ? 'bg-[#DCFCE7] text-[#15803D]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {subscribed && <Crown className="h-3 w-3" aria-hidden="true" />}
                  <span>{SUB_STATUS_LABELS[subStatus]}</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                রুট: মিরপুর-১০ থেকে ফার্মগেট · জ্যাম, পানি, AQI সতর্কতা ও ফ্রি লাইভ বাস ETA
              </p>
              {baseSize && (
                <p className="mt-0.5 text-[11px] font-medium text-[#0F766E]">
                  মোট প্রিমিয়াম গ্রাহক: {baseSize} জন
                </p>
              )}
            </div>
            <span className="shrink-0 rounded-full bg-[#CCFBF1] px-2.5 py-1 text-xs font-bold text-[#0F766E]">
              ৫ টাকা/সপ্তাহ
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={subLoading}
              onClick={() => handleSubscriptionAction(1)}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                subscribed
                  ? 'bg-[#0D5F58] text-white ring-2 ring-[#CCFBF1]'
                  : 'bg-[#0F766E] text-white hover:bg-[#0D5F58]'
              }`}
            >
              {subscribed ? 'চালু আছে (Subscribed)' : 'চালু করুন (Subscribe)'}
            </button>
            <button
              type="button"
              disabled={subLoading}
              onClick={() => handleSubscriptionAction(0)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
            >
              বন্ধ করুন (Opt-out)
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={subLoading}
              onClick={handleCheckSubscriptionStatus}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${subLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>AppLink স্ট্যাটাস যাচাই করুন</span>
            </button>
          </div>

          {subMessageBn && (
            <p
              role="status"
              className="mt-2.5 rounded-xl bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E]"
            >
              {subMessageBn}
            </p>
          )}
        </section>

        <ApiSlotCard
          endpointTitle="API SLOT · POST /subscription (action=1 / action=0)"
          subtitleBn="প্রিমিয়াম সাবস্ক্রিপশন, চার্জিং ইনফো ও অপ্ট-ইন অ্যালার্ট (AppLink Subscription)"
        />
      </div>

      {/* Right column: Night-Walk Check-In + Feature Phone USSD Tip & Simulator */}
      <div className="space-y-4 lg:col-span-6">
        {/* Card 3: Night-Walk Check-In */}
        <section
          aria-labelledby="night-walk-heading"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <Shield className="h-4.5 w-4.5 text-[#0F766E]" aria-hidden="true" />
            <h2 id="night-walk-heading" className="text-sm font-bold text-slate-900">
              নাইট-ওয়াক চেক-ইন (Night-Walk)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            রাতের যাত্রায় বিশ্বস্ত নম্বরে ট্রিপ স্ট্যাটাস SMS শেয়ার করুন
          </p>

          <form onSubmit={handleNightWalkShare} className="mt-3 flex flex-wrap items-center gap-2">
            <label htmlFor="trusted-number" className="sr-only">
              বিশ্বস্ত নম্বর
            </label>
            <input
              id="trusted-number"
              type="tel"
              inputMode="tel"
              value={trustedNumber}
              onChange={(e) => setTrustedNumber(e.target.value)}
              placeholder="বিশ্বস্ত নম্বর: 017XXXXXXXX"
              className="font-mono-nums min-h-[44px] min-w-[160px] flex-1 rounded-xl border border-slate-200 bg-slate-100/80 px-3 text-xs font-semibold text-slate-900"
            />
            <button
              type="submit"
              disabled={nightWalkLoading}
              className="min-h-[44px] shrink-0 rounded-xl bg-[#CCFBF1] px-4 py-2 text-xs font-bold text-[#0F766E] transition-colors hover:bg-[#99F6E4]/80"
            >
              {nightWalkLoading ? 'পাঠাচ্ছে...' : 'SMS শেয়ার'}
            </button>
          </form>

          {nightWalkMsgBn && (
            <p
              role="status"
              className="mt-2.5 rounded-xl bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E]"
            >
              {nightWalkMsgBn}
            </p>
          )}
        </section>

        {/* Card 4: Feature-Phone USSD / SMS Tip + Interactive USSD Reporting */}
        <section
          aria-labelledby="ussd-tip-heading"
          className="rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="ussd-tip-heading" className="text-sm font-bold text-[#0F766E]">
                বাটন ফোন ব্যবহারকারী? ডায়াল করুন *XXX# (USSD)
              </h2>
              <p className="mt-1 font-mono-nums text-xs text-slate-700">
                অথবা SMS পাঠান: HAZARD &lt;area&gt; &lt;type&gt;
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyUssd}
              aria-label="USSD কোড কপি করুন"
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[#99F6E4] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F766E] hover:bg-slate-50"
            >
              {copiedUssd ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedUssd ? 'কপি হয়েছে' : 'কপি'}</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleStartUssd}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#0D5F58]"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{ussdOpen ? 'নতুন USSD সেশন (*XXX#)' : 'USSD রিপোর্ট টেস্ট করুন'}</span>
            </button>
          </div>

          {ussdOpen && (
            <div className="mt-3 rounded-2xl border border-[#99F6E4] bg-slate-900 p-3.5 text-slate-100">
              <pre className="whitespace-pre-wrap font-mono-nums text-xs leading-relaxed text-teal-100">
                {ussdLoading ? 'USSD লোড হচ্ছে...' : ussdScreenText}
              </pre>
              {ussdStepType === 'mt-cont' && (
                <form onSubmit={handleSendUssdReply} className="mt-3 flex items-center gap-2">
                  <label htmlFor="ussd-reply-input" className="sr-only">
                    USSD অপশন নম্বর
                  </label>
                  <input
                    id="ussd-reply-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    value={ussdInput}
                    onChange={(e) => setUssdInput(e.target.value)}
                    placeholder="১–৪ লিখুন"
                    className="font-mono-nums min-h-[38px] w-28 rounded-xl bg-slate-800 px-3 text-xs font-bold text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-400"
                  />
                  <button
                    type="submit"
                    disabled={ussdLoading}
                    className="min-h-[38px] rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#0D5F58]"
                  >
                    পাঠান
                  </button>
                </form>
              )}
              {ussdStepType === 'mt-fin' && (
                <p className="mt-2 text-[11px] font-semibold text-emerald-300">
                  রিপোর্টটি ম্যাপ ও ট্র্যাকারে যুক্ত হয়েছে!
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
