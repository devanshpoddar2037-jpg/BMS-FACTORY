"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * Single-series daily bar chart (one axis). With `highlightLast`, the newest day with output carries
 * the brand accent and earlier days sit in a neutral step, so the latest figure reads first.
 * Values shown on hover; a table view sits under it for exact numbers.
 */
const ACCENT = "#e4002b"; // signal red: today / latest day
const PAST = "#111111"; // ink: earlier days
const TEXT_SECONDARY = "#6b6b6b"; // slate-500
const GRID = "#dcdcdc"; // slate-200

export function DailyBarChart({
  data,
  unit,
  locale,
  emptyLabel,
  tableLabel,
  dateLabel,
  valueLabel,
  highlightLast = false,
  heightClass = "h-56",
}: {
  data: { date: string; value: number }[];
  unit?: string;
  locale: string;
  emptyLabel: string;
  tableLabel: string;
  dateLabel: string;
  valueLabel: string;
  highlightLast?: boolean;
  heightClass?: string;
}) {
  const loc = locale === "hi" ? "hi-IN" : "en-IN";
  const nf = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 });
  const compact = new Intl.NumberFormat(loc, { notation: "compact", maximumFractionDigits: 1 });
  const dayFmt = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", timeZone: "UTC" });
  const label = (d: string) => dayFmt.format(new Date(d + "T00:00:00Z"));
  const hasData = data.some((d) => d.value > 0);
  // The newest day with output carries the accent (today, or the last day anything was logged).
  const lastWithData = data.findLastIndex((d) => d.value > 0);

  return (
    <div>
      {hasData ? (
        <div className={`${heightClass} w-full [&_.recharts-cartesian-axis-tick_text]:[font-variant-numeric:tabular-nums]`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis
                dataKey="date"
                tickFormatter={label}
                tick={{ fill: TEXT_SECONDARY, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={16}
              />
              <YAxis
                tickFormatter={(v: number) => compact.format(v)}
                tick={{ fill: TEXT_SECONDARY, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                // Hindi compact labels ("2.4 हज़ार") are much longer than "2.4K"; a narrow axis clips their first digits.
                width={loc === "hi-IN" ? 72 : 44}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(0,0,0,0.05)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as { date: string; value: number };
                  return (
                    <div className="bg-slate-900 px-3 py-2 text-xs text-white">
                      <p className="text-white/60">{label(p.date)}</p>
                      <p className="figure mt-0.5 flex items-center gap-1.5 text-sm">
                        <span className="inline-block size-2 rounded-sm" style={{ background: ACCENT }} />
                        {nf.format(p.value)} {unit}
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="value" fill={PAST} radius={0} maxBarSize={28} isAnimationActive={false}>
                {highlightLast && data.map((d, i) => <Cell key={d.date} fill={i === lastWithData ? ACCENT : PAST} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-16 text-center text-sm text-slate-500">{emptyLabel}</p>
      )}
      {hasData && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-xs text-slate-500">{tableLabel}</summary>
          <table className="mt-2 w-full text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1 font-medium">{dateLabel}</th>
                <th className="py-1 text-right font-medium">{valueLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((d) => (
                <tr key={d.date}>
                  <td className="py-1">{label(d.date)}</td>
                  <td className="figure py-1 text-right">
                    {nf.format(d.value)} {unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
