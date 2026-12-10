import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
/** Keep results tied to their request so a late response cannot display a different record. */
export function useRemoteResource<T>(
  path: string | null,
  { refreshIntervalMs = 0 }: { refreshIntervalMs?: number } = {},
) {
  const [revision, setRevision] = useState(0);
  const key = `${path}#${revision}`;
  const [result, setResult] = useState<{
    key: string;
    path: string | null;
    data: T | null;
    error: string;
  }>({ key: "", path: null, data: null, error: "" });
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted)
          setResult({ key, path, data, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResult({
            key,
            path,
            data: null,
            error:
              error instanceof Error ? error.message : "Kayıt yüklenemedi.",
          });
      });
    return () => controller.abort();
  }, [path, key]);
  useEffect(() => {
    if (!path || refreshIntervalMs <= 0) return;
    const refresh = () => {
      if (document.visibilityState === "visible") reload();
    };
    const timer = setInterval(refresh, refreshIntervalMs);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [path, refreshIntervalMs, reload]);
  return {
    data:
      path &&
      (result.key === key || (refreshIntervalMs > 0 && result.path === path))
        ? result.data
        : null,
    error: path && result.key === key ? result.error : "",
    loading: !!path && result.key !== key,
    reload,
  };
}
