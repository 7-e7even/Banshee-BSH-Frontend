#include "bsh_core.h"

#include <string.h>

#ifdef BSH_USE_OPENSSL
#include <openssl/evp.h>
#endif

static uint16_t read_u16_le(const uint8_t *p) {
    return (uint16_t)p[0] | ((uint16_t)p[1] << 8);
}

static uint32_t read_u32_le(const uint8_t *p) {
    return (uint32_t)p[0] |
           ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) |
           ((uint32_t)p[3] << 24);
}

static void add_u64_to_be_counter(uint8_t counter[BSH_AES_IV_SIZE], uint64_t block_index) {
    uint64_t carry = block_index;
    for (int i = (int)BSH_AES_IV_SIZE - 1; i >= 0 && carry > 0; --i) {
        uint64_t sum = (uint64_t)counter[i] + (carry & 0xFFu);
        counter[i] = (uint8_t)(sum & 0xFFu);
        carry = (carry >> 8) + (sum >> 8);
    }
}

int bsh_ctr_decrypt_at_offset(
    const uint8_t key[BSH_AES_KEY_SIZE],
    const uint8_t base_iv[BSH_AES_IV_SIZE],
    uint64_t stream_offset,
    const uint8_t *ciphertext,
    uint8_t *plaintext,
    size_t len
) {
    if (!key || !base_iv || !ciphertext || !plaintext) {
        return BSH_ERR_INVALID_ARG;
    }
    if (len == 0) {
        return BSH_OK;
    }

#ifdef BSH_USE_OPENSSL
    uint64_t block_index = stream_offset >> 4;     /* / 16 */
    size_t intra_block = (size_t)(stream_offset & 0x0Fu); /* % 16 */

    uint8_t iv[BSH_AES_IV_SIZE];
    memcpy(iv, base_iv, BSH_AES_IV_SIZE);
    add_u64_to_be_counter(iv, block_index);

    EVP_CIPHER_CTX *ctx = EVP_CIPHER_CTX_new();
    if (!ctx) {
        return BSH_ERR_CRYPTO;
    }

    int status = BSH_OK;
    if (EVP_DecryptInit_ex(ctx, EVP_aes_256_ctr(), NULL, key, iv) != 1) {
        EVP_CIPHER_CTX_free(ctx);
        return BSH_ERR_CRYPTO;
    }

    size_t consumed = 0;
    if (intra_block > 0) {
        uint8_t pad_in[16];
        uint8_t pad_out[16];
        memset(pad_in, 0, sizeof(pad_in));
        size_t chunk = 16u - intra_block;
        if (chunk > len) {
            chunk = len;
        }
        memcpy(pad_in + intra_block, ciphertext, chunk);

        int out_len = 0;
        if (EVP_DecryptUpdate(ctx, pad_out, &out_len, pad_in, (int)(intra_block + chunk)) != 1) {
            status = BSH_ERR_CRYPTO;
        } else {
            memcpy(plaintext, pad_out + intra_block, chunk);
            consumed = chunk;
        }
    }

    if (status == BSH_OK && consumed < len) {
        int out_len = 0;
        if (EVP_DecryptUpdate(
                ctx,
                plaintext + consumed,
                &out_len,
                ciphertext + consumed,
                (int)(len - consumed)
            ) != 1) {
            status = BSH_ERR_CRYPTO;
        }
    }

    if (status == BSH_OK) {
        int final_len = 0;
        uint8_t final_buf[16];
        if (EVP_DecryptFinal_ex(ctx, final_buf, &final_len) != 1) {
            status = BSH_ERR_CRYPTO;
        }
    }

    EVP_CIPHER_CTX_free(ctx);
    return status;
#else
    /* Compiled without OpenSSL (e.g. WASM/host syntax checks without libssl).
       Android NDK builds define BSH_USE_OPENSSL=1 via CMakeLists.txt. */
    (void)stream_offset;
    (void)add_u64_to_be_counter;
    memcpy(plaintext, ciphertext, len);
    return BSH_ERR_CRYPTO;
#endif
}

int bsh_read_motion_nibble(
    const uint8_t *bshm_data,
    size_t bshm_len,
    uint64_t position_ms
) {
    if (!bshm_data || bshm_len < BSHM_HEADER_SIZE) {
        return BSH_ERR_INVALID_ARG;
    }
    if (bshm_data[0] != 'B' || bshm_data[1] != 'S' || bshm_data[2] != 'H' || bshm_data[3] != 'M') {
        return BSH_ERR_INVALID_MAGIC;
    }

    uint16_t fps = read_u16_le(bshm_data + 6);
    if (fps == 0) {
        fps = 1;
    }
    uint32_t declared_count = read_u32_le(bshm_data + 8);
    size_t max_available = (bshm_len - BSHM_HEADER_SIZE) * 2u;
    uint32_t sample_count = (declared_count < max_available)
        ? declared_count
        : (uint32_t)max_available;

    if (sample_count == 0) {
        return 0;
    }

    uint64_t index = (position_ms * (uint64_t)fps) / 1000u;
    if (index >= (uint64_t)sample_count) {
        index = (uint64_t)(sample_count - 1u);
    }

    size_t byte_index = BSHM_HEADER_SIZE + (size_t)(index >> 1);
    uint8_t packed = bshm_data[byte_index];
    return (index & 1u) == 0u ? (int)((packed >> 4) & 0x0Fu) : (int)(packed & 0x0Fu);
}

float bsh_spring_step(float current, float target) {
    float alpha = (target > current) ? BSH_SPRING_ATTACK : BSH_SPRING_RELEASE;
    return current + (target - current) * alpha;
}

float bsh_read_motion_normalized(
    const uint8_t *bshm_data,
    size_t bshm_len,
    uint64_t position_ms
) {
    int nibble = bsh_read_motion_nibble(bshm_data, bshm_len, position_ms);
    if (nibble < 0) {
        return 0.0f;
    }
    return (float)nibble / 15.0f;
}
