import { useNavigate } from 'react-router-dom'
import { Icon } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'

export function BackButton() {
  const navigate = useNavigate()
  return (
    <DreamButton
      type="button"
      variant="quiet"
      icon={<Icon name="back" />}
      onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/explore'))}
      className="-ml-2.5 justify-self-start"
    >
      回上一頁
    </DreamButton>
  )
}
