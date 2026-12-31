"use client";

import { useDialogs } from "@/components/kit/dialogs";
import { colorProps } from "@/lib/colors";
import { rangeText } from "@/lib/devices";
import type { Group } from "@/lib/types";

/** Phone: choose a group from a sheet; null when dismissed or when it is already the current one. */
export function useGroupPick() {
  const { pick } = useDialogs();
  return async (title: string, groups: readonly Group[], current: number | null = null): Promise<Group | null> => {
    const options = groups.map((g) => ({ value: String(g.id), label: g.name, small: rangeText(g), lead: <span className="sw" aria-hidden="true" {...colorProps(g.color)} /> }));
    const value = await pick(title, options, current === null ? null : String(current));
    return value === null || value === String(current) ? null : groups.find((g) => String(g.id) === value) ?? null;
  };
}
