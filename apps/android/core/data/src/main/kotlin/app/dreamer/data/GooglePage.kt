package app.dreamer.data

enum class GooglePage(val url: String) {
    Keys("https://aistudio.google.com/api-keys"),
    Projects("https://aistudio.google.com/projects"),
    Credits("https://aistudio.google.com/billing"),
    Terms("https://ai.google.dev/gemini-api/terms"),
    NewProject("https://console.cloud.google.com/projectcreate"),
    ProjectBilling("https://console.cloud.google.com/billing/projects"),
    ProjectApi("https://console.cloud.google.com/apis/library/aiplatform.googleapis.com"),
    ProjectId("https://console.cloud.google.com/welcome"),
}

val Throwable.googlePage get() = (this as? ApiException)?.reason?.let { reason ->
    GooglePage.entries.find { it.name == reason }
}
