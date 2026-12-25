export interface Slot {
  id: string
  limit: number
  expiresAt: number
}

export interface Counters {
  // Adds one to every counter, or to none of them when one is full.
  take(...slots: Slot[]): Promise<boolean>
  giveBack(...ids: string[]): Promise<void>
  read(...ids: string[]): Promise<Map<string, number>>
}
