import { describe, expect, it } from "vitest";

import { daysLabel, isValid, nowIn, perDay, sameSchedule, slotProblem } from "@/lib/schedule";

const text = { every: "every day", none: "no day", names: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] };

describe("perDay", () => {
  it("cuts an overnight slot at midnight and gives the rest to the next day, Sunday included", () => {
    const days = perDay([{ days: [4, 6], from: "22:00", to: "01:30" }]);
    expect(days[4]).toEqual([[1320, 1440]]);
    expect(days[5]).toEqual([[0, 90]]);
    expect(days[6]).toEqual([[1320, 1440]]);
    expect(days[0]).toEqual([[0, 90]]);
  });

  it("reads equal times as 24 hours and null as always", () => {
    expect(perDay([{ days: [0], from: "08:00", to: "08:00" }]).slice(0, 2)).toEqual([[[480, 1440]], [[0, 480]]]);
    expect(perDay([{ days: [0], from: "00:00", to: "00:00" }]).slice(0, 2)).toEqual([[[0, 1440]], []]);
    expect(perDay(null).every((d) => d[0][1] === 1440)).toBe(true);
  });
});

describe("daysLabel", () => {
  it.each([
    [[0, 1, 2, 3, 4, 5, 6], "every day"], [[], "no day"], [[2], "Wed"], [[5, 6], "Sat, Sun"], [[4, 0, 1, 2, 3], "Mon–Fri"],
    [[6, 0, 1, 2, 3], "Sun–Thu"], [[0, 2, 4], "Mon, Wed, Fri"], [[0, 1, 3], "Mon, Tue, Thu"],
  ])("%j → %s", (days, label) => expect(daysLabel(days, text)).toBe(label));
});

describe("validation", () => {
  it("asks for a day, then for both times, and refuses an empty list", () => {
    expect(slotProblem({ days: [], from: "08:00", to: "09:00" })).toBe("days");
    expect(slotProblem({ days: [1], from: "", to: "09:00" })).toBe("times");
    expect(slotProblem({ days: [1], from: "08:00", to: "08:00" })).toBeNull();
    expect([isValid(null), isValid([])]).toEqual([true, false]);
    expect(isValid(Array.from({ length: 7 }, () => ({ days: [1], from: "08:00", to: "09:00" })))).toBe(false);
  });

  it("compares hours without looking at the order of the days", () => {
    expect(sameSchedule([{ days: [2, 1], from: "08:00", to: "09:00" }], [{ days: [1, 2], from: "08:00", to: "09:00" }])).toBe(true);
    expect(sameSchedule(null, [{ days: [1], from: "08:00", to: "09:00" }])).toBe(false);
  });
});

it("tells the day and the minute in Janus' time zone", () => {
  expect(nowIn("Europe/Rome", new Date("2026-03-01T23:30:00Z"))).toEqual({ day: 0, minute: 30 });
});
