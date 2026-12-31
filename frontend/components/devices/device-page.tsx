"use client";

import { useParams, useSearchParams } from "next/navigation";

import { DesktopDevice } from "@/components/devices/device-desktop";
import { PhoneDevice } from "@/components/devices/device-phone";
import { useDevice, type DeviceTab } from "@/components/devices/use-device";
import { LinkBtn } from "@/components/kit/basics";
import { DesktopPage, PhonePage } from "@/components/kit/page";
import { EmptyState, ErrorState, Skeleton } from "@/components/kit/states";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";

/** One device: overview at /devices/<id>, DNS at /devices/<id>/dns, events at /devices/<id>?tab=events. */
export function DevicePage({ tab: route }: { tab?: DeviceTab }) {
  const { id } = useParams<{ id: string }>();
  return <OneDevice key={id} id={id} route={route} />;
}

function OneDevice({ id, route }: { id: string; route?: DeviceTab }) {
  const t = useT();
  const phone = usePhone();
  const params = useSearchParams();
  const state = useDevice(id);
  const fromMap = params.get("from") === "map";
  const tab = route ?? (params.get("tab") === "events" ? "events" : "info");
  const tabHref = (to: DeviceTab) => {
    const query = new URLSearchParams({ ...(to === "events" && { tab: "events" }), ...(fromMap && { from: "map" }) }).toString();
    return `/devices/${id}${to === "dns" ? "/dns" : ""}${query && `?${query}`}`;
  };
  if (state.device) {
    const Layout = phone ? PhoneDevice : DesktopDevice;
    return <Layout device={state.device} state={state} tab={tab} tabHref={tabHref} fromMap={fromMap} />;
  }
  const body = state.missing
    ? <EmptyState icon="devices" title={t("devices.notFound")} text={t("devices.notFoundText")}><LinkBtn href="/devices">{t("devices.allDevices")}</LinkBtn></EmptyState>
    : state.error ? <ErrorState title={t("common.loadError")} text={state.error} onRetry={() => void state.reload()} /> : <Skeleton rows={7} />;
  return phone
    ? <PhonePage title={t("devices.title")} back={{ href: "/devices", label: t("devices.title") }} large={false}>{body}</PhonePage>
    : <DesktopPage title={t("devices.title")}>{body}</DesktopPage>;
}
