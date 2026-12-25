import { googlePages } from '../../app/google-pages'
import { Icon } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'

export const GoogleLink = ({ page, children }: { page: keyof typeof googlePages; children: string }) => (
  <DreamButton
    as="a"
    href={googlePages[page]}
    target="_blank"
    rel="noopener noreferrer"
    variant="quiet"
    icon={<Icon name="open" />}
    className="-ml-2.5 justify-self-start"
  >
    {children}
  </DreamButton>
)
