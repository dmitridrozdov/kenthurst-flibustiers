import { query, mutation } from "./_generated/server"
import { v } from "convex/values"

const kind = v.union(v.literal("cooler"), v.literal("warmer"), v.literal("drier"), v.literal("nicer"))

const wish = v.object({
  _id: v.id("weatherWishes"),
  _creationTime: v.number(),
  day: v.string(),
  kind,
  name: v.optional(v.string()),
  message: v.string(),
})

/** Today's date in Sydney as "YYYY-MM-DD". */
export function sydneyDay(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ms)
}

function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + by)
  return d.toISOString().slice(0, 10)
}

// {who} is replaced with the player's name, or "A mystery Flibustier"
const LINES: Record<"cooler" | "warmer" | "drier" | "nicer", string[]> = {
  cooler: [
    "{who} blew on the thermometer. It now feels about 1° cooler, in spirit.",
    "{who} left the clubhouse fridge open for the whole of Kenthurst. Expect a refreshing 0.5° drop (unofficial).",
    "{who} asked the sun nicely to ease off a bit. The sun said it would think about it.",
  ],
  warmer: [
    "{who} rubbed their hands together very fast. Kenthurst is now roughly 1° cosier (unverified).",
    "{who} lent the sky a jumper. Warmth levels: slightly improved.",
    "{who} served an ace so hot it nudged the day up a degree. Allegedly.",
  ],
  drier: [
    "{who} did the anti-rain dance along the baseline. The clouds are reconsidering.",
    "{who} told the clouds the courts are booked. Showers are now 10% less likely, according to nobody.",
    "{who} pointed an umbrella at the sky, menacingly. The rain has been warned.",
  ],
  nicer: [
    "{who} thanked the sky for a cracking day. The sky blushed, and it's now even nicer.",
    "{who} polished the sunshine. Gleam levels are up 5%.",
    "{who} gave the weather a five-star review. It's trying even harder now.",
  ],
}

export const forDay = query({
  args: { day: v.string() },
  returns: v.union(wish, v.null()),
  handler: async (ctx, { day }) => {
    return await ctx.db
      .query("weatherWishes")
      .withIndex("by_day", (q) => q.eq("day", day))
      .first()
  },
})

export const improve = mutation({
  args: { day: v.string(), kind, name: v.optional(v.string()) },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, { day, kind, name }) => {
    // accept the visitor's day only if it's within a day of Sydney time (clock drift, midnight)
    const today = sydneyDay(Date.now())
    if (![shiftDay(today, -1), today, shiftDay(today, 1)].includes(day)) {
      throw new Error("That day isn't today")
    }

    const existing = await ctx.db
      .query("weatherWishes")
      .withIndex("by_day", (q) => q.eq("day", day))
      .first()
    if (existing) return { ok: false }

    let who = "A mystery Flibustier"
    if (name) {
      const player = await ctx.db
        .query("players")
        .withIndex("by_name", (q) => q.eq("name", name))
        .first()
      if (!player) throw new Error("Unknown player")
      who = player.name
    }

    const lines = LINES[kind]
    const message = lines[Math.floor(Math.random() * lines.length)].replace("{who}", who)
    await ctx.db.insert("weatherWishes", { day, kind, name: name || undefined, message })
    return { ok: true }
  },
})
