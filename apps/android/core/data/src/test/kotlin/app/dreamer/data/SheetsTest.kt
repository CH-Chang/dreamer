package app.dreamer.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

private val place = TabPlace(sheetId = 7, columnCount = 26)

private fun entityOf(tab: Tab, vararg cells: Pair<String, String>) =
    readRows(tab, listOf(cells.map { it.first }, cells.map { it.second })).single().entity

private fun kinds(requests: List<JsonObject>) = requests.map { it.keys.single() }

class SheetsTest {
    @Test
    fun `reads a dream whatever the order of the columns`() {
        val dream = entityOf(
            Tab.Dreams,
            "kind" to "nap", "date" to "2027/1/5", "email" to "u", "id" to "d", "tags" to """["a","b"]""", "visibility" to "hidden",
        )
        assertEquals("d", dream.id)
        assertEquals("u", dream.text("user_id"))
        assertEquals("2027-01-05", dream.text("date"))
        assertEquals("nap", dream.text("kind"))
        assertEquals("private", dream.text("visibility"))
        assertEquals(listOf("a", "b"), dream.texts("tags"))
        assertEquals("", dream.text("title"))
    }

    @Test
    fun `fills what an older sheet leaves out`() {
        val user = entityOf(Tab.Users, "email" to "a@b.c", "name" to "Ann")
        assertEquals("a@b.c", user.id)
        assertEquals("zh-TW", user.text("language"))
        assertEquals("public", user.text("default_visibility"))
        assertEquals("public", entityOf(Tab.Dreams, "id" to "d").text("visibility"))
        assertEquals(JsonNull, entityOf(Tab.Comments, "id" to "c").getValue("parent_id"))
        assertEquals("dream", entityOf(Tab.Comments, "id" to "c").text("target_type"))
    }

    @Test
    fun `keeps the kind and the address of each artwork tab`() {
        val video = entityOf(Tab.Videos, "id" to "v", "video_url" to "drive://x", "with_character" to "TRUE")
        val comic = entityOf(Tab.Comics, "id" to "c", "image_url" to "drive://y", "options" to "broken")
        assertEquals("video", video.text("kind"))
        assertEquals("drive://x", video.text("url"))
        assertEquals(JsonPrimitive(true), video["with_character"])
        assertEquals("comic", comic.text("kind"))
        assertEquals("drive://y", comic.text("url"))
        assertEquals(JsonObject(emptyMap()), comic["options"])
    }

    @Test
    fun `writes cells the way the web does`() {
        val entity = mapOf(
            "tags" to JsonArray(listOf(JsonPrimitive("a"))),
            "kind" to JsonPrimitive("night"),
            "visibility" to JsonPrimitive("private"),
        )
        val cells = Tab.Dreams.columns.associate { it.header to it.encode(entity) }
        assertEquals("""["a"]""", cells["tags"])
        assertEquals("[]", cells["title_candidates"])
        assertEquals("", cells["kind"])
        assertEquals("private", cells["visibility"])
        val long = mapOf("description" to JsonPrimitive("海".repeat(50_001)))
        assertThrows(ApiException::class.java) { Tab.Dreams.columns.forEach { it.encode(long) } }
    }

    @Test
    fun `touches only the cells that changed`() {
        val values = listOf(listOf("id", "name", "color", "note"), listOf("c", "海", "blue", "mine"))
        val stored = readRows(Tab.Categories, values).single().entity
        val save = Save(Table.Categories, stored + ("name" to JsonPrimitive("山")))
        assertEquals(listOf(updateCells(7, 1, 1, listOf("山"))), requestsFor(Tab.Categories, place, values, listOf(save)))
    }

    @Test
    fun `adds missing headers and rows and clears removed ones`() {
        val values = listOf(listOf("id", "name"), listOf("old", "海"))
        val added = mapOf("id" to JsonPrimitive("new"), "name" to JsonPrimitive("山"), "color" to JsonPrimitive("red"))
        val writes = listOf(Save(Table.Categories, added), Remove(Table.Categories, "old"))
        val requests = requestsFor(Tab.Categories, TabPlace(7, 2), values, writes)
        assertEquals(listOf("appendDimension", "updateCells", "updateCells", "appendCells"), kinds(requests))
        assertEquals(clearRow(7, 1), requests[2])
    }

    @Test
    fun `a sheet without an id column is refused`() {
        assertThrows(IllegalStateException::class.java) { readRows(Tab.Dreams, listOf(listOf("date"), listOf("2027-01-01"))) }
        assertTrue(readRows(Tab.Dreams, emptyList()).isEmpty())
    }
}
