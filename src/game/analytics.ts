/**
 * The game's analytics sink. M2 has no provider (M8 adds one, with consent): events are dropped,
 * or logged to the console in dev builds with `?analytics=log`.
 */
import { NoopAnalytics, type Analytics, type AnalyticsEvent } from "../core/analytics";

class ConsoleAnalytics implements Analytics {
  track(event: AnalyticsEvent): void {
    console.info("[analytics]", event.name, event.params);
  }
}

export function createAnalytics(): Analytics {
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).get("analytics") === "log") return new ConsoleAnalytics();
  return new NoopAnalytics();
}
