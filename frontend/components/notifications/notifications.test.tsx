import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RulesTable } from "@/components/notifications/rules-table";
import { failingNow, priorityName } from "@/components/notifications/use-notifications";

const RULE = { event_type: "ip.conflict", email: true, gotify: false, priority: 8, default_priority: 8 };

describe("notification rules", () => {
  it("changes one channel of one event and locks the priority without Gotify", () => {
    const onChange = vi.fn();
    render(<RulesTable rules={[RULE] as never} channels={["email", "gotify"]} onChange={onChange} />);
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /Gotify/ }));
    expect(onChange).toHaveBeenCalledWith({ ...RULE, gotify: true });
  });

  it("has a column only for the ready channels", () => {
    render(<RulesTable rules={[RULE] as never} channels={["email"]} onChange={vi.fn()} />);
    expect(screen.queryByRole("columnheader", { name: /Gotify/ })).toBeNull();
  });

  it("names the priorities", () => {
    expect([0, 3, 7, 9, 10].map((n) => priorityName(n).split(".").at(-1))).toEqual(["silent", "low", "normal", "high", "max"]);
  });

  it("fails only when the last outcome is a failure", () => {
    const at = (s: string | null, f: string | null) => failingNow({ last_success_at: s, last_failure_at: f, last_error: null });
    expect(at("2026-01-02T00:00:00Z", "2026-01-01T00:00:00Z")).toBe(false);
    expect(at("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z")).toBe(true);
    expect(at(null, null)).toBe(false);
  });
});
