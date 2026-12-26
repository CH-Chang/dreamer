export type Choice = [label: string, choose: () => void]

export const copyChoice = (text: string, onNotice: (notice: string) => void, onDone: () => void): Choice => [
  '複製文字',
  () => {
    onDone()
    navigator.clipboard.writeText(text).then(
      () => onNotice('已複製'),
      () => onNotice('無法複製，請長按文字選取'),
    )
  },
]
