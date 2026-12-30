import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChannelDeliveryStatus, failingNow } from "@/components/channel-delivery";

const OK = "2026-10-01T10:00:00+00:00";
const KO = "2026-10-01T11:00:00+00:00";

describe("failingNow", () => {
  it("is true only when the last outcome is a failure", () => {
    expect(failingNow(undefined)).toBe(false);
    expect(failingNow({ last_success_at: OK, last_failure_at: null, last_error: null })).toBe(false);
    expect(failingNow({ last_success_at: OK, last_failure_at: KO, last_error: "boom" })).toBe(true);
    expect(failingNow({ last_success_at: KO, last_failure_at: OK, last_error: "boom" })).toBe(false);
    expect(failingNow({ last_success_at: null, last_failure_at: OK, last_error: "boom" })).toBe(true);
  });
});

describe("ChannelDeliveryStatus", () => {
  it("shows never for a channel that never sent", () => {
    render(<ChannelDeliveryStatus status={{ last_success_at: null, last_failure_at: null, last_error: null }} />);
    expect(screen.getByLabelText("Delivery status").textContent).toBe("Last deliverednever" + "Last failurenever");
  });

  it("shows the times in the configured zone and the last error", () => {
    render(<ChannelDeliveryStatus status={{ last_success_at: OK, last_failure_at: KO, last_error: "401 unauthorized" }} />);
    const text = screen.getByLabelText("Delivery status").textContent;
    expect(text).toContain("01/10 12:00");
    expect(text).toContain("01/10 13:00 · 401 unauthorized");
  });
});
