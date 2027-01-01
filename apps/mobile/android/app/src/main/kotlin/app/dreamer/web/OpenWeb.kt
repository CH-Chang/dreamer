package app.dreamer.web

import android.app.Activity
import android.content.Intent
import app.dreamer.journal.WebActivity

fun Activity.openWeb(from: Intent) =
    startActivity(Intent(from.action, from.data, this, WebActivity::class.java))
