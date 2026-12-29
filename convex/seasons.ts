import { query } from "./_generated/server"
import { v } from "convex/values"

// Newest first. To start a new season, add its year at the front and deploy:
// new matches are saved into SEASONS[0], and every ladder starts fresh.
export const SEASONS = ["2027", "2026"] as const
export const CURRENT_SEASON: string = SEASONS[0]

export const list = query({
  args: {},
  returns: v.object({ current: v.string(), seasons: v.array(v.string()) }),
  handler: async () => {
    return { current: CURRENT_SEASON, seasons: [...SEASONS] }
  },
})
