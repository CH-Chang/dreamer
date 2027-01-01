package app.dreamer.data

import java.time.Instant
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val OWNER = "google-p"
private val account = DriveAccount("Ann", "a@b.c", permissionId = "p")
private val start: Instant = Instant.parse("2027-01-01T08:00:00Z")

class DiaryTest {
    private val sheets = FakeSheets()
    private val store = SheetStore(Spreadsheet(sheets, "sheet"))
    private var now = start
    private var created = 0
    private val createId = { "id${++created}" }
    private val diary = Diary(store, OWNER, { now }, createId, hasFile = { it == "drive://kept" })

    private suspend fun signIn(acceptedTerms: Boolean = true) = store.signIn(account, "zh-TW", acceptedTerms, { now }, createId)

    private suspend fun call(procedure: String, vararg arguments: JsonElement) = diary.call(procedure, arguments.toList())

    private suspend fun failure(work: suspend () -> Unit) = runCatching { work() }.exceptionOrNull() as ApiException

    private suspend fun dream(description: String = "海", vararg tags: String): JsonObject = call(
        "dreams/create",
        buildJsonObject {
            put("date", "2027-01-01")
            put("description", description)
            putJsonArray("tags") { tags.forEach { add(JsonPrimitive(it)) } }
        },
    ).jsonObject

    private suspend fun artwork(dreamId: String, source: String): JsonObject {
        call("users/update", buildJsonObject { put("custom_gcp_project_id", "my-project") })
        val input = buildJsonObject {
            put("dreamId", dreamId)
            put("kind", "comic")
            put("mode", "custom")
        }
        val id = call("artworks/begin", input).jsonObject.id
        return call("artworks/finish", JsonPrimitive(id), JsonPrimitive(source)).jsonObject
    }

    @Test
    fun `finds the diary before making one`() = runTest {
        assertNull(sheets.findSpreadsheet())
        assertEquals("made", sheets.createSpreadsheet())
        sheets.files = """{"files":[{"id":"old","trashed":true},{"id":"kept","trashed":false}]}"""
        assertEquals("kept", sheets.findSpreadsheet()?.id)
    }

    @Test
    fun `a new diary asks for consent and links the account once`() = runTest {
        assertEquals("needs_terms", failure { signIn(acceptedTerms = false) }.reason)
        val user = signIn()
        assertEquals(OWNER, user.id)
        assertEquals("private", user.text("default_visibility"))
        assertEquals(listOf("private"), sheets.column("users", "default_visibility"))
        assertEquals(listOf("custom"), sheets.column("users", "ai_mode"))
        assertEquals(user, signIn(acceptedTerms = false))
        assertEquals(listOf("p"), sheets.column("identities", "subject"))
        assertEquals(Tab.entries.map(Tab::title).toSet(), sheets.tabs.keys)
    }

    @Test
    fun `an older diary keeps its person`() = runTest {
        sheets.put("users", listOf("email", "name", "consented_at"), listOf("a@b.c", "Ann", ""))
        assertEquals("needs_consent", failure { signIn(acceptedTerms = false) }.reason)
        assertEquals("a@b.c", signIn().id)
        assertEquals(listOf("a@b.c"), sheets.column("users", "id"))
        assertEquals(listOf("a@b.c"), sheets.column("identities", "user_id"))
    }

    @Test
    fun `writes a dream and logs each change`() = runTest {
        signIn()
        val id = dream().id
        assertEquals(listOf("2027-01-01"), sheets.column("dreams", "date"))
        assertEquals(1, call("dreams/listMonth", JsonPrimitive(2027), JsonPrimitive(1)).jsonArray.size)
        assertEquals(0, call("dreams/listMonth", JsonPrimitive(2027), JsonPrimitive(2)).jsonArray.size)

        call("dreams/update", JsonPrimitive(id), buildJsonObject { put("title", "浪") })
        call("dreams/update", JsonPrimitive(id), buildJsonObject { put("title", "浪") })
        val log = call("dreams/history", JsonPrimitive(id)).jsonArray.single().jsonObject
        assertEquals(buildJsonObject { put("title", changeOf("", "浪")) }, log["changes"])
        val read = call("dreams/get", JsonPrimitive(id)).jsonObject
        assertEquals("浪", read.text("title"))
        assertEquals("Ann", read.getValue("author").jsonObject.text("name"))

        call("dreams/delete", JsonPrimitive(id))
        assertEquals(emptyList<String>(), sheets.column("dreams", "id"))
        assertEquals(emptyList<String>(), sheets.column("edit_logs", "id"))
        assertEquals(404, failure { call("dreams/get", JsonPrimitive(id)) }.status)
    }

    @Test
    fun `refuses a dream of the day after tomorrow`() = runTest {
        signIn()
        val input = buildJsonObject {
            put("date", "2027-01-03")
            put("description", "海")
        }
        assertEquals("日期不可晚於今天", failure { call("dreams/create", input) }.notice)
    }

    @Test
    fun `a removed category leaves its dreams`() = runTest {
        signIn()
        val category = call("categories/create", buildJsonObject { put("name", "水") }).jsonObject
        assertEquals("1", category.text("sort_order"))
        val id = dream("海", category.id, "other").id
        call("categories/delete", JsonPrimitive(category.id))
        assertEquals(JsonArray(emptyList()), call("categories/list"))
        assertEquals(listOf("other"), call("dreams/get", JsonPrimitive(id)).jsonObject.texts("tags"))
    }

    @Test
    fun `a lost file marks its artwork and comes back`() = runTest {
        signIn()
        val dreamId = dream().id
        val kept = artwork(dreamId, "drive://kept")
        val gone = artwork(dreamId, "drive://gone")
        diary.markLost("drive://gone")
        assertFalse("lost" in sheets.column("comics", "status"))

        now = start.plusSeconds(3600)
        diary.markLost("drive://gone")
        diary.markLost("drive://kept")
        assertEquals(listOf("lost", "lost"), sheets.column("comics", "status"))
        call("artworks/restore", JsonPrimitive(kept.id))
        assertEquals("雲端硬碟裡還是找不到這個檔案", failure { call("artworks/restore", JsonPrimitive(gone.id)) }.notice)
        call("artworks/delete", JsonPrimitive(gone.id))
        assertEquals(listOf("drive://kept"), sheets.column("comics", "image_url"))
    }

    @Test
    fun `reads every procedure and refuses the shared ones`() = runTest {
        signIn()
        for (procedure in listOf("users/profile", "users/listIdentities", "dreams/listAll", "artworks/listMine", "models/list")) {
            call(procedure)
        }
        val data = call("users/exportData").jsonObject
        assertTrue(data.keys.containsAll(listOf("user", "dreams", "categories", "artworks", "comments", "editLogs", "security")))
        for (procedure in listOf("dreams/feed", "comments/create", "messages/send", "users/isHandleFree")) {
            assertEquals(404, failure { call(procedure) }.status)
        }
    }

    @Test
    fun `reads once while the copy is fresh`() = runTest {
        signIn()
        call("dreams/listAll")
        sheets.asked.clear()
        call("dreams/listAll")
        call("categories/list")
        assertTrue(sheets.asked.isEmpty())
    }
}
