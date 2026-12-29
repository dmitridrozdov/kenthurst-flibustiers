import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export default defineSchema({
  players: defineTable({
    name: v.string(),
  }).index("by_name", ["name"]),

  matches: defineTable({
    date: v.string(),
    winner: v.string(),
    partner1: v.string(),
    loser: v.string(),
    partner2: v.string(),
    score: v.string(),
    surface: v.union(v.literal("Hard"), v.literal("Grass"), v.literal("Clay")),
    // e.g. "2026"; set by the server from CURRENT_SEASON in seasons.ts
    season: v.string(),
  })
    .index("by_date", ["date"])
    .index("by_season", ["season"]),

  // the club's one tongue-in-cheek attempt per day to improve the weather
  weatherWishes: defineTable({
    day: v.string(), // Sydney date, e.g. "2026-12-29"
    kind: v.union(v.literal("cooler"), v.literal("warmer"), v.literal("drier"), v.literal("nicer")),
    name: v.optional(v.string()),
    message: v.string(),
  }).index("by_day", ["day"]),
})
