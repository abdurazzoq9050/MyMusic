import asyncio
import tempfile
import os
from pathlib import Path
import yt_dlp

async def play_temporary_audio(url: str):
    with tempfile.TemporaryDirectory(prefix="music_") as temp_dir:

        options = {
            "format": "bestaudio/best",
            "outtmpl": f"{temp_dir}/%(id)s.%(ext)s",
            "quiet": True,
            "noplaylist": True,
        }

        with yt_dlp.YoutubeDL(options) as ydl:
            info = await asyncio.to_thread(
                ydl.extract_info, url, download=True
            )

        files = list(Path(temp_dir).glob("*"))

        if not files:
            raise FileNotFoundError("Audio file not found")

        audio_file = files[0]

        # Integrate your audio player here
        await play_audio(str(audio_file))

        # TemporaryDirectory automatically deletes files
        # after playback finishes.

async def play_audio(path: str):
    print(f"Playing: {path}")
    # Replace with your actual audio playback implementation