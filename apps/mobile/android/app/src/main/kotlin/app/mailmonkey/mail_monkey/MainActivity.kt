package app.mailmonkey.mail_monkey

import android.os.Build
import android.view.WindowManager
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

// FlutterFragmentActivity: required by local_auth for the system biometric
// prompt (App Lock).
class MainActivity : FlutterFragmentActivity() {
    private var hideInRecents = false
    private var lockScreenShown = false

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // App Lock privacy: hide the app's content in the recent-apps
        // thumbnail while App Lock is on, and block screenshots of the lock
        // screen. Nothing about biometrics passes through here.
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "mailmonkey/privacy")
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "configure" -> {
                        hideInRecents = call.argument<Boolean>("hideInRecents") ?: false
                        lockScreenShown = call.argument<Boolean>("lockScreenShown") ?: false
                        apply()
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    private fun apply() {
        val recentsApi = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
        if (recentsApi) {
            // Android 13+: blank recents thumbnail without blocking screenshots.
            setRecentsScreenshotEnabled(!hideInRecents)
        }
        // FLAG_SECURE: always on the lock screen; on older Android it is the
        // only way to keep mail out of the recents thumbnail.
        val secure = lockScreenShown || (hideInRecents && !recentsApi)
        if (secure) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }
}
