"use client";

import clsx from "clsx";
import type { ReactNode } from "react";

import { Btn } from "@/components/kit/basics";
import { Icon, type UiName } from "@/components/icons";
import { useT } from "@/lib/i18n";

/** Loading: rows with their real height, announced once. */
export function Skeleton({ rows = 6 }: { rows?: number }) {
  const t = useT();
  return (
    <div className="skel" role="status" aria-busy="true" aria-label={t("common.loading")}>
      {Array.from({ length: rows }, (_, i) => (
        <div className="skel__r" key={i}><i className="sq" /><span className="col2"><i className="w46" /><i className="w72" /></span></div>
      ))}
    </div>
  );
}

/** Empty: why it is empty and the one useful action. */
export function EmptyState({ icon = "empty", title, text, children }: { icon?: UiName; title: string; text: ReactNode; children?: ReactNode }) {
  return (
    <div className="state">
      <Icon name={icon} />
      <h2>{title}</h2>
      <p>{text}</p>
      {children && <div className="acts">{children}</div>}
    </div>
  );
}

/** Blocking error: takes the place of the list. */
export function ErrorState({ title, text, onRetry }: { title: string; text: ReactNode; onRetry?: () => void }) {
  const t = useT();
  return (
    <div className="state state--err" role="alert">
      <Icon name="warning" />
      <h2>{title}</h2>
      <p>{text}</p>
      {onRetry && <div className="acts"><Btn kind="primary" onClick={onRetry}>{t("common.retry")}</Btn></div>}
    </div>
  );
}

/** Partial error or warning: sits above data that stays visible. */
export function Banner({ tone = "down", title, children, action }: { tone?: "down" | "wait"; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={clsx("banner", tone === "wait" && "banner--wait")} role={tone === "down" ? "alert" : "status"}>
      <div><b>{title}</b>{children && <p>{children}</p>}</div>
      {action}
    </div>
  );
}

export function Note({ tone, children }: { tone?: "warn" | "down"; children: ReactNode }) {
  return <p className={clsx("note", tone && `note--${tone}`)} role={tone === "down" ? "alert" : undefined}>{children}</p>;
}

/** The state of a list: loading, blocking error, or its content (with an error banner over old data). */
export function Loaded<D>({ data, error, onRetry, rows, children }: {
  data: D | undefined; error: string | undefined; onRetry: () => void; rows?: number; children: (data: D) => ReactNode;
}) {
  const t = useT();
  if (data === undefined) return error ? <ErrorState title={t("common.loadError")} text={error} onRetry={onRetry} /> : <Skeleton rows={rows} />;
  return <>{children(data)}</>;
}
