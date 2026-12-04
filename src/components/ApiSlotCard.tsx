import { Link2 } from 'lucide-react';

interface ApiSlotCardProps {
  endpointTitle: string;
  subtitleBn: string;
  statusNoteBn?: string;
}

export function ApiSlotCard({
  endpointTitle,
  subtitleBn,
  statusNoteBn,
}: ApiSlotCardProps) {
  return (
    <aside
      aria-label={endpointTitle}
      className="rounded-2xl border border-dashed border-[#14B8A6] bg-[#F0FDFA] p-3.5 text-left"
    >
      <div className="flex items-start gap-2 rounded-lg bg-white/90 px-2.5 py-1.5 border border-[#CCFBF1]">
        <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
        <span className="font-mono-nums text-xs font-semibold text-[#0F766E] break-all">
          {endpointTitle}
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[#475569]">{subtitleBn}</p>
      {statusNoteBn && (
        <p className="mt-1 text-[11px] font-medium text-[#0F766E]">{statusNoteBn}</p>
      )}
    </aside>
  );
}
