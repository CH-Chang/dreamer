package app.dreamer.data

private const val ACCESS = "google_access"

fun noticeOf(message: String, status: Int = 0, reason: String? = null) = ApiException(status, Refusal(message, reason))

fun accessRequired() = noticeOf("需要你的 Google 授權才能繼續", reason = ACCESS)

val Throwable.needsGoogleAccess get() = (this as? ApiException)?.reason == ACCESS
