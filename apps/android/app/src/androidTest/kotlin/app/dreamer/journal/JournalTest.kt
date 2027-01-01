package app.dreamer.journal

import android.content.Context
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import app.dreamer.account.Identities
import app.dreamer.account.IdentitiesModule
import app.dreamer.data.GoogleChallenge
import dagger.hilt.android.testing.BindValue
import dagger.hilt.android.testing.HiltAndroidRule
import dagger.hilt.android.testing.HiltAndroidTest
import dagger.hilt.android.testing.UninstallModules
import java.util.UUID
import org.junit.Rule
import org.junit.Test

private const val PATIENCE = 20_000L
private val isTab = SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Tab)

@HiltAndroidTest
@UninstallModules(IdentitiesModule::class)
@OptIn(ExperimentalTestApi::class)
class JournalTest {
    @get:Rule(order = 0) val hilt = HiltAndroidRule(this)
    @get:Rule(order = 1) val screen = createAndroidComposeRule<MainActivity>()

    private val person = UUID.randomUUID().toString().take(8)

    @BindValue @JvmField val identities: Identities = object : Identities {
        override suspend fun googleToken(activity: Context, challenge: GoogleChallenge) = "google-$person"
        override suspend fun passkey(activity: Context, options: String) = error("Not used")
    }

    private fun press(text: String) {
        screen.waitUntilAtLeastOneExists(hasText(text) and isEnabled(), PATIENCE)
        screen.onAllNodes(hasText(text) and hasClickAction()).onLast().performScrollTo().performClick()
    }

    private fun pressTab(label: String) {
        screen.waitUntilAtLeastOneExists(hasText(label) and isTab, PATIENCE)
        screen.onNode(hasText(label) and isTab).performClick()
    }

    private fun write(name: String, text: String) {
        val field = hasSetTextAction() and hasContentDescription(name)
        screen.waitUntilAtLeastOneExists(field, PATIENCE)
        screen.onNode(field).performScrollTo().performTextInput(text)
    }

    private fun see(text: String) = screen.waitUntilAtLeastOneExists(hasText(text, substring = true), PATIENCE)

    @Test
    fun keepsADream() {
        val dream = "列車沿著海面開，沒有聲音 $person"

        press("繼續")
        press("測試並繼續")
        press("使用 Google 登入")
        screen.waitUntilAtLeastOneExists(hasText("我已滿 18 歲", substring = true), PATIENCE)
        screen.onNode(isToggleable()).performScrollTo().performClick()
        press("同意條款並完成註冊")

        write("夢境內容", dream)
        press("封進信裡")
        press("發布")
        see("夜裡 · 公開")

        screen.onAllNodes(hasText(dream)).onFirst().performScrollTo().performClick()
        write("留言", "好安靜的夢")
        press("送出")
        see("好安靜的夢")
        screen.runOnUiThread { screen.activity.onBackPressedDispatcher.onBackPressed() }

        pressTab("探索")
        see("別人昨晚留下的標本")
        pressTab("夢境")
        see(dream)

        pressTab("我的")
        press("登出")
        see("使用 Google 登入")
    }
}
