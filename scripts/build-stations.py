#!/usr/bin/env python3
"""Ricava capolinea e interscambi delle linee dalla loro geometria.

Il GeoPackage non contiene fermate: contiene tracciati. Le uniche "stazioni"
che i dati permettono di affermare sono i punti in cui una linea comincia o
finisce e quelli in cui due linee si toccano. Questo script li misura:

- proietta ogni punto dichiarato in ``STATIONS`` sulle linee indicate;
- ne calcola il chilometro progressivo lungo il tracciato originale;
- si ferma con un errore se una linea dista piu' di ``MAX_GAP_M`` dal punto,
  cosi' un interscambio che non esiste non puo' finire nella mappa.

I nomi sono quelli della strada OpenStreetMap piu' vicina: servono a
riconoscere il luogo e NON sono denominazioni ufficiali delle fermate.
Il capolinea della Linea 3 sulla mappa ufficiale 2024 si chiama "Borgo S.
Maria", ma la frazione e' oltre due chilometri piu' in la': qui vale la regola
di tutti gli altri, la strada piu' vicina.

Uso: python scripts/build-stations.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LINES = ROOT / "data" / "geojson" / "linee_bicipolitana.geojson"
OUTPUT = ROOT / "src" / "features" / "network" / "stations.json"

# Oltre questa distanza due tracciati non si considerano in contatto. Trenta
# metri sono i due lati di un viale o il diametro di una rotatoria.
MAX_GAP_M = 30.0
# Entro questa distanza dall'estremo di un tronco il punto e' un capolinea: la
# Linea 5 comincia oltre il sottopasso in cui incontra la 2, a una sessantina di
# metri.
TERMINUS_M = 75.0

LON0, LAT0 = 12.9, 43.9
KX = math.cos(math.radians(LAT0)) * 111320
KY = 111132

# id, nome, (est, nord) in metri da LON0/LAT0, linee ("5.0" = primo tronco)
STATIONS = [
    ("napoli", "Viale Napoli", (621, 2338), ["1", "2"]),
    ("repubblica", "Viale della Repubblica", (1441, 1528), ["1", "2"]),
    ("matteotti", "Piazzale Matteotti", (1209, 977), ["1", "4"]),
    ("falcone", "Piazzale Falcone e Borsellino", (495, 712), ["1", "8", "11"]),
    ("bramante", "Viale Bramante", (598, 654), ["6", "8"]),
    ("marche", "Strada delle Marche", (2550, 446), ["2", "5.0"]),
    ("loreto", "Largo Madonna di Loreto", (1408, 533), ["4", "5.0"]),
    ("belgioioso", "Via Belgioioso", (846, -440), ["5.0", "13", "A"]),
    ("giolitti", "Via Giolitti", (724, -433), ["6", "13", "A"]),
    ("dandolo", "Via Pantano", (788, -537), ["5.0", "6"]),
    ("lubiana", "Via Lubiana", (670, -955), ["5.0", "5.1", "7.0"]),
    ("goito", "Via Goito", (-171, -537), ["7.0", "7.1"]),
    ("nanterre", "Via Nanterre", (-395, -690), ["5.1", "7.1"]),
    ("castagni", "Strada Pantano Castagni", (762, -1385), ["5.0", "B"]),
    ("miralfiore", "Via del Miralfiore", (367, 423), ["7.0", "8", "9"]),
    ("cimarosa", "Via Cimarosa", (22, 136), ["8", "9"]),
    ("solferino", "Via Solferino", (-112, -97), ["7.0", "13", "A"]),
    ("ponchielli", "Via Ponchielli", (-172, -57), ["8", "13", "A"]),
    ("arezzo", "Via Guido d’Arezzo", (-579, -479), ["5.1", "8"]),
    ("respighi", "Via Respighi", (-501, 228), ["9", "13", "A"]),
    ("gradara", "Via Gradara", (-705, 446), ["3", "10", "13", "A"]),
    ("ascoli", "Largo Ascoli Piceno", (-815, 598), ["10", "13", "A"]),
    ("milano", "Via Milano", (-440, 960), ["10", "11"]),
    ("ponte", "Ponte 25 Aprile", (-228, 895), ["3", "11"]),
    ("gagarin", "Via Gagarin", (-1745, 965), ["3", "13", "A"]),
    ("timavo", "Strada Timavo", (-2005, 942), ["12", "13", "A"]),
    ("cardinali", "Pista Cardinali", (-1931, 863), ["3", "12"]),
    ("mondini", "Via Mondini", (-2330, 1000), ["12", "13", "A"]),
    ("liri", "Via Liri", (-2501, 1166), ["12", "13", "A"]),
    ("paganini", "Via Paganini", (-1204, -491), ["9", "10"]),
    ("mancini", "Strada Fornace Mancini", (-3158, 1801), ["13", "A"]),
    ("sejore", "Lungomare Fosso Sejore", (4983, -2060), ["2"]),
    ("parigi", "Viale Parigi", (-272, 2402), ["3"]),
    ("pioppi", "Strada dei Pioppi", (-3426, -452), ["3"]),
    ("paciotti", "Via Paciotti", (2156, -895), ["4"]),
    ("castagni-sud", "Strada Pantano Castagni sud", (422, -1978), ["5.0"]),
    ("canonici", "Via dei Canonici", (-2432, -1383), ["7.1"]),
    ("montenevoso", "Via Montenevoso", (-359, 1097), ["10"]),
    ("fabbrecce", "Via Santa Maria Fabbrecce", (-1826, 1181), ["11"]),
    ("ferraris", "Via Ferraris", (1564, -350), ["13", "A"]),
    ("kennedy", "Via Kennedy", (1698, -297), ["A"]),
    ("bonini", "Via Bonini", (-48, -1104), ["B"]),
    ("lombroso", "Via Lombroso", (2611, -1434), ["B"]),
]


def to_metres(point: list[float]) -> tuple[float, float]:
    return (point[0] - LON0) * KX, (point[1] - LAT0) * KY


def load_parts() -> dict[str, list[list[tuple[float, float]]]]:
    """Tronchi di ogni linea, in metri, nell'ordine del GeoPackage."""
    collection = json.loads(LINES.read_text(encoding="utf-8"))
    parts: dict[str, list[list[tuple[float, float]]]] = {}
    for feature in collection["features"]:
        geometry = feature["geometry"]
        raw = geometry["coordinates"]
        segments = [raw] if geometry["type"] == "LineString" else raw
        parts[feature["properties"]["lineId"]] = [
            [to_metres(p) for p in segment] for segment in segments
        ]
    return parts


