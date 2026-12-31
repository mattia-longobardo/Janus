import clsx from "clsx";
import type { ReactNode } from "react";

/** Line icons drawn for Janus: 24x24, 1.8 stroke, no icon library. */
const UI = {
  overview: <><path d="M4 11l8-6 8 6v8H4z" /><path d="M10 19v-5h4v5" /></>,
  map: <><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="12" cy="18" r="2.5" /><path d="M8 7l3 9M16 7l-3 9" /></>,
  devices: <><rect x="4" y="5" width="16" height="10" rx="2" /><path d="M9 19h6" /></>,
  pending: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  guests: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
  ipplan: <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>,
  groups: <><path d="M12 4l8 4-8 4-8-4z" /><path d="M4 12l8 4 8-4" /><path d="M4 16l8 4 8-4" /></>,
  dhcp: <><rect x="3" y="13" width="18" height="6" rx="1.5" /><path d="M7 16h.01M11 16h.01" /><path d="M8 9a5 5 0 0 1 8 0M5.5 6.5a9 9 0 0 1 13 0" /></>,
  wifi: <><path d="M4 9a12 12 0 0 1 16 0M7 12.5a7.5 7.5 0 0 1 10 0M10 16a3 3 0 0 1 4 0" /><path d="M12 19.5h.01" /></>,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  log: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></>,
  search: <><circle cx="11" cy="11" r="6" /><path d="M16 16l4 4" /></>,
  chevron: <path d="M9 6l6 6-6 6" />,
  back: <path d="M15 6l-6 6 6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  trash: <><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></>,
  target: <><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>,
  reset: <><path d="M4 12a8 8 0 1 0 3-6.2" /><path d="M4 4v4h4" /></>,
  theme: <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" /></>,
  more: <><circle cx="6" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18" cy="12" r="1.2" /></>,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  warning: <><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17h.01" /></>,
  empty: <><rect x="4" y="5" width="16" height="12" rx="2" /><path d="M8 21h8M9 9h6M9 12h4" /></>,
  ok: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></>,
  modem: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17" /></>,
  download: <><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></>,
} as const satisfies Record<string, ReactNode>;

export type UiName = keyof typeof UI;

export function Icon({ name, className }: { name: UiName; className?: string }) {
  return (
    <svg className={clsx("ui-svg", className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {UI[name]}
    </svg>
  );
}

/** The icons a group (or the guests) can have: the keys are saved in the database. */
const GROUP = {
  device: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18h2" /></>,
  home: <><path d="M4 11l8-7 8 7v9H4z" /><path d="M10 20v-6h4v6" /></>,
  zap: <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  tv: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 3l4 4 4-4" /></>,
  printer: <><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></>,
  server: <><rect x="3" y="4" width="18" height="7" rx="1.5" /><rect x="3" y="13" width="18" height="7" rx="1.5" /><path d="M7 7.5h.01M7 16.5h.01" /></>,
  wifi: <><path d="M3 9a13 13 0 0 1 18 0M6.5 13a8 8 0 0 1 11 0M10 16.5a3 3 0 0 1 4 0" /><path d="M12 20h.01" /></>,
  router: <><rect x="3" y="13" width="18" height="7" rx="2" /><path d="M7 16.5h.01M11 16.5h.01M17 13V8M13.5 6.5a5 5 0 0 1 7 0" /></>,
  guest: <><circle cx="12" cy="8" r="4" /><path d="M4.5 21a7.5 7.5 0 0 1 15 0" /></>,
} as const satisfies Record<string, ReactNode>;

export type GroupIconKey = keyof typeof GROUP;
export const GROUP_ICON_KEYS = Object.keys(GROUP) as GroupIconKey[];

export function isGroupIcon(key: string | null | undefined): key is GroupIconKey {
  return Boolean(key) && Object.hasOwn(GROUP, key as string);
}

export function GroupGlyph({ name, className }: { name: string | null | undefined; className?: string }) {
  return (
    <svg className={clsx("ico-svg", className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {GROUP[isGroupIcon(name) ? name : "device"]}
    </svg>
  );
}

export function Mark({ className = "mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M16 3H21V12A9 9 0 0 1 12 21H11A8 8 0 0 1 3 13H8A3 3 0 0 0 11 16H12A4 4 0 0 0 16 12Z" />
      <path d="M3 3H12V8H3Z" />
    </svg>
  );
}
