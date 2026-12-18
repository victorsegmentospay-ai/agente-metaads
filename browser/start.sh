#!/usr/bin/env bash
set -e
Xvfb :0 -screen 0 1440x900x24 &
fluxbox &
x11vnc -display :0 -forever -shared -nopw -rfbport 5900 &
websockify --web=/usr/share/novnc/ 6080 localhost:5900 &
exec npm start
