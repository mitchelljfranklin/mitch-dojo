"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { SparklineSvg } from "@/components/sparkline";
import { cn, ragTextClass, ScoreThresholds } from "@/lib/utils";

type StatTone =
  "neutral" | "accent" | "info" | "warning" | "success" | "danger";

const ICON_TILE: Record<StatTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  accent: "bg-primary/10 text-primary-text",
  info: "bg-[var(--info)]/10 text-info-text",
  warning: "bg-warning/10 text-warning-text",
  success: "bg-success/10 text-success-text",
  danger: "bg-destructive/10 text-destructive-text",
};

function useCountUp(end: number, durationMs = 800) {
  const [value, setValue] = useState(end <= 0 ? end : 0);

  useEffect(() => {
    if (end <= 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(() => setValue(end));
      return () => cancelAnimationFrame(frame);
    }
    let frame: number;
    const start = performance.now();
    function tick(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(progress < 1 ? Math.round(eased * end) : end);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [end, durationMs]);

  return value;
}

type StatCardProps = {
  label: string;
  value: number | string | null;
  tone?: StatTone;
  icon?: React.ReactNode;
  note?: string;
  href?: string;
  suffix?: string;
  format?: "number" | "percent";
  decimals?: number;
  formattedValue?: string;
  trend?: "up" | "down" | "stable";
  trendPolarity?: "positive-up" | "positive-down" | "neutral";
  sparklineData?: number[];
};

export function StatCard({
  label,
  value,
  tone = "neutral",
  icon,
  note,
  href,
  suffix,
  format = "number",
  decimals = 0,
  formattedValue,
  trend,
  trendPolarity = "positive-up",
  sparklineData,
}: StatCardProps) {
  const translateCommon = useTranslations("Common");
  const numeric = typeof value === "number" ? value : 0;
  const animated = useCountUp(numeric);

  const formatNumber = (amount: number) =>
    format === "percent"
      ? `${amount}%`
      : suffix
        ? `${amount} ${suffix}`
        : decimals > 0
          ? amount.toFixed(decimals)
          : String(amount);

  const finalDisplay =
    value === null || value === undefined
      ? "—"
      : (formattedValue ??
        (typeof value === "string" ? value : formatNumber(numeric)));
  const display =
    value === null || value === undefined
      ? "—"
      : (formattedValue ??
        (typeof value === "string" ? value : formatNumber(animated)));
  const trendLabel =
    trend === "up"
      ? translateCommon("statTrendUp")
      : trend === "down"
        ? translateCommon("statTrendDown")
        : trend === "stable"
          ? translateCommon("statTrendStable")
          : null;

  const trendIcon =
    trend === "up" ? (
      <ArrowUpRight className="size-3.5" aria-hidden="true" />
    ) : trend === "down" ? (
      <ArrowDownRight className="size-3.5" aria-hidden="true" />
    ) : trend === "stable" ? (
      <Minus className="size-3.5" aria-hidden="true" />
    ) : null;

  const trendColor =
    !trend || trend === "stable" || trendPolarity === "neutral"
      ? "text-muted-foreground"
      : trendPolarity === "positive-down"
        ? trend === "up"
          ? "text-destructive-text"
          : "text-success-text"
        : trend === "up"
          ? "text-success-text"
          : "text-destructive-text";

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
          {label}
        </span>
        {icon ? (
          <span
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-lg",
              ICON_TILE[tone],
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="text-2xl font-semibold tabular-nums">
        <span aria-hidden="true">
          {display}
          {trendIcon ? (
            <span className={cn("ms-1 align-middle text-sm", trendColor)}>
              {trendIcon}
            </span>
          ) : null}
        </span>
        <span className="sr-only">
          {finalDisplay}
          {trendLabel ? `, ${trendLabel}` : ""}
        </span>
      </p>
      {note ? <p className="text-muted-foreground text-xs">{note}</p> : null}
      {sparklineData && sparklineData.length > 1 ? (
        <SparklineSvg
          data={sparklineData}
          className="text-primary-text/40 h-6 w-full"
        />
      ) : null}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="bg-card border-border/60 focus-visible:ring-ring/50 block rounded-xl border p-6 shadow-sm outline-none focus-visible:ring-2"
      >
        {body}
      </Link>
    );
  }

  return (
    <div className="bg-card border-border/60 rounded-xl border p-6 shadow-sm">
      {body}
    </div>
  );
}

type ScoreStatCardProps = {
  label: string;
  score: number | null;
  icon?: React.ReactNode;
  tone?: StatTone;
  note?: string;
  trend?: "up" | "down" | "stable";
  thresholds?: { green: number; amber: number };
};

export function ScoreStatCard({
  label,
  score,
  icon,
  tone = "neutral",
  note,
  trend,
  thresholds = ScoreThresholds,
}: ScoreStatCardProps) {
  const translateCommon = useTranslations("Common");
  const percent = score !== null ? Math.round(score * 100) : null;
  const trendIcon =
    trend === "up" ? (
      <ArrowUpRight className="size-3.5" aria-hidden="true" />
    ) : trend === "down" ? (
      <ArrowDownRight className="size-3.5" aria-hidden="true" />
    ) : trend === "stable" ? (
      <Minus className="size-3.5" aria-hidden="true" />
    ) : null;
  const trendLabel =
    trend === "up"
      ? translateCommon("statTrendUp")
      : trend === "down"
        ? translateCommon("statTrendDown")
        : trend === "stable"
          ? translateCommon("statTrendStable")
          : null;
  const ragLabel =
    score === null
      ? null
      : score >= thresholds.green
        ? translateCommon("ragGood")
        : score >= thresholds.amber
          ? translateCommon("ragWarning")
          : translateCommon("ragRisk");

  return (
    <div className="bg-card border-border/60 rounded-xl border p-6 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
          {label}
        </span>
        {icon ? (
          <span
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-lg",
              ICON_TILE[tone],
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "text-2xl font-semibold tabular-nums",
          ragTextClass(score, thresholds),
        )}
        aria-hidden="true"
      >
        {percent !== null ? `${percent}%` : "—"}
        {trendIcon ? (
          <span
            className={cn(
              "ms-1 align-middle text-sm",
              trend === "up"
                ? "text-success-text"
                : trend === "down"
                  ? "text-destructive-text"
                  : "text-muted-foreground",
            )}
          >
            {trendIcon}
          </span>
        ) : null}
      </p>
      <span className="sr-only">
        {percent !== null ? `${percent}%` : "—"}
        {ragLabel ? `, ${ragLabel}` : ""}
        {trendLabel ? `, ${trendLabel}` : ""}
      </span>
      {note ? <p className="text-muted-foreground text-xs">{note}</p> : null}
    </div>
  );
}
