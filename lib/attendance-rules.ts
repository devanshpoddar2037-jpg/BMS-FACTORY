/** Pure attendance rules: geofence distance, shift lookup, late marking. */
import { hmToMinutes, localMinutes, TZ } from "./time";

/** Great-circle distance in metres (Haversine). */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

export type GeoCheck =
  | { ok: true; distance: number | null; flagged: boolean }
  | { ok: false; reason: "outside"; distance: number; radius: number }
  | { ok: false; reason: "no_gps" };

/**
 * Decide whether a check-in/out is allowed.
 *  - factory location not configured: allowed (nothing to check against), not flagged
 *  - no GPS fix: allowed+flagged only if the admin enabled the fallback
 *  - otherwise: must be within the radius. GPS accuracy is added (capped at 100 m) so a
 *    worker standing at the gate with a weak fix isn't wrongly blocked.
 */
export function checkGeofence(input: {
  factory: { lat: number | null; lng: number | null; radius: number };
  position: { lat: number; lng: number; accuracy?: number | null } | null;
  allowFallback: boolean;
}): GeoCheck {
  const { factory, position, allowFallback } = input;
  if (factory.lat == null || factory.lng == null) {
    return { ok: true, distance: null, flagged: false };
  }
  if (!position) {
    return allowFallback ? { ok: true, distance: null, flagged: true } : { ok: false, reason: "no_gps" };
  }
  const distance = distanceMeters(factory.lat, factory.lng, position.lat, position.lng);
  const slack = Math.min(Math.max(position.accuracy ?? 0, 0), 100);
  if (distance <= factory.radius + slack) return { ok: true, distance, flagged: false };
  return { ok: false, reason: "outside", distance, radius: factory.radius };
}

export type ShiftLike = { id: number; startTime: string; endTime: string };
export type AssignmentLike = { shiftId: number; fromDate: string; toDate: string | null; id: number };

/** The assignment active on `date` (latest-starting one wins if they overlap). */
export function activeAssignment<T extends AssignmentLike>(assignments: T[], date: string): T | null {
  const matches = assignments
    .filter((a) => a.fromDate <= date && (a.toDate == null || a.toDate >= date))
    .sort((a, b) => (a.fromDate === b.fromDate ? b.id - a.id : a.fromDate < b.fromDate ? 1 : -1));
  return matches[0] ?? null;
}

/**
 * "late" if the check-in is more than `graceMinutes` after shift start.
 * Handles night shifts: a check-in long before the start (e.g. 01:00 for a 22:00 shift)
 * is treated as belonging to the previous evening's shift and therefore late.
 */
export function statusForCheckIn(checkInAt: Date, shift: ShiftLike | null, graceMinutes: number, tz = TZ): "present" | "late" {
  if (!shift) return "present";
  const start = hmToMinutes(shift.startTime);
  const now = localMinutes(checkInAt, tz);
  // Signed difference in the range [-720, 720): positive = after start.
  let diff = now - start;
  if (diff >= 720) diff -= 1440;
  if (diff < -720) diff += 1440;
  return diff > graceMinutes ? "late" : "present";
}

/** Has the shift that started on `date` ended by `now`? Used before marking someone absent. */
export function shiftEnded(shift: ShiftLike, date: string, now: Date, zoned: (d: string, hm: string) => Date, addDays: (d: string, n: number) => string): boolean {
  const crossesMidnight = hmToMinutes(shift.endTime) <= hmToMinutes(shift.startTime);
  const endDate = crossesMidnight ? addDays(date, 1) : date;
  return now.getTime() >= zoned(endDate, shift.endTime).getTime();
}
