package app.dreamer.data

import androidx.datastore.core.DataStore
import androidx.paging.PagingSource.LoadParams
import androidx.paging.PagingSource.LoadResult
import app.cash.turbine.test
import java.time.LocalDate
import java.time.YearMonth
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.OkHttpClient
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private class MemoryKeys : SigningKeys {
    val keys = mutableMapOf<String, SecretKey>()
    override fun save(alias: String, secret: String) = keys.set(alias, SecretKeySpec(secret.toByteArray(), HMAC))
    override fun find(alias: String) = keys[alias]
    override fun delete(alias: String) { keys.remove(alias) }
}

internal class MemoryStore<T>(value: T) : DataStore<T> {
    override val data = MutableStateFlow(value)
    override suspend fun updateData(transform: suspend (T) -> T) = data.updateAndGet { transform(it) }
}

private object OpenVault : Vault {
    override fun seal(text: String) = text.reversed()
    override fun open(sealed: String) = sealed.reversed()
}

private const val USER =
    """{"id":"1","handle":"ann","name":"Ann","avatar_url":"","default_visibility":"private","email":"a@b.c"}"""

private fun dream(id: String) =
    """{"id":"$id","date":"2027-01-01","kind":"night","title":"","description":"海","visibility":"public","is_mine":true}"""

class ApiTest {
    private val server = MockWebServer()
    private val keys = MemoryKeys()
    private val json = DataModule.json()
    private lateinit var api: Api
    private val scope = CoroutineScope(Dispatchers.Unconfined)
    private val savedKey = MemoryStore(SavedAiKey())
    private val drafts = DraftStore(MemoryStore(SavedDrafts()))
    private lateinit var aiKeys: AiKeyStore
    private lateinit var dreams: DreamRepository
    private lateinit var account: AccountRepository

    @Before
    fun start() {
        server.start()
        val sessions = SessionStore(MemoryStore(SavedSession()), keys)
        val url = server.url("/")
        val connections = ConnectionStore(MemoryStore(Connection(ConnectionMode.Server)), url)
        val client = OkHttpClient.Builder().addInterceptor(SigningInterceptor(sessions, keys, connections, json)).build()
        api = Api(client, connections, { error("No Drive") }, json)
        val publicDreams = PublicDreams(api)
        aiKeys = AiKeyStore(savedKey, sessions, OpenVault)
        dreams = DreamRepository(api, publicDreams)
        account = AccountRepository(
            api, sessions, connections, { error("No Drive") }, drafts, aiKeys, dreams, publicDreams, scope,
        )
    }

    @After
    fun stop() {
        scope.cancel()
        server.close()
    }

    private fun answer(body: String, code: Int = 200) = server.enqueue(MockResponse(code = code, body = body))

    private suspend fun signIn() {
        answer("""{"user":$USER,"token":"t","signingKey":"secret"}""")
        account.signIn(GoogleCredential("id", "nonce"))
        server.takeRequest()
    }

    @Test
    fun `signs every request once signed in`() = runTest {
        answer("""{"nonce":"n"}""")
        api.get<Map<String, String>>("session/nonce")
        assertNull(server.takeRequest().headers["X-Signature"])

        signIn()
        answer("[]")
        api.call<List<Dream>>("dreams/listMonth", api.argument(2027), api.argument(1))
        val request = server.takeRequest()
        val headers = request.headers
        val body = request.body!!.toByteArray()
        assertEquals("[2027,1]", body.decodeToString())
        assertEquals("Bearer t", headers["Authorization"])
        val text = canonicalRequest("POST", "/api/dreams/listMonth", headers["X-Date"]!!, headers["X-Nonce"]!!, body)
        assertEquals(signatureOf(keys.keys.values.single(), text), headers["X-Signature"])
    }

    @Test
    fun `corrects its clock and tries again`() = runTest {
        signIn()
        answer("""{"message":"時間","serverTime":4102444800000}""", 403)
        answer("[]")
        api.call<List<Dream>>("dreams/listAll")
        val first = server.takeRequest().headers
        val second = server.takeRequest().headers
        assertTrue(second["X-Date"]!!.startsWith("2100-01-01"))
        assertNotEquals(first["X-Nonce"], second["X-Nonce"])
    }

    @Test
    fun `ends only a session that the server refuses`() = runTest {
        signIn()
        account.user.test {
            assertEquals("ann", awaitItem()?.handle)
            answer("""{"message":"驗證碼錯誤","reason":"wrong_code"}""", 401)
            assertEquals("驗證碼錯誤", (attempt { api.call<String>("x/y") } as Loaded.Failed).notice)
            expectNoEvents()
            answer("""{"message":"請重新登入"}""", 401)
            attempt { api.call<String>("x/y") }
            assertNull(awaitItem())
            assertTrue(keys.keys.isEmpty())
        }
        assertTrue(account.hasExpired.first())
    }

    @Test
    fun `signing out forgets the key and the drafts of this person`() = runTest {
        signIn()
        val day = LocalDate.of(2027, 1, 1)
        aiKeys.save("secret key")
        drafts.change("1", day) { it.copy(description = "海") }
        drafts.change("2", day) { it.copy(description = "山") }
        assertEquals("yek terces", savedKey.data.value.sealed)
        assertEquals("secret key", aiKeys.current())
        answer("{}")
        account.signOut()
        assertEquals(SavedAiKey(), savedKey.data.value)
        assertEquals("", drafts.draft("1", day).first().description)
        assertEquals("山", drafts.draft("2", day).first().description)
        assertFalse(account.hasExpired.first())
    }

    @Test
    fun `pages through the feed`() = runTest {
        answer("""{"items":[${dream("a")}],"nextCursor":"2|a"}""")
        answer("""{"items":[${dream("b")}],"nextCursor":null}""")
        val source = CursorSource<Dream> { api.call("dreams/feed", api.argument(it)) }
        val first = source.load(LoadParams.Refresh(null, 10, false)) as LoadResult.Page
        assertEquals("2|a", first.nextKey)
        val second = source.load(LoadParams.Append("2|a", 10, false)) as LoadResult.Page
        assertNull(second.nextKey)
        assertEquals("[null]", server.takeRequest().body!!.utf8())
        assertEquals("""["2|a"]""", server.takeRequest().body!!.utf8())
    }

    @Test
    fun `reads the month again after a dream is written`() = runTest {
        answer("[]")
        dreams.month(YearMonth.of(2027, 1)).test {
            assertEquals(Loaded.Waiting, awaitItem())
            assertEquals(Loaded.Ready(emptyList<Dream>()), awaitItem())
            answer(dream("a"))
            answer("[${dream("a")}]")
            dreams.create(DreamInput("2027-01-01", "海", DreamKind.Night, emptyList(), Visibility.Public, emptyList()))
            assertEquals("a", (awaitItem() as Loaded.Ready).value.single().id)
        }
    }
}
