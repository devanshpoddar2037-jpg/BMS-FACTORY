"use client";

import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { Alert, Button } from "./ui";
import type { ActionState } from "@/lib/action-state";

/** Submit button that disables itself and shows a spinner label while the form is sending. */
export function SubmitButton({
  children,
  pendingLabel,
  ...props
}: ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  const t = useTranslations("common");
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending ? (pendingLabel ?? t("saving")) : children}
    </Button>
  );
}

/** Shows an action's error/success message (messages are translation keys). */
export function FormMessage({ state }: { state: ActionState | undefined }) {
  const t = useTranslations();
  if (!state) return null;
  if (state.error) return <Alert tone="red">{t(`errors.${state.error}`, state.params ?? {})}</Alert>;
  if (state.success) return <Alert tone="green">{t(`success.${state.success}`, state.params ?? {})}</Alert>;
  return null;
}

export function fieldError(state: ActionState | undefined, name: string): string | undefined {
  return state?.fieldErrors?.[name];
}
