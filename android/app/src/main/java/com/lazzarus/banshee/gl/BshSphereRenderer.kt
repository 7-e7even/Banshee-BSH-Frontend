package com.lazzarus.banshee.gl

import android.opengl.GLES30
import android.opengl.GLSurfaceView
import com.lazzarus.banshee.core.BshCoreJni
import com.lazzarus.banshee.media.BshPlaybackService
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10

/**
 * Single-fragment-shader OpenGL ES 3.0 background sphere renderer.
 * Driven by `visual_genome` (uint32) and `bsh_read_motion_nibble` synced
 * directly to `ExoPlayer.currentPosition` with asymmetric spring smoothing.
 */
class BshSphereRenderer : GLSurfaceView.Renderer {

    private var program = 0
    private var uResolutionLoc = -1
    private var uTimeLoc = -1
    private var uEnergyLoc = -1
    private var uGenomeLoc = -1
    private var uPrimaryLoc = -1
    private var uAccentLoc = -1

    @Volatile
    private var bshmBuffer: ByteArray? = null

    @Volatile
    private var visualGenome: Int = 0x12345678

    @Volatile
    private var primaryRgb: FloatArray = floatArrayOf(1.0f, 0.475f, 0.314f) // Coral #FF7950

    @Volatile
    private var accentRgb: FloatArray = floatArrayOf(0.6f, 0.522f, 0.863f)  // Lavanda #9985DC

    private var smoothedEnergy = 0.1f
    private var startTimeNs = System.nanoTime()
    private var width = 1
    private var height = 1

    private val quadBuffer: FloatBuffer = ByteBuffer.allocateDirect(8 * 4)
        .order(ByteOrder.nativeOrder())
        .asFloatBuffer()
        .apply {
            put(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
            position(0)
        }

    fun updateParams(genome: Int, primary: FloatArray, accent: FloatArray, bshm: ByteArray?) {
        visualGenome = genome
        primaryRgb = primary
        accentRgb = accent
        if (bshm != null) {
            bshmBuffer = bshm
        }
    }

    override fun onSurfaceCreated(unused: GL10?, config: EGLConfig?) {
        GLES30.glClearColor(0.027f, 0.031f, 0.039f, 1.0f) // #07080A Obsidian

        val vert = compileShader(GLES30.GL_VERTEX_SHADER, VERTEX_SHADER)
        val frag = compileShader(GLES30.GL_FRAGMENT_SHADER, FRAGMENT_SHADER)
        program = GLES30.glCreateProgram().also { prog ->
            GLES30.glAttachShader(prog, vert)
            GLES30.glAttachShader(prog, frag)
            GLES30.glLinkProgram(prog)
        }
        uResolutionLoc = GLES30.glGetUniformLocation(program, "uResolution")
        uTimeLoc = GLES30.glGetUniformLocation(program, "uTime")
        uEnergyLoc = GLES30.glGetUniformLocation(program, "uEnergy")
        uGenomeLoc = GLES30.glGetUniformLocation(program, "uGenome")
        uPrimaryLoc = GLES30.glGetUniformLocation(program, "uPrimary")
        uAccentLoc = GLES30.glGetUniformLocation(program, "uAccent")
    }

    override fun onSurfaceChanged(unused: GL10?, w: Int, h: Int) {
        width = w.coerceAtLeast(1)
        height = h.coerceAtLeast(1)
        GLES30.glViewport(0, 0, width, height)
    }

    override fun onDrawFrame(unused: GL10?) {
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
        if (program == 0) return

        val posMs = BshPlaybackService.activePlayer?.currentPosition ?: 0L
        val bshm = bshmBuffer
        val rawEnergy = if (bshm != null) {
            BshCoreJni.readMotionNormalized(bshm, posMs)
        } else {
            0.14f
        }
        smoothedEnergy = BshCoreJni.springStep(smoothedEnergy, rawEnergy)

        val timeSec = (System.nanoTime() - startTimeNs) / 1_000_000_000.0f

        GLES30.glUseProgram(program)
        GLES30.glUniform2f(uResolutionLoc, width.toFloat(), height.toFloat())
        GLES30.glUniform1f(uTimeLoc, timeSec)
        GLES30.glUniform1f(uEnergyLoc, smoothedEnergy)
        GLES30.glUniform1ui(uGenomeLoc, visualGenome)
        GLES30.glUniform3fv(uPrimaryLoc, 1, primaryRgb, 0)
        GLES30.glUniform3fv(uAccentLoc, 1, accentRgb, 0)

        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 0, quadBuffer)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
        GLES30.glDisableVertexAttribArray(0)
    }

    private fun compileShader(type: Int, source: String): Int {
        return GLES30.glCreateShader(type).also { shader ->
            GLES30.glShaderSource(shader, source)
            GLES30.glCompileShader(shader)
        }
    }

    companion object {
        private const val VERTEX_SHADER = """#version 300 es
            layout(location = 0) in vec2 aPos;
            void main() {
                gl_Position = vec4(aPos, 0.0, 1.0);
            }
        """

        private const val FRAGMENT_SHADER = """#version 300 es
            precision highp float;
            uniform vec2 uResolution;
            uniform float uTime;
            uniform float uEnergy;
            uniform uint uGenome;
            uniform vec3 uPrimary;
            uniform vec3 uAccent;
            out vec4 outColor;

            void main() {
                vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / min(uResolution.x, uResolution.y);
                float sym = float(2u + ((uGenome >> 4u) & 7u));
                float r = length(uv);
                float ang = atan(uv.y, uv.x);
                float wave = sin(ang * sym + uTime * 1.15) * (0.04 + uEnergy * 0.09);
                float radius = 0.28 + uEnergy * 0.07 + wave;

                float core = smoothstep(radius, radius - 0.015, r);
                float halo = exp(-abs(r - radius) * 9.0) * (0.35 + uEnergy * 0.55);
                vec3 splitCol = uv.x < 0.0 ? uAccent : uPrimary;

                vec3 bg = vec3(0.027, 0.031, 0.039);
                vec3 col = bg + splitCol * (core * 0.55 + halo * 0.65);

                // Razor center divider line
                float line = smoothstep(0.0025, 0.0, abs(uv.x)) * step(r, radius * 1.05);
                col += vec3(line * 0.32);

                outColor = vec4(col, 1.0);
            }
        """
    }
}
