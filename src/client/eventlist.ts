// The event list: newest first, filtered, a page at a time, its months loaded as needed.
import type { EventRow } from "../client-data.ts";
import { shown } from "../time.ts";
import { $, data, esc, failed, fill, load, T } from "./common.ts";

const PAGE_SIZE = 25;

/**
 * The event list: newest first, PAGE_SIZE a page; a page without events has none. Months load as
 * the pages reach them; a filter needs every month, so it loads them all first.
 */
export function eventList(): void {
  if (!document.getElementById("event-rows")) return;
  const fEvent = $<HTMLSelectElement>("fEvent");
  const fSeller = $<HTMLSelectElement>("fSeller");
  const fText = $<HTMLInputElement>("fText");
  const list = $("event-rows");
  const options = (all: string, values: string[], names: Record<string, string> = {}) =>
    `<option value="">${all}</option>${values.map((v) => `<option value="${esc(v)}">${esc(names[v] ?? v)}</option>`).join("")}`;
  fEvent.innerHTML = options(T.allEvents, data.kinds, T.events);
  fSeller.innerHTML = options(
    T.allSellers,
    Object.keys(data.sellers).sort(),
    Object.fromEntries(Object.entries(data.sellers).map(([key, s]) => [key, s.label])),
  );
  /** A ticket site as its icon, named on hover; by its key when it has none. */
  const seller = (key: string) => {
    const s = data.sellers[key];
    return s ? `<img class="site" src="${s.icon}" alt="${esc(s.label)}" title="${esc(s.label)}">` : esc(key);
  };
  const months: (EventRow[] | undefined)[] = data.months.map(() => undefined);
  const total = data.months.reduce((n, m) => n + m.count, 0);
  /** Loads months, newest first, until `rows` rows are at hand (all of them for Infinity). */
  async function loadRows(rows: number): Promise<EventRow[]> {
    const loaded: EventRow[] = [];
    for (const [i, month] of data.months.entries()) {
      if (loaded.length >= rows) break;
      months[i] ??= await load<EventRow[]>(month.file);
      loaded.push(...(months[i] ?? []));
    }
    return loaded;
  }
  let page = 0;
  async function renderEvents(): Promise<void> {
    const q = fText.value.toLowerCase();
    const filtered = Boolean(fEvent.value || fSeller.value || q);
    let rows: EventRow[];
    try {
      rows = await loadRows(filtered ? Number.POSITIVE_INFINITY : (page + 1) * PAGE_SIZE);
    } catch {
      failed(list, () => renderEvents());
      return;
    }
    if (filtered)
      rows = rows.filter(
        (e) =>
          (!fEvent.value || e[1] === fEvent.value) &&
          (!fSeller.value || e[2] === fSeller.value) &&
          (!q || e[3].toLowerCase().includes(q)),
      );
    const count = filtered ? rows.length : total;
    const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
    page = Math.min(page, pages - 1);
    list.innerHTML = rows
      .slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
      .map((e) => {
        const detail = [e[3], T.states[e[4]] ?? e[4], e[5] !== "" ? fill(T.seats, { n: e[5] }) : ""]
          .filter(Boolean)
          .join(" · ");
        return `<li><div class="a"><b>${esc(T.events[e[1]] ?? e[1])}</b><span class="muted">${esc(shown(e[0]))}</span></div><div class="b">${e[2] ? seller(e[2]) : ""}${esc(detail)}</div></li>`;
      })
      .join("");
    $("pageInfo").textContent = fill(T.listInfo, { count, page: page + 1, pages });
    $<HTMLButtonElement>("prev").disabled = page === 0;
    $<HTMLButtonElement>("next").disabled = page >= pages - 1;
  }
  for (const el of [fEvent, fSeller, fText])
    el.addEventListener("input", () => {
      page = 0;
      void renderEvents();
    });
  $("prev").addEventListener("click", () => {
    page--;
    void renderEvents();
  });
  $("next").addEventListener("click", () => {
    page++;
    void renderEvents();
  });
  void renderEvents();
}