def project(point: tuple[float, float], line: list[tuple[float, float]]) -> tuple[float, float]:
    """(distanza dal tracciato, metri percorsi fino alla proiezione)."""
    best = (math.inf, 0.0)
    walked = 0.0
    for a, b in zip(line, line[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        if length == 0:
            continue
        t = ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (length * length)
        t = max(0.0, min(1.0, t))
        gap = math.hypot(a[0] + t * dx - point[0], a[1] + t * dy - point[1])
        if gap < best[0]:
            best = (gap, walked + t * length)
        walked += length
    return best


def length_of(line: list[tuple[float, float]]) -> float:
    return sum(math.dist(a, b) for a, b in zip(line, line[1:]))


def build() -> dict[str, object]:
    parts = load_parts()
    stations = []
    for station_id, name, point, refs in STATIONS:
        stops = []
        for ref in refs:
            line_id, _, part_text = ref.partition(".")
            part = int(part_text or 0)
            line = parts[line_id][part]
            gap, metres = project(point, line)
            if gap > MAX_GAP_M:
                raise SystemExit(f"{station_id}: la linea {ref} dista {gap:.0f} m")
            total = length_of(line)
            stops.append(
                {
                    "line": line_id,
                    "part": part,
                    "km": round(metres / 1000, 2),
                    "terminus": metres < TERMINUS_M or total - metres < TERMINUS_M,
                }
            )
        stations.append(
            {
                "id": station_id,
                "name": name,
                "lng": round(LON0 + point[0] / KX, 6),
                "lat": round(LAT0 + point[1] / KY, 6),
                "stops": stops,
            }
        )
    lengths = {
        line_id: [round(length_of(p) / 1000, 2) for p in line_parts]
        for line_id, line_parts in parts.items()
    }
    return {"partLengthsKm": lengths, "stations": stations}


def main() -> None:
    result = build()
    OUTPUT.write_text(
        json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"{len(result['stations'])} stazioni scritte in {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
