import { describe, expect, it } from "vitest";
import { activeAssignment, checkGeofence, distanceMeters, shiftEnded, statusForCheckIn } from "@/lib/attendance-rules";
import { addDays, zonedDateTime } from "@/lib/time";

const factory = { lat: 22.5726, lng: 88.3639, radius: 200 };

describe("distance & geofence", () => {
  it("computes realistic distances", () => {
    expect(distanceMeters(22.5726, 88.3639, 22.5726, 88.3639)).toBe(0);
    // ~0.001 deg latitude ≈ 111 m
    expect(distanceMeters(22.5726, 88.3639, 22.5736, 88.3639)).toBeGreaterThan(105);
    expect(distanceMeters(22.5726, 88.3639, 22.5736, 88.3639)).toBeLessThan(118);
  });
  it("allows inside, blocks outside", () => {
    expect(checkGeofence({ factory, position: { lat: 22.5730, lng: 88.3641 }, allowFallback: false }).ok).toBe(true);
    const out = checkGeofence({ factory, position: { lat: 22.59, lng: 88.3639 }, allowFallback: true });
    expect(out.ok).toBe(false);
    if (!out.ok && out.reason === "outside") expect(out.distance).toBeGreaterThan(1500);
  });
  it("gives GPS accuracy slack, capped at 100 m", () => {
    const at250 = { lat: 22.5726 + 250 / 111000, lng: 88.3639 };
    expect(checkGeofence({ factory, position: { ...at250, accuracy: 80 }, allowFallback: false }).ok).toBe(true);
    const at350 = { lat: 22.5726 + 350 / 111000, lng: 88.3639 };
    expect(checkGeofence({ factory, position: { ...at350, accuracy: 5000 }, allowFallback: false }).ok).toBe(false);
  });
  it("handles missing GPS per the fallback setting", () => {
    expect(checkGeofence({ factory, position: null, allowFallback: true })).toEqual({ ok: true, distance: null, flagged: true });
    expect(checkGeofence({ factory, position: null, allowFallback: false })).toEqual({ ok: false, reason: "no_gps" });
  });
  it("skips the check when the factory location isn't set", () => {
    const r = checkGeofence({ factory: { lat: null, lng: null, radius: 200 }, position: null, allowFallback: false });
    expect(r).toEqual({ ok: true, distance: null, flagged: false });
  });
});

describe("late marking", () => {
  const day = { id: 1, startTime: "09:00", endTime: "18:00" };
  const night = { id: 2, startTime: "22:00", endTime: "06:00" };
  const at = (iso: string) => new Date(iso);
  it("uses the grace period", () => {
    expect(statusForCheckIn(at("2026-12-10T09:05:00+05:30"), day, 10)).toBe("present");
    expect(statusForCheckIn(at("2026-12-10T09:10:00+05:30"), day, 10)).toBe("present");
    expect(statusForCheckIn(at("2026-12-10T09:11:00+05:30"), day, 10)).toBe("late");
    expect(statusForCheckIn(at("2026-12-10T08:30:00+05:30"), day, 10)).toBe("present");
  });
  it("handles night shifts across midnight", () => {
    expect(statusForCheckIn(at("2026-12-10T21:50:00+05:30"), night, 10)).toBe("present");
    expect(statusForCheckIn(at("2026-12-10T22:30:00+05:30"), night, 10)).toBe("late");
    expect(statusForCheckIn(at("2026-12-11T00:30:00+05:30"), night, 10)).toBe("late");
  });
  it("no shift means present", () => {
    expect(statusForCheckIn(at("2026-12-10T13:00:00+05:30"), null, 10)).toBe("present");
  });
  it("knows when a shift has ended (incl. overnight)", () => {
    const z = (d: string, hm: string) => zonedDateTime(d, hm);
    expect(shiftEnded(day, "2026-12-10", at("2026-12-10T17:59:00+05:30"), z, addDays)).toBe(false);
    expect(shiftEnded(day, "2026-12-10", at("2026-12-10T18:00:00+05:30"), z, addDays)).toBe(true);
    expect(shiftEnded(night, "2026-12-10", at("2026-12-11T05:00:00+05:30"), z, addDays)).toBe(false);
    expect(shiftEnded(night, "2026-12-10", at("2026-12-11T06:01:00+05:30"), z, addDays)).toBe(true);
  });
});

describe("shift assignments", () => {
  const a = [
    { id: 1, shiftId: 10, fromDate: "2026-01-01", toDate: "2026-11-30" },
    { id: 2, shiftId: 20, fromDate: "2026-12-01", toDate: null },
    { id: 3, shiftId: 30, fromDate: "2026-12-10", toDate: "2026-12-12" },
  ];
  it("picks the latest-starting assignment covering the date", () => {
    expect(activeAssignment(a, "2026-11-15")?.shiftId).toBe(10);
    expect(activeAssignment(a, "2026-12-05")?.shiftId).toBe(20);
    expect(activeAssignment(a, "2026-12-11")?.shiftId).toBe(30);
    expect(activeAssignment(a, "2026-12-13")?.shiftId).toBe(20);
    expect(activeAssignment(a, "2025-12-31")).toBeNull();
  });
});
