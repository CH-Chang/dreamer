package app.dreamer.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.HttpUrl

private fun JsonElement.at(vararg path: String) = path.fold(this) { element, name -> element.jsonObject.getValue(name) }

private fun JsonElement.number(vararg path: String) = at(*path).jsonPrimitive.int

private fun JsonElement.rows() = at("rows").jsonArray.map { row ->
    row.at("values").jsonArray.map { (it.jsonObject["userEnteredValue"] as? JsonObject)?.text("stringValue").orEmpty() }
}

internal class FakeSheets : GoogleRequest {
    private val ids = mutableMapOf<Int, String>()
    val tabs = mutableMapOf<String, MutableList<MutableList<String>>>()
    val asked = mutableListOf<String>()
    var files = """{"files":[]}"""

    override suspend fun send(url: HttpUrl, body: JsonObject?): String {
        asked += url.encodedPath.substringAfterLast('/')
        return when {
            "drive" in url.pathSegments -> if (body == null) files else """{"id":"made"}"""
            url.encodedPath.endsWith("values:batchGet") -> read(url.queryParameterValues("ranges").filterNotNull())
            url.encodedPath.endsWith(":batchUpdate") -> "{}".also { body!!.at("requests").jsonArray.forEach(::edit) }
            else -> places()
        }
    }

    fun put(title: String, vararg rows: List<String>) {
        ids[ids.size + 1] = title
        tabs[title] = rows.mapTo(mutableListOf()) { it.toMutableList() }
    }

    fun column(title: String, header: String): List<String> {
        val rows = tabs.getValue(title)
        val index = rows.first().indexOf(header)
        return rows.drop(1).filter { row -> row.any(String::isNotEmpty) }.map { it.getOrElse(index) { "" } }
    }

    private fun read(ranges: List<String>) = ranges.joinToString(",", """{"valueRanges":[""", "]}") { range ->
        """{"values":${Json.encodeToString<List<List<String>>>(tabs[range.trim('\'')].orEmpty())}}"""
    }

    private fun places() = ids.entries.joinToString(",", """{"sheets":[""", "]}") { (id, title) ->
        """{"properties":{"title":"$title","sheetId":$id,"gridProperties":{"columnCount":26}}}"""
    }

    private fun edit(request: JsonElement) {
        val (kind, detail) = request.jsonObject.entries.single()
        when (kind) {
            "addSheet" -> {
                val title = detail.at("properties", "title").jsonPrimitive.content
                ids[detail.number("properties", "sheetId")] = title
                tabs[title] = mutableListOf()
            }
            "appendCells" -> tab(detail.number("sheetId")) += detail.rows().map { it.toMutableList() }
            "updateCells" -> if ("range" in detail.jsonObject) {
                tab(detail.number("range", "sheetId"))[detail.number("range", "startRowIndex")].replaceAll { "" }
            } else {
                val rows = tab(detail.number("start", "sheetId"))
                val first = detail.number("start", "rowIndex")
                val column = detail.number("start", "columnIndex")
                while (rows.size <= first) rows += mutableListOf<String>()
                detail.rows().single().forEachIndexed { index, cell ->
                    val row = rows[first]
                    while (row.size <= column + index) row += ""
                    row[column + index] = cell
                }
            }
        }
    }

    private fun tab(id: Int) = tabs.getValue(ids.getValue(id))
}
