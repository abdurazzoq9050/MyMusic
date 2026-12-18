package com.razzmuzz.app.external

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.util.Util
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.HttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy.LoadErrorInfo

/** Plays one audio stream over HTTP. Only a short stretch is buffered, in memory; nothing goes to disk. Main thread only. */
@OptIn(UnstableApi::class)
class StreamPlayer(context: Context, private val listener: Listener) : Player.Listener {
    data class State(val playing: Boolean, val buffering: Boolean, val position: Double, val duration: Double)

    interface Listener {
        fun onState(state: State)
        fun onEnded()
        fun onError(error: PlaybackException)
    }

    private val ticker = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            report()
            ticker.postDelayed(this, 500)
        }
    }

    val exo: ExoPlayer = ExoPlayer.Builder(context)
        .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
        // Pauses when headphones are unplugged.
        .setHandleAudioBecomingNoisy(true)
        // Keeps the processor and Wi-Fi awake while playing with the screen off.
        .setWakeMode(C.WAKE_MODE_NETWORK)
        .build()
        .also { it.addListener(this) }

    fun load(url: String, headers: Map<String, String>, position: Double) {
        val http = DefaultHttpDataSource.Factory().setDefaultRequestProperties(headers)
        headers.entries.firstOrNull { it.key.equals("User-Agent", ignoreCase = true) }?.let { http.setUserAgent(it.value) }
        val item = MediaItem.fromUri(url)
        val source = when (Util.inferContentType(item.localConfiguration!!.uri)) {
            // Epidemic Sound streams this way.
            C.CONTENT_TYPE_HLS -> HlsMediaSource.Factory(http).setLoadErrorHandlingPolicy(RefusalsAreFinal).createMediaSource(item)
            else -> ProgressiveMediaSource.Factory(http).setLoadErrorHandlingPolicy(RefusalsAreFinal).createMediaSource(item)
        }
        exo.playWhenReady = false
        exo.setMediaSource(
            source,
            (position * 1000).toLong(),
        )
        exo.prepare()
    }

    fun play() {
        // After the end or an error the player is stopped, with its connection closed.
        if (exo.playbackState == Player.STATE_IDLE) exo.prepare()
        exo.play()
    }

    fun pause() = exo.pause()

    fun seek(position: Double) {
        exo.seekTo((position * 1000).toLong())
        report()
    }

    fun release() {
        ticker.removeCallbacks(tick)
        exo.release()
    }

    override fun onEvents(player: Player, events: Player.Events) {
        if (!events.containsAny(Player.EVENT_IS_PLAYING_CHANGED, Player.EVENT_PLAYBACK_STATE_CHANGED, Player.EVENT_PLAY_WHEN_READY_CHANGED, Player.EVENT_TIMELINE_CHANGED)) return
        if (player.playbackState == Player.STATE_ENDED) {
            // Closes the connection and frees the decoder; another play() starts over.
            exo.playWhenReady = false
            exo.stop()
            exo.seekTo(0)
            listener.onEnded()
        }
        ticker.removeCallbacks(tick)
        if (player.isPlaying) ticker.postDelayed(tick, 500)
        report()
    }

    override fun onPlayerError(error: PlaybackException) = listener.onError(error)

    private fun report() = listener.onState(State(
        playing = exo.isPlaying,
        buffering = exo.playWhenReady && exo.playbackState == Player.STATE_BUFFERING,
        position = exo.currentPosition / 1000.0,
        duration = exo.duration.let { if (it == C.TIME_UNSET) 0.0 else it / 1000.0 },
    ))

    /** An address the server refuses has expired or gone, so asking for it again is pointless. Network trouble is retried. */
    private object RefusalsAreFinal : DefaultLoadErrorHandlingPolicy() {
        override fun getRetryDelayMsFor(info: LoadErrorInfo): Long =
            if ((info.exception as? HttpDataSource.InvalidResponseCodeException)?.responseCode in 400..499) C.TIME_UNSET
            else super.getRetryDelayMsFor(info)
    }

    companion object {
        fun httpStatus(error: PlaybackException): Int? =
            generateSequence<Throwable>(error) { it.cause }
                .filterIsInstance<HttpDataSource.InvalidResponseCodeException>().firstOrNull()?.responseCode
    }
}
