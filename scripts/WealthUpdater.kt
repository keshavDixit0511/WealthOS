package app.wealthos.tracker

import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.*
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import javax.net.ssl.HttpsURLConnection
import kotlin.concurrent.thread

class WealthUpdateProvider : FileProvider()

@Suppress("DEPRECATION")
class WealthUpdater(private val c: ReactApplicationContext) : ReactContextBaseJavaModule(c) {
  override fun getName() = "WealthUpdater"
  override fun getConstants() = mapOf<String, Any>("version" to BuildConfig.VERSION_NAME, "versionCode" to BuildConfig.VERSION_CODE)
  private val busy = AtomicBoolean()
  private val modern = Build.VERSION.SDK_INT >= 28
  private val flags = if (modern) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
  private fun signers(p: PackageInfo) =
    if (modern) p.signingInfo!!.apkContentsSigners.toSet() else p.signatures!!.toSet()
  private fun code(p: PackageInfo) = if (modern) p.longVersionCode else p.versionCode.toLong()

  @ReactMethod fun allowInstall(p: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= 26 && !c.packageManager.canRequestPackageInstalls()) {
        c.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.packageName))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        p.resolve(false)
      } else p.resolve(true)
    } catch (e: Exception) { p.reject("permission", e) }
  }

  @ReactMethod fun download(version: String, build: Int, bytes: Int, hash: String, p: Promise) {
    if (!busy.compareAndSet(false, true)) { p.reject("busy", "Update in progress"); return }
    thread(name = "WealthOS update") {
      val file = File(c.cacheDir, "wealth-pending.apk")
      try {
        val pm = c.packageManager
        val installed = pm.getPackageInfo(c.packageName, flags)
        require(version.matches(Regex("""\d{1,6}\.\d{1,6}\.\d{1,6}""")) && build > code(installed))
        require(bytes in 1..104857600 && hash.matches(Regex("[a-f0-9]{64}")))
        val url = "https://raw.githubusercontent.com/keshavDixit0511/WealthOS/android-downloads/WealthOS-v$version-android.apk"
        val connection = URL(url).openConnection() as HttpsURLConnection
        val digest = MessageDigest.getInstance("SHA-256")
        try {
          connection.instanceFollowRedirects = false
          connection.connectTimeout = 15000
          connection.readTimeout = 30000
          check(connection.responseCode == 200)
          connection.inputStream.use { input ->
            file.outputStream().use { output ->
              val buffer = ByteArray(65536)
              var left = bytes
              while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                left -= count
                require(left >= 0)
                digest.update(buffer, 0, count)
                output.write(buffer, 0, count)
              }
              require(left == 0)
            }
          }
        } finally { connection.disconnect() }
        require(digest.digest().joinToString("") { "%02x".format(it) } == hash)
        val apk = requireNotNull(pm.getPackageArchiveInfo(file.path, flags))
        require(apk.packageName == c.packageName && apk.versionName == version && code(apk) == build.toLong())
        require(signers(installed).isNotEmpty() && signers(apk) == signers(installed))
        val ready = File(c.cacheDir, "updates/wealth.apk")
        ready.parentFile!!.mkdirs()
        check(file.renameTo(ready))
        p.resolve(null)
      } catch (e: Exception) {
        file.delete()
        p.reject(if (e is IllegalArgumentException) "verification" else "download", e)
      } finally { busy.set(false) }
    }
  }

  @ReactMethod fun install(p: Promise) {
    try {
      check(!busy.get())
      val activity = checkNotNull(c.currentActivity)
      val uri = FileProvider.getUriForFile(c, c.packageName + ".updates", File(c.cacheDir, "updates/wealth.apk"))
      activity.startActivity(Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
      p.resolve(null)
    } catch (e: Exception) { p.reject("install", e) }
  }
}
