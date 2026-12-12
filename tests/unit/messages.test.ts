import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

describe("translations", () => {
  it("English and Hindi have exactly the same keys", () => {
    const e = new Set(keys(en));
    const h = new Set(keys(hi));
    expect([...e].filter((k) => !h.has(k))).toEqual([]);
    expect([...h].filter((k) => !e.has(k))).toEqual([]);
  });
  it("placeholders match between languages", () => {
    const get = (o: object, path: string) => path.split(".").reduce<unknown>((a, k) => (a as Record<string, unknown>)[k], o) as string;
    const ph = (s: string) => [...s.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort().join(",");
    const mismatched = keys(en).filter((k) => ph(get(en, k)) !== ph(get(hi, k)));
    expect(mismatched).toEqual([]);
  });
});
