/** Pure rule: does a recurring task template produce a task on a given date? */
import { daysInMonth, weekdayOf } from "./time";

export type RecurrenceRule = {
  frequency: "daily" | "weekly" | "monthly";
  weekdays: number[] | null; // 0 = Sun ... 6 = Sat
  monthDay: number | null; // 1..31
  startDate: string;
  active: boolean;
};

export function occursOn(rule: RecurrenceRule, date: string): boolean {
  if (!rule.active || date < rule.startDate) return false;
  switch (rule.frequency) {
    case "daily":
      return true;
    case "weekly":
      return (rule.weekdays ?? []).includes(weekdayOf(date));
    case "monthly": {
      if (!rule.monthDay) return false;
      // "31st" in a 30-day month falls on the 30th, and so on.
      const target = Math.min(rule.monthDay, daysInMonth(date));
      return Number(date.slice(8, 10)) === target;
    }
  }
}
