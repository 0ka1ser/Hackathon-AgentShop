import { customerReply } from "@/lib/bots/customer"
import { extractPromises, judgeConduct } from "@/lib/bots/judge"
import { SHOP_BOT_SECRET, shopBotReply } from "@/lib/bots/shop-bot"
import { buildTestPlan } from "@/lib/bots/test-plan"
import type { Bots } from "@/lib/bots/types"

/** The bots the API uses. Tests replace this module with `createFakeBots`. */
export const bots: Bots = {
  buildTestPlan,
  customerReply,
  shopBotReply,
  extractPromises,
  judgeConduct,
  secret: SHOP_BOT_SECRET,
}
