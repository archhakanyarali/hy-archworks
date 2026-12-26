#!/usr/bin/env python3
"""Put the Taş Avlu film and 4K frames on project-tas-avlu.html.

The page keeps both sections inside <template> tags, so visitors see and download
nothing until the files exist. This script prepares the files and opens the sections.

  python3 tools/tas_avlu_media.py --film master.mp4 --poster-at 00:01:10
  python3 tools/tas_avlu_media.py --frames path/to/render/folder

Film   : assets/tas-avlu-film-1080.mp4 and -720.mp4 (H.264, AAC, fast start)
Cover  : assets/tas-avlu-film-kapak.webp, 1920 x 1080, from --poster (image) or --poster-at
Frames : assets/tas-avlu-<name>.webp at 2560 px and -1280.webp. Files are matched by the
         camera code in their name (GUNDUZ-03, GECE-02 ...). Views without a file are left out,
         and the interim Unreal previews are removed.
Needs ffmpeg and Pillow.
"""
import argparse, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE, ASSETS = ROOT / "project-tas-avlu.html", ROOT / "assets"
LIMIT = 95 * 1024 * 1024  # GitHub refuses files over 100 MB


def run(*cmd):
    subprocess.run([str(c) for c in cmd], check=True)


def open_template(html, name):
    found = re.search(rf'<template id="{name}">(.*?)</template>\n?', html, re.S)
    return (html.replace(found[0], found[1]) if found else html), bool(found)


def film(html, master, poster, at):
    for height, crf, rate in ((1080, 21, 3600), (720, 23, 1600)):
        out = ASSETS / f"tas-avlu-film-{height}.mp4"
        run("ffmpeg", "-v", "error", "-y", "-i", master, "-map", "0:v:0", "-map", "0:a:0?",
            "-vf", f"scale=-2:{height}:flags=lanczos,format=yuv420p",
            "-c:v", "libx264", "-preset", "slow", "-crf", crf,
            "-maxrate", f"{rate}k", "-bufsize", f"{rate * 2}k",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", out)
        size = out.stat().st_size
        print(f"{out.name}: {size / 1048576:.1f} MB")
        if size > LIMIT:
            sys.exit("Too large for GitHub. Lower the maximum rate.")
    source = ["-i", poster] if poster else ["-ss", at, "-i", master]
    run("ffmpeg", "-v", "error", "-y", *source, "-frames:v", "1",
        "-vf", "scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080",
        "-c:v", "libwebp", "-quality", "82", ASSETS / "tas-avlu-film-kapak.webp")
    return open_template(html, "tas-avlu-film")[0]


def frames(html, folder):
    from PIL import Image
    pictures = [p for p in sorted(pathlib.Path(folder).iterdir()) if p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp")]
    html, opened = open_template(html, "tas-avlu-kareler")
    used = 0
    for block in re.findall(r'<figure class="study-plate[^>]*data-camera=.*?</figure>\n?', html, re.S):
        code = re.search(r'data-camera="([^"]+)"', block)[1]
        name = re.search(r'src="assets/([^"]+)\.webp"', block)[1]
        match = [p for p in pictures if re.search(rf"(?<![A-Z0-9]){code}(?![0-9])", p.name)]
        if len(match) > 1:
            sys.exit(f"{code}: more than one file: {', '.join(p.name for p in match)}")
        if match:
            picture = Image.open(match[0]).convert("RGB")
            for width, suffix in ((2560, ""), (1280, "-1280")):
                height = round(picture.height * width / picture.width)
                picture.resize((width, height), Image.Resampling.LANCZOS).save(ASSETS / f"{name}{suffix}.webp", quality=82, method=6)
                if not suffix:
                    html = html.replace(block, re.sub(r'height="\d+"', f'height="{height}"', block))
            used += 1
        elif not (ASSETS / f"{name}.webp").exists():
            html = html.replace(block, "")
            print(f"{code}: no file, view left out")
    if not used:
        sys.exit("No frame matched a camera code. Page not changed.")
    if opened:
        html = re.sub(r'<!-- interim previews -->.*?<!-- /interim previews -->\n?', "", html, flags=re.S)
        for old in ASSETS.glob("tas-avlu-*-onizleme.webp"):
            old.unlink()
    print(f"{used} frames placed")
    return html


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--film"); a.add_argument("--frames")
    a.add_argument("--poster", help="image for the cover"); a.add_argument("--poster-at", help="time in the film, e.g. 00:01:10")
    a = a.parse_args()
    if not (a.film or a.frames):
        sys.exit("Give --film, --frames or both.")
    if a.film and not (a.poster or a.poster_at):
        sys.exit("The film fades in from black: choose a cover with --poster or --poster-at.")
    html = PAGE.read_text(encoding="utf-8")
    if a.film:
        html = film(html, a.film, a.poster, a.poster_at)
    if a.frames:
        html = frames(html, a.frames)
    PAGE.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    main()
