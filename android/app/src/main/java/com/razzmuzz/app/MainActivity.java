package com.razzmuzz.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.razzmuzz.app.external.AudioSourcePlugin;
import com.razzmuzz.app.external.StreamPlayerPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NowPlayingPlugin.class);
        registerPlugin(GoogleAuthPlugin.class);
        registerPlugin(AudioSourcePlugin.class);
        registerPlugin(StreamPlayerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
