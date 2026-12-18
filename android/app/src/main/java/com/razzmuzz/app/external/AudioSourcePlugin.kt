package com.razzmuzz.app.external

import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONObject

/** Finds stream addresses of freely licensed recordings. Saves nothing. */
@CapacitorPlugin(name = "AudioSource")
class AudioSourcePlugin : Plugin() {
    private lateinit var resolver: AudioSourceResolver
    // A cancelled lookup may wait for its site to answer, and must not hold up the next one.
    private val workers = Executors.newCachedThreadPool()
    private var running: AtomicBoolean? = null

    override fun load() {
        resolver = AudioSourceResolver(context.applicationContext)
    }

    /** A new lookup cancels the one before it. */
    @PluginMethod
    fun getStreamUrl(call: PluginCall) {
        val page = SourceUrl.parse(call.getString("page").orEmpty())
            ?: return call.reject("UNSUPPORTED_URL", "UNSUPPORTED_URL")
        val cancelled = AtomicBoolean()
        replaceRunning(cancelled)
        workers.execute {
            try {
                val result = sanitizeHeaders(resolver.resolve(page, cancelled))
                call.resolve(JSObject.fromJSONObject(result))
            } catch (e: ResolveException) {
                if (e.cause != null && e.code != "CANCELLED") Log.w("AudioSource", e.code, e.cause)
                call.reject(e.code, e.code, e.album?.let { JSObject().put("album", it) })
            } catch (e: Throwable) {
                Log.e("AudioSource", "Lookup failed", e)
                call.reject("FAILED", "FAILED")
            } finally {
                clearIfRunning(cancelled)
            }
        }
    }

    @PluginMethod
    fun cancelResolution(call: PluginCall) {
        replaceRunning(null)
        call.resolve()
    }

    override fun handleOnDestroy() {
        replaceRunning(null)
        workers.shutdownNow()
    }

    @Synchronized
    private fun replaceRunning(next: AtomicBoolean?) {
        running?.set(true)
        running = next
    }

    @Synchronized
    private fun clearIfRunning(token: AtomicBoolean) {
        if (running === token) running = null
    }

    private fun sanitizeHeaders(payload: JSONObject): JSONObject {
        val headers = payload.optJSONObject("headers") ?: return payload
        val blocked = setOf("cookie", "authorization", "accept-encoding")
        val keys = headers.keys()
        val toRemove = mutableListOf<String>()
        while (keys.hasNext()) {
            val key = keys.next()
            if (key.lowercase() in blocked) toRemove.add(key)
        }
        toRemove.forEach { headers.remove(it) }
        return payload
    }
}
