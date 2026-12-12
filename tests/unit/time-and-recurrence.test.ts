import { describe, expect, it } from "vitest";
import { addDays, dateRange, daysInMonth, isValidDateStr, localDate, localMinutes, weekdayOf, zonedDateTime } from "@/lib/time";
import { occursOn, type RecurrenceRule } from "@/lib/recurrence";

describe("time helpers (IST)", () => {
  it("converts instants to factory-local dates", () => {
    expect(localDate(new Date("2026-12-11T18:29:00Z"))).toBe("2026-12-11");
    expect(localDate(new Date("2026-12-11T18:31:00Z"))).toBe("2026-12-12");
    expect(localMinutes(new Date("2026-12-11T03:30:00Z"))).toBe(9 * 60);
  });
  it("builds local date-times", () => {
    expect(zonedDateTime("2026-12-12", "09:00").toISOString()).toBe("2026-12-12T03:30:00.000Z");
    expect(zonedDateTime("2026-12-12", "00:05").toISOString()).toBe("2026-12-11T18:35:00.000Z");
  });
  it("does calendar math", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekdayOf("2026-12-13")).toBe(0); // Sunday
    expect(daysInMonth("2028-02-10")).toBe(29);
    expect(dateRange("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(isValidDateStr("2026-02-30")).toBe(false);
    expect(isValidDateStr("2026-02-28")).toBe(true);
  });
});

describe("recurrence", () => {
  const base: RecurrenceRule = { frequency: "daily", weekdays: null, monthDay: null, startDate: "2026-12-01", active: true };
  it("daily from the start date, never when paused", () => {
    expect(occursOn(base, "2026-11-30")).toBe(false);
    expect(occursOn(base, "2026-12-01")).toBe(true);
    expect(occursOn({ ...base, active: false }, "2026-12-05")).toBe(false);
  });
  it("weekly on chosen days", () => {
    const r = { ...base, frequency: "weekly" as const, weekdays: [1, 4] }; // Mon, Thu
    expect(occursOn(r, "2026-12-07")).toBe(true); // Monday
    expect(occursOn(r, "2026-12-10")).toBe(true); // Thursday
    expect(occursOn(r, "2026-12-08")).toBe(false);
  });
  it("monthly clamps to the last day of short months", () => {
    const r = { ...base, frequency: "monthly" as const, monthDay: 31, startDate: "2026-01-01" };
    expect(occursOn(r, "2027-02-28")).toBe(true);
    expect(occursOn(r, "2027-02-27")).toBe(false);
    expect(occursOn(r, "2026-12-31")).toBe(true);
    expect(occursOn({ ...r, monthDay: 15 }, "2026-12-15")).toBe(true);
  });
});
