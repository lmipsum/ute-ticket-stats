/** Text made safe for HTML content and quoted attribute values. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Trusted markup, left as it is by `html`. */
export class Markup {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
  toString(): string {
    return this.text;
  }
}

/** Markup the code itself wrote (never text from the data), left unescaped. */
export const raw = (text: string): Markup => new Markup(text);

/**
 * A template literal whose interpolated values are escaped, unless they are Markup (or arrays of
 * it), so a team or match name can never inject markup.
 */
export function html(strings: TemplateStringsArray, ...values: unknown[]): Markup {
  const part = (v: unknown): string =>
    v instanceof Markup ? v.text : Array.isArray(v) ? v.map(part).join("") : escapeHtml(v);
  return new Markup(strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ""), ""));
}
