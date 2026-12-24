#ifndef BSH_CORE_H
#define BSH_CORE_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BSHM_HEADER_SIZE 12u
#define BSH_AES_KEY_SIZE 32u
#define BSH_AES_IV_SIZE  16u
#define BSH_SPRING_ATTACK 0.45f
#define BSH_SPRING_RELEASE 0.08f

/**
 * Result codes returned by bsh_core functions.
 */
typedef enum {
    BSH_OK = 0,
    BSH_ERR_INVALID_ARG = -1,
    BSH_ERR_INVALID_MAGIC = -2,
    BSH_ERR_CRYPTO = -3
} bsh_status_t;

/**
 * Decrypts `len` bytes from `ciphertext` into `plaintext` using AES-256-CTR
 * with O(1) random-access counter calculation starting at `stream_offset`.
 *
 * Uses OpenSSL/BoringSSL EVP_aes_256_ctr when compiled with BSH_USE_OPENSSL=1.
 * Never writes decrypted audio to disk; operates strictly in RAM buffers.
 */
int bsh_ctr_decrypt_at_offset(
    const uint8_t key[BSH_AES_KEY_SIZE],
    const uint8_t base_iv[BSH_AES_IV_SIZE],
    uint64_t stream_offset,
    const uint8_t *ciphertext,
    uint8_t *plaintext,
    size_t len
);

/**
 * Reads a single 4-bit motion nibble [0..15] from a "BSHM" binary envelope
 * at playback position `position_ms`. Returns negative error code on invalid input.
 */
int bsh_read_motion_nibble(
    const uint8_t *bshm_data,
    size_t bshm_len,
    uint64_t position_ms
);

/**
 * Asymmetric spring smoother: fast attack (0.45), slow release (0.08).
 */
float bsh_spring_step(float current, float target);

/**
 * Returns normalized energy [0.0..1.0] from raw BSHM buffer at `position_ms`.
 */
float bsh_read_motion_normalized(
    const uint8_t *bshm_data,
    size_t bshm_len,
    uint64_t position_ms
);

#ifdef __cplusplus
}
#endif

#endif /* BSH_CORE_H */
