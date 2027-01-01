package app.dreamer.data

import androidx.paging.Pager
import androidx.paging.PagingConfig
import androidx.paging.PagingData
import androidx.paging.PagingSource
import androidx.paging.PagingState
import java.io.IOException
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.SerializationException

private const val PAGE_SIZE = 10

internal fun <T : Any> pages(load: suspend (String?) -> Page<T>): Flow<PagingData<T>> =
    Pager(PagingConfig(PAGE_SIZE, prefetchDistance = PAGE_SIZE * 2)) { CursorSource(load) }.flow

internal class CursorSource<T : Any>(private val read: suspend (String?) -> Page<T>) : PagingSource<String, T>() {
    override suspend fun load(params: LoadParams<String>): LoadResult<String, T> = try {
        val page = read(params.key)
        LoadResult.Page(page.items, prevKey = null, nextKey = page.nextCursor)
    } catch (error: IOException) {
        LoadResult.Error(error)
    } catch (error: SerializationException) {
        LoadResult.Error(error)
    }

    override fun getRefreshKey(state: PagingState<String, T>) = null
}
