package app.dreamer.data

import android.content.Context
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent

@EntryPoint
@InstallIn(SingletonComponent::class)
interface WebEntry {
    fun session(): SharedSession
    fun interfaces(): InterfaceStore
}

fun Context.webEntry(): WebEntry = EntryPointAccessors.fromApplication(applicationContext, WebEntry::class.java)
