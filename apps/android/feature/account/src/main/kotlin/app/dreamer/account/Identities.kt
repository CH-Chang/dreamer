package app.dreamer.account

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialOption
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import app.dreamer.data.GoogleChallenge
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Inject

interface Identities {
    suspend fun googleToken(activity: Context, challenge: GoogleChallenge): String
    suspend fun passkey(activity: Context, options: String): String
}

internal class DeviceIdentities @Inject constructor() : Identities {
    override suspend fun googleToken(activity: Context, challenge: GoogleChallenge): String {
        val option = GetSignInWithGoogleOption.Builder(challenge.clientId).setNonce(challenge.boundNonce).build()
        return GoogleIdTokenCredential.createFrom(activity.ask(option).data).idToken
    }

    override suspend fun passkey(activity: Context, options: String): String {
        val credential = activity.ask(GetPublicKeyCredentialOption(options)) as PublicKeyCredential
        return credential.authenticationResponseJson
    }

    private suspend fun Context.ask(option: CredentialOption) = CredentialManager.create(this)
        .getCredential(this, GetCredentialRequest.Builder().addCredentialOption(option).build())
        .credential
}

@Module
@InstallIn(SingletonComponent::class)
abstract class IdentitiesModule {
    @Binds
    internal abstract fun identities(device: DeviceIdentities): Identities
}
