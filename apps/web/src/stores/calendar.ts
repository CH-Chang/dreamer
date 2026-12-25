import { create } from 'zustand'
import { isoDate, monthKey, monthOf, shiftMonth, today, type Month } from '../shared/dates'
import { onAccountChange } from './session'

interface CalendarState {
  month: Month
  today: string
  selectedDate: string
  direction: 1 | -1
  select: (date: string) => void
  move: (by: 1 | -1) => void
}

const initialState = () => ({
  month: monthOf(new Date()),
  today: today(),
  selectedDate: today(),
  direction: 1 as const,
})

export const useCalendarStore = create<CalendarState>()((set) => ({
  ...initialState(),
  select: (selectedDate) => set({ selectedDate }),
  move: (by) =>
    set((state) => {
      const month = shiftMonth(state.month, by)
      const now = today()
      return { month, direction: by, selectedDate: now.startsWith(monthKey(month)) ? now : isoDate(month, 1) }
    }),
}))

onAccountChange(() => useCalendarStore.setState(initialState()))

function followToday() {
  const state = useCalendarStore.getState()
  const now = today()
  if (state.today === now) return
  useCalendarStore.setState(state.selectedDate === state.today ? initialState() : { today: now })
}

window.addEventListener('focus', followToday)
document.addEventListener('visibilitychange', followToday)
