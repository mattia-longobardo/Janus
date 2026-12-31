"use client";

import { SelectField, Switch, TextField } from "@/components/kit/basics";
import { SecretField } from "@/components/settings/parts";
import { useT, type T } from "@/lib/i18n";
import { isKey } from "@/lib/i18n/messages";
import type { ConfigFormProps, JsonSchemaProperty } from "@/providers/types";

// `X | None` fields arrive as anyOf: the first non-null branch says what to draw.
function shape(prop: JsonSchemaProperty): { type?: string; enum?: string[] } {
  const branch = prop.anyOf?.find((b) => b.type !== "null");
  return { type: prop.type ?? branch?.type, enum: prop.enum ?? branch?.enum };
}

/** Our words for the fields we know; the schema's own (English) for those of a new provider. */
function words(name: string, prop: JsonSchemaProperty, t: T): { label: string; hint?: string } {
  const label = `settings.field.${name}`;
  const hint = `settings.fieldHint.${name}`;
  return { label: isKey(label) ? t(label) : (prop.title ?? name), hint: isKey(hint) ? t(hint) : prop.description };
}

// A form drawn from the provider's config schema, so a new provider needs no UI code. Secrets come in as booleans
// (set or not); `onChange` receives only the field that changed. For a secret `undefined` leaves the saved value and
// "" clears it; an emptied number sends null, which puts the default back.
export function GenericConfigForm({ schema, secretFields, value, onChange, savedSecrets, again }: ConfigFormProps) {
  const t = useT();
  const fields = Object.entries(schema.properties).map(([name, prop]) => ({ name, prop, ...shape(prop), ...words(name, prop, t) }));
  const current = (name: string, prop: JsonSchemaProperty) => (value[name] !== undefined ? value[name] : prop.default); // null = back to the default
  return (
    <>
      <div className="fgrid">
        {fields.filter((f) => f.type !== "boolean" || secretFields.includes(f.name)).map(({ name, prop, type, enum: options, label, hint }) => {
          const set = (next: unknown) => onChange({ [name]: next });
          if (secretFields.includes(name)) {
            const saved = value[name];
            return <SecretField key={name} label={label} hint={hint} isSet={savedSecrets ? savedSecrets.includes(name) : saved === true} value={typeof saved === "string" ? saved : undefined} onChange={set} again={again} />;
          }
          const now = current(name, prop);
          if (options) {
            return (
              <SelectField key={name} label={label} hint={hint} value={String(now ?? "")} onChange={(e) => set(e.target.value)}>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
              </SelectField>
            );
          }
          const numeric = type === "integer" || type === "number";
          return (
            <TextField
              key={name}
              label={label}
              hint={hint}
              className="num"
              type={numeric ? "number" : name === "url" ? "url" : "text"}
              step={type === "integer" ? 1 : undefined}
              pattern={prop.pattern}
              required={schema.required?.includes(name)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={now === undefined || now === null ? "" : String(now)}
              onChange={(e) => set(numeric ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)}
            />
          );
        })}
      </div>
      {fields.filter((f) => f.type === "boolean" && !secretFields.includes(f.name)).map(({ name, prop, label, hint }) => (
        <Switch key={name} label={label} hint={hint} checked={Boolean(current(name, prop))} onChange={(next) => onChange({ [name]: next })} />
      ))}
    </>
  );
}
