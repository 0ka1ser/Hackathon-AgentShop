import { cn } from "cn"

import { runStatusLabel } from "./labels"
import type { RunState, RunStatus as Status } from "./run-state"

const dotColor: Record<Status, string> = {
  idle: "bg-subtle-foreground",
  running: "bg-primary-text",
  done: "bg-success",
  stopped: "bg-warning",
  failed: "bg-destructive",
}

/** The state of the run, always written out; the dot only repeats it. */
export function RunStatus({ state }: { state: RunState }) {
  return (
    <p
      role="status"
      className="flex items-center gap-2 text-sm text-muted-foreground"
    >
      <span
        aria-hidden="true"
        className={cn("size-2 rounded-full", dotColor[state.status])}
      />
      {runStatusLabel(state)}
    </p>
  )
}
