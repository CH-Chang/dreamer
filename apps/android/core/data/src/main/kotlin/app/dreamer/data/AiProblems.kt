package app.dreamer.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

private class Problem(sign: String, val message: String, val page: GooglePage? = null) {
    val sign = Regex(sign, RegexOption.IGNORE_CASE)
}

private val keyProblems = listOf(
    Problem("API_KEY_\\w+_BLOCKED", "這把金鑰設了使用限制，不能在這裡使用。請建立一把新的金鑰。", GooglePage.Keys),
    Problem("leaked", "Google 停用了這把金鑰，因為它可能已經外流。請建立一把新的金鑰。", GooglePage.Keys),
    Problem(
        "FREE_TIER_VERIFICATION_REQUIRED",
        "Google 要先驗證你的專案，才能使用免費額度。請在專案頁完成驗證。",
        GooglePage.Projects,
    ),
    Problem(
        "API_KEY_INVALID|^401",
        "Google 不認得這把金鑰。請重新複製整串。剛建立的金鑰最多要等一分鐘才能使用。",
        GooglePage.Keys,
    ),
    Problem("^402", "預付的額度用完了，請先加值。", GooglePage.Credits),
    Problem("location is not supported", "你所在的地區還不能使用 Gemini API。"),
    Problem("BILLING_DISABLED|FAILED_PRECONDITION", "這個功能需要帳單，請先替專案開啟。", GooglePage.Projects),
    Problem("^403", "這個專案目前不能使用，可能需要驗證或處理帳單。", GooglePage.Projects),
    Problem("^404", "這把金鑰不能使用目前的模型，請在設定換一個。"),
    Problem("^429", "額度用完了，請稍後再試。漫畫和影片沒有免費額度，需要先開啟帳單。", GooglePage.Projects),
    Problem("^4", "Google 沒有接受這次的內容，請調整後再試。"),
    Problem("^", "Google 暫時無法使用，請稍後再試。"),
)

private val projectProblems = listOf(
    Problem(
        "SERVICE_DISABLED",
        "專案還沒啟用 Agent Platform API。剛啟用的話，請等幾分鐘再試。",
        GooglePage.ProjectApi,
    ),
    Problem("BILLING_DISABLED", "專案還沒連結帳單帳戶。", GooglePage.ProjectBilling),
    Problem(
        "IAM_PERMISSION_DENIED|USER_PROJECT_DENIED|CONSUMER_INVALID|RESOURCE_PROJECT_INVALID",
        "找不到這個專案，或你的帳號沒有權限。請檢查專案 ID 和登入的帳號。",
        GooglePage.ProjectId,
    ),
)

internal fun refusalOf(status: Int, answer: JsonElement, hasKey: Boolean): ApiException {
    val error = answer.at("error")
    val reasons = (error.at("details") as? JsonArray).orEmpty().map { it.textAt("reason") }
    val facts = listOf(status, (error.at("code") as? JsonPrimitive)?.contentOrNull, error.textAt("status"), error.textAt("message")) + reasons
    val text = facts.joinToString(" ")
    val problem = (if (hasKey) keyProblems else projectProblems).find { it.sign.containsMatchIn(text) }
    val message = problem?.message ?: "你的 GCP 專案回應錯誤：${error.textAt("message").ifEmpty { "$status" }}"
    return noticeOf(message, status, problem?.page?.name)
}
