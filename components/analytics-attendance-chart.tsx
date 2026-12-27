"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/empty-state";
import { SectionCard } from "@/components/section-card";

export type AttendanceChartPoint = {
  label: string;
  attendances: number;
  uniqueAttendees: number;
};

type AttendanceChartProps = {
  data: AttendanceChartPoint[];
};

export function AttendanceChart({ data }: AttendanceChartProps) {
  const translate = useTranslations("Analytics.charts");
  return (
    <SectionCard
      title={translate("attendanceTitle")}
      description={translate("attendanceDescription")}
    >
      {data.every((point) => point.attendances === 0) ? (
        <EmptyState
          icon="attendance"
          title={translate("attendanceEmpty")}
          description=""
          compact
        />
      ) : (
        <>
          <div
            className="h-72 w-full"
            role="img"
            aria-label={`${translate("attendanceTitle")}. ${translate("attendanceDescription")}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: -16 }}>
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
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--color-popover)",
                    borderColor: "var(--color-border)",
                    color: "var(--color-popover-foreground)",
                  }}
                  labelStyle={{ color: "var(--color-foreground)" }}
                />
                <Bar
                  dataKey="attendances"
                  name={translate("attendances")}
                  fill="var(--color-chart-1)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="uniqueAttendees"
                  name={translate("uniqueMembers")}
                  fill="var(--color-chart-2)"
                  radius={[4, 4, 0, 0]}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="sr-only">
            <caption>{translate("attendanceTitle")}</caption>
            <thead>
              <tr>
                <th>{translate("period")}</th>
                <th>{translate("attendances")}</th>
                <th>{translate("uniqueMembers")}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((point) => (
                <tr key={point.label}>
                  <th>{point.label}</th>
                  <td>{point.attendances}</td>
                  <td>{point.uniqueAttendees}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </SectionCard>
  );
}
