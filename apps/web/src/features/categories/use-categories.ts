import type { CategoryView, CategoryInput, CategoryPatch } from '@dreamer/core'
import { changeResource, refreshResources, useResource } from '../../shared/resource'
import { gateway } from '../../stores/session'

const OWN = 'categories/'

// Without a handle these are the viewer's own categories.
export const useCategories = (handle?: string) =>
  useResource(OWN + (handle ?? ''), () => gateway().categories.list(handle))

const change = (update: (categories: CategoryView[]) => CategoryView[]) => changeResource(OWN, update)

export async function createCategory(input: CategoryInput) {
  const category = await gateway().categories.create(input)
  change((categories) => [...categories, category])
}

export async function updateCategory(id: string, patch: CategoryPatch) {
  const category = await gateway().categories.update(id, patch)
  change((categories) => categories.map((current) => (current.id === id ? category : current)))
}

export async function deleteCategory({ id }: CategoryView) {
  await gateway().categories.delete(id)
  change((categories) => categories.filter((current) => current.id !== id))
  refreshResources('dream/', 'dreams/', 'dreams-all')
}
