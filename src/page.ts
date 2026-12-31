import { readFile } from "node:fs/promises";
import { build, transform } from "esbuild";
import type { PageData } from "./data.ts";
import { clientData, renderBody } from "./render.ts";

const asset = (name: string) => readFile(new URL(`./page/${name}`, import.meta.url), "utf8");

/** JSON that can sit inside a script element: "</" would end it early. */
export const scriptJson = (value: unknown) => JSON.stringify(value).replaceAll("</", "<\\/");

/** The minified client script. */
export async function clientScript(): Promise<string> {
  const result = await build({
    entryPoints: [new URL("./client/main.ts", import.meta.url).pathname.replace(/^\/(\w:)/, "$1")],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2022",
    write: false,
    legalComments: "none",
  });
  return result.outputFiles[0]?.text.trim() ?? "";
}

/** The whole page: the shell's slots filled in one pass, so a value is never read as a slot. */
export async function renderPage(data: PageData, script: string): Promise<string> {
  const [shell, css] = await Promise.all([asset("page.html"), asset("page.css")]);
  const style = (await transform(css, { loader: "css", minify: true })).code.trim();
  const slots: Record<string, string> = {
    style: `<style>${style}</style>`,
    body: renderBody(data).text,
    data: `<script type="application/json" id="data">${scriptJson(clientData(data))}</script>`,
    script: `<script>${script}</script>`,
  };
  return shell.replace(/\{\{(\w+)\}\}/g, (slot, name: string) => slots[name] ?? slot);
}
