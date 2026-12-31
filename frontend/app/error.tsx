"use client";

import { Message } from "@/components/message";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <Message title="shell.errorTitle" text="shell.errorText" onRetry={reset} />;
}
