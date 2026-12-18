package com.razzmuzz.app.external

import android.app.Application
import android.os.Looper
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Collections
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okio.Buffer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.time.Duration

/** The real ExoPlayer streaming ten minutes of silence from a local server that understands ranges. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = Application::class)
class StreamPlayerTest {
    private val server = MockWebServer()
    private val requests: MutableList<RecordedRequest> = Collections.synchronizedList(mutableListOf())
    private val errors = mutableListOf<PlaybackException>()
    private var ended = 0
    private var last: StreamPlayer.State? = null
    private lateinit var player: StreamPlayer

    private val rate = 16_000
    private val length = 600
    private val wav = ByteBuffer.allocate(44 + rate * 2 * length).order(ByteOrder.LITTLE_ENDIAN).apply {
        put("RIFF".toByteArray()).putInt(capacity() - 8).put("WAVEfmt ".toByteArray()).putInt(16)
        putShort(1).putShort(1).putInt(rate).putInt(rate * 2).putShort(2).putShort(16)
        put("data".toByteArray()).putInt(capacity() - 44)
    }.array()

    @Before fun setUp() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                requests += request
                if (request.path == "/expired") return MockResponse().setResponseCode(403)
                if (request.path == "/list.m3u8") return MockResponse().setBody("#EXTM3U\n#EXT-X-TARGETDURATION:90\n#EXTINF:90,\n1.ts\n#EXTINF:90,\n2.ts\n#EXT-X-ENDLIST\n")
                val from = request.getHeader("Range")?.removePrefix("bytes=")?.substringBefore('-')?.toInt() ?: 0
                val response = MockResponse().setBody(Buffer().write(wav, from, wav.size - from)).setHeader("Accept-Ranges", "bytes")
                if (from > 0) response.setResponseCode(206).setHeader("Content-Range", "bytes $from-${wav.size - 1}/${wav.size}")
                return response
            }
        }
        server.start()
        player = StreamPlayer(RuntimeEnvironment.getApplication(), object : StreamPlayer.Listener {
            override fun onState(state: StreamPlayer.State) { last = state }
            override fun onEnded() { ended++ }
            override fun onError(error: PlaybackException) { errors += error }
        })
    }

    @After fun tearDown() {
        player.release()
        server.shutdown()
    }

    private fun load(path: String, position: Double = 0.0) =
        player.load(server.url(path).toString(), mapOf("User-Agent" to "test-agent", "X-Test" to "yes"), position)

    private fun await(what: String, condition: () -> Boolean) {
        val limit = System.nanoTime() + 20_000_000_000
        while (!condition()) {
            assertTrue("Timed out: $what, errors $errors, last $last, state ${player.exo.playbackState} pwr ${player.exo.playWhenReady} supp ${player.exo.playbackSuppressionReason} loading ${player.exo.isLoading} buf ${player.exo.bufferedPosition}", System.nanoTime() < limit)
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(10))
            Thread.sleep(5)
        }
    }

    @Test fun startsFromAPartOfTheFile() {
        load("/a")
        await("buffer full") { player.exo.playbackState == Player.STATE_READY && !player.exo.isLoading }
        val buffered = player.exo.bufferedPosition / 1000
        println("Buffered $buffered s of $length s")
        assertTrue("buffered $buffered s", buffered in 10..120)
        assertEquals("test-agent", requests[0].getHeader("User-Agent"))
        assertEquals("yes", requests[0].getHeader("X-Test"))
        player.play()
        await("playing") { last?.playing == true }
        assertEquals(length.toDouble(), last!!.duration, 1.0)
        player.pause()
        await("paused") { last?.playing == false }
        // Resuming is not tested: Robolectric's imitation of the audio output stalls after a pause, even with a bare ExoPlayer.
    }

    /** Robolectric cannot decode AAC, so this stops at the playlist and the first segment. */
    @Test fun opensHlsPlaylists() {
        load("/list.m3u8")
        await("playlist") { last?.duration == 180.0 }
        await("segment") { requests.any { it.path == "/1.ts" } }
    }

    @Test fun seeksWithARangeRequest() {
        load("/a")
        player.play()
        await("playing") { last?.playing == true }
        player.seek(400.0)
        await("playing at 400 s") { last!!.playing && last!!.position >= 400 }
        val range = requests.last().getHeader("Range")!!
        println("Seek asked for $range of ${wav.size}")
        assertEquals(44 + 400 * rate * 2, range.removePrefix("bytes=").substringBefore('-').toInt())
    }

    @Test fun reportsAnExpiredAddressAtOnceAndGoesOnWithANewOne() {
        load("/expired")
        player.play()
        await("error") { errors.isNotEmpty() }
        assertEquals(403, StreamPlayer.httpStatus(errors.single()))
        assertEquals("refusals are not retried", 1, requests.size)
        load("/fresh", 300.0)
        player.play()
        await("playing at 300 s") { last!!.playing && last!!.position >= 300 }
        assertEquals(1, errors.size)
    }

    @Test fun releasesResourcesAtTheEndAndCanStartAgain() {
        load("/a", length - 1.0)
        player.play()
        await("ended") { ended == 1 }
        assertEquals(Player.STATE_IDLE, player.exo.playbackState)
        assertEquals(0.0, last!!.position, 0.0)
        requests.clear()
        player.play()
        // The position is no proof: the imitated audio output may race through the silence between two looks at it.
        await("playing again") { last!!.playing }
        assertEquals("starts from the beginning", null, requests.first().getHeader("Range"))
    }
}
