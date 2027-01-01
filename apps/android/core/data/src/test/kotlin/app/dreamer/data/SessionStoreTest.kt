package app.dreamer.data

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionStoreTest {
    private val keys = object : SigningKeys {
        override fun save(alias: String, secret: String) = Unit
        override fun find(alias: String) = null
        override fun delete(alias: String) = Unit
    }
    private val saved = MemoryStore(SavedSession())
    private val store = SessionStore(saved, keys)

    private suspend fun open(id: String) = store.open(
        DataModule.json().decodeFromString<User>("""{"id":"$id","handle":"$id","name":"$id","avatar_url":"","default_visibility":"private"}"""),
        "token $id",
        "secret",
    )

    @Test
    fun `unseen codes wait for the person they belong to`() = runTest {
        open("ann")
        store.markCodes(true)
        assertTrue(SessionStore(saved, keys).hasUnseenCodes())
        store.close("token ann")
        assertFalse(store.hasUnseenCodes())
        open("bob")
        assertFalse(store.hasUnseenCodes())
        open("ann")
        assertTrue(store.hasUnseenCodes())
        store.markCodes(false)
        assertFalse(store.hasUnseenCodes())
    }
}
