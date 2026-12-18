"""yt-dlp side of external streaming. Finds addresses of audio; never downloads the audio itself.

Only the allowlisted extractors below are registered, so yt-dlp itself cannot open arbitrary sites.
Nothing here decides whether a download is allowed: describe() reports the facts and
LicenseValidator.kt judges them before stream() is called.
"""
import json
import os
import urllib.parse

from yt_dlp import YoutubeDL
from yt_dlp.extractor.archiveorg import ArchiveOrgIE
from yt_dlp.extractor.wikimedia import WikimediaIE
from yt_dlp.extractor.youtube import YoutubeIE
from yt_dlp.networking import Request
from yt_dlp.utils import DownloadCancelled, ExtractorError, clean_html

# What Android's WebView / ExoPlayer can open directly without FFmpeg. Best supported first.
PLAYABLE = ('mp3', 'm4a', 'ogg', 'oga', 'opus', 'flac', 'wav')
FORMAT = '/'.join(f'b*[ext={ext}]' for ext in PLAYABLE)


class ExternalAudioError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class _Silent:
    def debug(self, message):
        pass

    info = warning = error = debug


def _is_https(url):
    return isinstance(url, str) and urllib.parse.urlparse(url).scheme == 'https'


def _is_audio(entry):
    return any(
        os.path.splitext(urllib.parse.urlparse(f.get('url') or '').path)[1][1:].lower() in PLAYABLE
        for f in entry.get('formats') or []
    )


def _pick_stream_entry(found):
    if not isinstance(found, dict):
        return None

    url = found.get('url')
    if _is_https(url):
        return found

    # yt-dlp may return adaptive/merged streams in requested_formats instead of top-level url.
    for candidate in found.get('requested_formats') or []:
        if _is_https(candidate.get('url')) and candidate.get('vcodec') == 'none':
            return candidate

    for candidate in found.get('requested_formats') or []:
        if _is_https(candidate.get('url')):
            return candidate

    formats = [f for f in (found.get('formats') or []) if _is_https(f.get('url'))]
    audio_only = [f for f in formats if f.get('vcodec') == 'none']
    pool = audio_only or formats
    if not pool:
        return None

    def score(fmt):
        ext = (fmt.get('ext') or '').lower()
        ext_rank = PLAYABLE.index(ext) if ext in PLAYABLE else len(PLAYABLE)
        abr = fmt.get('abr') or fmt.get('tbr') or 0
        return (-ext_rank, abr)

    return max(pool, key=score)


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
        for extractor in (ArchiveOrgIE, WikimediaIE, YoutubeIE):
            self._ydl.add_info_extractor(extractor(self._ydl))

    def _stop_if_cancelled(self):
        if self._cancellation.isCancelled():
            raise ExternalAudioError('CANCELLED', 'Cancelled')

    def _json(self, url, headers=None):
        self._stop_if_cancelled()
        try:
            with self._ydl.urlopen(Request(url, headers=headers or {})) as response:
                return json.load(response)
        except ExternalAudioError:
            raise
        except DownloadCancelled:
            raise ExternalAudioError('CANCELLED', 'Cancelled')
        except Exception as exc:
            raise ExternalAudioError('NETWORK', str(exc)) from exc

    def describe(self):
        """Facts about the page, as JSON. Downloads no audio."""
        self._stop_if_cancelled()
        try:
            if YoutubeIE.suitable(self._url):
                facts = self._youtube()
            elif ArchiveOrgIE.suitable(self._url):
                facts = self._archive()
            elif WikimediaIE.suitable(self._url):
                facts = self._commons()
            else:
                raise ExternalAudioError('NOT_FOUND', 'Unsupported URL')
            return json.dumps(facts)
        except ExternalAudioError as exc:
            return json.dumps({'error': exc.code, 'message': str(exc)})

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

    def _youtube(self):
        self._result = result = self._extract(self._url)
        return {
            'source': 'youtube.com',
            'licenseUrl': '',
            'rights': json.dumps(result.get('license') or '', ensure_ascii=False),
            'collections': [],
            'restricted': bool(result.get('age_limit')) or result.get('availability') in (
                'private', 'needs_auth', 'subscriber_only'
            ),
            'copyrighted': True,
            'artist': result.get('channel') or result.get('uploader') or '',
            'title': result.get('track') or result.get('title') or '',
            'duration': result.get('duration') or 0,
            'tracks': [],
        }

    def _extract(self, url):
        self._stop_if_cancelled()
        try:
            info = self._ydl.extract_info(url, download=False, process=False)
        except ExternalAudioError:
            raise
        except DownloadCancelled:
            raise ExternalAudioError('CANCELLED', 'Cancelled')
        except ExtractorError as exc:
            raise ExternalAudioError('NOT_FOUND', str(exc)) from exc
        except Exception as exc:
            raise ExternalAudioError('NETWORK', str(exc)) from exc

        if not info:
            raise ExternalAudioError('NOT_FOUND', 'Empty extractor response')
        return info

    def stream(self):
        """Address, headers and length of the audio that describe() found, as JSON."""
        self._stop_if_cancelled()
        if not self._result:
            return json.dumps({'error': 'NOT_FOUND', 'message': 'describe() was not called'})
        try:
            found = self._ydl.process_ie_result(self._result, download=False)
        except DownloadCancelled:
            return json.dumps({'error': 'CANCELLED', 'message': 'Cancelled'})
        except ExtractorError as exc:
            return json.dumps({'error': 'NO_AUDIO', 'message': str(exc)})
        except Exception as exc:
            return json.dumps({'error': 'NETWORK', 'message': str(exc)})

        self._stop_if_cancelled()
        chosen = _pick_stream_entry(found)
        if not chosen:
            return json.dumps({'error': 'NO_AUDIO', 'message': 'No direct HTTPS audio URL'})

        raw_headers = chosen.get('http_headers') or found.get('http_headers') or {}
        headers = {
            k: v for k, v in raw_headers.items()
            if k.lower() not in ('accept-encoding', 'cookie')
        }
        return json.dumps({
            'url': chosen['url'],
            'headers': headers,
            'duration': found.get('duration') or chosen.get('duration') or 0,
        })
