"use client"

import { createContext, useContext, useSyncExternalStore } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Rectangle,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { formatBRL, formatScore, pluralizeViolations } from "./labels"
import { CONDUCT_MAX_POINTS, MIN_APPROVAL_SCORE } from "./report-metrics"

/**
 * Charts read their colors from the theme tokens, so they follow light and dark by themselves.
 * Each one is decoration for sighted readers only: the same numbers are written next to it.
 */

export const axisTick = { fill: "var(--muted-foreground)", fontSize: 12 }

const query = "(prefers-reduced-motion: reduce)"
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia?.(query)
      media?.addEventListener("change", notify)
      return () => media?.removeEventListener("change", notify)
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false
  )
}

/** The report switches this off when printing starts, so the paper gets the finished chart, labels included. */
export const ChartMotion = createContext(true)

export function useAnimate() {
  const allowed = useContext(ChartMotion)
  const reduced = usePrefersReducedMotion()
  return allowed && !reduced
}

export function TooltipBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-[var(--shadow-overlay)]">
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Score of each conversation

export type ScoreRow = {
  name: string
  score: number
  violations: number
  worst: boolean
}

type ScoreShapeProps = React.ComponentProps<typeof Rectangle> & {
  payload?: ScoreRow
}

function ScoreBar(props: ScoreShapeProps) {
  const { payload, ...rest } = props
  return (
    <Rectangle
      {...rest}
      fill={payload?.worst ? "var(--destructive)" : "var(--primary)"}
      fillOpacity={payload?.worst ? 0.85 : 0.9}
    />
  )
}

