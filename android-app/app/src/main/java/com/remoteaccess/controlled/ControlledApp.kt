package com.remoteaccess.controlled

import android.app.Application
import com.remoteaccess.controlled.storage.SecureDeviceStore

class ControlledApp : Application() {
    lateinit var deviceStore: SecureDeviceStore
        private set

    override fun onCreate() {
        super.onCreate()
        deviceStore = SecureDeviceStore(this)
    }
}
