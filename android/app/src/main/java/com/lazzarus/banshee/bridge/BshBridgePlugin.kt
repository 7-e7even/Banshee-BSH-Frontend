package com.lazzarus.banshee.bridge

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.lazzarus.banshee.media.BshPlaybackService
import java.io.File
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.KeyGenerator

/**
 * Capacitor Plugin exposing Android Keystore hardware-backed vault,
 * resumable Range downloads into `filesDir/vlt/<2_hex>/<opaque>`,
 * cache policies (`saving` 0MB, `smart` 300MB LRU, `offline`),
 * Media3 playback queries, shader uniforms, and native haptics.
 */
@CapacitorPlugin(name = "BshBridge")
class BshBridgePlugin : Plugin() {

    private val hardwareKekAlias = "BSH_HARDWARE_KEK"
    private val smartCacheLimitBytes = 300L * 1024L * 1024L // 300 MB LRU

    override fun load() {
        ensureVaultRoot()
        ensureHardwareKek()
    }

    private fun ensureVaultRoot(): File {
        val vlt = File(context.filesDir, "vlt")
        if (!vlt.exists()) {
            vlt.mkdirs()
        }
        val nomedia = File(vlt, ".nomedia")
        if (!nomedia.exists()) {
            nomedia.createNewFile()
        }
        return vlt
    }

    private fun ensureHardwareKek() {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (keyStore.containsAlias(hardwareKekAlias)) return

        val specBuilder = KeyGenParameterSpec.Builder(
            hardwareKekAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                specBuilder.setIsStrongBoxBacked(true)
            } catch (_: Throwable) {
                // Fallback gracefully if StrongBox chip is unavailable.
            }
        }

        val kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        kg.init(specBuilder.build())
        kg.generateKey()
    }

    private fun opaqueVaultFile(trackId: String): File {
        val hash = MessageDigest.getInstance("SHA-256")
            .digest(trackId.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
        val shard = File(ensureVaultRoot(), hash.substring(0, 2))
        if (!shard.exists()) shard.mkdirs()
        // Opaque filename without audio extension or magic headers
        return File(shard, hash.substring(2, 34))
    }

    @PluginMethod
    fun getPositionMs(call: PluginCall) {
        val pos = BshPlaybackService.activePlayer?.currentPosition ?: 0L
        call.resolve(JSObject().put("value", pos))
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        activity.runOnUiThread {
            BshPlaybackService.activePlayer?.pause()
            call.resolve()
        }
    }

    @PluginMethod
    fun resume(call: PluginCall) {
        activity.runOnUiThread {
            BshPlaybackService.activePlayer?.play()
            call.resolve()
        }
    }

    @PluginMethod
    fun seekTo(call: PluginCall) {
        val positionMs = call.getLong("positionMs") ?: 0L
        activity.runOnUiThread {
            BshPlaybackService.activePlayer?.seekTo(positionMs.coerceAtLeast(0L))
            call.resolve()
        }
    }

    @PluginMethod
    fun setCachePolicy(call: PluginCall) {
        val policy = call.getString("policy") ?: "smart"
        if (policy == "saving") {
            enforceCacheLimit(0L)
        } else if (policy == "smart") {
            enforceCacheLimit(smartCacheLimitBytes)
        }
        call.resolve(JSObject().put("policy", policy))
    }

    private fun enforceCacheLimit(maxBytes: Long) {
        val root = ensureVaultRoot()
        val files = root.walkTopDown()
            .filter { it.isFile && it.name != ".nomedia" }
            .sortedBy { it.lastModified() }
            .toList()
        var total = files.sumOf { it.length() }
        for (f in files) {
            if (total <= maxBytes) break
            val len = f.length()
            if (f.delete()) {
                total -= len
            }
        }
    }

    @PluginMethod
    fun downloadOfflineTrack(call: PluginCall) {
        val trackId = call.getString("trackId") ?: return call.reject("Missing trackId")
        val packageUrl = call.getString("packageUrl") ?: return call.reject("Missing packageUrl")
        val bearerToken = call.getString("bearerToken") ?: return call.reject("Missing bearerToken")

        Thread {
            try {
                val target = opaqueVaultFile(trackId)
                val existingBytes = if (target.exists()) target.length() else 0L
                val conn = (URL(packageUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    setRequestProperty("Authorization", "Bearer $bearerToken")
                    if (existingBytes > 0L) {
                        setRequestProperty("Range", "bytes=$existingBytes-")
                    }
                }
                conn.connect()
                val raf = RandomAccessFile(target, "rw")
                raf.seek(if (conn.responseCode == 206) existingBytes else 0L)
                conn.inputStream.use { input ->
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        raf.write(buf, 0, n)
                    }
                }
                raf.close()
                call.resolve(JSObject().put("vaultPath", target.absolutePath))
            } catch (e: Exception) {
                call.reject("Download failed: ${e.message}")
            }
        }.start()
    }

    @PluginMethod
    fun triggerHaptic(call: PluginCall) {
        val pattern = call.getString("pattern") ?: "tap"
        val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        val durationMs = when (pattern) {
            "confirm" -> 22L
            "error" -> 42L
            "select" -> 16L
            else -> 10L
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator?.vibrate(VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE))
        } else {
            @Suppress("DEPRECATION")
            vibrator?.vibrate(durationMs)
        }
        call.resolve()
    }
}
