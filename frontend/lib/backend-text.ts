import { pieces } from "@/lib/i18n/core";
import { backend } from "@/lib/i18n/messages/backend";
import type { T } from "@/lib/i18n";

type Pattern = { regex: RegExp; names: string[]; key: keyof typeof backend; literal: number };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Longest fixed text first, so "x is outside the group range y" wins over "x is outside y". */
const PATTERNS: Pattern[] = (Object.keys(backend) as (keyof typeof backend)[])
  .map((key) => {
    const names: string[] = [];
    const source = pieces(backend[key].en).map((p) => (typeof p === "string" ? escape(p) : (names.push(p.name), "(.+?)"))).join("");
    return { regex: new RegExp(`^${source}$`, "s"), names, key, literal: backend[key].en.length };
  })
  .sort((a, b) => b.literal - a.literal);

/** An API sentence in the UI language; one it does not know comes back as it is. */
export function translateBackend(text: string, t: T): string {
  return translate(text, t) ?? translateParts(text, t);
}

function translate(text: string, t: T): string | null {
  for (const { regex, names, key } of PATTERNS) {
    const match = regex.exec(text);
    if (match) return t(key, Object.fromEntries(names.map((name, i) => [name, match[i + 1]])));
  }
  return null;
}

/** "a: message; b: message": FastAPI validation errors joined by lib/api.ts. */
function translateParts(text: string, t: T): string {
  return text
    .split("; ")
    .map((part) => {
      const known = translate(part, t);
      if (known) return known;
      const cut = part.indexOf(": ");
      const rest = cut > 0 ? translate(part.slice(cut + 2), t) : null;
      return rest ? `${part.slice(0, cut)}: ${rest}` : part;
    })
    .join("; ");
}

