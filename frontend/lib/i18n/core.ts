/**
 * UI text in English and Italian. Every text has a key; both languages sit on the same line of a file in
 * messages/, so neither can be forgotten (the type asks for both, messages.test.ts checks the rest).
 *
 * `{name}` is a value. A pair ["one", "other"] is a plural chosen by the value `n`:
 *   "devices.count": { en: ["{n} device", "{n} devices"], it: ["{n} dispositivo", "{n} dispositivi"] }
 */
export type Lang = "en" | "it";
export type Text = string | readonly [one: string, other: string];
export type Message = Readonly<Record<Lang, Text>>;
export type Catalog = Readonly<Record<string, Message>>;
export type Params = Readonly<Record<string, string | number>>;

export const LANGS: readonly Lang[] = ["en", "it"];
export const DEFAULT_LANG: Lang = "en";
/** Cookie, read by the server too: the first paint is already in the right language. */
export const LANG_COOKIE = "janus.lang";
export const LOCALE: Record<Lang, string> = { en: "en-GB", it: "it-IT" };

export function asLang(value: string | null | undefined): Lang {
  return value === "it" ? "it" : DEFAULT_LANG;
}

const PLURALS: Record<Lang, Intl.PluralRules> = { en: new Intl.PluralRules("en"), it: new Intl.PluralRules("it") };
const NUMBERS: Record<Lang, Intl.NumberFormat> = { en: new Intl.NumberFormat("en-GB"), it: new Intl.NumberFormat("it-IT") };
const SLOT = /\{(\w+)\}/g;

export function template(message: Message, lang: Lang, n: unknown): string {
  const text = message[lang];
  if (typeof text === "string") return text;
  return PLURALS[lang].select(Number(n)) === "one" ? text[0] : text[1];
}

export function format(message: Message, lang: Lang, params: Params = {}): string {
  return template(message, lang, params.n).replace(SLOT, (slot, name: string) => {
    const value = params[name];
    return value === undefined ? slot : typeof value === "number" ? NUMBERS[lang].format(value) : value;
  });
}

/** The text cut at its values: ["Hello ", {name: "who"}, "!"]. Used to put elements inside a sentence. */
export function pieces(text: string): (string | { name: string })[] {
  return text.split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const slot = /^\{(\w+)\}$/.exec(part);
    return slot ? { name: slot[1] } : part;
  });
}
