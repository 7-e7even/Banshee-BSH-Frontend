package com.lazzarus.banshee.media

import android.net.Uri
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.BaseDataSource
import androidx.media3.datasource.DataSpec
import com.lazzarus.banshee.core.BshCoreJni
import java.io.RandomAccessFile

/**
 * Custom Media3 DataSource that decrypts AES-256-CTR encrypted vault files
 * strictly in RAM on read() using JNI `bsh_ctr_decrypt_at_offset`.
 * NEVER writes decrypted audio bytes to disk.
 */
@UnstableApi
class BshVaultDataSource(
    private val key: ByteArray,
    private val baseIv: ByteArray,
) : BaseDataSource(/* isNetwork = */ false) {

    private var file: RandomAccessFile? = null
    private var uri: Uri? = null
    private var bytesRemaining: Long = 0
    private var streamOffset: Long = 0
    private var opened = false

    override fun open(dataSpec: DataSpec): Long {
        uri = dataSpec.uri
        transferInitializing(dataSpec)

        val path = dataSpec.uri.path ?: throw IllegalArgumentException("Missing vault file path")
        val raf = RandomAccessFile(path, "r")
        streamOffset = dataSpec.position
        raf.seek(streamOffset)

        val fileLength = raf.length()
        bytesRemaining = if (dataSpec.length != C.LENGTH_UNSET.toLong()) {
            dataSpec.length
        } else {
            (fileLength - streamOffset).coerceAtLeast(0L)
        }

        file = raf
        opened = true
        transferStarted(dataSpec)
        return bytesRemaining
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        if (length == 0) return 0
        if (bytesRemaining == 0L) return C.RESULT_END_OF_INPUT

        val raf = file ?: return C.RESULT_END_OF_INPUT
        val toRead = minOf(length.toLong(), bytesRemaining).toInt()
        val encrypted = ByteArray(toRead)
        val bytesRead = raf.read(encrypted, 0, toRead)
        if (bytesRead == -1) return C.RESULT_END_OF_INPUT

        val decrypted = ByteArray(bytesRead)
        val status = BshCoreJni.ctrDecryptAtOffset(
            key = key,
            baseIv = baseIv,
            streamOffset = streamOffset,
            ciphertext = encrypted,
            plaintext = decrypted,
            length = bytesRead,
        )
        check(status == 0) { "bsh_ctr_decrypt_at_offset failed with code $status" }

        System.arraycopy(decrypted, 0, buffer, offset, bytesRead)
        streamOffset += bytesRead
        bytesRemaining -= bytesRead
        bytesTransferred(bytesRead)
        return bytesRead
    }

    override fun getUri(): Uri? = uri

    override fun close() {
        uri = null
        try {
            file?.close()
        } finally {
            file = null
            if (opened) {
                opened = false
                transferEnded()
            }
        }
    }
}