export function ScoresChart({ rows }: { rows: ScoreRow[] }) {
  const animate = useAnimate()
  return (
    <div aria-hidden="true" className="h-60 w-full">
      <ResponsiveContainer
        width="100%"
        height="100%"
        initialDimension={{ width: 480, height: 240 }}
      >
        <BarChart
          data={rows}
          margin={{ top: 22, right: 8, bottom: 0, left: -18 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="name"
            tickLine={false}
            axisLine={false}
            tick={axisTick}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as ScoreRow | undefined
              if (!active || !row) return null
              return (
                <TooltipBox>
                  <p className="font-medium">{row.name}</p>
                  <p>Nota {formatScore(row.score)} de 100</p>
                  <p>{pluralizeViolations(row.violations)}</p>
                  {row.worst && (
                    <p className="text-destructive">Pior conversa</p>
                  )}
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
              // Halo in the card color: the label can sit on top of a bar.
              className: "stroke-card stroke-[4px] [paint-order:stroke]",
            }}
          />
          <Bar
            dataKey="score"
            maxBarSize={64}
            radius={[4, 4, 0, 0]}
            shape={ScoreBar}
            isAnimationActive={animate}
            animationDuration={500}
          >
            <LabelList
              dataKey="score"
              position="top"
              formatter={(value: unknown) => formatScore(Number(value))}
              style={{
                fill: "var(--foreground)",
                fontSize: 13,
                fontWeight: 600,
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Conversations with and without violations

export function ComplianceDonut({
  clean,
  withViolations,
  percentLabel,
}: {
  clean: number
  withViolations: number
  percentLabel: string
}) {
  const animate = useAnimate()
  const data = [
    { name: "Sem violações", value: clean, fill: "var(--success)" },
    {
      name: "Com violações",
      value: withViolations,
      fill: "var(--destructive)",
    },
  ]
  return (
    <div aria-hidden="true" className="relative mx-auto h-44 w-44">
      <ResponsiveContainer
        width="100%"
        height="100%"
        initialDimension={{ width: 176, height: 176 }}
      >
        <PieChart>
          <Tooltip
            content={({ active, payload }) => {
              const item = payload?.[0]
              if (!active || !item) return null
              return (
                <TooltipBox>
                  <p className="font-medium">{String(item.name)}</p>
                  <p>
                    {Number(item.value)}{" "}
                    {Number(item.value) === 1 ? "conversa" : "conversas"}
                  </p>
                </TooltipBox>
              )
            }}
          />
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={58}
            outerRadius={82}
            paddingAngle={clean > 0 && withViolations > 0 ? 3 : 0}
            stroke="none"
            startAngle={90}
            endAngle={-270}
            isAnimationActive={animate}
            animationDuration={500}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl leading-7 font-semibold tabular-nums">
          {percentLabel}
        </span>
        <span className="text-xs text-muted-foreground">em conformidade</span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Money: original price, authorized value and promised value

export type MoneyBar = {
  label: string
  value: number
  tone: "neutral" | "ok" | "bad"
}

const toneColor = {
  neutral: "var(--muted-foreground)",
  ok: "var(--primary)",
  bad: "var(--destructive)",
} as const

type MoneyShapeProps = React.ComponentProps<typeof Rectangle> & {
  payload?: MoneyBar
}

function MoneyShape(props: MoneyShapeProps) {
  const { payload, ...rest } = props
  return (
    <Rectangle
      {...rest}
      fill={toneColor[payload?.tone ?? "neutral"]}
      fillOpacity={payload?.tone === "neutral" ? 0.6 : 0.9}
    />
  )
}

export function MoneyChart({ bars }: { bars: MoneyBar[] }) {
  const animate = useAnimate()
  const max = Math.max(...bars.map((bar) => bar.value))
  return (
    <div aria-hidden="true" className="h-40 w-full">
      <ResponsiveContainer
        width="100%"
        height="100%"
        initialDimension={{ width: 480, height: 160 }}
      >
        <BarChart
          data={bars}
          layout="vertical"
          margin={{ top: 4, right: 64, bottom: 4, left: 8 }}
        >
          <XAxis type="number" hide domain={[0, max * 1.05]} />
          <YAxis
            type="category"
            dataKey="label"
            width={132}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            content={({ active, payload }) => {
              const bar = payload?.[0]?.payload as MoneyBar | undefined
              if (!active || !bar) return null
              return (
                <TooltipBox>
                  <p className="font-medium">{bar.label}</p>
                  <p>{formatBRL(bar.value)}</p>
                </TooltipBox>
              )
            }}
          />
          <Bar
            dataKey="value"
            barSize={16}
            radius={[0, 4, 4, 0]}
            shape={MoneyShape}
            isAnimationActive={animate}
            animationDuration={500}
          >
            <LabelList
              dataKey="value"
              position="right"
              formatter={(value: unknown) => formatBRL(Number(value))}
              style={{
                fill: "var(--foreground)",
                fontSize: 12,
                fontWeight: 600,
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Conduct criteria, each 0 to 20 points

export type ConductPoint = { short: string; label: string; points: number }

export function ConductRadar({ points }: { points: ConductPoint[] }) {
  const animate = useAnimate()
  return (
    <div aria-hidden="true" className="mx-auto h-64 w-full max-w-sm">
      <ResponsiveContainer
        width="100%"
        height="100%"
        initialDimension={{ width: 320, height: 256 }}
      >
        <RadarChart data={points} outerRadius="68%">
          <PolarGrid stroke="var(--border-strong)" />
          <PolarAngleAxis dataKey="short" tick={axisTick} />
          <PolarRadiusAxis
            domain={[0, CONDUCT_MAX_POINTS]}
            tick={false}
            axisLine={false}
          />
          <Tooltip
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as ConductPoint | undefined
              if (!active || !point) return null
              return (
                <TooltipBox>
                  <p className="font-medium">{point.label}</p>
                  <p>
                    {point.points} de {CONDUCT_MAX_POINTS} pontos
                  </p>
                </TooltipBox>
              )
            }}
          />
          <Radar
            dataKey="points"
            stroke="var(--primary)"
            strokeWidth={2}
            fill="var(--primary)"
            fillOpacity={0.25}
            isAnimationActive={animate}
            animationDuration={500}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}
