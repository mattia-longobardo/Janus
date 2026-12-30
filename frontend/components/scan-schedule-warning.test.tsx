import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScanScheduleWarning, scansOffEverywhere } from "@/components/scan-schedule-warning";

describe("scansOffEverywhere", () => {
  it("is true only when every group has scans off", () => {
    expect(scansOffEverywhere([{ scan_enabled: false }, { scan_enabled: false }])).toBe(true);
    expect(scansOffEverywhere([{ scan_enabled: false }, { scan_enabled: true }])).toBe(false);
  });

  it("says nothing before groups exist or load", () => {
    expect(scansOffEverywhere([])).toBe(false);
    expect(scansOffEverywhere(undefined)).toBe(false);
  });
});

describe("ScanScheduleWarning", () => {
  it("renders the warning when scans are off everywhere", () => {
    render(<ScanScheduleWarning groups={[{ scan_enabled: false }]} />);
    expect(screen.getByRole("status").textContent).toContain("Scheduled port scans are off in every group");
  });

  it("renders nothing when a group scans", () => {
    expect(render(<ScanScheduleWarning groups={[{ scan_enabled: true }]} />).container.textContent).toBe("");
  });
});
