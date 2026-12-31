"use client";

import { useCallback, useEffect, useState } from "react";

import { CHANGED_EVENT, api, errorText, isOffline } from "@/lib/api";
import { useT } from "@/lib/i18n";

// `initial` is data the server already read for the first paint; it is refreshed right after mounting.
export function useResource<T>(path: string | null, options: { refreshMs?: number; initial?: T } = {}) {
  const [data, setData] = useState<T | undefined>(options.initial);
  const [failure, setFailure] = useState<unknown>();
  const t = useT();
  const [loading, setLoading] = useState(Boolean(path) && options.initial === undefined);

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api.get<T>(path));
      setFailure(undefined);
    } catch (err) {
      setFailure(err);
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void reload();
    const onChange = () => void reload();
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    window.addEventListener(CHANGED_EVENT, onChange);
    window.addEventListener("focus", onChange);
    document.addEventListener("visibilitychange", onVisible);
    const id = options.refreshMs ? window.setInterval(() => void reload(), options.refreshMs) : undefined;
    return () => {
      window.removeEventListener(CHANGED_EVENT, onChange);
      window.removeEventListener("focus", onChange);
      document.removeEventListener("visibilitychange", onVisible);
      if (id !== undefined) window.clearInterval(id);
    };
  }, [reload, options.refreshMs]);

  return { data, error: failure === undefined ? undefined : errorText(failure, t), offline: isOffline(failure), loading, reload, setData };
}
