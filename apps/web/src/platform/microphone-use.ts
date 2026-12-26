let stopUser: (() => void) | null = null

// Voice recording and speech input cannot listen at the same time, so the newest one stops the other.
export function takeMicrophone(stop: () => void): () => void {
  stopUser?.()
  stopUser = stop
  return () => {
    if (stopUser === stop) stopUser = null
  }
}
