package app.dreamer.account

import android.content.Context
import android.os.Build
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import app.dreamer.data.AccountRepository
import app.dreamer.data.GoogleCredential
import app.dreamer.data.attempt
import app.dreamer.data.noticeOf
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CancellationException

private const val OLDEST_PLAY_SERVICES = 230815045
private const val NOT_ALLOWED = "TYPE_NOT_ALLOWED_ERROR"
private const val INVALID_STATE = "TYPE_INVALID_STATE_ERROR"
private const val SILENT = "通行密鑰沒有回應，請再試一次"

@Singleton
internal class Passkeys @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val identities: Identities,
    private val account: AccountRepository,
) {
    val isAvailable by lazy {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && (hasSystemManager() || hasPlayServices())
    }

    suspend fun google(activity: Context): GoogleCredential {
        val challenge = account.challenge()
        try {
            return GoogleCredential(identities.googleToken(activity, challenge), challenge.nonce)
        } catch (error: CancellationException) {
            throw error
        } catch (_: Exception) {
            throw noticeOf("Google 登入未完成，請再試一次")
        }
    }

    suspend fun find(activity: Context, options: String): String? = try {
        identities.passkey(activity, options)
    } catch (_: GetCredentialCancellationException) {
        null
    } catch (_: NoCredentialException) {
        throw noticeOf("這台裝置上找不到夢貘的通行密鑰")
    } catch (error: GetCredentialException) {
        if (error.type.endsWith(NOT_ALLOWED)) null else throw noticeOf(SILENT)
    }

    suspend fun create(activity: Context, options: String): String? = try {
        val answer = CredentialManager.create(activity).createCredential(activity, CreatePublicKeyCredentialRequest(options))
        (answer as CreatePublicKeyCredentialResponse).registrationResponseJson
    } catch (_: CreateCredentialCancellationException) {
        null
    } catch (error: CreateCredentialException) {
        when {
            error.type.endsWith(NOT_ALLOWED) -> null
            error.type.endsWith(INVALID_STATE) -> throw noticeOf("這台裝置已經有這個帳號的通行密鑰")
            else -> throw noticeOf(SILENT)
        }
    }

    suspend fun forgetAccount() {
        attempt { CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest()) }
    }

    private fun hasSystemManager() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
        context.getSystemService(android.credentials.CredentialManager::class.java) != null

    private fun hasPlayServices() = GoogleApiAvailability.getInstance()
        .isGooglePlayServicesAvailable(context, OLDEST_PLAY_SERVICES) == ConnectionResult.SUCCESS
}
