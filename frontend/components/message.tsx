"use client";

import { Btn, LinkBtn } from "@/components/kit/basics";
import { EmptyState } from "@/components/kit/states";
import { Title, useT } from "@/lib/i18n";
import type { Key } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";

/** A page that is only a message: address not found, unexpected error. */
export function Message({ title, text, onRetry }: { title: Key; text: Key; onRetry?: () => void }) {
  const t = useT();
  const phone = usePhone();
  return (
    <div data-layout={phone ? "phone" : "desktop"}>
      <main className="message" id="content" tabIndex={-1}>
        <Title>{t(title)}</Title>
        <EmptyState icon={onRetry ? "warning" : "search"} title={t(title)} text={t(text)}>
          {onRetry && <Btn kind="primary" onClick={onRetry}>{t("common.retry")}</Btn>}
          <LinkBtn href="/">{t("shell.goHome")}</LinkBtn>
        </EmptyState>
      </main>
    </div>
  );
}
