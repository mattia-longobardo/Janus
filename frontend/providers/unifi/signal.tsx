"use client";

import { useT } from "@/lib/i18n";

import { signalLevel } from "./clients";

const HEIGHTS = [4, 8, 12];

/** Bars and a word; `dbm` adds the number. */
export function Signal({ value, dbm = true }: { value: number | null; dbm?: boolean }) {
  const t = useT();
  if (value === null) return <>—</>;
  const { key, bars } = signalLevel(value);
  return (
    <>
      <svg className="sigb" viewBox="0 0 14 12" width="14" height="12" aria-hidden="true">
        {HEIGHTS.map((h, i) => <rect key={h} x={i * 5} y={12 - h} width="4" height={h} rx="1" className={i < bars ? undefined : "no"} />)}
      </svg>
      {t(`network.clients.${key}`)}
      {dbm && <> <span className="muted num">{value} dBm</span></>}
    </>
  );
}
