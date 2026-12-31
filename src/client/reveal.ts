/**
 * Sections, panels and their charts slide and grow into place as they scroll into view. Without
 * this script, or with reduced motion asked for, everything simply shows (see page.css).
 */
import { moving } from "./common.ts";

const REVEAL = "main > h2, .next, .tile, .panel, .sales li, main > .scroll, main > details";
const COUNT_MS = 900;

/** A number counting up from 0 to its own value, easing out. */
function countUp(el: HTMLElement): void {
  const target = Number(el.dataset.count);
  const start = performance.now();
  const step = (now: number) => {
    const p = Math.min((now - start) / COUNT_MS, 1);
    el.textContent = String(Math.round(target * (1 - (1 - p) ** 3)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function revealOnScroll(): void {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          if (moving())
            for (const n of entry.target.querySelectorAll<HTMLElement>("[data-count]")) countUp(n);
          observer.unobserve(entry.target);
        }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  for (const el of document.querySelectorAll(REVEAL)) {
    el.classList.add("reveal");
    observer.observe(el);
  }
}
