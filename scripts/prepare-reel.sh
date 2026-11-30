#!/usr/bin/env bash
# bash scripts/prepare-reel.sh <ffmpeg> <source.mp4>
#
# Cuts the colour-grading ad from second 14 up to the end of the footage
# (22.75 s, before the closing text cards and the shop link) into a muted
# 8.75 s loop for the reel block on the home page and writes it to
# public/videos/ as WebM (VP9), MP4 (H.264) and a poster frame. The source file itself is not part of the repository.
set -euo pipefail
FF="$1"; IN="$2"
FC="[0:v]trim=14:22.75,setpts=PTS-STARTPTS,scale=1280:720:flags=lanczos,format=yuv420p[v]"
"$FF" -hide_banner -loglevel error -y -i "$IN" -filter_complex "$FC" -map "[v]" -an -c:v libvpx-vp9 -b:v 0 -crf 37 -row-mt 1 -cpu-used 2 -g 60 public/videos/reel-bg.webm
"$FF" -hide_banner -loglevel error -y -i "$IN" -filter_complex "$FC" -map "[v]" -an -c:v h264_nvenc -preset slow -rc vbr -cq 30 -b:v 0 -maxrate 2500k -bufsize 5000k -profile:v high -movflags +faststart public/videos/reel-bg.mp4
"$FF" -hide_banner -loglevel error -y -i public/videos/reel-bg.webm -frames:v 1 -vf "scale=960:-2" -q:v 5 public/videos/reel-bg-poster.jpg
