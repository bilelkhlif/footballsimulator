"""Génère le repère de football et sa feuille A4 sans dépendance externe.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""

import argparse
import base64
import math
from pathlib import Path
import struct
import zlib


WIDTH = 900
HEIGHT = 600
PAPER = (252, 244, 220)
INK = (19, 36, 51)
PITCH = (22, 90, 71)
GRASS = (31, 108, 81)
WHITE = (245, 248, 228)
GOLD = (255, 186, 47)
RED = (245, 86, 83)
BLUE = (62, 190, 237)


def generate_marker() -> bytes:
    """Rastérise un terrain, deux trajectoires et des détails asymétriques repérables.

    @responsable Bilel Khlif, avec assistance de Codex
    @date 2026-12-05
    @role Outils WebXR — image du repère suivi
    """
    pixels = bytearray(bytes(PAPER) * (WIDTH * HEIGHT))

    def rectangle(x0, y0, x1, y1, color):
        row = bytes(color) * (x1 - x0)
        for y in range(y0, y1):
            start = (y * WIDTH + x0) * 3
            pixels[start : start + len(row)] = row

    def circle(x, y, radius, color):
        for dy in range(-radius, radius + 1):
            half = math.isqrt(radius * radius - dy * dy)
            rectangle(x - half, y + dy, x + half + 1, y + dy + 1, color)

    def line(start, end, radius, color):
        x, y = start
        dx, dy = end[0] - x, end[1] - y
        steps = max(1, math.ceil(math.hypot(dx, dy) / max(1, radius)))
        for step in range(steps + 1):
            circle(round(x + dx * step / steps), round(y + dy * step / steps), radius, color)

    def outline(x0, y0, x1, y1, radius, color):
        corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
        for start, end in zip(corners, corners[1:]):
            line(start, end, radius, color)

    def motif(x, y, cell, rows, color):
        for row, bits in enumerate(rows):
            for col, bit in enumerate(bits):
                if bit == "1":
                    left, top = x + col * cell, y + row * cell
                    rectangle(left, top, left + cell, top + cell, color)

    rectangle(14, 14, 886, 586, INK)
    rectangle(103, 86, 797, 508, PITCH)
    for left, right in [(118, 190), (256, 326), (396, 468), (536, 606), (676, 748)]:
        rectangle(left, 101, right, 493, GRASS)
    outline(118, 101, 782, 493, 3, WHITE)
    outline(118, 184, 227, 410, 3, WHITE)
    outline(118, 245, 164, 348, 3, WHITE)
    outline(674, 184, 782, 410, 3, WHITE)
    outline(736, 245, 782, 348, 3, WHITE)
    line((450, 101), (450, 493), 3, WHITE)
    circle(450, 297, 4, WHITE)
    for step in range(120):
        angle = step * math.tau / 120
        circle(round(450 + 62 * math.cos(angle)), round(297 + 62 * math.sin(angle)), 3, WHITE)

    for x, y in [(192, 297), (293, 168), (320, 356), (400, 449), (491, 234)]:
        circle(x, y, 17, INK)
        circle(x, y, 12, BLUE)
    for x, y in [(707, 294), (612, 183), (640, 407), (534, 355), (510, 135)]:
        circle(x, y, 17, INK)
        circle(x, y, 12, RED)
    circle(322, 332, 6, WHITE)
    line((332, 325), (476, 245), 4, GOLD)
    line((476, 245), (451, 246), 4, GOLD)
    line((476, 245), (463, 267), 4, GOLD)
    for start, end in [((408, 431), (424, 403)), ((430, 390), (448, 365)), ((454, 352), (474, 325))]:
        line(start, end, 3, WHITE)
    line((474, 325), (455, 332), 3, WHITE)
    line((474, 325), (474, 346), 3, WHITE)

    motif(36, 34, 11, ("101111001", "110010101", "011001111", "101110001"), GOLD)
    motif(246, 28, 9, ("10101100", "11100101", "00110110", "10101101", "11010011"), WHITE)
    motif(487, 27, 9, ("10001111", "01110100", "11010011", "00011101", "11001110"), BLUE)
    motif(737, 29, 10, ("110101101010", "101101011110", "001110101101", "111001001011"), RED)
    motif(32, 149, 11, ("1100", "0101", "1011", "1101", "1000", "0101"), BLUE)
    motif(822, 222, 10, ("1010", "1111", "0100", "1001", "0111", "1101", "0010"), WHITE)
    motif(37, 386, 10, ("1101", "0100", "1101", "1010", "0111"), RED)
    motif(821, 438, 10, ("1010", "0111", "0010", "1101", "1011"), GOLD)
    motif(72, 532, 8, ("10011110101", "11010010110", "01001100110", "10110111001", "11100001011"), WHITE)
    motif(332, 535, 8, ("10010011", "11100101", "01101100", "00101011", "11001010"), RED)
    motif(592, 528, 9, ("110101001101", "101011101000", "001101010111", "110111000101", "100010101011"), GOLD)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    raster = b"".join(b"\0" + pixels[row : row + WIDTH * 3] for row in range(0, len(pixels), WIDTH * 3))
    header = struct.pack(">IIBBBBB", WIDTH, HEIGHT, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raster, 9)) + chunk(b"IEND", b"")


def printable_sheet(marker: bytes) -> bytes:
    """Incorpore les mêmes pixels à 150 × 100 mm sur une page A4.

    @responsable Bilel Khlif, avec assistance de Codex
    @date 2026-12-05
    @role Outils WebXR — feuille imprimable du repère
    """
    image = base64.b64encode(marker).decode("ascii")
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" role="img" aria-labelledby="title">
  <title id="title">Repère WebXR Football Simulator, largeur 150 mm</title>
  <rect width="210" height="297" fill="white"/>
  <g fill="#132433" font-family="sans-serif">
    <text x="30" y="32" font-size="7" font-weight="bold">Repère WebXR · Football Simulator</text>
    <text x="30" y="44" font-size="4.1">Imprimer à 100 % et vérifier la largeur du rectangle.</text>
    <text x="30" y="59" font-size="4">Haut du repère</text>
    <image x="30" y="64" width="150" height="100" href="data:image/png;base64,{image}"/>
    <path d="M30 170v5m0-2.5h150m0-2.5v5" fill="none" stroke="#132433" stroke-width=".4"/>
    <text x="105" y="180" text-anchor="middle" font-size="4.5">150 mm</text>
    <text x="30" y="197" font-size="4.1">Poser la feuille à plat, face imprimée vers le haut.</text>
    <text x="30" y="205" font-size="4.1">Activer le suivi d’image, puis présenter le rectangle à la caméra.</text>
  </g>
</svg>
'''.encode("utf-8")


def main():
    """Écrit les deux fichiers publiés ou contrôle leurs octets.

    @responsable Bilel Khlif, avec assistance de Codex
    @date 2026-12-05
    @role Outils WebXR — reproduction vérifiable du repère
    """
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    destination = Path(__file__).resolve().parents[1] / "assets" / "xr"
    marker = generate_marker()
    outputs = {"football-marker.png": marker, "football-marker-print.svg": printable_sheet(marker)}
    for name, contents in outputs.items():
        target = destination / name
        if args.check:
            if not target.is_file() or target.read_bytes() != contents:
                parser.exit(1, f"{target} diffère du repère généré.\n")
        else:
            destination.mkdir(parents=True, exist_ok=True)
            target.write_bytes(contents)
        print(f"{name} · {len(contents)} octets")


if __name__ == "__main__":
    main()
