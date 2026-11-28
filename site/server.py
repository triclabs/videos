#!/usr/bin/env python3
"""Server for the Tric Labs Videos TV app.

It serves the page and builds /videos.json from the public feed of each
YouTube channel in canais.json. The list stays in memory for 30 minutes.
"""
import html
import json
import os
import re
import sys
import threading
import time
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(ROOT, "canais.json")
CACHE = os.path.join(ROOT, ".cache-videos.json")
TTL_SECONDS = 30 * 60

_lock = threading.Lock()
_state = {"time": 0, "config_mtime": 0, "data": None}


def fetch_feed(playlist_id):
    url = "https://www.youtube.com/feeds/videos.xml?playlist_id=" + playlist_id
    with urllib.request.urlopen(url, timeout=15) as response:
        text = response.read().decode("utf-8", "replace")
    videos = []
    for entry in text.split("<entry>")[1:]:
        video_id = re.search(r"<yt:videoId>([^<]+)</yt:videoId>", entry)
        title = re.search(r"<title>([^<]*)</title>", entry)
        published = re.search(r"<published>([^<]+)</published>", entry)
        views = re.search(r'<media:statistics views="(\d+)"', entry)
        if video_id:
            videos.append({"id": video_id.group(1),
                           "title": html.unescape(title.group(1)) if title else "",
                           "published": published.group(1) if published else "",
                           "views": int(views.group(1)) if views else None})
    return videos


_avatars = {}


def channel_avatar(channel_id):
    """Returns the address of the channel picture. The channel page has it."""
    if channel_id not in _avatars:
        try:
            request = urllib.request.Request(
                "https://www.youtube.com/channel/" + channel_id,
                headers={"User-Agent": "Mozilla/5.0", "Cookie": "SOCS=CAI", "Accept-Language": "pt-BR"})
            with urllib.request.urlopen(request, timeout=15) as response:
                page = response.read().decode("utf-8", "replace")
            found = re.search(r'<meta property="og:image" content="([^"]+)"', page)
            if found:
                # A small picture is sufficient for the side menu.
                _avatars[channel_id] = re.sub(r"=s\d+-", "=s176-", html.unescape(found.group(1)))
        except Exception as error:
            print("avatar %s: %s" % (channel_id, error), flush=True)
    return _avatars.get(channel_id, "")


def avatar_bytes(channel_id):
    """Returns the channel picture. The server keeps a copy on disk.

    The TV gets the picture from this server, because YouTube refuses
    some picture requests that come from another site.
    """
    if not re.fullmatch(r"[A-Za-z0-9_-]{10,40}", channel_id):
        return None
    path = os.path.join(ROOT, ".cache-avatar-%s.jpg" % channel_id)
    if os.path.exists(path):
        with open(path, "rb") as handle:
            return handle.read()
    url = channel_avatar(channel_id)
    if not url:
        return None
    try:
        with urllib.request.urlopen(url, timeout=15) as response:
            data = response.read()
        with open(path, "wb") as handle:
            handle.write(data)
        return data
    except Exception as error:
        print("avatar download %s: %s" % (channel_id, error), flush=True)
        return None


def channel_videos(channel_id):
    # The "UULF" list has only the long videos of a channel, without Shorts.
    # The "UU" list has all uploads and is the fallback.
    tail = channel_id[2:]
    for prefix in ("UULF", "UU"):
        try:
            videos = fetch_feed(prefix + tail)
            if videos:
                return videos
        except Exception as error:  # network error or unknown list
            print("feed %s%s: %s" % (prefix, tail, error), flush=True)
    return []


def build():
    with open(CONFIG, encoding="utf-8") as handle:
        config = json.load(handle)
    limit = int(config.get("max_per_channel", 15))
    rows = []
    for channel in config.get("channels", []):
        videos = list(channel.get("videos", []))
        if channel.get("id"):
            videos += channel_videos(channel["id"])[:limit]
        if videos:
            rows.append({"name": channel.get("name", ""),
                         "avatar": "avatars/%s.jpg" % channel["id"] if channel.get("id") else "",
                         "videos": videos})
    return {"title": config.get("title", "Videos"), "rows": rows}


def videos_json():
    with _lock:
        now = time.time()
        mtime = os.path.getmtime(CONFIG)
        fresh = _state["data"] and now - _state["time"] < TTL_SECONDS and mtime == _state["config_mtime"]
        if not fresh:
            try:
                data = build()
                if not data["rows"]:
                    raise RuntimeError("no channel returned videos")
                _state.update(time=now, config_mtime=mtime, data=data)
                with open(CACHE, "w", encoding="utf-8") as handle:
                    json.dump(data, handle, ensure_ascii=False)
            except Exception as error:
                print("list build failed: %s" % error, flush=True)
                if not _state["data"] and os.path.exists(CACHE):
                    with open(CACHE, encoding="utf-8") as handle:
                        _state["data"] = json.load(handle)
        return _state["data"] or {"title": "Videos", "rows": []}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path == "/videos.json":
            body = json.dumps(videos_json(), ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path.startswith("/avatars/") and path.endswith(".jpg"):
            body = avatar_bytes(path[len("/avatars/"):-len(".jpg")])
            if body is None:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path == "/log":
            print("TV %s: %s" % (self.client_address[0], urllib.parse.unquote(query)), flush=True)
            self.send_response(204)
            self.end_headers()
        elif path.startswith("/.") or path in ("/server.py", "/build.py", "/canais.json"):
            self.send_error(404)
        else:
            super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "max-age=86400" if self.path.startswith("/avatars/") else "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        if "/log?" not in (args[0] if args else ""):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print("Tric Labs Videos: http://0.0.0.0:%d" % port, flush=True)
    ThreadingHTTPServer(("", port), Handler).serve_forever()
