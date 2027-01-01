package app.dreamer.data

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private val builtIn = "https://dreamer.example.com/".toHttpUrl()

private suspend fun noticeFrom(work: suspend () -> Unit) = (runCatching { work() }.exceptionOrNull() as ApiException).notice

class ConnectionTest {
    private val server = MockWebServer()
    private val client = OkHttpClient()
    private val json = DataModule.json()
    private val connections = ConnectionStore(MemoryStore(Connection()), builtIn)
    private val finder = ServerFinder(client, json)

    @Before
    fun start() = server.start()

    @After
    fun stop() = server.close()

    private fun answer(body: String) = server.enqueue(MockResponse(body = body))

    @Test
    fun `reads an address as it is typed`() = runTest {
        assertEquals("https://a.example/", serverOf(" a.example/path?x=1 ").toString())
        assertEquals("http://localhost:8787/", serverOf("localhost:8787").toString())
        assertEquals("為了保護你的夢，只能連線到 https 網址", noticeFrom { serverOf("http://a.example") })
        assertEquals("為了保護你的夢，只能連線到 https 網址", noticeFrom { serverOf("ftp://a.example") })
        assertEquals("網址格式不正確", noticeFrom { serverOf("") })
        assertEquals("網址格式不正確", noticeFrom { serverOf("https://me:secret@a.example") })
    }

    @Test
    fun `accepts only a server of this app`() = runTest {
        answer("""{"ok":true,"googleClientId":"g","mediaReader":"m"}""")
        answer("""{"ok":true,"googleClientId":"g","mediaReader":"m"}""")
        val address = "http://localhost:${server.port}/"
        assertEquals(address, finder.find(address))
        answer("{}")
        answer("{}")
        assertEquals("這個網址不是夢貘伺服器", noticeFrom { finder.find(address) })
    }

    @Test
    fun `remembers how the diary is kept`() = runTest {
        assertNull(connections.connection.first().mode)
        assertEquals("https://dreamer.example.com", connections.address)
        connections.connectDrive()
        assertTrue(connections.isDrive)
        assertTrue(connections.connection.first().offersAi)
        assertFalse(connections.connection.first().capabilities.community)
        connections.finishAiOffer()
        assertFalse(connections.connection.first().offersAi)
        connections.report(DriveProblem.Access)
        connections.disconnect()
        assertNull(connections.problem.value)
        assertEquals(Connection(), connections.connection.first())
        connections.connectServer("https://other.example/")
        assertEquals("https://other.example", connections.address)
        assertTrue(connections.connection.first().capabilities.community)
    }

    @Test
    fun `sends the same call to the chosen place`() = runTest {
        val asked = mutableListOf<String>()
        val drive = Backend { path, body ->
            asked += "$path $body"
            "[]"
        }
        val api = Api(client, connections, { drive }, json)
        connections.connectServer("${server.url("/")}")
        answer("[]")
        api.call<List<Dream>>("dreams/listMonth", api.argument(2027), api.argument(1))
        assertEquals("/api/dreams/listMonth", server.takeRequest().url.encodedPath)
        connections.connectDrive()
        api.call<List<Dream>>("dreams/listMonth", api.argument(2027), api.argument(1))
        assertEquals(listOf("dreams/listMonth [2027,1]"), asked)
        assertEquals(1, server.requestCount)
    }
}
