package com.razzmuzz.app.external

import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.PlaybackException
import androidx.media3.common.util.UnstableApi
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/** Lets the app's player drive [StreamPlayer]. Every event carries the `id` of the stream it is about. */
@OptIn(UnstableApi::class)
@CapacitorPlugin(name = "StreamPlayer")
class StreamPlayerPlugin : Plugin(), StreamPlayer.Listener {
    private val main = Handler(Looper.getMainLooper())
    private var player: StreamPlayer? = null
    private var id = 0

    /** Prepares a stream at a position, paused. */
    @PluginMethod
    fun load(call: PluginCall) = onMain(call) {
        val headers = call.getObject("headers") ?: JSObject()
        id = call.getInt("id") ?: 0
        val player = player ?: StreamPlayer(context.applicationContext, this).also { player = it }
        player.load(
            call.getString("url").orEmpty(),
            headers.keys().asSequence().associateWith { headers.getString(it).orEmpty() },
            call.getDouble("position") ?: 0.0,
        )
    }

    @PluginMethod
    fun play(call: PluginCall) = onMain(call) { player?.play() }

    @PluginMethod
    fun pause(call: PluginCall) = onMain(call) { player?.pause() }

    @PluginMethod
    fun seek(call: PluginCall) = onMain(call) { player?.seek(call.getDouble("position") ?: 0.0) }

    /** Frees the decoder, the connection and the buffer. */
    @PluginMethod
    fun release(call: PluginCall) = onMain(call) { free() }

    override fun onState(state: StreamPlayer.State) {
        notifyListeners("state", JSObject()
            .put("id", id)
            .put("playing", state.playing)
            .put("buffering", state.buffering)
            .put("position", state.position)
            .put("duration", state.duration))
    }

    override fun onEnded() = notifyListeners("ended", JSObject().put("id", id))

    override fun onError(error: PlaybackException) = notifyListeners("error", JSObject()
        .put("id", id)
        .put("code", error.errorCodeName)
        .put("status", StreamPlayer.httpStatus(error) ?: 0))

    override fun handleOnDestroy() {
        main.post { free() }
    }

    private fun free() {
        player?.release()
        player = null
    }

    /** ExoPlayer belongs to the main thread. */
    private fun onMain(call: PluginCall, work: () -> Unit) {
        main.post {
            work()
            call.resolve()
        }
    }
}
