package com.razzmuzz.app;

import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Tells Android what is playing, and passes lock screen buttons back to the app. */
@CapacitorPlugin(name = "NowPlaying")
public class NowPlayingPlugin extends Plugin {

    @Override
    public void load() {
        PlaybackService.listener = (name, seconds) -> {
            JSObject data = new JSObject();
            data.put("name", name);
            data.put("seconds", seconds);
            notifyListeners("action", data);
        };
    }

    @PluginMethod
    public void update(PluginCall call) {
        Intent intent = new Intent(getContext(), PlaybackService.class)
            .putExtra("title", call.getString("title", ""))
            .putExtra("artist", call.getString("artist", ""))
            .putExtra("playing", call.getBoolean("playing", false))
            .putExtra("position", call.getDouble("position", 0.0))
            .putExtra("duration", call.getDouble("duration", 0.0));
        getActivity().runOnUiThread(() -> {
            if (PlaybackService.running != null) {
                PlaybackService.running.show(intent);
            } else if (intent.getBooleanExtra("playing", false)) {
                try {
                    ContextCompat.startForegroundService(getContext(), intent);
                } catch (IllegalStateException e) {
                    // Android refuses new services from the background; playback itself continues.
                }
            }
        });
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        PlaybackService.listener = null;
        getContext().stopService(new Intent(getContext(), PlaybackService.class));
    }
}
