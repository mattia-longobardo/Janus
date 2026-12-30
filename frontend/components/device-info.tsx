import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";

export function InfoCard({ title, children, footer, className }: { title: string; children: ReactNode; footer?: ReactNode; className?: string }) {
  return (
    <section className={clsx("flex flex-col rounded-[14px] border border-line bg-card px-6 py-5", className)}>
      <h2 className="mb-1.5 text-base font-medium">{title}</h2>
      {children}
      {footer && <p className="mt-auto pt-3 text-xs text-text2">{footer}</p>}
    </section>
  );
}

export function InfoRow({ label, value, source, mono = false, labelWidth = 150 }: {
  label: string;
  value: ReactNode;
  source?: string;
  mono?: boolean;
  labelWidth?: number;
}) {
  // Phones: the label sits above the value, so an IP or a MAC keeps the whole width. Mono values wrap only at spaces,
  // never in the middle of an address.
  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b border-line py-2.5 sm:grid-cols-[var(--lw)_minmax(0,1fr)_auto]"
      style={{ "--lw": `${labelWidth}px` } as CSSProperties}
    >
      <span className="col-span-2 text-[13px] text-text2 sm:col-span-1">{label}</span>
      <span className={clsx("min-w-0 text-sm", mono ? "font-mono" : "break-words", source === undefined && "col-span-2 sm:col-span-1")}>{value}</span>
      {source !== undefined && (
        <span className="whitespace-nowrap rounded-md border border-line2 px-1.5 py-px text-xs text-text2">{source}</span>
      )}
    </div>
  );
}

export function StatCard({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-[14px] border border-line bg-card px-5 py-[18px]">
      <span className="text-[13px] text-text2">{label}</span>
      <span className={clsx("font-mono text-[28px] font-medium leading-none", tone)}>{value}</span>
      {note && <span className="text-xs text-text2">{note}</span>}
    </div>
  );
}
