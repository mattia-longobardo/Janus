"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { DeviceRow } from "@/components/device-row";
import { GroupGlyph, Icon } from "@/components/icons";
import { Status } from "@/components/kit/basics";
import { Sheet } from "@/components/kit/dialogs";
import { useTheme } from "@/components/shell/preferences";
import { useNav } from "@/components/shell/rail";
import { useCanEdit } from "@/lib/can-edit";
import { useDevices } from "@/lib/devices";
import { deviceIp } from "@/lib/format";
import { useI18n, useSetLang, useT } from "@/lib/i18n";
import { matchesDevice } from "@/lib/filter";
import { stateOf } from "@/lib/status";
import { resolvedTheme } from "@/lib/theme";

/** Ctrl/Cmd+K: devices, pages and a few actions. Arrows move through the results, Enter opens. */
export function Palette({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const setLang = useSetLang();
  const canEdit = useCanEdit();
  const [, setTheme] = useTheme();
  const dialog = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [term, setTerm] = useState("");
  const { devices, look } = useDevices();
  const nav = useNav();

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal?.();
  }, []);

  const query = term.trim().toLowerCase();
  const hit = (text: string) => !query || text.toLowerCase().includes(query);
  const go = (href: string) => { dialog.current?.close(); router.push(href); };
  const run = (action: () => void) => { dialog.current?.close(); action(); };

  const found = devices.filter((d) => matchesDevice(d, query)).slice(0, query ? 8 : 4);
  const pages = nav.filter((item) => hit(t(item.label)));
  const other = lang === "it" ? "en" : "it";
  const actions = [
    canEdit && nav.some((i) => i.href === "/guests") && { id: "guest", label: t("shell.action.addGuest"), run: () => router.push("/guests?add=1") },
    canEdit && { id: "group", label: t("shell.action.newGroup"), run: () => router.push("/groups?edit=new") },
    { id: "theme", label: t("shell.action.theme"), run: () => setTheme(resolvedTheme() === "dark" ? "light" : "dark") },
    { id: "lang", label: other === "en" ? "Switch to English" : "Passa a Italiano", lang: other, run: () => setLang(other) },
  ].filter((a): a is { id: string; label: string; lang?: string; run: () => void } => Boolean(a) && hit((a as { label: string }).label));

  function onKey(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const options = Array.from(results.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    if (!options.length) return;
    e.preventDefault();
    const at = options.indexOf(document.activeElement as HTMLElement);
    options[(at + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length].focus();
  }
  const section = (title: string, rows: ReactNode[]) => rows.length > 0 && (
    <div role="group" aria-label={title}><p className="pal__s" aria-hidden="true">{title}</p>{rows}</div>
  );

  return (
    <dialog ref={dialog} className="pal lg" aria-label={t("shell.palette")} onClose={onClose} onKeyDown={onKey} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <form className="pal__in" onSubmit={(e) => { e.preventDefault(); results.current?.querySelector<HTMLElement>('[role="option"]')?.click(); }}>
        <Icon name="search" />
        <input type="search" autoFocus aria-label={t("shell.palette")} placeholder={t("shell.palettePlaceholder")} autoComplete="off" value={term} onChange={(e) => setTerm(e.target.value)} />
        <kbd>Esc</kbd>
      </form>
      <div className="pal__r" ref={results}>
        {found.length + pages.length + actions.length === 0 ? <p className="pal__s" role="status">{t("shell.noResults", { term })}</p> : (
          <div role="listbox" aria-label={t("shell.results")}>
            {section(t("shell.devices"), found.map((d) => (
              <button key={d.id} type="button" role="option" aria-selected={false} onClick={() => go(`/devices/${d.id}`)}>
                <GroupGlyph name={look(d).icon} /><span>{d.name}</span><span className="num muted">{deviceIp(d)}</span><Status state={stateOf(d)}>{t(`common.state.${stateOf(d)}`)}</Status>
              </button>
            )))}
            {section(t("shell.pages"), pages.map((p) => (
              <Link key={p.href} role="option" aria-selected={false} href={p.href} onClick={() => dialog.current?.close()}><Icon name={p.icon} /><span>{t(p.label)}</span></Link>
            )))}
            {section(t("shell.actions"), actions.map((a) => (
              <button key={a.id} type="button" role="option" aria-selected={false} lang={a.lang} onClick={() => run(a.run)}><Icon name="target" /><span>{a.label}</span></button>
            )))}
          </div>
        )}
      </div>
    </dialog>
  );
}

/** Phone search: the whole screen, results while typing. */
export function PhoneSearch({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [term, setTerm] = useState("");
  const { devices, look } = useDevices();
  const query = term.trim().toLowerCase();
  const found = devices.filter((d) => matchesDevice(d, query)).slice(0, query ? 20 : 6);
  return (
    <Sheet title={t("common.search")} onClose={onClose} full>
      <div className="srch srch--in">
        <label>
          <Icon name="search" /><span className="vh">{t("common.search")}</span>
          <input type="search" autoFocus enterKeyHint="search" autoComplete="off" placeholder={t("shell.searchPlaceholder")} value={term} onChange={(e) => setTerm(e.target.value)} />
        </label>
      </div>
      <div aria-live="polite">
        {found.length > 0 ? <p className="sec__f">{query ? t("common.results", { n: found.length }) : t("shell.devices")}</p> : (
          <div className="empty"><h2>{t("shell.noResultsTitle")}</h2><p>{t("shell.noResults", { term })}</p></div>
        )}
      </div>
      {found.length > 0 && <ul className="list" onClick={(e) => (e.target as HTMLElement).closest("a") && onClose()}>{found.map((d) => <DeviceRow key={d.id} device={d} look={look(d)} />)}</ul>}
    </Sheet>
  );
}
