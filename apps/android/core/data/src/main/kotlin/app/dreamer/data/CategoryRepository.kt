package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

@Singleton
class CategoryRepository @Inject internal constructor(private val api: Api, private val dreams: DreamRepository) {
    private val revision = MutableStateFlow(0)

    fun categories(handle: String? = null): Flow<Loaded<List<Category>>> =
        revision.load { api.call("categories/list", api.argument(handle)) }

    suspend fun create(fields: CategoryFields) = change { api.run("categories/create", api.argument(fields)) }

    suspend fun update(id: String, fields: CategoryFields) =
        change { api.run("categories/update", api.argument(id), api.argument(fields)) }

    suspend fun delete(id: String) {
        change { api.run("categories/delete", api.argument(id)) }
        dreams.refresh()
    }

    fun refresh() = revision.update { it + 1 }

    private suspend fun change(work: suspend () -> Unit) {
        work()
        refresh()
    }
}
