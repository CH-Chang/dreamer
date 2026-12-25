import { siteAddress } from '../../shared/site-address'
import { operator } from '../legal/operator'
import { textLink } from '../legal/text'

interface Props {
  checked: boolean
  onChange: (checked: boolean) => void
}

export const ConsentCheckbox = ({ checked, onChange }: Props) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[0.9375rem]">
    <input
      type="checkbox"
      required
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className="size-5 shrink-0 accent-accent"
    />
    <span>
      我已滿 {operator.minimumAge} 歲，並同意
      <DocumentLink path="/terms" name="服務條款" />與
      <DocumentLink path="/privacy" name="隱私權聲明" />
    </span>
  </label>
)

// The full address opens a tab, or the system browser from the app, so the form stays as it is.
const DocumentLink = ({ path, name }: { path: string; name: string }) => (
  <a href={siteAddress(path)} target="_blank" rel="noopener" className={textLink}>
    {name}
  </a>
)
