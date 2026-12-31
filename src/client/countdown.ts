// The countdown to the next away match's kickoff, in words, kept current.
import { fill, T } from "./common.ts";

const MINUTE_MS = 60_000;

/** The time left until `at`: days and hours, minutes too on its last day. */
function left(ms: number): string {
  const minutes = Math.floor(ms / MINUTE_MS);
  const parts =
    minutes >= 24 * 60
      ? { days: Math.floor(minutes / 1440), hours: Math.floor((minutes % 1440) / 60) }
      : { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
  const shown = Object.fromEntries(Object.entries(parts).filter(([, v]) => v));
  return new Intl.DurationFormat(T.locale, { style: "long" }).format(
    Object.keys(shown).length ? shown : { minutes: 0 },
  );
}

export function countdown(): void {
  const el = document.querySelector<HTMLElement>(".countdown[data-at]");
  if (!el) return;
  const at = Date.parse(el.dataset.at ?? "");
  const tick = () => {
    const ms = at - Date.now();
    el.textContent = ms > 0 ? fill(T.countdown, { left: left(ms) }) : T.started;
  };
  tick();
  setInterval(tick, MINUTE_MS / 2);
}
