"use client";

import type { ButtonHTMLAttributes } from "react";

import { useCanEdit } from "@/lib/can-edit";

/** Text or icon button in the phone's top bar. */
export function BarAction({ write = false, disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { write?: boolean }) {
  const canEdit = useCanEdit();
  return <button type="button" className="ib" disabled={disabled || (write && !canEdit)} {...props} />;
}
