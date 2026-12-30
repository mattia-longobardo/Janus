"use client";

import { Plus } from "lucide-react";
import { Fragment, useState, type FormEvent } from "react";

import { GuestExpiry } from "@/components/guest-expiry";
import { RowMenu } from "@/components/row-menu";
import { Badge, Button, Card, EmptyState, Field, Led, Notice, PageHeader, SkeletonRows, TH, inputClass } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { formatDateTime } from "@/lib/format";
import { describeExpiry, newGuestExpiry, sortGuests } from "@/lib/guests";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { ExpiryInput, Guest, GuestRules } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { useNarrow } from "@/lib/use-media";
import { useResource } from "@/lib/use-resource";

type Message = { tone: "success" | "error"; text: string };

export default function GuestsPage() {
  const { settings } = useSettings();
  const { features } = useFeatures();
  const guestsRes = useResource<Guest[]>("/guests", { refreshMs: 30_000 });
  const rulesRes = useResource<GuestRules>("/guests/settings");
  const now = useNow(30_000);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState<Message>();
  const guests = sortGuests(guestsRes.data ?? []);
  const narrow = useNarrow();
  const online = guests.filter((g) => g.online).length;
  // Without a pool a provider with a quarantine range hands guests a quarantine address, which has no gateway.
  const poolMissing = features?.guests?.pool === false && hasCapability(features, "dhcp", "quarantine");

  async function remove(g: Guest) {
    if (!window.confirm(`Remove ${g.name}? If it is still connected it will show up again in Pending.`)) return;
    try {
      await api.del(`/guests/${g.id}`);
      setNotice({ tone: "success", text: `${g.name} removed.` });
      await guestsRes.reload();
    } catch (err) {
      setNotice({ tone: "error", text: errorText(err) });
    }
  }

  const actions = (g: Guest) => (
    <RowMenu
      label={`Actions for ${g.name}`}
      items={[
        { label: `Change expiry for ${g.name}`, onSelect: () => setEditing(editing === g.id ? null : g.id) },
        { label: `Remove ${g.name}`, danger: true, onSelect: () => void remove(g) },
      ]}
    />
  );
  const changeExpiry = (g: Guest) => (
    <ChangeExpiry guest={g} rules={rulesRes.data} onDone={done} onCancel={() => setEditing(null)} onError={(text) => setNotice({ tone: "error", text })} />
  );

  async function done(text: string) {
    setNotice({ tone: "success", text });
    setAdding(false);
    setEditing(null);
    await guestsRes.reload();
  }

  return (
    <>
      <PageHeader
        title="Guests"
        subtitle="No fixed IP; each guest is removed when it expires."
        facts={[
          { label: "Guests", value: guests.length, mono: true },
          { label: "Online", value: online, mono: true },
        ]}
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            Add guest
          </Button>
        }
      />
      {poolMissing && <Notice>Set a guest pool in Groups → Guests, otherwise guests get quarantine addresses without internet.</Notice>}
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {guestsRes.error && <Notice tone="error">{guestsRes.error}</Notice>}
      {adding && (
        <AddGuest rules={rulesRes.data} onDone={done} onCancel={() => setAdding(false)} onError={(text) => setNotice({ tone: "error", text })} />
      )}
      <Card className="min-w-0 overflow-hidden">
        {guestsRes.loading && guests.length === 0 ? (
          <SkeletonRows rows={4} label="Loading guests" />
        ) : guests.length === 0 ? (
          <EmptyState title="No guests">Add one by MAC, or approve a pending device as a guest.</EmptyState>
        ) : narrow ? (
          // Phones: one block per guest, IP in view, actions behind the row menu (bug #4: the table spilled 350 px).
          <ul aria-label="Guests">
            {guests.map((g) => (
              <li key={g.id} className="border-b border-line last:border-0">
                <div className="grid min-h-[60px] grid-cols-[8px_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-0.5 py-2 pl-4 pr-2">
                  <Led state={g.online ? "on" : "off"} label={g.online ? "Online" : "Offline"} />
                  <span className="truncate font-medium">{g.name}</span>
                  <span className="whitespace-nowrap font-mono text-[13px]">{g.last_ip ?? "no IP"}</span>
                  <span className="row-span-2">{actions(g)}</span>
                  <span className="col-start-2 col-end-4 truncate text-[13px] text-text2">
                    Expires {describeExpiry(g, new Date(now), settings.time_format, settings.timezone)}
                  </span>
                </div>
                {editing === g.id && <div className="border-t border-line bg-card2 px-4 py-3">{changeExpiry(g)}</div>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm [&_td]:whitespace-nowrap">
              <thead>
                <tr className="border-b border-line">
                  {["Name", "MAC", "Last IP", "Status", "Guest since", "Expires"].map((label) => (
                    <th key={label} scope="col" className={TH}>
                      {label}
                    </th>
                  ))}
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {guests.map((g) => (
                  <Fragment key={g.id}>
                    <tr className="border-b border-line hover:bg-card2">
                      <td className="px-4 py-2.5 font-medium">{g.name}</td>
                      <td className="px-4 py-2.5 font-mono text-[13px] text-text2">{g.mac ?? "no MAC"}</td>
                      <td className="px-4 py-2.5 font-mono text-[13px]">{g.last_ip ?? "no IP"}</td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2 text-text2">
                          <Led state={g.online ? "on" : "off"} />
                          {g.online ? "Online" : "Offline"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[13px] text-text2">{formatDateTime(g.guest_since, settings.timezone, settings.time_format)}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className="flex items-center gap-2"
                          title={g.effective_expires_at ? formatDateTime(g.effective_expires_at, settings.timezone, settings.time_format) : undefined}
                        >
                          {describeExpiry(g, new Date(now), settings.time_format, settings.timezone)}
                          {g.expiry_source === "global" && <Badge>default</Badge>}
                          {g.expiry_source === "inactive" && <Badge>if idle</Badge>}
                        </span>
                      </td>
                      <td className="px-2 py-1 text-right">{actions(g)}</td>
                    </tr>
                    {editing === g.id && (
                      <tr className="border-b border-line bg-card2">
                        <td colSpan={7} className="px-4 py-3">
                          {changeExpiry(g)}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {guests.some((g) => g.expiry_source === "inactive") && (
        <p className="mt-3 text-xs text-text2">&ldquo;if idle&rdquo;: the date moves forward while the guest stays active.</p>
      )}
    </>
  );
}

function AddGuest({
  rules,
  onDone,
  onCancel,
  onError,
}: {
  rules?: GuestRules;
  onDone: (text: string) => Promise<void>;
  onCancel: () => void;
  onError: (text: string) => void;
}) {
  const [mac, setMac] = useState("");
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState<ExpiryInput>({});
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post("/guests", { mac: mac.trim(), name: name.trim(), ...newGuestExpiry(expiry) });
      await onDone(`${name.trim()} added as a guest.`);
    } catch (err) {
      onError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mb-5 p-6">
      <form onSubmit={save} className="flex flex-col gap-4">
        <h2 className="text-base font-medium">Add guest</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="MAC address">
            <input className={`${inputClass} font-mono`} spellCheck={false} value={mac} onChange={(e) => setMac(e.target.value)} required />
          </Field>
          <Field label="Name">
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={64} />
          </Field>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-text2">Expires</span>
          <GuestExpiry rules={rules} onChange={setExpiry} />
        </div>
        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" aria-label="Save guest" disabled={busy}>
            Add guest
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ChangeExpiry({
  guest,
  rules,
  onDone,
  onCancel,
  onError,
}: {
  guest: Guest;
  rules?: GuestRules;
  onDone: (text: string) => Promise<void>;
  onCancel: () => void;
  onError: (text: string) => void;
}) {
  const [expiry, setExpiry] = useState<ExpiryInput>({});
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await api.patch(`/guests/${guest.id}`, expiry);
      await onDone(`Expiry updated for ${guest.name}.`);
    } catch (err) {
      onError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <GuestExpiry value={guest} rules={rules} onChange={setExpiry} />
      <span className="flex gap-2">
        <Button variant="ghost" className="h-9" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" className="h-9" aria-label="Save expiry" disabled={busy || Object.keys(expiry).length === 0} onClick={() => void save()}>
          Save
        </Button>
      </span>
    </div>
  );
}
