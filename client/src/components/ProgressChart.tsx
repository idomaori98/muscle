import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatShortDate } from "../lib/format-date.ts";
import styles from "./ProgressChart.module.css";

export interface ChartPoint {
  workoutId: string;
  finishedAt: string;
  value: number;
}

// Evenly spaced round numbers around the values: steps of 5, or a multiple of 5 when the
// range is wide, so there are never more than a few gridlines.
function axisTicks(values: number[]): number[] {
  const low = Math.max(0, Math.floor((Math.min(...values) - 2) / 5) * 5);
  const high = Math.ceil((Math.max(...values) + 2) / 5) * 5;
  const step = 5 * Math.ceil((high - low) / 25);
  const count = Math.ceil((high - low) / step);
  return Array.from({ length: count + 1 }, (_, i) => low + i * step);
}

// One line, one point per workout, evenly spaced. This is the only file that imports
// Recharts, and it is loaded only when a chart is opened.
function ProgressChart({ points, unit }: { points: ChartPoint[]; unit: string }) {
  // The workout id is the x value, because two workouts can share a date.
  const dateOf = (id: string) => {
    const point = points.find((item) => item.workoutId === id);
    return point ? formatShortDate(point.finishedAt) : "";
  };

  const ticks = axisTicks(points.map((point) => point.value));

  return (
    <div className={styles.chart}>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-border)" vertical={false} />
          <XAxis
            dataKey="workoutId"
            tickFormatter={dateOf}
            tick={{ fill: "var(--color-text-muted)", fontSize: 12 }}
            stroke="var(--color-border)"
            padding={{ left: 16, right: 16 }}
            minTickGap={16}
          />
          {/* Not from zero: progress is a small change on a large number. */}
          <YAxis
            width={40}
            domain={[ticks[0]!, ticks.at(-1)!]}
            ticks={ticks}
            interval={0}
            tick={{ fill: "var(--color-text-muted)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          {/* On a phone it opens with a tap. */}
          <Tooltip
            cursor={{ stroke: "var(--color-text-muted)" }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as ChartPoint | undefined;
              if (!active || !point) return null;
              return (
                <div className={styles.tooltip}>
                  <strong>
                    {point.value} {unit}
                  </strong>
                  <span>{formatShortDate(point.finishedAt)}</span>
                </div>
              );
            }}
          />
          <Line
            dataKey="value"
            stroke="var(--color-accent)"
            strokeWidth={2}
            dot={{ r: 4, fill: "var(--color-accent)", stroke: "var(--color-bg)", strokeWidth: 2 }}
            activeDot={{ r: 6 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default ProgressChart;
