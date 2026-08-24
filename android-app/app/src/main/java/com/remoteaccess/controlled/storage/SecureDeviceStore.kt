package com.remoteaccess.controlled.storage

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/**
 * Stocke localement, de façon chiffrée, le deviceId et le token d'appareil
 * émis par le backend. Rien d'autre n'est conservé (aucune capture d'écran,
 * aucune donnée de session persistée).
 */
class SecureDeviceStore(context: Context) {

    private val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    private val prefs = EncryptedSharedPreferences.create(
        context,
        "secure_device_store",
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    var deviceId: String?
        get() = prefs.getString(KEY_DEVICE_ID, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_ID, value).apply()

    var publicId: String?
        get() = prefs.getString(KEY_PUBLIC_ID, null)
        set(value) = prefs.edit().putString(KEY_PUBLIC_ID, value).apply()

    var deviceToken: String?
        get() = prefs.getString(KEY_DEVICE_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_TOKEN, value).apply()

    fun clear() = prefs.edit().clear().apply()

    companion object {
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_PUBLIC_ID = "public_id"
        private const val KEY_DEVICE_TOKEN = "device_token"
    }
}
