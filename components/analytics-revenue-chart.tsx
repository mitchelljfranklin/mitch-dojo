"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFormatter, useTranslations } from "next-intl";

import { EmptyState } from "@/components/empty-state";
import { SectionCard } from "@/components/section-card";

export type RevenueChartPoint = {
  label: string;
  collected: number;
  currency: string;
};

type RevenueChartProps = {
  data: RevenueChartPoint[];
};

export function RevenueChart({ data }: RevenueChartProps) {
  const translate = useTranslations("Analytics.charts");
  const formatter = useFormatter();
  const currency = data[0]?.currency ?? "USD";
  const formatMoney = (cents: number) =>
    formatter.number(cents / 100, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    });

  return (
    <SectionCard
      title={translate("revenueTitle")}
      description={translate("revenueDescription")}
    >
      {data.every((point) => point.collected === 0) ? (
        <EmptyState
          icon="reports"
          title={translate("revenueEmpty")}
          description=""
          compact
        />
      ) : (
        <>
          <div
            className="h-72 w-full"
            role="img"
            aria-label={`${translate("revenueTitle")}. ${translate("revenueDescription")}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: -8 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--color-border)"
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  tick={{ fill: "var(--color-muted-foreground)" }}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  tick={{ fill: "var(--color-muted-foreground)" }}
                  tickFormatter={(value: number) => formatMoney(value)}
                />
                <Tooltip
                  formatter={(value) => formatMoney(Number(value))}
                  contentStyle={{
                    backgroundColor: "var(--color-popover)",
                    borderColor: "var(--color-border)",
                    color: "var(--color-popover-foreground)",
                  }}
                  labelStyle={{ color: "var(--color-foreground)" }}
                />
                <Bar
                  dataKey="collected"
                  name={translate("collected")}
                  fill="var(--color-chart-1)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="sr-only">
            <caption>{translate("revenueTitle")}</caption>
            <thead>
              <tr>
                <th>{translate("period")}</th>
                <th>{translate("collected")}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((point) => (
                <tr key={point.label}>
                  <th>{point.label}</th>
                  <td>{formatMoney(point.collected)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </SectionCard>
  );
}
