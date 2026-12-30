"use client";

import clsx from "clsx";

import { formatDateTime } from "@/lib/format";
import { useSettings } from "@/lib/settings-context";
import type { ChannelDelivery } from "@/lib/types";

/** True when the most recent outcome of the channel is a failure. */
export function failingNow(status: ChannelDelivery | undefined): boolean {
  if (!status?.last_failure_at) return false;
  return !status.last_success_at || Date.parse(status.last_failure_at) > Date.parse(status.last_success_at);
}

/** Last successful delivery and last failure (with its error) of one notification channel. */
export function ChannelDeliveryStatus({ status }: { status: ChannelDelivery | undefined }) {
  const { settings } = useSettings();
  const when = (iso: string | null) => (iso ? formatDateTime(iso, settings.timezone, settings.time_format) : "never");
  const failing = failingNow(status);
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]" aria-label="Delivery status">
      <dt className="text-muted">Last delivered</dt>
      <dd className="font-mono text-text2">{when(status?.last_success_at ?? null)}</dd>
      <dt className="text-muted">Last failure</dt>
      <dd className={clsx("min-w-0 break-words font-mono", failing ? "text-bad" : "text-text2")}>
        {when(status?.last_failure_at ?? null)}
        {status?.last_failure_at && status.last_error ? ` · ${status.last_error}` : ""}
      </dd>
    </dl>
  );
}
