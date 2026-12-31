import { expect, it } from "vitest";

import { EVENT_FAMILIES, familyOf, inKind } from "@/components/events/families";
import { EVENT_TYPES } from "@/lib/event-types.generated";

it("puts every event type in exactly one family", () => {
  expect(EVENT_FAMILIES.flatMap((f) => [...f.types]).sort()).toEqual([...EVENT_TYPES].sort());
});

it("filters by nothing, by family and by exact type", () => {
  expect(inKind("infra.down", "")).toBe(true);
  expect(inKind("infra.down", "services")).toBe(true);
  expect(inKind("infra.down", "security")).toBe(false);
  expect(inKind("infra.down", "infra.up")).toBe(false);
  expect(familyOf("hours.ended")?.id).toBe("hours");
});
