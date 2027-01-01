package app.dreamer.data

import app.cash.turbine.test
import java.io.IOException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

class LoadedTest {
    private val ready = Loaded.Ready("dream")

    @Test
    fun keepsTheValueWhenItIsReadAgain() = runTest {
        val dream = flowOf(Unit).load { "dream" }
        assertEquals(listOf(Loaded.Waiting, ready), dream.toList())
        assertEquals(listOf(ready), dream.toList())
    }

    @Test
    fun keepsTheValueWhenAnUpdateFails() = runTest {
        val revision = MutableStateFlow(0)
        val answers = listOf("dream", null, "sea")
        revision.load { answers[revision.value] ?: throw IOException() }.test {
            assertEquals(Loaded.Waiting, awaitItem())
            assertEquals(ready, awaitItem())
            revision.value = 1
            expectNoEvents()
            revision.value = 2
            assertEquals(Loaded.Ready("sea"), awaitItem())
        }
    }

    @Test
    fun opensEachKeyOnce() = runTest {
        val opened = mutableListOf<Int>()
        val followed: Flow<Int> = flowOf(1, 1, 2).follow { opened += it; flowOf(it) }
        followed.toList()
        flowOf(2).follow { opened += it; flowOf(it) }.toList()
        assertEquals(listOf(1, 2, 2), opened)
    }
}
