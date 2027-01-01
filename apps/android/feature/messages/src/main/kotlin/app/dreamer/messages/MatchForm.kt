package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Gender
import app.dreamer.data.MatchProfile
import app.dreamer.data.regionNames
import app.dreamer.ui.Button
import app.dreamer.ui.Choice
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.Select
import app.dreamer.ui.localDate

private val numbers = KeyboardOptions(keyboardType = KeyboardType.Number)
private val regions = regionNames.map { (value, label) -> Choice(value, label) }
private val regionsOrNone = listOf(Choice("", "請選擇")) + regions
private val regionPicks = regions.map { Pick(it.value, it.label) }
private val genderPicks = Gender.entries.map { Pick(it, it.label, it.glyph) }

@Composable
internal fun MatchForm(
    profile: MatchProfile?,
    action: String,
    viewModel: MatchViewModel,
    desk: MatchDesk,
    modifier: Modifier = Modifier,
) = Column(modifier.fillMaxWidth(), Arrangement.spacedBy(28.dp)) {
    val draft = remember { desk.draftOf(profile) }
    val saving = remember { viewModel.action() }
    val progress by saving.state.collectAsStateWithLifecycle()
    val next = draft.profile

    GenderField(draft, profile)
    Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
        NumberField("出生年", draft.birthYear, 4, Modifier.weight(1f), "西元年")
        Select(
            label = "你的地區",
            value = draft.region,
            options = if (draft.region.isEmpty()) regionsOrNone else regions,
            modifier = Modifier.weight(1f),
            isEnabled = !progress.isBusy,
        ) { draft.region = it }
    }
    Wishes(draft, hadRomance = profile?.romance != null)
    Picks(
        label = "對方的地區",
        choices = regionPicks,
        picked = draft.wantedRegions,
        all = Pick(Unit, "任何地方"),
        onAll = { draft.wantedRegions = emptyList() },
    ) { draft.wantedRegions = draft.wantedRegions.toggled(it) }
    Column {
        Dim("對方的年齡")
        Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
            NumberField("最小", draft.minAge, 2, Modifier.weight(1f))
            NumberField("最大", draft.maxAge, 3, Modifier.weight(1f), "不限")
        }
    }
    if (profile != null) Dim("更改後，明天的夢友開始使用新的條件。")
    ErrorText(progress.notice)
    Button(
        label = action,
        onClick = {
            if (next != null) saving.run {
                viewModel.join(next)
                desk.close()
            }
        },
        modifier = Modifier.fillMaxWidth(),
        isBusy = progress.isBusy,
        isEnabled = next != null,
        hasFailed = progress.notice != null,
    )
}

@Composable
private fun GenderField(draft: MatchDraft, profile: MatchProfile?) = Column {
    val lockedUntil = profile?.genderChangeableAt?.takeIf { profile.isGenderLocked() }
    Picks("性別", genderPicks, listOfNotNull(draft.gender), isEnabled = lockedUntil == null) { draft.gender = it }
    val limit = if (lockedUntil == null) "每 30 天可以更改一次。" else "${localDate(lockedUntil)}後可以更改。"
    Dim("${limit}選「不透露」時，只有想認識所有人的人會遇見你。", Modifier.padding(top = 6.dp))
}

@Composable
private fun Wishes(draft: MatchDraft, hadRomance: Boolean) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    Heading("想認識誰")
    Dim("這些選擇只用來配對，不會顯示給任何人，認出彼此後也不會。")
    WishField("交朋友", Glyph.Friends, draft.friends) { draft.friends = it }
    WishField(
        label = "發展感情",
        glyph = Glyph.Romance,
        value = draft.romance,
        notice = if (hadRomance) null else "不會顯示你的選擇，但只找感情的人看到你時，可能猜得到。",
    ) { draft.romance = it }
    if (!draft.hasWish) ErrorText("至少要開啟一項。")
}

@Composable
private fun NumberField(label: String, state: TextFieldState, digits: Int, modifier: Modifier, placeholder: String = "") =
    Field(state, modifier, label, placeholder = placeholder, max = digits, keyboard = numbers, showsCount = false)
