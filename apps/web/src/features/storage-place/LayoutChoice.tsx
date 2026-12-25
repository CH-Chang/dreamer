import type { FolderLayout } from '../../app/drive-folder'
import { ChoiceGroup, type Choice } from '../../shared/ui/ChoiceGroup'

const layouts: Choice<FolderLayout>[] = [
  { value: 'together', label: '放在一起', hint: '漫畫和影片直接放在這個資料夾。' },
  { value: 'split', label: '分開放', hint: '放進「漫畫」和「影片」兩個子資料夾。' },
]

interface Props {
  value: FolderLayout
  disabled?: boolean
  onChange: (layout: FolderLayout) => void
}

export const LayoutChoice = (props: Props) => <ChoiceGroup label="漫畫和影片" choices={layouts} {...props} />
