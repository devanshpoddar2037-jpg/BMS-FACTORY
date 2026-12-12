"use client";

import { useActionState, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MapPin } from "lucide-react";
import { Button, Checkbox, Field, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import type { Settings } from "@/db/schema";
import { saveFactorySettings } from "../actions";

export function FactoryForm({ s }: { s: Settings }) {
  const t = useTranslations("settings.factory");
  const td = useTranslations("weekdays");
  const [state, action] = useActionState(saveFactorySettings, undefined);
  const latRef = useRef<HTMLInputElement>(null);
  const lngRef = useRef<HTMLInputElement>(null);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  function useMyLocation() {
    if (!navigator.geolocation) return setGeoMsg(t("geoUnsupported"));
    setLocating(true);
    setGeoMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (latRef.current) latRef.current.value = pos.coords.latitude.toFixed(6);
        if (lngRef.current) lngRef.current.value = pos.coords.longitude.toFixed(6);
        setGeoMsg(t("geoFilled", { accuracy: Math.round(pos.coords.accuracy) }));
        setLocating(false);
      },
      () => {
        setGeoMsg(t("geoDenied"));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  return (
    <form action={action} className="space-y-5 p-4">
      <Field label={t("factoryName")} htmlFor="factoryName">
        <Input id="factoryName" name="factoryName" defaultValue={s.factoryName} required />
      </Field>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-900">{t("location")}</legend>
        <p className="text-xs text-slate-500">{t("locationHint")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("lat")} htmlFor="factoryLat">
            <Input ref={latRef} id="factoryLat" name="factoryLat" inputMode="decimal" defaultValue={s.factoryLat ?? ""} placeholder="22.572645" />
          </Field>
          <Field label={t("lng")} htmlFor="factoryLng">
            <Input ref={lngRef} id="factoryLng" name="factoryLng" inputMode="decimal" defaultValue={s.factoryLng ?? ""} placeholder="88.363892" />
          </Field>
        </div>
        <Button type="button" variant="secondary" onClick={useMyLocation} disabled={locating}>
          <MapPin className="size-4" />
          {locating ? t("locating") : t("useMyLocation")}
        </Button>
        {geoMsg && <p className="text-xs text-slate-600">{geoMsg}</p>}
        <Field label={t("radius")} htmlFor="geofenceRadiusM" hint={t("radiusHint")}>
          <Input id="geofenceRadiusM" name="geofenceRadiusM" type="number" min={25} max={5000} defaultValue={s.geofenceRadiusM} required className="max-w-40" />
        </Field>
        <Checkbox name="allowGpsFallback" defaultChecked={s.allowGpsFallback} label={t("allowFallback")} />
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-900">{t("rules")}</legend>
        <Field label={t("grace")} htmlFor="lateGraceMinutes" hint={t("graceHint")}>
          <Input id="lateGraceMinutes" name="lateGraceMinutes" type="number" min={0} max={240} defaultValue={s.lateGraceMinutes} required className="max-w-40" />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">{t("weeklyOff")}</p>
          <div className="flex flex-wrap gap-3">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <Checkbox key={d} name="weeklyOffDays" value={d} defaultChecked={s.weeklyOffDays.includes(d)} label={td(String(d))} />
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">{t("weeklyOffHint")}</p>
        </div>
      </fieldset>

      <FormMessage state={state} />
      <SubmitButton>{t("save")}</SubmitButton>
    </form>
  );
}
