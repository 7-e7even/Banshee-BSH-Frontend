package com.lazzarus.banshee.core

/**
 * JNI binding to native C17 library `libbsh_core.so` (arm64-v8a).
 * Performs O(1) AES-256-CTR random-access decryption and BSHM motion reading strictly in RAM.
 */
object BshCoreJni {
    init {
        System.loadLibrary("bsh_core")
    }

    external fun ctrDecryptAtOffset(
        key: ByteArray,
        baseIv: ByteArray,
        streamOffset: Long,
        ciphertext: ByteArray,
        plaintext: ByteArray,
        length: Int,
    ): Int

    external fun readMotionNormalized(
        bshmData: ByteArray,
        positionMs: Long,
    ): Float

    external fun springStep(current: Float, target: Float): Float
}
