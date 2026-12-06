import { cn } from '@/lib/utils'

/**
 * Chart — Design-System.md §7.18.
 *
 * One series at a time. Bars for counts over time; a line only when a trend
 * over more than 14 points matters. There are no gridlines beyond a single
 * baseline, and every bar carries its value as text, because a chart
 * without numbers is a guess.
 *
 * Dependency-free: inline SVG, not a chart library. The entry chunk has a
 * 650 kB ceiling and a charting package would spend a large share of it on
 * features this console does not use.
 *
 * The visible chart is `aria-hidden`; the same data is rendered in a
 * visually hidden table, so a screen reader gets the numbers rather than a
 * shape. Colour is never the only signal.
 */
export type ChartPoint = {
  label: string
  value: number
}

function Chart({
  data,
  label,
  formatValue = (value) => value.toLocaleString(),
  mode,
  className,
}: {
  data: ChartPoint[]
  /** What the chart shows — also the accessible name of the figure. */
  label: string
  formatValue?: (value: number) => string
  /** Override the automatic choice. Default: line past 14 points, else bars. */
  mode?: 'bar' | 'line'
  className?: string
}) {
  const chosen = mode ?? (data.length > 14 ? 'line' : 'bar')
  const values = data.map((point) => point.value)
  const max = Math.max(...values, 0)

  return (
    <figure aria-label={label} className={cn('min-w-0', className)}>
      {chosen === 'bar' ? (
        <div className="flex h-[150px] items-end gap-2 min-[576px]:h-[200px]" aria-hidden="true">
          {data.map((point) => {
            const height = max > 0 ? Math.max(2, (point.value / max) * 100) : 2
            return (
              <div
                key={point.label}
                className="flex h-full min-h-0 min-w-0 flex-1 flex-col items-center gap-1.5"
              >
                <span className="text-caption text-text-muted tabular hidden min-[576px]:block">
                  {formatValue(point.value)}
                </span>
                {/* The track is a definite height (flex-1 of a fixed-height
                    row, with min-h-0 so it can shrink), which is what lets
                    the bar's percentage height resolve. An SVG sized by a
                    percentage would fall back to its viewBox aspect ratio
                    and overflow the chart. */}
                <div className="border-border relative w-full min-h-0 flex-1 border-b">
                  <div
                    className="bg-chart-1 absolute inset-x-0 bottom-0 rounded-t-sm"
                    style={{ height: `${height}%` }}
                  />
                </div>
                <span className="text-caption text-text-muted w-full truncate text-center">
                  {point.label}
                </span>
              </div>
            )
          })}
        </div>
      ) : (
        <LineChart data={data} max={max} />
      )}

      <figcaption className="text-caption text-text-muted mt-2 flex items-baseline justify-between gap-3">
        <span>{label}</span>
        <span className="text-text tabular">
          {chosen === 'bar' ? `${data.length} points` : `Peak ${formatValue(max)}`}
        </span>
      </figcaption>

      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">Label</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.label}>
                <th scope="row">{point.label}</th>
                <td>{formatValue(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

function LineChart({ data, max }: { data: ChartPoint[]; max: number }) {
  const min = Math.min(...data.map((point) => point.value), 0)
  const span = max - min || 1
  const points = data
    .map((point, index) => {
      const x = data.length === 1 ? 50 : (index / (data.length - 1)) * 100
      const y = 96 - ((point.value - min) / span) * 88
      return `${x},${y}`
    })
    .join(' ')

  const middle = data[Math.floor(data.length / 2)]

  return (
    <div aria-hidden="true">
      <div className="relative h-[150px] min-[576px]:h-[200px]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
          <line
            x1="0"
            y1="96"
            x2="100"
            y2="96"
            className="stroke-divider"
            strokeWidth="0.5"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points={points}
            fill="none"
            className="stroke-chart-1"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <div className="text-caption text-text-muted mt-1 flex justify-between gap-2">
        <span>{data[0]?.label}</span>
        <span>{middle?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  )
}

export { Chart }
