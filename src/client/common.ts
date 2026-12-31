// What every part of the page script shares: its data and texts, loading, tooltips.

import type { ClientData } from "../client-data.ts";
import { escapeHtml } from "../html.ts";
import { stampInstant } from "../time.ts";

export const esc = escapeHtml;

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** A local stamp as milliseconds, for distances on an axis. */
export const ms = (t: string) => stampInstant(t).getTime();

export const data = JSON.parse($("data").textContent ?? "{}") as ClientData;
export const T = data.texts;

/** A data file of the page; a failed request rejects, so the caller can offer a retry. */
export async function load<V>(path: string): Promise<V> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return (await response.json()) as V;
}

/** A failure in `box`, with a button that runs `again`. */
export function failed(box: HTMLElement, again: () => void): void {
  box.innerHTML = `<p class="muted">${esc(T.loadFailed)} <button type="button" class="retry">${esc(T.retry)}</button></p>`;
  box.querySelector("button")?.addEventListener("click", again);
}

/** Whether the visitor allows motion: animations run only then. */
export const moving = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A text with its "{name}" places filled. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (slot, name: string) => String(values[name] ?? slot));

const tip = $("tip");

export function showTip(e: MouseEvent, text: string): void {
  tip.textContent = text;
  tip.style.display = "block";
  tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${e.clientY - 34}px`;
}

export const hideTip = () => {
  tip.style.display = "none";
};

/** Any element with a data-tip shows it while the pointer is over it; the seat chart runs its own. */
export function tooltips(): void {
  document.addEventListener("mousemove", (e) => {
    const el = (e.target as Element).closest<HTMLElement>("[data-tip]");
    if (el?.dataset.tip) showTip(e, el.dataset.tip);
    else if (!(e.target as Element).closest("#seats")) hideTip();
  });
}
