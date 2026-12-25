import { create } from 'zustand'

interface StoragePlace {
  isGranted: boolean
  replacedBy: string | null
}

export const useStoragePlace = create<StoragePlace>()(() => ({ isGranted: false, replacedBy: null }))
