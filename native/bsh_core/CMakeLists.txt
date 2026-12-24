cmake_minimum_required(VERSION 3.22)
project(bsh_core LANGUAGES C)

set(CMAKE_C_STANDARD 17)
set(CMAKE_C_STANDARD_REQUIRED ON)

add_library(bsh_core SHARED
    bsh_core.c
)

target_include_directories(bsh_core PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})

# Optimization flags for Android NDK arm64-v8a
if(ANDROID)
    target_compile_options(bsh_core PRIVATE -O3 -flto -Wall -Wextra -Werror)
    target_link_options(bsh_core PRIVATE -flto)
else()
    target_compile_options(bsh_core PRIVATE -O2 -Wall -Wextra)
endif()

# OpenSSL / BoringSSL for EVP_aes_256_ctr
find_package(OpenSSL QUIET)
if(OpenSSL_FOUND)
    target_compile_definitions(bsh_core PRIVATE BSH_USE_OPENSSL=1)
    target_link_libraries(bsh_core PRIVATE OpenSSL::Crypto)
else()
    message(STATUS "OpenSSL not found in this environment; building bsh_core without BSH_USE_OPENSSL.")
endif()
