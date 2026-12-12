"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LogIn, LogOut, MapPin } from "lucide-react";
import { checkIn, checkOut } from "@/app/(app)/attendance/actions";
import type { ActionState } from "@/lib/action-state";
import { Badge, Button, Card } from "./ui";
import { FormMessage } from "./form-bits";

type Pos = { lat: number; lng: number; accuracy: number | null } | null;

function getPosition(): Promise<Pos> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  });
}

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

  function run(kind: "in" | "out") {
    setResult(undefined);
    start(async () => {
      setPhase("locating");
      const pos = await getPosition();
      setPhase("saving");
      const r = kind === "in" ? await checkIn(pos) : await checkOut(pos);
      setResult(r);
      setPhase("idle");
    });
  }

  const busyLabel = phase === "locating" ? t("locating") : t("saving");

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">{t("title")}</p>
          <p className="text-xs text-slate-500">{shiftLabel ?? t("noShift")}</p>
        </div>
        {status && <Badge tone={status === "late" ? "amber" : status === "absent" ? "red" : status === "on_leave" ? "purple" : "green"}>{ta(status)}</Badge>}
      </div>

      {(checkInTime || checkOutTime) && (
        <dl className="mb-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <dt className="text-xs text-slate-500">{t("in")}</dt>
            <dd className="figure text-xl font-medium">{checkInTime ?? "—"}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <dt className="text-xs text-slate-500">{t("out")}</dt>
            <dd className="figure text-xl font-medium">{checkOutTime ?? "—"}</dd>
          </div>
        </dl>
      )}

      {state === "out" && (
        <Button size="lg" variant="primary" className="w-full text-lg" disabled={pending} onClick={() => run("in")}>
          <LogIn className="size-6" />
          {pending ? busyLabel : t("checkIn")}
        </Button>
      )}
      {state === "in" && (
        <Button size="lg" variant="secondary" className="w-full text-lg" disabled={pending} onClick={() => run("out")}>
          <LogOut className="size-6" />
          {pending ? busyLabel : t("checkOut")}
        </Button>
      )}
      {state === "done" && <p className="rounded-lg bg-slate-50 px-3 py-3 text-center text-sm text-slate-700">{t("doneForToday")}</p>}

      {state !== "done" && (
        <p className="mt-2 flex items-center justify-center gap-1 text-xs text-slate-500">
          <MapPin className="size-3.5" /> {t("locationNote")}
        </p>
      )}
      <div className="mt-3">
        <FormMessage state={result} />
      </div>
    </Card>
  );
}
