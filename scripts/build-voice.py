"""Registra la voce della guida: public/voce/*.mp3 e il loro indice.

Le frasi sono poche e note: manovre, distanze, linee, numeri del riepilogo e i
nomi delle vie del grafo. Si registrano una volta sola con una voce neurale e
l'app le monta al momento, senza servizi esterni.

Requisiti (fuori dal progetto, servono solo a rigenerare gli audio):
  - pip install kokoro-onnx==0.6.1   (Python 3.10-3.13)
  - ffmpeg nel PATH
  - kokoro-v1.0.onnx e voices-v1.0.bin, da
    https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0

Uso:  python scripts/build-voice.py CARTELLA_DEI_MODELLI

Ogni frammento ha fino a due versioni: sospesa, se la frase continua, e
conclusiva. Il nome del file dipende dal testo e dalla voce: un audio gia'
registrato non si rifa', uno modificato cambia nome e non resta in cache.
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "voce"
GRAPH = ROOT / "public" / "data" / "graph.json"
LINES = ROOT / "public" / "data" / "lines.json"

VOICE = "im_nicola"
SPEED = 1.0
REVISION = "1"
SAMPLE_RATE = 24000
WORKERS = 3
THREADS = 4
TARGET_RMS = 0.11
PEAK = 0.89

# Come leggere cio' che scritto non si pronuncia da solo.
PRONUNCIATION = {
    "XXIII": "ventitreesimo",
    "G.A.P.": "Gap",
    "F. M. Belluzzi": "effe emme Belluzzi",
    "S5": "esse cinque",
    '"25 Aprile"': "venticinque Aprile",
}

TURNS = [
    "svolta a sinistra", "mantieni la sinistra", "svolta secca a sinistra",
    "svolta a destra", "mantieni la destra", "svolta secca a destra",
    "inverti la marcia", "immettiti", "immettiti sul percorso",
]
WALKS = [
    "raggiungi a piedi l'inizio del percorso ciclabile",
    "raggiungi in bicicletta l'inizio del percorso ciclabile",
    "prosegui a piedi fino alla destinazione",
    "pedala fino alla destinazione, fuori dalla rete del progetto",
]

OPEN, CLOSED = 0, 1


def key_of(text: str) -> str:
    """La stessa normalizzazione di `clipKey` in src/services/voiceClips.ts."""
    text = text.lower().replace("’", "'").replace('"', "")
    return re.sub(r"[,.:]+$", "", re.sub(r"\s+", " ", text).strip())


def maneuvers(line_ids: list[str]) -> list[str]:
    lines = [
        f"{verb} linea {line}"
        for verb in ("passa alla", "immettiti sulla", "lascia la")
        for line in line_ids
    ]
    return TURNS + lines + WALKS + ["arrivo a destinazione"]


def distances() -> list[str]:
    meters = ["pochi metri", *(f"{n} metri" for n in range(20, 1000, 10))]
    km = ["un chilometro", *(f"{n} chilometri" for n in range(2, 41))]
    decimals = [f"{n} virgola {d} chilometri" for n in range(1, 10) for d in range(1, 10)]
    return meters + km + decimals


def recap() -> list[str]:
    return [
        "in meno di un minuto", "in un minuto", "in un'ora", "e un minuto",
        *(f"in {n} minuti" for n in range(2, 60)),
        *(f"e {n} minuti" for n in range(2, 60)),
        *(f"in {n} ore" for n in range(2, 10)),
        *(f"a una media di {n} chilometri orari" for n in range(1, 46)),
        *(f"{n} per cento sulla Bicipolitana" for n in range(25, 101)),
    ]


def catalogue() -> list[tuple[str, int]]:
    """Tutti i frammenti da registrare, ciascuno con la sua intonazione."""
    line_ids = [line["id"] for line in json.loads(LINES.read_text("utf-8"))["lines"]]
    edges = json.loads(GRAPH.read_text("utf-8"))["edges"]
    streets = sorted({edge["n"] for edge in edges if edge.get("n")})

    both = maneuvers(line_ids)
    both += [f"{head} {m}" for head in ("ora,", "poi", "poi subito") for m in both]

    opened = ["parti", "si parte. parti", "in tutto", "hai percorso"]
    opened += [f"tra {n} metri" for n in range(50, 1000, 50)]

    closed = ["parti", "si parte", "si parte. parti", "si parte. segui il percorso"]
    closed += ["ricalcolo il percorso", "sei fuori percorso", "inverti la marcia appena puoi"]
    closed += ["vai a piedi fino alla destinazione"]
    closed += ["sei arrivato a destinazione", "stai per arrivare a destinazione"]
    closed += [f"si parte. parti sulla linea {line}" for line in line_ids]
    closed += distances() + recap()

    # Le vie per ultime: sono due terzi del lavoro, il resto serve sempre.
    return [
        *((t, v) for t in both for v in (OPEN, CLOSED)),
        *((t, OPEN) for t in opened),
        *((t, CLOSED) for t in closed),
        *((f"su {street}", v) for street in streets for v in (OPEN, CLOSED)),
    ]


def spoken(text: str, variant: int) -> str:
    for written, said in PRONUNCIATION.items():
        text = text.replace(written, said)
    text = text.rstrip(",.:")
    return text[0].upper() + text[1:] + ("," if variant == OPEN else ".")


def clip_id(text: str) -> str:
    return hashlib.sha1(f"{VOICE}|{SPEED}|{REVISION}|{text}".encode()).hexdigest()[:10]


_engine = None


def _start(models: str) -> None:
    global _engine
    import onnxruntime
    from kokoro_onnx import Kokoro

    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = THREADS
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    session = onnxruntime.InferenceSession(
        f"{models}/kokoro-v1.0.onnx", options, providers=["CPUExecutionProvider"]
    )
    _engine = Kokoro.from_session(session, f"{models}/voices-v1.0.bin")


def record(text: str) -> tuple[str, float]:
    """Registra un frammento e restituisce testo e durata in secondi."""
    import numpy as np

    audio, _ = _engine.create(text, voice=VOICE, speed=SPEED, lang="it")
    audio = np.asarray(audio, dtype="float32").reshape(-1)
    loud = np.where(np.abs(audio) > 0.01)[0]
    audio = audio[max(0, loud[0] - 240) : loud[-1] + 720]
    gain = min(TARGET_RMS / float(np.sqrt(np.mean(audio**2))), PEAK / float(np.abs(audio).max()))
    audio = audio * gain
    fade = np.linspace(0, 1, 120, dtype="float32")
    audio[:120] *= fade
    audio[-120:] *= fade[::-1]
    # Prima un file provvisorio: un'interruzione non lascia audio troncati.
    target = OUT / f"{clip_id(text)}.mp3"
    draft = target.with_suffix(".tmp")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SAMPLE_RATE), "-ac", "1",
         "-i", "-", "-c:a", "libmp3lame", "-b:a", "32k", "-map_metadata", "-1",
         "-f", "mp3", str(draft)],
        input=audio.tobytes(), check=True,
    )
    draft.replace(target)
    return text, len(audio) / SAMPLE_RATE


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    OUT.mkdir(parents=True, exist_ok=True)

    phrases: dict[str, list[str]] = {}
    # Una via scritta sia maiuscola sia minuscola si registra una volta sola.
    slots: dict[tuple[str, int], str] = {}
    for text, variant in catalogue():
        said = slots.setdefault((key_of(text), variant), spoken(text, variant))
        phrases.setdefault(key_of(text), ["", ""])[variant] = clip_id(said)

    texts = list(dict.fromkeys(slots.values()))
    index = json.dumps({"voce": "Nicola", "frasi": phrases}, ensure_ascii=False, separators=(",", ":"))
    (OUT / "indice.json").write_text(index + "\n", encoding="utf-8", newline="\n")

    missing = [t for t in texts if not (OUT / f"{clip_id(t)}.mp3").exists()]
    print(f"{len(texts)} frammenti, {len(missing)} da registrare", flush=True)
    if missing:
        with ProcessPoolExecutor(WORKERS, initializer=_start, initargs=(sys.argv[1],)) as pool:
            for done, (text, seconds) in enumerate(pool.map(record, missing, chunksize=8), 1):
                per_char = seconds / len(text)
                has_digits = any(c.isdigit() for c in text)  # pochi caratteri, molte sillabe
                if not 0.035 < per_char < (0.3 if has_digits else 0.16):
                    print(f"durata insolita: {seconds:.2f} s  {text}", flush=True)
                if done % 250 == 0:
                    print(f"{done}/{len(missing)}", flush=True)

    wanted = {clip_id(t) for t in texts}
    for file in OUT.glob("*.mp3"):
        if file.stem not in wanted:
            file.unlink()


if __name__ == "__main__":
    main()
