"""yt-dlp side of external streaming. Finds addresses of audio; never downloads the audio itself.

Only the two extractors below are registered, so yt-dlp itself cannot open any other site.
Nothing here decides whether a download is allowed: describe() reports the facts and
LicenseValidator.kt judges them before stream() is called.
"""
import json
import os
import urllib.parse

from yt_dlp import YoutubeDL
from yt_dlp.extractor.archiveorg import ArchiveOrgIE
from yt_dlp.extractor.wikimedia import WikimediaIE
from yt_dlp.networking import Request
from yt_dlp.utils import DownloadCancelled, clean_html

# What Android's WebView plays as it is, so no FFmpeg is needed. Best supported first.
PLAYABLE = ('mp3', 'm4a', 'ogg', 'oga', 'opus', 'flac', 'wav')
FORMAT = '/'.join(f'b*[ext={ext}]' for ext in PLAYABLE)


class _Silent:
    def debug(self, message):
        pass

    info = warning = error = debug


def _is_audio(entry):
    return any(
        os.path.splitext(urllib.parse.urlparse(f['url']).path)[1][1:].lower() in PLAYABLE
        for f in entry.get('formats') or [])


class Job:
    def __init__(self, url, cancellation):
        self._url = url
        self._cancellation = cancellation
        self._result = None
        self._ydl = YoutubeDL({
            'format': FORMAT,
            'logger': _Silent(),
            'cachedir': False,
            'socket_timeout': 15,
        }, auto_init=False)
        for extractor in (ArchiveOrgIE, WikimediaIE):
            self._ydl.add_info_extractor(extractor())

    def _stop_if_cancelled(self):
        if self._cancellation.isCancelled():
            raise DownloadCancelled()

    def _json(self, url, headers={}):
        self._stop_if_cancelled()
        with self._ydl.urlopen(Request(url, headers=headers)) as response:
            return json.load(response)

    def describe(self):
        """Facts about the page, as JSON. Downloads no audio."""
        self._stop_if_cancelled()
        facts = self._archive() if ArchiveOrgIE.suitable(self._url) else self._commons()
        return json.dumps(facts)

    def _archive(self):
        path = urllib.parse.unquote_plus(ArchiveOrgIE._match_id(self._url)).strip('/')
        identifier = path.partition('/')[0]
        data = self._json(f'https://archive.org/metadata/{urllib.parse.quote(identifier)}')
        meta = data.get('metadata') or {}
        collections = meta.get('collection') or []
        creator = meta.get('creator') or ''
        license_url = meta.get('licenseurl')
        facts = {
            'source': 'archive.org',
            'licenseUrl': license_url if isinstance(license_url, str) else '',
            'rights': json.dumps(meta.get('rights') or '', ensure_ascii=False),
            'collections': [collections] if isinstance(collections, str) else collections,
            'restricted': str(meta.get('access-restricted-item', '')).lower() == 'true'
                          or bool(data.get('is_dark')) or bool(data.get('nodownload')),
            'copyrighted': True,
            'artist': ', '.join(creator) if isinstance(creator, list) else creator,
            'title': meta.get('title') or identifier,
            'tracks': [],
        }
        result = self._extract('https://archive.org/details/' + urllib.parse.quote(path))
        if result.get('_type') == 'playlist':
            audio = [e for e in result['entries'] if _is_audio(e)]
            if len(audio) != 1:
                facts['tracks'] = [{
                    'title': e.get('title') or e.get('track') or e['id'],
                    'duration': e.get('duration') or 0,
                    'url': 'https://archive.org/details/' + urllib.parse.quote(e['id']),
                } for e in audio]
                return facts
            result = {**audio[0], 'extractor': result.get('extractor'), 'extractor_key': result.get('extractor_key')}
        self._result = result
        facts['title'] = result.get('track') or result.get('title') or facts['title']
        facts['artist'] = facts['artist'] or result.get('artist') or ''
        facts['duration'] = result.get('duration') or 0
        return facts

    def _commons(self):
        name = urllib.parse.unquote(WikimediaIE._match_id(self._url))
        query = urllib.parse.urlencode({
            'action': 'query', 'format': 'json', 'titles': f'File:{name}',
            'prop': 'imageinfo', 'iiprop': 'extmetadata',
            'iiextmetadatafilter': 'LicenseUrl|UsageTerms|Copyrighted|Artist|ObjectName',
        })
        # Wikimedia turns away clients that do not name themselves; the extractor knows how.
        reply = self._json('https://commons.wikimedia.org/w/api.php?' + query, WikimediaIE._HTTP_HEADERS)
        pages = (reply.get('query') or {}).get('pages') or {}
        info = next(iter(pages.values()), {}).get('imageinfo') or [{}]
        meta = {k: str(v.get('value', '')) for k, v in (info[0].get('extmetadata') or {}).items()}
        self._result = result = self._extract(self._url)
        return {
            'source': 'commons.wikimedia.org',
            'licenseUrl': meta.get('LicenseUrl', ''),
            'licenseName': meta.get('UsageTerms', ''),
            'rights': '',
            'collections': [],
            'restricted': False,
            'copyrighted': meta.get('Copyrighted') != 'False',
            'title': clean_html(meta.get('ObjectName')) or result.get('title') or name,
            'artist': ' '.join((clean_html(meta.get('Artist')) or '').split()) or result.get('uploader') or '',
            'duration': result.get('duration') or 0,
            'tracks': [],
        }

    def _extract(self, url):
        self._stop_if_cancelled()
        return self._ydl.extract_info(url, download=False, process=False)

    def stream(self):
        """Address, headers and length of the audio that describe() found, as JSON."""
        self._stop_if_cancelled()
        found = self._ydl.process_ie_result(self._result, download=False)
        self._stop_if_cancelled()
        return json.dumps({
            'url': found['url'],
            # The player negotiates encoding itself.
            'headers': {k: v for k, v in (found.get('http_headers') or {}).items() if k.lower() != 'accept-encoding'},
            'duration': found.get('duration') or 0,
        })
