#!/usr/bin/env python3
"""Builds the static site for GitHub Pages.

Usage: python3 build.py OUTPUT_DIRECTORY

The script copies the page files and writes videos.json and the channel
pictures. It reads the channels from canais.json. If a channel returns no
videos, the script stops with an error. Then the last good site stays online.
"""
import hashlib
import json
import os
import shutil
import sys

import server

STATIC_FILES = ["index.html", "app.js", "app.css", "logo.svg"]


def stamp_assets(out):
    """Adds a version to the script and style addresses in index.html.

    The TV keeps old files for some minutes. With the version, a page never
    loads a script or a style from a different release.
    """
    digest = hashlib.sha256()
    for name in ("app.js", "app.css"):
        with open(os.path.join(out, name), "rb") as handle:
            digest.update(handle.read())
    version = digest.hexdigest()[:10]
    path = os.path.join(out, "index.html")
    with open(path, encoding="utf-8") as handle:
        page = handle.read()
    for old in ('href="app.css"', 'src="app.js"'):
        if old not in page:
            sys.exit("index.html does not have %s" % old)
        page = page.replace(old, old[:-1] + "?v=" + version + '"')
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(page)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = os.path.abspath(sys.argv[1])
    os.makedirs(os.path.join(out, "avatars"), exist_ok=True)

    with open(server.CONFIG, encoding="utf-8") as handle:
        expected = len(json.load(handle).get("channels", []))
    data = server.build()
    if len(data["rows"]) != expected:
        sys.exit("Only %d of %d channels returned videos." % (len(data["rows"]), expected))

    for row in data["rows"]:
        if not row["avatar"]:
            continue
        channel_id = os.path.basename(row["avatar"])[:-len(".jpg")]
        picture = server.avatar_bytes(channel_id)
        if picture:
            with open(os.path.join(out, row["avatar"]), "wb") as handle:
                handle.write(picture)
        else:
            # Without a picture, the page shows the first letter of the channel name.
            row["avatar"] = ""

    with open(os.path.join(out, "videos.json"), "w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False)
    for name in STATIC_FILES:
        shutil.copy(os.path.join(server.ROOT, name), os.path.join(out, name))
    stamp_assets(out)
    # GitHub Pages must serve the files as they are.
    open(os.path.join(out, ".nojekyll"), "w").close()

    for row in data["rows"]:
        print("%-22s %2d videos  picture: %s" % (row["name"], len(row["videos"]), "yes" if row["avatar"] else "no"))


if __name__ == "__main__":
    main()
