"use client";

import type { ReactNode } from "react";

import { LinkBtn } from "@/components/kit/basics";
import { DesktopPage, PhonePage } from "@/components/kit/page";
import { EmptyState, Skeleton } from "@/components/kit/states";
import { settingsHref } from "@/components/settings/sections";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import type { Key } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import { providerNav } from "@/lib/provider-status";

/**
 * A provider page opens only while the menu would list it: the provider holds the page's role and offers its
 * capability there. A Pi-hole kept for DNS next to another DHCP provider has no DHCP page.
 */
export function ProviderPageGate({ href, title, name, children }: { href: string; title: Key; name: string; children: ReactNode }) {
  const t = useT();
  const phone = usePhone();
  const { features } = useFeatures();
  if (features !== null && providerNav(features).some((item) => item.href === href)) return <>{children}</>;
  const body = features === null ? <Skeleton rows={6} /> : (
    <EmptyState title={t("network.gateTitle", { name })} text={t("network.gateText", { name })}>
      <LinkBtn href={settingsHref("providers")}>{t("network.openProviders")}</LinkBtn>
    </EmptyState>
  );
  return phone
    ? <PhonePage title={t(title)} back={{ href: "/more", label: t("shell.more") }}>{body}</PhonePage>
    : <DesktopPage title={t(title)}><div className="card">{body}</div></DesktopPage>;
}
