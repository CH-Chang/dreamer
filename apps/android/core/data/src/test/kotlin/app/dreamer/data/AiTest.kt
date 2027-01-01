package app.dreamer.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private fun read(text: String) = Json.parseToJsonElement(text)

private fun AiCall.at(vararg path: Any) = body!!.textAt(*path)

class AiTest {
    @Test
    fun `a key goes to the Gemini API and a project to its own address`() {
        val text = TextPrompt("夢", "標題")
        val withKey = textCall(null, ModelChoice("gemini-3.8-flash"), text)
        assertEquals("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", withKey.url)
        assertTrue(withKey.hasKey)
        val withProject = textCall("my-project", ModelChoice("gemini-3.5-flash"), text)
        assertFalse(withProject.hasKey)
        assertEquals(
            "https://aiplatform.googleapis.com/v1/projects/my-project/locations/global/publishers/google/models/gemini-3.5-flash:generateContent",
            withProject.url,
        )
        assertEquals("標題", withProject.at("systemInstruction", "parts", 0, "text"))
    }

    @Test
    fun `leaves the shape of a comic to the model unless one is chosen`() {
        val auto = comicCall(null, fitChoice(ModelKind.Comic, null), "夢")
        assertFalse("aspectRatio" in auto.body!!.at("generationConfig", "imageConfig") as JsonObject)
        val wide = comicCall(null, ModelChoice("gemini-3.1-flash-image", mapOf("size" to "2K", "ratio" to "16:9")), "夢")
        assertEquals("16:9", wide.at("generationConfig", "imageConfig", "aspectRatio"))
    }

    @Test
    fun `asks for a large video by address when a key is used`() {
        val options = mapOf("seconds" to "8", "resolution" to "1080p", "ratio" to "16:9")
        val choice = ModelChoice("gemini-omni-1.2-flash", options)
        assertEquals("uri", videoCall(null, choice, "夢").at("response_format", 0, "delivery"))
        assertEquals("inline", videoCall("my-project", choice, "夢").at("response_format", 0, "delivery"))
    }

    @Test
    fun `keeps only options that the model has`() {
        val choice = ModelChoice("gemini-3.1-flash-lite-image", mapOf("size" to "4K", "ratio" to "1:1", "sound" to "on"))
        assertEquals(
            ModelChoice("gemini-3.1-flash-lite-image", mapOf("size" to "1K", "ratio" to "1:1")),
            fitChoice(ModelKind.Comic, choice),
        )
        assertEquals("gemini-3.8-flash", fitChoice(ModelKind.Text, ModelChoice("gemini-3.5-flash"), withKey = true).model)
    }

    @Test
    fun `reads titles without their list marks`() {
        assertEquals(listOf("海邊的列車", "3.5 公里", "月下"), readTitles("1. 海邊的列車\n\n3.5 公里\n* 月下\n- 第四個"))
    }

    @Test
    fun `skips the thoughts of the model`() {
        val answer = read("""{"candidates":[{"content":{"parts":[{"text":"想","thought":true},{"text":" 海 "}]}}]}""")
        assertEquals("海", readText(answer))
    }

    @Test
    fun `reads the state of a video`() {
        assertEquals(VideoState.Running, readVideo(read("""{"status":"queued"}""")))
        assertEquals(VideoState.Running, readVideo(read("""{"name":"x"}""")))
        assertEquals(VideoState.Failed("滿了"), readVideo(read("""{"done":true,"error":{"message":"滿了"}}""")))
        val done = readVideo(read("""{"done":true,"response":{"videos":[{"bytesBase64Encoded":"AQI="}]}}""")) as VideoState.Done
        assertArrayEquals(byteArrayOf(1, 2), done.media.bytes)
        assertEquals("video/mp4", done.media.mimeType)
    }

    @Test
    fun `explains a refusal and where to solve it`() {
        val invalid = read("""{"error":{"code":400,"message":"bad","details":[{"reason":"API_KEY_INVALID"}]}}""")
        assertEquals(GooglePage.Keys, refusalOf(400, invalid, hasKey = true).googlePage)
        val disabled = read("""{"error":{"code":403,"details":[{"reason":"SERVICE_DISABLED"}]}}""")
        assertEquals(GooglePage.ProjectApi, refusalOf(403, disabled, hasKey = false).googlePage)
        assertEquals("你的 GCP 專案回應錯誤：500", refusalOf(500, JsonObject(emptyMap()), hasKey = false).notice)
    }

    @Test
    fun `tells which kinds a key can make`() {
        val answer = read("""{"models":[{"name":"models/gemini-3.8-flash"},{"name":"models/gemini-3-pro-image"}]}""")
        assertEquals(listOf(AiReadiness.Ready, AiReadiness.Billing, AiReadiness.Missing), findingsOf(answer).map(AiFinding::state))
    }
}
