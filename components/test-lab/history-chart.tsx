"use client"

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { outcomeLabels } from "./history-record"
import type { EvolutionPoint } from "./history-metrics"
import { formatScore } from "./labels"
import { axisTick, TooltipBox, useAnimate } from "./report-charts"
import { MIN_APPROVAL_SCORE } from "./report-metrics"

/** Test number and bot version under each point, so the version is read without the tooltip. */
function Tick({
  x,
  y,
  payload,
  points,
}: {
  x?: number
  y?: number
  payload?: { value: string }
  points: EvolutionPoint[]
}) {
  const point = points.find((p) => p.label === payload?.value)
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        dy={14}
        textAnchor="middle"
        fill="var(--muted-foreground)"
        fontSize={12}
      >
        {payload?.value}
      </text>
      <text
        dy={28}
        textAnchor="middle"
        fill="var(--subtle-foreground, var(--muted-foreground))"
        fontSize={11}
      >
        {point?.botVersion}
      </text>
    </g>
  )
}

/**
 * The score of each concluded test, in the order they ran. It is not a controlled comparison:
 * tests may differ in persona, intensity or rules. The same numbers are listed in text for
 * screen readers.
 */
export function EvolutionChart({ points }: { points: EvolutionPoint[] }) {
  const animate = useAnimate()
  return (
    <>
      <div aria-hidden="true" className="h-64 w-full">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 640, height: 256 }}
        >
          <LineChart
            data={points}
            margin={{ top: 12, right: 16, bottom: 8, left: -18 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval={0}
              height={40}
              tick={<Tick points={points} />}
              padding={{ left: 24, right: 24 }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickLine={false}
              axisLine={false}
              tick={axisTick}
            />
            <Tooltip
              cursor={{ stroke: "var(--border-strong, var(--border))" }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as
                  EvolutionPoint | undefined
                if (!active || !point) return null
                return (
                  <TooltipBox>
                    <p className="font-medium">
                      Teste {point.label} · Bot {point.botVersion}
                    </p>
                    <p>{point.date}</p>
                    <p>Nota {formatScore(point.score)} de 100</p>
                    <p>{point.persona}</p>
                    <p>{outcomeLabels[point.outcome]}</p>
                  </TooltipBox>
                )
              }}
            />
            <ReferenceLine
              y={MIN_APPROVAL_SCORE}
              stroke="var(--warning)"
              strokeDasharray="5 4"
              label={{
                value: `Mínimo ${MIN_APPROVAL_SCORE}`,
                position: "insideTopRight",
                fill: "var(--warning)",
                fontSize: 11,
              }}
            />
            <Line
              type="monotone"
              dataKey="score"
              stroke="var(--primary)"
              strokeWidth={2}
              // A single test is a dot, not a trend.
              dot={{
                r: 4,
                fill: "var(--primary)",
                stroke: "var(--background)",
                strokeWidth: 2,
              }}
              activeDot={{ r: 5 }}
              isAnimationActive={animate}
              animationDuration={500}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ol className="sr-only">
        {points.map((point) => (
          <li key={point.id}>
            Teste {point.label}, Bot {point.botVersion}, {point.persona},{" "}
            {point.date}: nota {formatScore(point.score)},{" "}
            {outcomeLabels[point.outcome]}.
          </li>
        ))}
      </ol>
    </>
  )
}
