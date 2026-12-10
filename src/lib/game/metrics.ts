/**
 * Gameplay metrics for tuning (plan §10): level win rates, fail → retry,
 * continues and where players leave a level. Website only, through Vercel
 * Analytics custom events; the iPhone app sends nothing.
 */
import { track } from "@vercel/analytics";
import { isNative } from "./native";

type Props = Record<string, string | number | boolean | null>;

export function logEvent(name: "level_end" | "retry" | "continue" | "leave_level", props: Props): void {
  try {
    if (typeof window === "undefined" || isNative()) return;
    track(name, props);
  } catch {
    /* analytics must never break the game */
  }
}
