import { CategoryIcon } from './CategoryIcon'
import { useCategories } from './use-categories'

export function TagChips({ tags, owner }: { tags: string[]; owner?: string }) {
  const { data: categories = [] } = useCategories(owner)
  const shown = categories.filter(({ id }) => tags.includes(id))
  if (!shown.length) return null

  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1">
      {shown.map(({ id, name, icon, color }) => (
        <span key={id} className="inline-flex items-center gap-1.5 text-label text-fore-dim">
          <span style={{ color: color || undefined }}>
            <CategoryIcon icon={icon} name={name} />
          </span>
          {name}
        </span>
      ))}
    </span>
  )
}
