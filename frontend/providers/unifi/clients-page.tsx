"use client";

import { useMemo, useState } from "react";

import { Btn, LinkBtn, SearchBox } from "@/components/kit/basics";
import { DesktopPage, PhonePage } from "@/components/kit/page";
import { Banner, EmptyState, ErrorState, Skeleton } from "@/components/kit/states";
import { LinkFilter } from "@/components/link-filter";
import { settingsHref } from "@/components/settings/sections";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import { useResource } from "@/lib/use-resource";

import { ClientList } from "./client-list";
import { ClientTable } from "./client-table";
import { filterClients, type Connection, type UnifiClient } from "./clients";

/** The live client list of the UniFi controller. */
export function ClientsPage() {
  const t = useT();
  const phone = usePhone();
  const { data, error, reload } = useResource<UnifiClient[]>("/providers/unifi/clients", { refreshMs: 15_000 });
  const [query, setQuery] = useState("");
  const [connection, setConnection] = useState<Connection>("all");
  const rows = useMemo(() => filterClients(data ?? [], query, connection), [data, query, connection]);
  const total = data?.length ?? 0;
  const online = data?.filter((c) => c.online).length ?? 0;
  const clear = () => { setQuery(""); setConnection("all"); };

  const retry = <Btn onClick={() => void reload()}>{t("common.retry")}</Btn>;
  const banner = data && error && <Banner title={t("network.clients.errorTitle")} action={retry}>{t("network.clients.errorOld")}</Banner>;
  const search = <SearchBox value={query} onChange={setQuery} label={t("network.clients.search")} placeholder={t(phone ? "network.clients.placeholderShort" : "network.clients.placeholder")} />;
  const list = !data ? (error ? <ErrorState title={t("network.clients.errorTitle")} text={error} onRetry={() => void reload()} /> : <Skeleton rows={8} />)
    : total === 0 ? <EmptyState title={t("network.clients.empty")} text={t("network.clients.emptyText")} />
    : rows.length === 0 ? <EmptyState icon="search" title={t("network.clients.empty")} text={t("network.clients.noMatch")}><Btn onClick={clear}>{t("map.clearFilters")}</Btn></EmptyState>
    : null;

  if (phone) {
    return (
      <PhonePage title={t("shell.unifiClients")} back={{ href: "/more", label: t("shell.more") }} sub={t("network.clients.aboutShort")}>
        {search}
        <LinkFilter value={connection} onChange={setConnection} />
        {banner}
        {list ?? <ClientList clients={rows} />}
      </PhonePage>
    );
  }
  return (
    <DesktopPage title={t("shell.unifiClients")} count={data ? total : undefined} description={t("network.clients.about")} actions={<LinkBtn href={settingsHref("providers")}>{t("network.providerSettings")}</LinkBtn>}>
      {banner && <div className="banners">{banner}</div>}
      <div className="bar" role="search">
        {search}
        <LinkFilter value={connection} onChange={setConnection} />
        {data && <span className="count num" aria-live="polite">{rows.length === total ? t("network.clients.online", { n: online, total }) : t("network.clients.shown", { n: rows.length, total })}</span>}
      </div>
      <div className="tw" role="region" aria-label={t("shell.unifiClients")} tabIndex={0}>{list ?? <ClientTable clients={rows} />}</div>
    </DesktopPage>
  );
}
