"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseStaffResourceOptions {
  url: string;
  refreshToken?: number;
  errorMessage: string;
}

/**
 * Shared fetch hook for staff dashboard tabs.
 * Automatically refetches when `url` or `refreshToken` changes and guards against stale responses.
 */
export function useStaffResource<T>({
  url,
  refreshToken = 0,
  errorMessage,
}: UseStaffResourceOptions) {
  const [data, setData] = useState<T | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualTick, setManualTick] = useState(0);

  const requestKey = `${url}::${refreshToken}::${manualTick}`;
  const loading = loadedKey !== requestKey;

  const reload = useCallback(() => {
    setManualTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    fetch(url, { credentials: "include", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(errorMessage);
        }
        return (await res.json()) as T;
      })
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setError(null);
          setLoadedKey(requestKey);
        }
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setError(err instanceof Error ? err.message : errorMessage);
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [url, requestKey, errorMessage]);

  return { data, setData, loading, error, setError, reload };
}

/**
 * Debounces a rapidly changing value (e.g. search input) before hitting a server endpoint.
 */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Two-click inline confirmation helper with automatic reset timeout.
 */
export function useInlineConfirm(timeoutMs = 4000) {
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearConfirm = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setConfirmKey(null);
  }, []);

  const isArmed = useCallback((key: string) => confirmKey === key, [confirmKey]);

  const armConfirm = useCallback(
    (key: string) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setConfirmKey(key);
      timerRef.current = setTimeout(() => {
        setConfirmKey(null);
        timerRef.current = null;
      }, timeoutMs);
    },
    [timeoutMs]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { confirmKey, isArmed, armConfirm, clearConfirm };
}
