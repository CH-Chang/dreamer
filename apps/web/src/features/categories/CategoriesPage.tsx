import type { CategoryView } from '@dreamer/core'
import { useState, type CSSProperties } from 'react'
import { CategoryIcon } from './CategoryIcon'
import { useAction } from '../../shared/use-action'
import { MessageBox } from '../../shared/ui/MessageBox'
import { DreamButton } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { useAllDreams } from '../dreams/use-dream'
import { BackToMe } from '../me/BackToMe'
import { CategoryForm } from './CategoryForm'
import { createCategory, deleteCategory, updateCategory, useCategories } from './use-categories'

export default function CategoriesPage() {
  const { data: categories, error, reload } = useCategories()
  const { data: dreams } = useAllDreams()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<CategoryView | null>(null)
  const deletion = useAction(async (category: CategoryView) => {
    await deleteCategory(category)
    setDeleting(null)
  })

  return (
    <div className="mx-auto grid max-w-xl gap-7">
      <header className="grid gap-1">
        <BackToMe />
        <h1 className="font-serif text-title">類別</h1>
      </header>
      <CategoryForm nameLabel="類別名稱" submitText="新增" onSubmit={createCategory} />
      {!categories && (error ? <LoadError error={error} onRetry={reload} /> : <Spinner />)}
      {categories?.length === 0 && <p className="font-whisper text-fore-dim">還沒有類別</p>}
      <ul className="border-t border-line empty:hidden">
        {categories?.map((category) => (
          <li key={category.id} className="border-b border-line">
            {editingId === category.id ? (
              <div className="py-5">
                <CategoryForm
                  nameLabel="新的名稱"
                  submitText="儲存"
                  category={category}
                  onSubmit={async (fields) => {
                    await updateCategory(category.id, fields)
                    setEditingId(null)
                  }}
                  onCancel={() => setEditingId(null)}
                />
              </div>
            ) : (
              <CategoryRow
                category={category}
                count={dreams?.filter(({ tags }) => tags.includes(category.id)).length}
                onEdit={() => setEditingId(category.id)}
                onDelete={() => setDeleting(category)}
              />
            )}
          </li>
        ))}
      </ul>
      <MessageBox
        open={deleting !== null}
        title="刪除類別"
        message="這個類別也會從你的夢境上移除。"
        confirmText="刪除"
        busy={deletion.busy}
        error={deletion.error}
        onConfirm={() => deletion.run(deleting!)}
        onCancel={() => {
          setDeleting(null)
          deletion.clearError()
        }}
      />
    </div>
  )
}

interface CategoryRowProps {
  category: CategoryView
  count: number | undefined
  onEdit: () => void
  onDelete: () => void
}

const CategoryRow = ({ category: { name, icon, color }, count, onEdit, onDelete }: CategoryRowProps) => (
  <div className="flex min-h-14 items-center gap-3 py-1">
    <span
      aria-hidden="true"
      style={{ '--hue': color } as CSSProperties}
      className={`${color && 'hued'} grid size-8 shrink-0 place-items-center rounded-full text-sm ring-1 ring-current`}
    >
      <CategoryIcon icon={icon} name={name} />
    </span>
    <span className="min-w-0 flex-1">
      <span className="font-serif wrap-anywhere">{name}</span>
      {count !== undefined && <span className="block text-label text-fore-dim">{count} 個夢</span>}
    </span>
    <span className="flex shrink-0">
      <DreamButton type="button" variant="quiet" size="sm" onClick={onEdit}>
        編輯
      </DreamButton>
      <DreamButton type="button" variant="quiet" size="sm" onClick={onDelete}>
        刪除
      </DreamButton>
    </span>
  </div>
)
