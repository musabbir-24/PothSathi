import { useState } from 'react';
import { Check, Copy, Shield } from 'lucide-react';
import {
  sendNightWalkSms,
  updateCommuteSubscription,
} from '../services/pothsathiApi';
import { ApiSlotCard } from './ApiSlotCard';

interface AlertsViewProps {
  onAnnounce: (msg: string) => void;
}

export function AlertsView({ onAnnounce }: AlertsViewProps) {
  const [wardSmsOptIn, setWardSmsOptIn] = useState(true);
  const [phone, setPhone] = useState('01912345678');
  const [subscribed, setSubscribed] = useState(false);
  const [subLoading, setSubLoading] = useState(false);
  const [subMessageBn, setSubMessageBn] = useState<string | null>(null);

  const [trustedNumber, setTrustedNumber] = useState('01712345678');
  const [nightWalkLoading, setNightWalkLoading] = useState(false);
  const [nightWalkMsgBn, setNightWalkMsgBn] = useState<string | null>(null);
  const [copiedUssd, setCopiedUssd] = useState(false);

  const handleToggleWardOptIn = async () => {
    const next = !wardSmsOptIn;
    setWardSmsOptIn(next);
    onAnnounce(
      next
        ? 'জরুরি ওয়ার্ড SMS সতর্কতা চালু করা হয়েছে'
        : 'জরুরি ওয়ার্ড SMS সতর্কতা বন্ধ করা হয়েছে'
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
    setSubscribed(res.subscribed);
    setSubMessageBn(res.dispatch.messageBn);
    onAnnounce(res.dispatch.messageBn);
  };

  const handleNightWalkShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setNightWalkLoading(true);
    const res = await sendNightWalkSms({
      trustedNumber,
      origin: 'মিরপুর-১০',
      routeSummary: 'মিরপুর-১০ থেকে ফার্মগেট',
    });
    setNightWalkLoading(false);
    setNightWalkMsgBn(res.dispatch.messageBn);
    onAnnounce(res.dispatch.messageBn);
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

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Left column: Free Ward SMS + My Commute Plan + API Slot */}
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
            <span>এলাকা: মিরপুর-১০</span>
          </div>
        </section>

        {/* Card 2: My Commute Plan */}
        <section
          aria-labelledby="commute-plan-heading"
          className={`rounded-2xl border bg-white p-4 shadow-xs ${
            subscribed ? 'border-[#0F766E] ring-1 ring-[#0F766E]' : 'border-[#99F6E4]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 id="commute-plan-heading" className="text-sm font-bold text-slate-900">
                আমার যাতায়াত প্ল্যান (My Commute)
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                রুট: মিরপুর-১০ থেকে ফার্মগেট · জ্যাম, পানি ও বায়ুমান (AQI) সতর্কতা
              </p>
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
          subtitleBn="সাবস্ক্রিপশন ও অপ্ট-ইন অ্যালার্ট ব্যাকএন্ড API জায়গা"
        />
      </div>

      {/* Right column: Night-Walk Check-In + Feature Phone USSD Tip */}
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

        {/* Card 4: Feature-Phone USSD / SMS Tip */}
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
        </section>
      </div>
    </div>
  );
}
