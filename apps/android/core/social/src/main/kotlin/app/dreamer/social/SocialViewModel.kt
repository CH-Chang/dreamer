package app.dreamer.social

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.AiGuide
import app.dreamer.data.Dream
import app.dreamer.data.DreamPatch
import app.dreamer.data.DreamRepository
import app.dreamer.data.PeopleRepository
import app.dreamer.data.Relation
import app.dreamer.data.RelationAct
import app.dreamer.data.Report
import app.dreamer.data.TextAi
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject

@HiltViewModel
internal class SocialViewModel @Inject constructor(
    private val people: PeopleRepository,
    private val dreams: DreamRepository,
    private val ai: TextAi,
    private val guide: AiGuide,
) : ViewModel() {
    fun action() = Action(viewModelScope)

    fun relation(handle: String) = people.relation(handle)

    suspend fun relate(handle: String, former: Relation, act: RelationAct) = people.relate(handle, former, act)

    suspend fun block(handle: String) = people.block(handle)

    suspend fun report(report: Report) = people.report(report)

    suspend fun choose(dream: Dream, title: String) {
        dreams.update(dream.id, DreamPatch(title = title, titleCandidates = emptyList()))
    }

    suspend fun name(dream: Dream) {
        if (guide.isNeeded()) return
        dreams.update(dream.id, DreamPatch(titleCandidates = ai.titles(dream.description)))
    }
}
