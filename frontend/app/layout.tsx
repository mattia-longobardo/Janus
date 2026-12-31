import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import type { ReactNode } from "react";

import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import { serverLang } from "@/lib/i18n/server";
import { LayoutProvider } from "@/lib/layout";
import { looksLikePhone } from "@/lib/user-agent";

const archivo = localFont({
  src: "./fonts/archivo-latin-standard-normal.woff2",
  weight: "100 900",
  variable: "--font-archivo",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

export const metadata: Metadata = {
  description: "Home LAN control",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#EEF3F7" }, { media: "(prefers-color-scheme: dark)", color: "#0D1722" }],
};

const THEME_SCRIPT = `try{var t=localStorage.getItem("janus.theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Set by proxy.ts for every page (CSP nonce); reading it also keeps every page dynamically rendered.
  const [request, lang] = await Promise.all([headers(), serverLang()]);
  return (
    <html lang={lang} suppressHydrationWarning className={archivo.variable}>
      <head>
        <script nonce={request.get("x-nonce") ?? undefined} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <I18nProvider lang={lang}>
          <LayoutProvider phone={looksLikePhone(request.get("user-agent"))}>{children}</LayoutProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
