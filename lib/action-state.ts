/**
 * Shape returned by server actions used with useActionState.
 * `error` / `success` are keys under "errors." / "success." in messages/*.json.
 */
export type ActionState = {
  error?: string;
  success?: string;
  params?: Record<string, string | number>;
  fieldErrors?: Record<string, string>;
  /** Incremented on each successful submit so client forms can reset themselves. */
  nonce?: number;
};

export const fail = (error: string, params?: Record<string, string | number>): ActionState => ({ error, params });
export const ok = (success: string, params?: Record<string, string | number>): ActionState => ({
  success,
  params,
  nonce: Date.now(),
});
