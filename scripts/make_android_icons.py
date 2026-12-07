"""Render Android launcher icons from icons/icon.svg (dev tool; needs PySide6)."""
import os

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
from PySide6.QtCore import QRectF, Qt  # noqa: E402
from PySide6.QtGui import QGuiApplication, QImage, QPainter  # noqa: E402
from PySide6.QtSvg import QSvgRenderer  # noqa: E402

app = QGuiApplication([])
svg = open("icons/icon.svg", encoding="utf-8").read()
full = QSvgRenderer(svg.encode())
# adaptive-icon foreground: same drawing without the dark rounded background
fg = QSvgRenderer(svg.replace('<rect width="512" height="512" rx="112" fill="#0E1220"/>', "").encode())


def save(r, size, path, inset=0.0):
    img = QImage(size, size, QImage.Format_ARGB32)
    img.fill(Qt.transparent)
    p = QPainter(img)
    p.setRenderHint(QPainter.Antialiasing)
    m = size * inset
    r.render(p, QRectF(m, m, size - 2 * m, size - 2 * m))
    p.end()
    img.save(path)


res = "android/app/src/main/res"
for d, s in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    save(full, s, f"{res}/mipmap-{d}/ic_launcher.png")
    save(full, s, f"{res}/mipmap-{d}/ic_launcher_round.png")
    save(fg, int(s * 108 / 48), f"{res}/mipmap-{d}/ic_launcher_foreground.png", inset=0.18)
print("android icons ok")
