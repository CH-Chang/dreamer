package app.dreamer.account

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.ApiException
import app.dreamer.data.ArtworkRepository
import app.dreamer.data.ArtworkStudio
import app.dreamer.data.CategoryRepository
import app.dreamer.data.ConnectionStore
import app.dreamer.data.DriveProblem
import app.dreamer.data.Generation
import app.dreamer.data.ServerFinder
import app.dreamer.data.asksForConsent
import app.dreamer.data.isDiaryTrashed
import dagger.hilt.android.lifecycle.HiltViewModel
import java.util.Locale
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class DriveEntry(
    val isTrashed: Boolean = false,
    val replacesTrashed: Boolean = false,
    val asksConsent: Boolean = false,
)

@HiltViewModel
internal class ConnectionViewModel @Inject constructor(
    private val connections: ConnectionStore,
    private val account: AccountRepository,
    private val finder: ServerFinder,
    private val artworks: ArtworkRepository,
    private val categories: CategoryRepository,
    private val studio: ArtworkStudio,
) : ViewModel() {
    private val driveEntry = MutableStateFlow(DriveEntry())

    val entry = driveEntry.asStateFlow()
    val problem = connections.problem
    val address get() = connections.address
    val hasWorkAtRisk get() = studio.generations.value.values.any(Generation::isAtRisk)

    suspend fun connectServer(address: String) = connections.connectServer(finder.find(address))

    suspend fun connectDrive() = connections.connectDrive()

    suspend fun changeConnection() = account.changeConnection()

    suspend fun openDiary(replacesTrashed: Boolean = false, acceptedTerms: Boolean = false) {
        driveEntry.update { it.copy(isTrashed = false) }
        try {
            account.connectDrive(languageOf(Locale.getDefault().toLanguageTag()), replacesTrashed, acceptedTerms)
            driveEntry.value = DriveEntry()
        } catch (error: ApiException) {
            if (error.asksForConsent) {
                driveEntry.value = DriveEntry(replacesTrashed = replacesTrashed, asksConsent = true)
                return
            }
            driveEntry.update { it.copy(isTrashed = error.isDiaryTrashed) }
            throw error
        }
    }

    fun decline() {
        driveEntry.value = DriveEntry()
        viewModelScope.launch { account.signOut() }
    }

    suspend fun solve(problem: DriveProblem) = when (problem) {
        DriveProblem.Access -> {
            account.reconnectDrive()
            categories.refresh()
            artworks.refresh()
        }
        DriveProblem.Missing -> account.signOut(keepsDrafts = true)
    }

    fun finishAiOffer() {
        viewModelScope.launch { connections.finishAiOffer() }
    }
}
