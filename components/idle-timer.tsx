"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { signOutAction } from "@/lib/actions/auth";
import {
  classifySessionRefreshResponse,
  sessionDeadlineMs,
} from "@/lib/session";

type IdleTimerProps = {
  timeoutMinutes: number;
  refreshUrl?: string;
  timeoutAction?: () => void | Promise<unknown>;
};

const COUNTDOWN_SECONDS = 60;
const REFRESH_INTERVAL_MS = 5_000;

export function IdleTimer({
  timeoutMinutes,
  refreshUrl = "/api/auth/session",
  timeoutAction,
}: IdleTimerProps) {
  const translate = useTranslations("Common");
  const [countdown, setCountdown] = useState(0);
  const lastActivityRef = useRef<number | null>(null);
  const lastRefreshRef = useRef<number | null>(null);
  const lastAttemptRef = useRef<number | null>(null);
  const refreshInFlightRef = useRef(false);
  const countdownRef = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const signOut = timeoutAction ?? signOutAction;
  const signOutRef = useRef(signOut);

  useEffect(() => {
    signOutRef.current = signOut;
  }, [signOut]);

  const refreshSession = useCallback(async () => {
    if (timeoutMinutes <= 0 || refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    lastAttemptRef.current = Date.now();
    try {
      const response = await fetch(refreshUrl, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const body = await response.json().catch(() => null);
      const outcome = classifySessionRefreshResponse(response.ok, body);
      if (outcome === "refreshed") {
        lastRefreshRef.current = Date.now();
      } else if (outcome === "expired") {
        void signOutRef.current();
      }
    } catch {
      // Best-effort cookie refresh; the next activity or request retries.
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [refreshUrl, timeoutMinutes]);

  useEffect(() => {
    lastActivityRef.current = Date.now();
    if (timeoutMinutes <= 0) return;
    lastRefreshRef.current = null;
    lastAttemptRef.current = null;
    void refreshSession();
  }, [refreshSession, timeoutMinutes]);

  useEffect(() => {
    if (timeoutMinutes <= 0) return;

    const timeoutMs = timeoutMinutes * 60 * 1000;
    const warningMs = Math.min(COUNTDOWN_SECONDS * 1000, timeoutMs / 2);
    const warningSeconds = Math.max(1, Math.ceil(warningMs / 1000));

    function refreshIfDue(now: number) {
      const lastActivity = lastActivityRef.current ?? now;
      const lastRefresh = lastRefreshRef.current ?? 0;
      const lastAttempt = lastAttemptRef.current ?? 0;
      if (
        lastActivity > lastRefresh &&
        now - lastAttempt >= REFRESH_INTERVAL_MS
      ) {
        void refreshSession();
      }
    }

    function onActivity() {
      const now = Date.now();
      lastActivityRef.current = now;
      if (countdownRef.current > 0) {
        setCountdown(0);
        countdownRef.current = 0;
      }
      refreshIfDue(now);
    }

    window.addEventListener("mousemove", onActivity);
    window.addEventListener("keydown", onActivity);
    window.addEventListener("click", onActivity);
    window.addEventListener("scroll", onActivity);
    window.addEventListener("touchstart", onActivity);

    const interval = setInterval(() => {
      const now = Date.now();
      refreshIfDue(now);
      if (countdownRef.current > 0) return;

      const deadline = sessionDeadlineMs({
        lastActivityMs: lastActivityRef.current ?? now,
        lastRefreshMs: lastRefreshRef.current,
        nowMs: now,
        timeoutMs,
      });
      if (now >= deadline - warningMs) {
        countdownRef.current = warningSeconds;
        setCountdown(warningSeconds);
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      window.removeEventListener("mousemove", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("click", onActivity);
      window.removeEventListener("scroll", onActivity);
      window.removeEventListener("touchstart", onActivity);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [refreshSession, timeoutMinutes]);

  useEffect(() => {
    if (timeoutMinutes <= 0 || countdown <= 0) return;

    const timer = setTimeout(() => {
      const next = countdown - 1;
      countdownRef.current = next;
      setCountdown(next);

      if (next <= 0) {
        void signOut();
      }
    }, 1000);

    timeoutRef.current = timer;
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [countdown, signOut, timeoutMinutes]);

  function staySignedIn() {
    const now = Date.now();
    lastActivityRef.current = now;
    countdownRef.current = 0;
    setCountdown(0);
    void refreshSession();
  }

  if (timeoutMinutes <= 0 || countdown <= 0) return null;

  return (
    <AlertDialog open>
      <AlertDialogContent className="max-w-sm text-center">
        <AlertDialogHeader>
          <AlertDialogTitle>{translate("sessionExpiring")}</AlertDialogTitle>
          <AlertDialogDescription aria-live="assertive">
            {translate("sessionExpiringDescription", { count: countdown })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="justify-center sm:justify-center">
          <AlertDialogAction onClick={staySignedIn}>
            {translate("staySignedIn")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
