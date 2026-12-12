import { createFakeBots } from "@/fixtures/fake-bots"
import type { Bots } from "@/lib/bots/types"

/** Integration point: replace the fake bots with the real ones here, and only here. */
export const bots: Bots = createFakeBots(300)
