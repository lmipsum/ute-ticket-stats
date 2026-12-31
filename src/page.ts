import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { compile } from "sass";
import { clientData, type DataFile } from "./client-data.ts";
import type { Config } from "./config.ts";
import type { PageData } from "./data.ts";
import { escapeHtml } from "./html.ts";
import { renderBody } from "./render.ts";
import type { Seller } from "./sellers.ts";

const asset = (name: string) => readFile(new URL(`./page/${name}`, import.meta.url), "utf8");

/** JSON that can sit inside a script element: "</" would end it early. */
export const scriptJson = (value: unknown) => JSON.stringify(value).replaceAll("</", "<\\/");

/** The minified client script. */
export async function clientScript(): Promise<string> {
  const result = await build({
    entryPoints: [fileURLToPath(new URL("./client/main.ts", import.meta.url))],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2022",
    write: false,
    legalComments: "none",
  });
  return result.outputFiles[0]?.text.trim() ?? "";
}

/**
 * The whole page and the data files it loads: the shell's slots filled in one pass, so a value is
 * never read as a slot.
 */
export async function renderPage(
  data: PageData,
  config: Config,
  script: string,
  sellers: Readonly<Record<string, Seller>> = {},
): Promise<{ html: string; files: DataFile[] }> {
  const shell = await asset("page.html");
  const style = compile(fileURLToPath(new URL("./page/page.scss", import.meta.url)), {
    style: "compressed",
  }).css;
  const client = clientData(data, config, sellers);
  const slots: Record<string, string> = {
    language: config.language,
    title: escapeHtml(config.title),
    // The colour was checked as #rrggbb when the configuration was read.
    style: `<style>:root{--team:${config.color}}${style}</style>`,
    body: renderBody(data, config).text,
    data: `<script type="application/json" id="data">${scriptJson(client.data)}</script>`,
    script: `<script>${script}</script>`,
  };
  return {
    html: shell.replace(/\{\{(\w+)\}\}/g, (slot, name: string) => slots[name] ?? slot),
    files: client.files,
  };
}
