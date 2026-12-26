export interface Slot {
  id: string
  limit: number
  expiresAt: number
  // One when left out.
  amount?: number
}

export interface Counters {
  // Adds to every counter, or to none of them when one would pass its limit.
  take(...slots: Slot[]): Promise<boolean>
  giveBack(...ids: string[]): Promise<void>
  read(...ids: string[]): Promise<Map<string, number>>
}
