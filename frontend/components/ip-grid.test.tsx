import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { IpGrid, nextIndex } from "@/components/ip-grid";
import { buildCells } from "@/lib/ipplan";

describe("nextIndex", () => {
  it("moves by cell, row and page and stays inside the grid", () => {
    expect(nextIndex("ArrowRight", false, 0, 256)).toBe(1);
    expect(nextIndex("ArrowLeft", false, 0, 256)).toBe(0);
    expect(nextIndex("ArrowDown", false, 3, 256)).toBe(19);
    expect(nextIndex("ArrowUp", false, 3, 256)).toBe(0);
    expect(nextIndex("Home", false, 20, 256)).toBe(16);
    expect(nextIndex("End", false, 20, 256)).toBe(31);
    expect(nextIndex("End", false, 0, 4)).toBe(3);
    expect(nextIndex("Home", true, 200, 256)).toBe(0);
    expect(nextIndex("End", true, 2, 256)).toBe(255);
    expect(nextIndex("PageDown", false, 0, 256)).toBe(64);
    expect(nextIndex("a", false, 0, 256)).toBeNull();
  });
});

describe("IpGrid", () => {
  it("is a grid with one tab stop that follows the arrow keys", () => {
    const cells = buildCells([], [], "192.168.1.1");
    render(<IpGrid label="Addresses" cells={cells} styleOf={() => ({})} titleOf={(c) => c.ip} />);
    const grid = screen.getByRole("grid", { name: "Addresses" });
    expect(screen.getAllByRole("row")).toHaveLength(16);
    expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    const first = screen.getByRole("gridcell", { name: "192.168.1.0" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("gridcell", { name: "192.168.1.16" }));
    fireEvent.keyDown(document.activeElement!, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("gridcell", { name: "192.168.1.31" }));
    expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });
});
