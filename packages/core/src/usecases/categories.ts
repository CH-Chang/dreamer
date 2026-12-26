import type { Category } from '../domain/entities'
import { applyPatch, requireString, requireText, requireValid, type Validators } from '../domain/validation'
import { remove, save } from '../ports/store'
import { forbidden, notFound, requireUser, requireViewer, type Dependencies, type Viewer } from './context'
import { findPerson } from './people'

export type CategoryView = Omit<Category, 'user_id'>

export const toCategoryView = ({ user_id: _, ...view }: Category): CategoryView => view

export type CategoryInput = Pick<Category, 'name'> & Partial<Pick<Category, 'color' | 'icon'>>

export type CategoryPatch = Partial<Pick<Category, 'name' | 'color' | 'icon' | 'sort_order'>>

const isFiniteNumber = (value: unknown): value is number => Number.isFinite(value)

const validators: Validators<Category> = {
  name: (value) => requireText(value, '類別名稱'),
  color: (value) => requireString(value, '顏色'),
  icon: (value) => requireString(value, '圖示'),
  sort_order: (value) => requireValid(value, isFiniteNumber, '排序'),
}

export function createCategoryUsecases({ store, createId, now }: Dependencies) {
  const requireOwn = async (viewer: Viewer, id: string): Promise<Category> => {
    const userId = requireViewer(viewer)
    const category = await store.categories.get(id)
    if (!category) throw notFound('類別')
    if (category.user_id !== userId) throw forbidden()
    return category
  }

  return {
    async list(viewer: Viewer, handle?: string | null): Promise<CategoryView[]> {
      const user_id = handle ? (await findPerson(store, viewer, handle))?.user.id : viewer
      if (!user_id) return []
      const categories = await store.categories.find({
        where: { user_id },
        orderBy: { field: 'sort_order', direction: 'asc' },
      })
      if (user_id === viewer || !categories.length) return categories.map(toCategoryView)
      const used = await store.dreams.countBy('tags', { where: { user_id, visibility: 'public' } })
      return categories.filter(({ id }) => used.has(id)).map(toCategoryView)
    },

    async create(viewer: Viewer, { name, color = '', icon = '' }: CategoryInput): Promise<CategoryView> {
      const { id: user_id } = await requireUser(store, viewer)
      const [last] = await store.categories.find({
        where: { user_id },
        orderBy: { field: 'sort_order', direction: 'desc' },
        limit: 1,
      })
      const category: Category = {
        id: createId(),
        user_id,
        name: requireText(name, '類別名稱'),
        color: requireString(color, '顏色'),
        icon: requireString(icon, '圖示'),
        sort_order: (last?.sort_order ?? 0) + 1,
        created_at: now().toISOString(),
      }
      await store.commit([save('categories', category)])
      return toCategoryView(category)
    },

    async update(viewer: Viewer, id: string, patch: CategoryPatch): Promise<CategoryView> {
      const category = applyPatch(await requireOwn(viewer, id), patch, validators)
      await store.commit([save('categories', category)])
      return toCategoryView(category)
    },

    async delete(viewer: Viewer, id: string): Promise<void> {
      const { user_id } = await requireOwn(viewer, id)
      const dreams = await store.dreams.find({ where: { user_id } })
      await store.commit([
        ...dreams
          .filter((dream) => dream.tags.includes(id))
          .map((dream) => save('dreams', { ...dream, tags: dream.tags.filter((tag) => tag !== id) })),
        remove('categories', id),
      ])
    },
  }
}
