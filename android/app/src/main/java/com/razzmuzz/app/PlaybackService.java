package com.razzmuzz.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;

/** Keeps the app alive while music plays with the screen off, and shows the media controls. */
public class PlaybackService extends Service {

    interface Listener {
        void onAction(String name, double seconds);
    }

    static PlaybackService running;
    static Listener listener;

    private static final String CHANNEL = "playback";
    private static final int NOTIFICATION = 1;
    private MediaSession session;

    private static void emit(String name, double seconds) {
        if (listener != null) listener.onAction(name, seconds);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL, "Воспроизведение", NotificationManager.IMPORTANCE_LOW)
        );
        session = new MediaSession(this, "razzmuzz");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { emit("play", 0); }
            @Override public void onPause() { emit("pause", 0); }
            @Override public void onSkipToNext() { emit("next", 0); }
            @Override public void onSkipToPrevious() { emit("previous", 0); }
            @Override public void onSeekTo(long ms) { emit("seek", ms / 1000.0); }
        });
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.getAction() != null) emit(intent.getAction(), 0);
        else if (intent != null) show(intent);
        return START_NOT_STICKY;
    }

    void show(Intent data) {
        boolean playing = data.getBooleanExtra("playing", false);
        long duration = (long) (data.getDoubleExtra("duration", 0) * 1000);
        String title = data.getStringExtra("title");
        String artist = data.getStringExtra("artist");

        session.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, duration > 0 ? duration : -1)
            .build());
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        if (duration > 0) actions |= PlaybackState.ACTION_SEEK_TO;
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(actions)
            .setState(
                playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                (long) (data.getDoubleExtra("position", 0) * 1000),
                playing ? 1f : 0f
            )
            .build());

        Notification notification = new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_wave)
            .setContentTitle(title)
            .setContentText(artist)
            .setOngoing(playing)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(
                this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
            .addAction(button(android.R.drawable.ic_media_previous, "Предыдущий", "previous"))
            .addAction(playing
                ? button(android.R.drawable.ic_media_pause, "Пауза", "pause")
                : button(android.R.drawable.ic_media_play, "Играть", "play"))
            .addAction(button(android.R.drawable.ic_media_next, "Следующий", "next"))
            .setStyle(new Notification.MediaStyle()
                .setMediaSession(session.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2))
            .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION, notification);
        }
    }

    private Notification.Action button(int icon, String label, String action) {
        Intent intent = new Intent(this, PlaybackService.class).setAction(action);
        return new Notification.Action.Builder(
            Icon.createWithResource(this, icon), label,
            PendingIntent.getService(this, 0, intent, PendingIntent.FLAG_IMMUTABLE)
        ).build();
    }

    /** The user swiped the app away: stop the music with it. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        emit("pause", 0);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = null;
        session.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
