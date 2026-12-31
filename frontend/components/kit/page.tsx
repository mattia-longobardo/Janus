"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Icon, type UiName } from "@/components/icons";
import { Banner } from "@/components/kit/states";
import { useCanEdit } from "@/lib/can-edit";
import { useFeatures } from "@/lib/features";
import { Title, useT } from "@/lib/i18n";
import type { Key } from "@/lib/i18n";
import { isActive, TABS } from "@/lib/nav";
import { useShell } from "@/lib/shell-context";
import { useFormat } from "@/lib/use-format";

/** Shown on every page when they apply: read-only account, Janus or its network provider not answering. */
export function PageBanners() {
  const t = useT();
  const canEdit = useCanEdit();
  const format = useFormat();
  const { offline } = useShell();
  const { features } = useFeatures();
  const { dhcp, dns } = features?.providers ?? {};
  const down = [dhcp, dns].find((p) => p?.down_since);
  if (canEdit && !offline && !down) return null;
  return (
    <div className="banners">
      {offline && <Banner tone="wait" title={t("common.offlineTitle")}>{t("common.offlineText")}</Banner>}
      {!offline && down?.down_since && (
        <Banner tone="wait" title={t("shell.providerDownTitle", { name: down.label })}>{t(down === dhcp ? "shell.providerDownText" : "shell.dnsDownText", { since: format.dateTime(down.down_since) })}</Banner>
      )}
      {!canEdit && <p className="note" role="status">{t("common.readOnly")}</p>}
    </div>
  );
}

/** Desktop page: title and count, actions on the right, one line of description. `name`: for the browser tab when `title` is not text. */
export function DesktopPage({ title, name, count, actions, description, children, className, header = true }: {
  title: ReactNode; name?: string; count?: ReactNode; actions?: ReactNode; description?: ReactNode; children: ReactNode; className?: string;
  /** false: the page draws its own header (device page). */
  header?: boolean;
}) {
  return (
    <main className={clsx("page", className)} id="content" tabIndex={-1}>
      <Title>{name ?? String(title)}</Title>
      {header && (
        <header className="ph">
          <h1>{title}{count !== undefined && <> <span className="num">{count}</span></>}</h1>
          <span className="sp" />
          {actions}
          {description && <p>{description}</p>}
        </header>
      )}
      <PageBanners />
      {children}
    </main>
  );
}

const TAB_ICON: Record<(typeof TABS)[number], [UiName, Key]> = {
  "/": ["overview", "shell.overview"], "/devices": ["devices", "shell.devices"], "/pending": ["pending", "shell.pending"], "/map": ["map", "shell.mapShort"],
};

function TabBar() {
  const t = useT();
  const pathname = usePathname();
  const pending = useShell().counts?.pending ?? 0;
  const inTabs = TABS.some((href) => isActive(href, pathname));
  return (
    <nav className="m-tabs" aria-label={t("shell.sections")}>
      {TABS.map((href) => (
        <Link key={href} href={href} aria-current={isActive(href, pathname) ? "page" : undefined}>
          <Icon name={TAB_ICON[href][0]} />
          <span>{t(TAB_ICON[href][1])}</span>
          {href === "/pending" && pending > 0 && <span className="badge"><span className="vh">, </span>{pending}<span className="vh"> {t("shell.toDecide")}</span></span>}
        </Link>
      ))}
      <Link href="/more" aria-current={inTabs ? undefined : "page"}><Icon name="more" /><span>{t("shell.more")}</span></Link>
    </nav>
  );
}

/**
 * Phone page: top bar with a compact title that appears when the large one scrolls away, content, then the tab bar or,
 * with `act`, a fixed action bar (push screens).
 */
export function PhonePage({ title, large = true, sub, back, actions, act, children }: {
  title: string;
  /** false: the page draws its own large title and marks it with data-large-title. */
  large?: boolean;
  sub?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  act?: ReactNode;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const big = frame.current?.querySelector("[data-large-title]");
    if (!big || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting), { rootMargin: "-52px 0px 0px 0px" });
    observer.observe(big);
    return () => observer.disconnect();
  }, [large, title]);
  return (
    <div className={clsx("m", act && "has-act")} ref={frame}>
      <Title>{title}</Title>
      <header className={clsx("m-bar", stuck && "is-stuck")}>
        {back && <Link className="ib ib--back" href={back.href}><Icon name="back" /><span>{back.label}</span></Link>}
        <p className="m-bar__t" aria-hidden="true">{title}</p>
        <span className="m-bar__sp" />
        {actions}
      </header>
      <main className="m-main" id="content" tabIndex={-1}>
        {large && <h1 className="m-lt" data-large-title>{title}</h1>}
        {large && sub && <p className="m-sub">{sub}</p>}
        <PageBanners />
        {children}
      </main>
      {act ? <div className="m-act">{act}</div> : <TabBar />}
    </div>
  );
}

/** Phone section: a title, an optional link on its right, then a list or a card. */
export function Section({ title, action, foot, children }: { title?: string; action?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  return (
    <section className="sec">
      {title && <div className="sec__h"><h2>{title}</h2><span className="sp" />{action}</div>}
      {children}
      {foot && <p className="sec__f">{foot}</p>}
    </section>
  );
}

/** Desktop card with its header. */
export function Card({ title, count, action, foot, id, className, children }: {
  title: ReactNode; count?: ReactNode; action?: ReactNode; foot?: ReactNode; id?: string; className?: string; children: ReactNode;
}) {
  return (
    <section className={clsx("card", className)} id={id}>
      <div className="card__h"><h2 className="card__t">{title}{count !== undefined && <span className="num muted"> {count}</span>}</h2><span className="sp" />{action}</div>
      {children}
      {foot && <div className="card__f2">{foot}</div>}
    </section>
  );
}

/** Phone list row: name and value. */
export function KvRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <li className="row row--kv"><span className="row__k">{label}</span><span className="row__v">{children}</span></li>;
}

/** Phone list row that opens something. */
export function NavRow({ href, onClick, icon, title, meta, value, lead }: {
  href?: string; onClick?: () => void; icon?: UiName; title: ReactNode; meta?: ReactNode; value?: ReactNode; lead?: ReactNode;
}) {
  const inner = (
    <>
      {lead ?? (icon && <span className="lead"><Icon name={icon} /></span>)}
      <span className="row__b"><span className="row__t">{title}</span>{meta && <span className="row__m">{meta}</span>}</span>
      {value && <span className="row__v">{value}</span>}
      <Icon name="chevron" className="chev" />
    </>
  );
  return <li>{href ? <Link className="row" href={href}>{inner}</Link> : <button type="button" className="row" onClick={onClick}>{inner}</button>}</li>;
}
