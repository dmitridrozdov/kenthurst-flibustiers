import { query, mutation } from "./_generated/server"
import { v } from "convex/values"
import { CURRENT_SEASON } from "./seasons"

// Every match ever recorded. Kept while older copies of the site are still open.
export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("matches").collect()
  },
})

export const listBySeason = query({
  args: { season: v.string() },
  handler: async (ctx, { season }) => {
    return await ctx.db
      .query("matches")
      .withIndex("by_season", (q) => q.eq("season", season))
      .take(5000)
  },
})

export const add = mutation({
  args: {
    date: v.string(),
    winner: v.string(),
    partner1: v.string(),
    loser: v.string(),
    partner2: v.string(),
    score: v.string(),
    surface: v.union(v.literal("Hard"), v.literal("Grass"), v.literal("Clay")),
  },
  handler: async (ctx, args) => {
    // the server decides the season, so every copy of the site agrees
    return await ctx.db.insert("matches", { ...args, season: CURRENT_SEASON })
  },
})
