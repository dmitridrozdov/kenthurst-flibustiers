import { Id } from '../../convex/_generated/dataModel'

export interface Match {
  _id?: Id<"matches">
  id?: string
  _creationTime?: number
  date: string
  winner: string
  partner1: string
  loser: string
  partner2: string
  score: string
  surface: 'Hard' | 'Grass' | 'Clay'
  season?: string
}

export interface PlayerRating {
  name: string
  rating: number
  gamesPlayed: number
  ratingChange: number
}

export interface MatchData {
  players: string[]
  matches: Match[]
}