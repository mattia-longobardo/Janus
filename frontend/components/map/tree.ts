import type { Role, Topology } from "@/lib/map-layout";
import type { Device, MapLink } from "@/lib/types";

export type LinkFilter = "all" | "wired" | "wifi";
export type Uplink = { parentId: string; link: MapLink | null };

/**
 * What each device is plugged into. Wired links follow the topology; from there Wi-Fi links are walked outwards, so
 * there are no loops. `link: null`: network gear without a saved link, drawn under the gateway.
 */
export function uplinks(devices: readonly Device[], links: readonly MapLink[], topo: Topology): Map<string, Uplink> {
  const result = new Map<string, Uplink>();
  const known = new Set(devices.map((d) => d.id));
  for (const [id, parentId] of topo.parent) {
    if (!parentId) continue;
    const joins = (l: MapLink) => (l.source_id === id && l.target_id === parentId) || (l.target_id === id && l.source_id === parentId);
    result.set(id, { parentId, link: links.find((l) => joins(l) && topo.treeLinks.has(l.id)) ?? links.find(joins) ?? null });
  }
  for (const l of links) {
    const at = result.get(l.target_id);
    if (l.kind !== "wifi" || !at || at.link || !topo.depth.has(l.source_id) || ancestors(l.source_id, result).includes(l.target_id)) continue;
    result.set(l.target_id, { parentId: l.source_id, link: l });
  }
  const placed = new Set(topo.depth.keys());
  const queue = [...placed];
  const rest = links.filter((l) => known.has(l.source_id) && known.has(l.target_id));
  while (queue.length) {
    const current = queue.shift()!;
    for (const link of rest) {
      const other = link.source_id === current ? link.target_id : link.target_id === current ? link.source_id : null;
      if (!other || placed.has(other)) continue;
      placed.add(other);
      result.set(other, { parentId: current, link });
      queue.push(other);
    }
  }
  // Links between devices that lead nowhere: the target hangs from the source, once.
  for (const link of rest) {
    if (placed.has(link.target_id) || result.has(link.target_id) || ancestors(link.source_id, result).includes(link.target_id)) continue;
    result.set(link.target_id, { parentId: link.source_id, link });
  }
  return result;
}

export function ancestors(id: string, up: ReadonlyMap<string, Uplink>): string[] {
  const chain: string[] = [];
  for (let at = up.get(id)?.parentId; at && !chain.includes(at); at = up.get(at)?.parentId) chain.push(at);
  return chain;
}

/** The devices a filter keeps, with the chain that connects each of them to the gateway. */
export function visibleIds(
  devices: readonly Device[], up: ReadonlyMap<string, Uplink>, role: ReadonlyMap<string, Role>, filter: { link: LinkFilter; groupId: number | null },
): Set<string> {
  const keep = new Set<string>();
  for (const d of devices) {
    if (role.get(d.id) === "gateway") keep.add(d.id);
    if (filter.groupId !== null && d.group_id !== filter.groupId) continue;
    if (filter.link !== "all" && up.get(d.id)?.link?.kind !== filter.link) continue;
    keep.add(d.id);
    for (const id of ancestors(d.id, up)) keep.add(id);
  }
  return keep;
}

export function childrenOf(devices: readonly Device[], up: ReadonlyMap<string, Uplink>): Map<string, Device[]> {
  const children = new Map<string, Device[]>();
  for (const d of devices) {
    const parentId = up.get(d.id)?.parentId;
    if (parentId) children.set(parentId, [...(children.get(parentId) ?? []), d]);
  }
  return children;
}
