import { useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'

export function BackButton() {
  const navigate = useNavigate()
  const isFirstPage = useLocation().key === 'default'

  if (isFirstPage) return null
  return (
    <DreamButton
      type="button"
      variant="quiet"
      icon={<Icon name="back" />}
      className="-ml-2.5 justify-self-start"
      onClick={() => navigate(-1)}
    >
      回上一頁
    </DreamButton>
  )
}
