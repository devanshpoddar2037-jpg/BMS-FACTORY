"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LogIn, LogOut, MapPin } from "lucide-react";
import { checkIn, checkOut } from "@/app/(app)/attendance/actions";
import type { ActionState } from "@/lib/action-state";
import { Alert, Badge } from "./ui";
import { FormMessage } from "./form-bits";

type Pos = { lat: number; lng: number; accuracy: number | null };
type GeoError = "denied" | "unavailable" | "timeout" | "unsupported";
type GeoResult = { pos: Pos; error?: undefined } | { pos: null; error: GeoError };

function readPosition(options: PositionOptions): Promise<GeoResult> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ pos: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy } }),
      (e) =>
        resolve({
          pos: null,
          error: e.code === e.PERMISSION_DENIED ? "denied" : e.code === e.TIMEOUT ? "timeout" : "unavailable",
        }),
      options,
    );
  });
}

/**
 * Precise GPS first. Indoors (sheds, tanks, concrete) a precise fix often never arrives, so on a
 * timeout or "unavailable" try once more with network/Wi-Fi location, which is quicker and usually
 * still well inside the factory radius. A blocked permission is not retried: it can't succeed.
 */
async function getPosition(): Promise<GeoResult> {
  if (!("geolocation" in navigator)) return { pos: null, error: "unsupported" };
  const first = await readPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  if (first.pos || first.error === "denied") return first;
  return readPosition({ enableHighAccuracy: false, timeout: 15000, maximumAge: 120000 });
}

const geoMessageKey = {
  denied: "geoDenied",
  unavailable: "geoUnavailable",
  timeout: "geoTimeout",
  unsupported: "geoUnsupported",
} as const;

export function CheckInCard({
  state,
  shiftLabel,
  checkInTime,
  checkOutTime,
  status,
}: {
  state: "out" | "in" | "done";
  shiftLabel: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  status: "present" | "late" | "absent" | "on_leave" | null;
}) {
  const t = useTranslations("checkin");
  const ta = useTranslations("attendanceStatus");
  const [pending, start] = useTransition();
  const [phase, setPhase] = useState<"idle" | "locating" | "saving">("idle");
  const [result, setResult] = useState<ActionState | undefined>();
  const [geoError, setGeoError] = useState<GeoError | null>(null);

  function run(kind: "in" | "out") {
    setResult(undefined);
    setGeoError(null);
    start(async () => {
      setPhase("locating");
      const { pos, error } = await getPosition();
      setPhase("saving");
      const r = kind === "in" ? await checkIn(pos) : await checkOut(pos);
      setResult(r);
      // Tell people why their location wasn't used, whether or not the check-in went through.
      setGeoError(error ?? null);
      setPhase("idle");
    });
  }

  const busyLabel = phase === "locating" ? t("locating") : t("saving");

  return (
    <section className="on-dark bg-slate-900 p-5 text-white">
      <div className="mb-5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="display text-xl">{t("title")}</h2>
          <p className="figure mt-1 text-sm font-medium text-white/60">{shiftLabel ?? t("noShift")}</p>
        </div>
        {status && <Badge tone={status === "late" ? "amber" : status === "absent" ? "red" : status === "on_leave" ? "purple" : "green"}>{ta(status)}</Badge>}
      </div>

      {(checkInTime || checkOutTime) && (
        <dl className="mb-5 grid grid-cols-2 border-y border-white/20">
          <div className="py-3 pr-3">
            <dt className="text-sm text-white/60">{t("in")}</dt>
            <dd className="figure whitespace-nowrap text-[clamp(1.5rem,7vw,2.25rem)]">{checkInTime ?? "—"}</dd>
          </div>
          <div className="border-l border-white/20 py-3 pl-4">
            <dt className="text-sm text-white/60">{t("out")}</dt>
            <dd className="figure whitespace-nowrap text-[clamp(1.5rem,7vw,2.25rem)]">{checkOutTime ?? "—"}</dd>
          </div>
        </dl>
      )}

      {state === "out" && (
        <button
          type="button"
          className="flex h-20 w-full items-center justify-between bg-signal px-5 text-2xl font-bold [font-stretch:112%] hover:bg-signal-dark disabled:opacity-60"
          disabled={pending}
          onClick={() => run("in")}
        >
          {pending ? busyLabel : t("checkIn")}
          <LogIn className="size-7" aria-hidden />
        </button>
      )}
      {state === "in" && (
        <button
          type="button"
          className="flex h-20 w-full items-center justify-between bg-white px-5 text-2xl font-bold text-slate-900 [font-stretch:112%] hover:bg-slate-100 disabled:opacity-60"
          disabled={pending}
          onClick={() => run("out")}
        >
          {pending ? busyLabel : t("checkOut")}
          <LogOut className="size-7" aria-hidden />
        </button>
      )}
      {state === "done" && <p className="border border-white/25 px-4 py-4 text-[15px] font-medium">{t("doneForToday")}</p>}

      {state !== "done" && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-white/60">
          <MapPin className="size-4" aria-hidden /> {t("locationNote")}
        </p>
      )}
      {result && (
        <div className="mt-4 space-y-2">
          <FormMessage state={result} />
          {geoError && (
            <Alert tone="amber">
              <span className="block">{t(geoMessageKey[geoError])}</span>
              {result.success && <span className="mt-1 block font-normal">{t("flaggedNote")}</span>}
            </Alert>
          )}
        </div>
      )}
    </section>
  );
}
