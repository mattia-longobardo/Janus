import { Notice } from "@/components/ui";
import type { Group } from "@/lib/types";

/** True when groups exist but none runs scheduled port scans (an empty list says nothing yet). */
export function scansOffEverywhere(groups: Pick<Group, "scan_enabled">[] | null | undefined): boolean {
  return Boolean(groups?.length) && groups!.every((g) => !g.scan_enabled);
}

/** Warns that no device gets scheduled port scans: new open ports are found only by "Scan now". */
export function ScanScheduleWarning({ groups }: { groups: Pick<Group, "scan_enabled">[] | null | undefined }) {
  if (!scansOffEverywhere(groups)) return null;
  return (
    <Notice>
      Scheduled port scans are off in every group, so Janus finds new open ports only when you press Scan now on a
      device. Turn on &quot;Scheduled port scans&quot; in a group to scan its devices automatically.
    </Notice>
  );
}
