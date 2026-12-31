/**
 * Sections, panels and their charts slide and grow into place as they scroll into view. Without
 * this script, or with reduced motion asked for, everything simply shows (see page.css).
 */
const REVEAL = "main > h2, .tile, .panel, .sales li, main > .scroll, main > details";

export function revealOnScroll(): void {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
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
