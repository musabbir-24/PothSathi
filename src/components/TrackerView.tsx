import { useState } from 'react';
import { Droplets, Mic, Search } from 'lucide-react';
import { confirmReportStatus } from '../services/pothsathiApi';
import type { TrackedReport } from '../types/pothsathi';

interface TrackerViewProps {
  reports: Record<string, TrackedReport>;
  activeReportId: string;
  onSelectReportId: (id: string) => void;
  onUpdateReport: (updated: TrackedReport) => void;
  userPhone?: string;
  onAnnounce: (msg: string) => void;
}

export function TrackerView({
  reports,
  activeReportId,
  onSelectReportId,
  onUpdateReport,
  userPhone,
  onAnnounce,
}: TrackerViewProps) {
  const [searchInput, setSearchInput] = useState(activeReportId);
  const [actionMessageBn, setActionMessageBn] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  const report = reports[activeReportId] ?? Object.values(reports)[0];

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = searchInput.trim().toUpperCase().startsWith('#')
      ? searchInput.trim().toUpperCase()
      : `#${searchInput.trim().toUpperCase()}`;

    if (reports[normalized]) {
      onSelectReportId(normalized);
      setActionMessageBn(null);
      onAnnounce(`${normalized} রিপোর্ট লোড হয়েছে`);
    } else {
      setActionMessageBn(`"${normalized}" পাওয়া যায়নি। নিচের তালিকা থেকে বেছে নিন।`);
    }
  };

  const handleConfirm = async (action: 'fixed' | 'reopen') => {
    if (!report) return;
    setSubmittingAction(true);
    const res = await confirmReportStatus(report.id, action, userPhone);
    setSubmittingAction(false);

    const updatedTimeline = report.timeline.map((step) => {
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

    onUpdateReport({
      ...report,
      statusLabelBn: action === 'fixed' ? 'সমাধান হয়েছে' : 'পুনরায় খোলা',
      statusTone: action === 'fixed' ? 'resolved' : 'reopened',
      timeline: updatedTimeline,
    });
    setActionMessageBn(res.dispatch.messageBn);
    onAnnounce(res.dispatch.messageBn);
  };

  const availableIds = Object.keys(reports);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Left column: Search + Status Summary + Saved Media + Citizen Confirmation */}
      <div className="space-y-3.5 lg:col-span-5">
        <form
          onSubmit={handleLookup}
          className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs"
        >
          <Search className="ml-1.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <label htmlFor="tracker-search" className="sr-only">
            রিপোর্ট আইডি খুঁজুন
          </label>
          <input
            id="tracker-search"
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="রিপোর্ট আইডি: #PS-482"
            className="font-mono-nums min-h-[40px] w-full bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            className="min-h-[40px] shrink-0 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0D5F58]"
          >
            খুঁজুন
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500">রিপোর্ট তালিকা:</span>
          {availableIds.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSearchInput(id);
                onSelectReportId(id);
                setActionMessageBn(null);
              }}
              className={`font-mono-nums min-h-[32px] rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                report.id === id
                  ? 'border-[#0F766E] bg-[#CCFBF1] text-[#0F766E]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {id}
            </button>
          ))}
        </div>

        <article className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Droplets className="h-4.5 w-4.5 shrink-0 text-[#0284C7]" aria-hidden="true" />
              <h2 className="truncate text-sm font-bold text-slate-900">{report.titleBn}</h2>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                report.statusTone === 'resolved'
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : report.statusTone === 'reopened'
                    ? 'bg-rose-50 text-[#DC2626]'
                    : 'bg-sky-50 text-[#0369A1]'
              }`}
            >
              {report.statusLabelBn}
            </span>
          </div>

          <p className="text-xs text-slate-600">
            {report.agencyBn} · <span className="font-mono-nums font-medium">{report.slaBn}</span>
          </p>

          {report.photoUrl && (
            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-slate-50">
              <img
                src={report.photoUrl}
                alt={report.titleBn}
                referrerPolicy="no-referrer"
                className="max-h-44 w-full object-cover"
              />
            </div>
          )}

          {report.voiceNoteUrl && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E]">
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                <span>সংরক্ষিত বাংলা ভয়েস নোট</span>
              </p>
              <audio controls src={report.voiceNoteUrl} className="h-8 w-full" />
            </div>
          )}
        </article>

        <div className="rounded-3xl border border-[#CCFBF1] bg-[#F0FDFA] p-4">
          <p className="text-sm font-bold text-slate-900">রাস্তা কি এখন নিরাপদ ও ঠিক হয়েছে?</p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={submittingAction}
              onClick={() => handleConfirm('fixed')}
              className="min-h-[46px] rounded-xl bg-[#16A34A] px-3 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#15803D] disabled:opacity-60"
            >
              হ্যাঁ, ঠিক হয়েছে
            </button>
            <button
              type="button"
              disabled={submittingAction}
              onClick={() => handleConfirm('reopen')}
              className="min-h-[46px] rounded-xl border border-[#EF4444] bg-white px-3 py-2.5 text-sm font-bold text-[#DC2626] transition-colors hover:bg-rose-50 disabled:opacity-60"
            >
              পুনরায় খুলুন
            </button>
          </div>
          {actionMessageBn && (
            <p
              role="status"
              className="mt-2.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#0F766E]"
            >
              {actionMessageBn}
            </p>
          )}
        </div>
      </div>

      {/* Right column: 4-Step Status Timeline */}
      <div className="lg:col-span-7">
        <section
          aria-labelledby="timeline-heading"
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <h3 id="timeline-heading" className="text-base font-bold text-slate-900">
            অবস্থানের ধাপ (Status Timeline)
          </h3>

          <ol className="mt-4 space-y-5">
            {report.timeline.map((step, idx) => {
              const isLast = idx === report.timeline.length - 1;
              const dotClass =
                step.status === 'completed'
                  ? 'bg-[#16A34A]'
                  : step.status === 'active'
                    ? 'bg-[#0F766E] ring-4 ring-[#CCFBF1]'
                    : 'bg-slate-400';

              return (
                <li key={step.stepNumber} className="relative flex items-start gap-3.5">
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[7px] top-6 h-[calc(100%+8px)] w-0.5 bg-slate-200"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className={`relative z-10 mt-1.5 h-4 w-4 shrink-0 rounded-full ${dotClass}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900">{step.titleBn}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {step.subtitleBn}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </div>
  );
}
