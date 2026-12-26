let playing: HTMLAudioElement | null = null

export const pauseAudio = () => playing?.pause()

export function playAlone(audio: HTMLAudioElement) {
  if (playing !== audio) playing?.pause()
  playing = audio
}
