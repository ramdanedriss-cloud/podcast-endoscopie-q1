import asyncio
import json
import re
import sys
from pathlib import Path

import edge_tts

VOICES = {
    "ALEX": "fr-FR-HenriNeural",
    "CAMILLE": "fr-FR-DeniseNeural",
}
RATE = "+25%"


def clean_text(text: str) -> str:
    text = re.sub(r"\*\*|\*|`", "", text)
    replacements = {
        "≥": " supérieur ou égal à ",
        "≤": " inférieur ou égal à ",
        "→": " vers ",
        "R0": "R zéro",
    }
    for old, new in replacements.items():
        text = text.replace(old, new)
    return re.sub(r"\s+", " ", text).strip()


def parse_markdown(md_path: Path):
    segments = []
    chapter = "Introduction"
    for raw_line in md_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if line.startswith("## "):
            chapter = line[3:].strip()
            continue
        m = re.match(r"^\*\*\[([A-Z]+)\]\*\*\s*(.+)$", line)
        if m:
            speaker, text = m.group(1), m.group(2).strip()
            if speaker in VOICES:
                segments.append({
                    "chapter": chapter,
                    "speaker": speaker,
                    "text": clean_text(text),
                })
    return segments


async def synth_one(sem: asyncio.Semaphore, idx: int, seg: dict, out_path: Path):
    voice = VOICES[seg["speaker"]]
    async with sem:
        for attempt in range(4):
            try:
                comm = edge_tts.Communicate(seg["text"], voice=voice, rate=RATE)
                await comm.save(str(out_path))
                return out_path
            except Exception as exc:
                if attempt == 3:
                    raise RuntimeError(f"Failed segment {idx}: {exc}") from exc
                await asyncio.sleep(1.5 * (attempt + 1))


async def main():
    md_path = Path(sys.argv[1])
    mp3_path = Path(sys.argv[2])
    json_path = md_path.with_suffix(".json")
    chunks_dir = mp3_path.parent / f".chunks_{mp3_path.stem}"
    chunks_dir.mkdir(parents=True, exist_ok=True)

    segments = parse_markdown(md_path)
    if not segments:
        raise SystemExit(f"No segments parsed from {md_path}")

    json_path.write_text(
        json.dumps({"segments": segments}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    sem = asyncio.Semaphore(4)
    tasks = []
    chunk_files = []
    for i, seg in enumerate(segments):
        cfile = chunks_dir / f"{i:03d}_{seg['speaker']}.mp3"
        chunk_files.append(cfile)
        tasks.append(synth_one(sem, i, seg, cfile))

    await asyncio.gather(*tasks)

    with mp3_path.open("wb") as out_f:
        for cfile in chunk_files:
            out_f.write(cfile.read_bytes())

    for cfile in chunk_files:
        cfile.unlink(missing_ok=True)
    chunks_dir.rmdir()
    print(f"Generated {mp3_path} ({len(segments)} segments)")


if __name__ == "__main__":
    asyncio.run(main())
