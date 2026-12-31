import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { EVENT_TYPES } from "@/lib/event-types.generated";
import { LANGS, type Text } from "@/lib/i18n/core";
import { CATALOGS, MESSAGES, translate, type Key } from "@/lib/i18n/messages";

const ROOT = join(import.meta.dirname, "../..");
const files = ["app", "components", "lib", "providers"].flatMap((dir) =>
  (readdirSync(join(ROOT, dir), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => join(ROOT, dir, f)),
);
const forms = (text: Text): readonly string[] => (typeof text === "string" ? [text] : text);
const slots = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort().join();

/** Every string literal of the code, and every template cut before its first value ("common.state." of `common.state.${s}`). */
function literals(file: string) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const strings: string[] = [];
  const heads: string[] = [];
  const visible: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node)) strings.push(node.text);
    if (ts.isTemplateExpression(node)) heads.push(node.head.text);
    if (ts.isJsxText(node) && /\p{L}{2,}/u.test(node.text)) visible.push(node.text.trim());
    if (ts.isJsxAttribute(node) && /^(aria-label|title|placeholder|alt|label|hint|text)$/.test(node.name.getText()) && node.initializer && ts.isStringLiteral(node.initializer) && /\p{L}{2,}/u.test(node.initializer.text)) visible.push(node.initializer.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { strings, heads, visible };
}
const code = files.map((file) => ({ file: relative(ROOT, file), ...literals(file) }));

describe("messages", () => {
  it("keeps every key in the file of its area, once", () => {
    const keys = Object.entries(CATALOGS).flatMap(([area, catalog]) => Object.keys(catalog).map((key) => ({ area, key })));
    expect(keys.filter(({ area, key }) => !key.startsWith(`${area}.`))).toEqual([]);
    expect(keys.length).toBe(Object.keys(MESSAGES).length);
  });

  it.each(LANGS)("has a text for every key in %s", (lang) => {
    const empty = Object.entries(MESSAGES).filter(([, m]) => forms(m[lang]).some((text) => !text.trim())).map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it("uses the same values in both languages", () => {
    const all = (text: Text) => slots(forms(text).join(" "));
    expect(Object.entries(MESSAGES).filter(([, m]) => all(m.en) !== all(m.it)).map(([key]) => key)).toEqual([]);
  });

  it("chooses the plural by n and writes numbers of the language", () => {
    expect(translate("en", "common.devices", { n: 1 })).toBe("1 device");
    expect(translate("it", "common.devices", { n: 1234567 })).toBe("1.234.567 dispositivi");
  });
});

describe("the code", () => {
  const prefixes = Object.keys(CATALOGS).join("|");
  // Names of event types look like keys ("settings.network").
  const events = new Set<string>(EVENT_TYPES);
  const keyLike = new RegExp(`^(${prefixes})\\.[A-Za-z0-9_.]+$`);

  it("asks only for keys that exist", () => {
    const missing = code.flatMap(({ file, strings, heads }) => [
      ...strings.filter((s) => keyLike.test(s) && !events.has(s) && !/\.(tsx?|css|xlsx|csv|png)$/.test(s) && !Object.hasOwn(MESSAGES, s)).map((s) => `${file}: ${s}`),
      ...heads.filter((h) => new RegExp(`^(${prefixes})\\.`).test(h) && !Object.keys(MESSAGES).some((key) => key.startsWith(h))).map((h) => `${file}: ${h}…`),
    ]);
    expect(missing).toEqual([]);
  });

  it("uses every key", () => {
    const strings = new Set(code.filter(({ file }) => !file.startsWith("lib/i18n/messages/")).flatMap((c) => c.strings));
    const heads = code.flatMap((c) => c.heads).filter((h) => h.includes("."));
    const unused = (Object.keys(MESSAGES) as Key[]).filter((key) => !strings.has(key) && !heads.some((h) => key.startsWith(h)) && !key.startsWith("backend."));
    expect(unused.join("\n")).toBe("");
  });

  it("has no visible text outside the messages", () => {
    // Names that are the same in both languages.
    const names = /^(Janus|IP|MAC|DHCP|DNS|Gotify|SMTP|ID|Email|UniFi|Pi-hole|CSV|PNG|Excel|URL|Ctrl K|OIDC|dBm|Esc|·|—)$/;
    expect(code.flatMap(({ file, visible }) => visible.filter((text) => !Object.hasOwn(MESSAGES, text) && !names.test(text.replace(/[:·\s]+$/g, ""))).map((text) => `${file}: ${text}`))).toEqual([]);
  });
});
