"use client";

import type { ReactNode } from "react";

import { Mark } from "@/components/icons";
import { LangSwitch } from "@/components/shell/preferences";
import { Title, useT } from "@/lib/i18n";

/** Frame of /login and /setup, the same page on desktop and phone. No network data and no 3D before sign-in. */
export function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="auth">
      <Title>{title}</Title>
      <a className="skip" href="#content">{t("shell.skip")}</a>
      <div className="auth__art" aria-hidden="true">
        <svg viewBox="0 0 900 900" preserveAspectRatio="xMidYMid slice">
          <path className="cut" d="M-20 300H240M-20 340H190A20 20 0 0 0 210 320V300M-20 380H150A20 20 0 0 0 170 360V300M640 900V860A20 20 0 0 1 660 840H920M600 900V820A20 20 0 0 1 620 800H920" />
          <g transform="translate(90 90) scale(30)">
            <path className="gate" d="M16 3H21V12A9 9 0 0 1 12 21H11A8 8 0 0 1 3 13H8A3 3 0 0 0 11 16H12A4 4 0 0 0 16 12Z" />
            <path className="gate" d="M3 3H12V8H3Z" />
          </g>
          <path className="live" d="M-20 255H400A90 90 0 0 1 490 345V420A55 55 0 0 1 435 475H-20" />
          <rect className="jack" x="-4" y="243" width="16" height="24" rx="3" />
          <circle className="jack" cx="490" cy="382" r="11" />
          <rect className="jack--off" x="232" y="288" width="16" height="24" rx="3" />
        </svg>
      </div>
      <div className="auth__f">
        <header className="auth__top"><span className="auth__brand"><Mark className="" />Janus</span><LangSwitch long /></header>
        <main id="content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
