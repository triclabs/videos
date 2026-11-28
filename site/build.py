#!/usr/bin/env python3
"""Builds the static site for GitHub Pages.

Usage: python3 build.py OUTPUT_DIRECTORY

The script copies the page files and writes videos.json and the channel
pictures. It reads the channels from canais.json. If a channel returns no
videos, the script stops with an error. Then the last good site stays online.
"""
import json
import os
import shutil
import sys

import server

STATIC_FILES = ["index.html", "app.js", "app.css", "logo.svg"]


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
    # GitHub Pages must serve the files as they are.
    open(os.path.join(out, ".nojekyll"), "w").close()

    for row in data["rows"]:
        print("%-22s %2d videos  picture: %s" % (row["name"], len(row["videos"]), "yes" if row["avatar"] else "no"))


if __name__ == "__main__":
    main()
