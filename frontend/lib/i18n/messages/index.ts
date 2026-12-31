import { format, type Lang, type Params } from "@/lib/i18n/core";
import { auth } from "@/lib/i18n/messages/auth";
import { backend } from "@/lib/i18n/messages/backend";
import { common } from "@/lib/i18n/messages/common";
import { devices } from "@/lib/i18n/messages/devices";
import { events } from "@/lib/i18n/messages/events";
import { groups } from "@/lib/i18n/messages/groups";
import { guests } from "@/lib/i18n/messages/guests";
import { hours } from "@/lib/i18n/messages/hours";
import { ipplan } from "@/lib/i18n/messages/ipplan";
import { map } from "@/lib/i18n/messages/map";
import { network } from "@/lib/i18n/messages/network";
import { notifications } from "@/lib/i18n/messages/notifications";
import { overview } from "@/lib/i18n/messages/overview";
import { pending } from "@/lib/i18n/messages/pending";
import { settings } from "@/lib/i18n/messages/settings";
import { shell } from "@/lib/i18n/messages/shell";

/** One file per area; every key starts with the name of its file. */
export const CATALOGS = {
  auth, backend, common, devices, events, groups, guests, hours, ipplan, map, network, notifications, overview, pending, settings, shell,
};

export const MESSAGES = {
  ...auth, ...backend, ...common, ...devices, ...events, ...groups, ...guests, ...hours, ...ipplan, ...map, ...network,
  ...notifications, ...overview, ...pending, ...settings, ...shell,
};

export type Key = keyof typeof MESSAGES;

export function translate(lang: Lang, key: Key, params?: Params): string {
  return format(MESSAGES[key], lang, params);
}

export function isKey(key: string): key is Key {
  return Object.hasOwn(MESSAGES, key);
}
