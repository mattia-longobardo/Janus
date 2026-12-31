"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Btn } from "@/components/kit/basics";
import { DesktopPage, NavRow, PhonePage } from "@/components/kit/page";
import { ChannelsSection } from "@/components/settings/channels";
import { EnforcementSection } from "@/components/settings/enforcement";
import { SettingsForm, type SaveState } from "@/components/settings/form";
import { GeneralSection } from "@/components/settings/general";
import { MaintenanceSection } from "@/components/settings/maintenance";
import { NetworkSection } from "@/components/settings/network";
import { ProvidersSection } from "@/components/settings/providers";
import { asSection, SAVE_ORDER, SECTIONS, type SectionId } from "@/components/settings/sections";
import { SignInSection } from "@/components/settings/sign-in";
import { useFeatures } from "@/lib/features";
import { useT, type T } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import { useSettings } from "@/lib/settings-context";
import type { AppSettings, Features, MaintenanceWindow } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

export function SettingsPage({ unreachable = [] }: { unreachable?: string[] }) {
  return usePhone() ? <Phone unreachable={unreachable} /> : <Desktop unreachable={unreachable} />;
}

function Body({ id, unreachable }: { id: SectionId; unreachable: string[] }) {
  switch (id) {
    case "general": return <GeneralSection />;
    case "network": return <NetworkSection />;
    case "maintenance": return <MaintenanceSection />;
    case "enforcement": return <EnforcementSection />;
    case "providers": return <ProvidersSection />;
    case "channels": return <ChannelsSection />;
    case "users": return <SignInSection unreachable={unreachable} />;
  }
}

function Desktop({ unreachable }: { unreachable: string[] }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const current = useCurrentSection(box);
  const bar = ({ changes, busy, save, reset }: SaveState) => (
    <div className="savebar" hidden={!changes}>
      <span role="status">{changes > 0 && t("common.unsaved", { n: changes })}</span>
      <span className="sp" />
      <Btn onClick={reset} disabled={busy}>{t("common.cancel")}</Btn>
      <Btn kind="primary" busy={busy} onClick={save}>{t("common.save")}</Btn>
    </div>
  );
  return (
    <DesktopPage title={t("shell.settings")}>
      <div className="setl">
        <nav className="setnav" aria-label={t("settings.sections")}>
          {SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`} aria-current={s.id === current ? "true" : undefined}>{t(s.title)}</a>)}
        </nav>
        <div className="sets" ref={box}>
          <SettingsForm order={SAVE_ORDER} bar={bar}>
            {SECTIONS.map((s) => (
              <section key={s.id} className="card" id={s.id} aria-labelledby={`${s.id}-h`}>
                <div className="card__h"><h2 className="card__t" id={`${s.id}-h`}>{t(s.title)}</h2></div>
                <Body id={s.id} unreachable={unreachable} />
              </section>
            ))}
          </SettingsForm>
        </div>
      </div>
    </DesktopPage>
  );
}

/** The last section whose top has passed 30 % of the window. Opening a link to a section keeps it in place while the others load. */
function useCurrentSection(box: React.RefObject<HTMLDivElement | null>): SectionId {
  const asked = asSection(useSearchParams().get("s"));
  const [current, setCurrent] = useState<SectionId>("general");
  useEffect(() => {
    const sync = () => {
      let now: SectionId = "general";
      for (const { id } of SECTIONS) if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < window.innerHeight * 0.3) now = id;
      setCurrent(now);
    };
    window.addEventListener("scroll", sync, { passive: true });
    return () => window.removeEventListener("scroll", sync);
  }, []);
  useEffect(() => {
    const target = asSection(location.hash.slice(1)) ?? asked;
    if (!target || !box.current || typeof ResizeObserver === "undefined") return;
    const follow = new ResizeObserver(() => document.getElementById(target)?.scrollIntoView());
    follow.observe(box.current);
    const stop = () => follow.disconnect();
    const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    events.forEach((e) => window.addEventListener(e, stop, { once: true, passive: true }));
    const timer = window.setTimeout(stop, 3000);
    return () => {
      stop();
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, stop));
    };
  }, [asked, box]);
  return current;
}

function Phone({ unreachable }: { unreachable: string[] }) {
  const t = useT();
  const router = useRouter();
  const id = asSection(useSearchParams().get("s"));
  // A link made for the desktop page (#section) opens the same section here.
  useEffect(() => {
    const target = asSection(location.hash.slice(1));
    if (target && !id) router.replace(`/settings?s=${target}`);
  }, [id, router]);
  if (!id) return <PhoneIndex />;
  const bar = ({ changes, busy, save, reset }: SaveState) => (
    <div className="savem" hidden={!changes}>
      <span role="status">{changes > 0 && t("common.unsaved", { n: changes })}</span>
      <button type="button" className="u" disabled={busy} onClick={reset}>{t("common.cancel")}</button>
      <button type="button" className="s" disabled={busy} aria-busy={busy || undefined} onClick={save}>{t("common.save")}</button>
    </div>
  );
  return (
    <PhonePage key={id} title={t(SECTIONS.find((s) => s.id === id)!.title)} back={{ href: "/settings", label: t("shell.settings") }}>
      <SettingsForm order={SAVE_ORDER} bar={bar}>
        <section className="sec set-m"><div className="list"><Body id={id} unreachable={unreachable} /></div></section>
      </SettingsForm>
    </PhonePage>
  );
}

function PhoneIndex() {
  const t = useT();
  const { settings } = useSettings();
  const { features } = useFeatures();
  const windows = useResource<MaintenanceWindow[]>("/maintenance-windows").data;
  return (
    <PhonePage title={t("shell.settings")} back={{ href: "/more", label: t("shell.more") }}>
      <section className="sec set-m">
        <ul className="list">
          {SECTIONS.map((s) => <NavRow key={s.id} href={`/settings?s=${s.id}`} title={t(s.title)} meta={summary(s.id, t, settings, features, windows)} />)}
        </ul>
      </section>
    </PhonePage>
  );
}

function summary(id: SectionId, t: T, settings: AppSettings, features: Features | null, windows: MaintenanceWindow[] | undefined): string {
  const { dhcp, dns } = features?.providers ?? {};
  switch (id) {
    case "general": return t("settings.sub.general", { zone: settings.timezone, hours: t(settings.time_format === "12h" ? "settings.h12" : "settings.h24") });
    case "network": return [settings.network.subnet, settings.network.sentinel_interface].filter(Boolean).join(" · ");
    case "maintenance": return windows ? t("settings.sub.windows", { n: windows.length }) : "…";
    case "enforcement": return t(settings.sync_mode === "apply" ? "settings.sub.enforceApply" : "settings.sub.enforceDry");
    case "providers": return t("settings.sub.providers", { dhcp: dhcp?.label ?? t("common.none"), dns: dns?.label ?? t("common.none") });
    case "channels": return t("settings.sub.channels", { n: Number(Boolean(features?.notify?.email)) + Number(Boolean(features?.notify?.gotify)) });
    case "users": return t("settings.sub.users");
  }
}
