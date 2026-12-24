package com.lazzarus.banshee

import android.graphics.Color
import android.opengl.GLSurfaceView
import android.os.Bundle
import android.view.ViewGroup
import android.widget.FrameLayout
import com.getcapacitor.BridgeActivity
import com.lazzarus.banshee.bridge.BshBridgePlugin
import com.lazzarus.banshee.gl.BshSphereRenderer

/**
 * Three-plane Android host Activity:
 *   Plane 1: Transparent Capacitor WebView (UI)
 *   Plane 2: Media3 Foreground Playback Service (`BshPlaybackService`)
 *   Plane 3: Background OpenGL ES 3.0 `GLSurfaceView` (`BshSphereRenderer`)
 *
 * Pauses the GLSurfaceView in `onStop()` for 0% GPU usage when screen is off.
 */
class MainActivity : BridgeActivity() {

    private var glView: GLSurfaceView? = null
    private val sphereRenderer = BshSphereRenderer()

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(BshBridgePlugin::class.java)
        super.onCreate(savedInstanceState)

        // Make WebView transparent so Plane 3 GLSurfaceView renders behind UI
        bridge?.webView?.setBackgroundColor(Color.TRANSPARENT)

        val surface = GLSurfaceView(this).apply {
            setEGLContextClientVersion(3)
            setRenderer(sphereRenderer)
            renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
        }
        glView = surface

        val root = findViewById<ViewGroup>(android.R.id.content)
        root?.addView(surface, 0)
    }

    override fun onStart() {
        super.onStart()
        glView?.onResume()
    }

    override fun onStop() {
        // Strict 0% GPU usage when app moves to background or screen turns off
        glView?.onPause()
        super.onStop()
    }
}
