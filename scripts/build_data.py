#!/usr/bin/env python3
"""Build static search index and sharded command JSON files for GitHub Pages.

Reads:
  - sources/tldr-pages/<platform>/<command>.md
  - sources/man-pages-6.19.pdf

Outputs (into docs/data/):
  - index.json          Lightweight array for instant client-side search & suggestions
  - stats.json          Dataset counts and metadata
  - chunks/<xx>.json    64 deterministic shards containing full tldr + man-page data
"""

from __future__ import annotations

from bisect import bisect_right
import glob
import hashlib
import json
import os
import re
import time
from pathlib import Path
from typing import Any

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
SOURCES_DIR = ROOT / "sources"
TLDR_DIR = SOURCES_DIR / "tldr-pages"
MAN_PDF = SOURCES_DIR / "man-pages-6.19.pdf"
OUT_DIR = ROOT / "docs" / "data"
CHUNKS_DIR = OUT_DIR / "chunks"
NUM_SHARDS = 64

PLATFORM_ORDER = [
    "common",
    "linux",
    "osx",
    "windows",
    "freebsd",
    "openbsd",
    "netbsd",
    "sunos",
    "android",
    "dos",
    "cisco-ios",
]

LIGATURE_MAP = str.maketrans(
    {
        "\ufb00": "ff",
        "\ufb01": "fi",
        "\ufb02": "fl",
        "\ufb03": "ffi",
        "\ufb04": "ffl",
        "\u2010": "-",
        "\u2013": "-",
        "\u2212": "-",
        "\u00a0": " ",
    }
)

MAN_SECTION_HEADERS = {
    "NAME",
    "LIBRARY",
    "SYNOPSIS",
    "CONFIGURATION",
    "DESCRIPTION",
    "OPTIONS",
    "EXIT STATUS",
    "RETURN VALUE",
    "ERRORS",
    "ENVIRONMENT",
    "FILES",
    "ATTRIBUTES",
    "VERSIONS",
    "STANDARDS",
    "HISTORY",
    "NOTES",
    "CAVEATS",
    "BUGS",
    "EXAMPLES",
    "AUTHORS",
    "SEE ALSO",
    "COLOPHON",
}


def shard_for(slug: str) -> str:
    digest = hashlib.md5(slug.encode("utf-8")).digest()[0]
    return f"{digest % NUM_SHARDS:02x}"


def normalize_text(text: str) -> str:
    return text.translate(LIGATURE_MAP)


def parse_tldr_file(path: Path) -> dict[str, Any]:
    raw = path.read_text(encoding="utf-8", errors="replace").splitlines()
    title = ""
    description_lines: list[str] = []
    more_info = ""
    examples: list[dict[str, str]] = []
    pending_desc: str | None = None

    for line in raw:
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("# ") and not title:
            title = stripped[2:].strip()
        elif stripped.startswith(">"):
            quote = stripped[1:].strip()
            m = re.search(r"More information:\s*<([^>]+)>", quote, re.IGNORECASE)
            if m:
                more_info = m.group(1).strip()
            else:
                description_lines.append(quote)
        elif stripped.startswith("- "):
            pending_desc = stripped[2:].rstrip(":").strip()
        elif stripped.startswith("`") and stripped.endswith("`") and len(stripped) >= 2:
            cmd = stripped[1:-1]
            examples.append(
                {
                    "desc": pending_desc or "",
                    "cmd": cmd,
                }
            )
            pending_desc = None

    return {
        "title": title or path.stem,
        "summary": " ".join(description_lines).strip(),
        "moreInfo": more_info,
        "examples": examples,
    }


def load_tldr_pages() -> dict[str, dict[str, Any]]:
    commands: dict[str, dict[str, Any]] = {}
    for md_path_str in glob.glob(str(TLDR_DIR / "*" / "*.md")):
        md_path = Path(md_path_str)
        platform = md_path.parent.name
        slug = md_path.stem
        parsed = parse_tldr_file(md_path)
        entry = commands.setdefault(
            slug,
            {
                "name": parsed["title"] or slug,
                "platforms": {},
            },
        )
        entry["platforms"][platform] = {
            "summary": parsed["summary"],
            "moreInfo": parsed["moreInfo"],
            "examples": parsed["examples"],
        }
    return commands


def extract_page_clean_lines(page: pymupdf.Page) -> list[str]:
    """Extract body lines from a man-pages PDF page, stripping running header and footer."""
    height = page.rect.height
    blocks = page.get_text("blocks")
    # Sort top-to-bottom, left-to-right
    blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))

    lines: list[str] = []
    for x0, y0, x1, y1, text, block_no, block_type in blocks:
        if block_type != 0:
            continue
        # Running header is near y < 52; running footer ('Linux man-pages 6.19 ...') is near y > height - 52
        if y0 < 52 or y1 > height - 48:
            continue
        cleaned = normalize_text(text)
        for ln in cleaned.splitlines():
            s = ln.rstrip()
            if s:
                lines.append(s)
    return lines


def split_man_sections(lines: list[str], known_headers: set[str]) -> list[tuple[str, str]]:
    sections: list[tuple[str, str]] = []
    current_title = "OVERVIEW"
    current_lines: list[str] = []

    for ln in lines:
        stripped = ln.strip()
        if stripped in known_headers or (
            stripped.isupper()
            and 2 <= len(stripped) <= 32
            and re.fullmatch(r"[A-Z0-9 /_-]+", stripped)
            and stripped in MAN_SECTION_HEADERS
        ):
            if current_lines:
                sections.append((current_title, "\n".join(current_lines).strip()))
            current_title = stripped
            current_lines = []
        else:
            current_lines.append(ln)

    if current_lines:
        sections.append((current_title, "\n".join(current_lines).strip()))

    # Drop empty OVERVIEW if first real section exists
    if sections and sections[0][0] == "OVERVIEW" and not sections[0][1]:
        sections.pop(0)
    return sections


def load_man_pages() -> dict[str, list[dict[str, Any]]]:
    """Parse man-pages-6.19.pdf using its embedded Level-2/Level-3 TOC."""
    doc = pymupdf.open(MAN_PDF)
    toc = doc.get_toc()
    total_pages = len(doc)

    # Collect level-2 entries and their level-3 section headers
    l2_indices = [i for i, item in enumerate(toc) if item[0] == 2]
    sorted_start_pages = sorted({toc[i][2] for i in l2_indices})
    page_lines_cache: dict[int, list[str]] = {}
    entries_by_name: dict[str, list[dict[str, Any]]] = {}

    for idx in l2_indices:
        _, raw_title, start_page = toc[idx]
        next_pos = bisect_right(sorted_start_pages, start_page)
        next_start = sorted_start_pages[next_pos] if next_pos < len(sorted_start_pages) else total_pages + 1
        end_page = max(start_page, next_start - 1)

        # Gather L3 section names for this man page
        known_headers = set(MAN_SECTION_HEADERS)
        j = idx + 1
        while j < len(toc) and toc[j][0] > 2:
            if toc[j][0] == 3:
                known_headers.add(toc[j][1].strip())
            j += 1

        # Parse title like "getent(1)" or "printf (3)"
        title_norm = normalize_text(raw_title).strip()
        m = re.match(r"^(.+?)\s*\(([^)]+)\)$", title_norm)
        if m:
            cmd_name = m.group(1).strip()
            sec_num = m.group(2).strip()
        else:
            cmd_name = title_norm
            sec_num = ""

        page_lines: list[str] = []
        for pno in range(start_page - 1, min(end_page, total_pages)):
            if pno not in page_lines_cache:
                page_lines_cache[pno] = extract_page_clean_lines(doc[pno])
            page_lines.extend(page_lines_cache[pno])

        sections = split_man_sections(page_lines, known_headers)

        name_line = ""
        synopsis = ""
        body_sections: list[dict[str, str]] = []

        for sec_title, sec_body in sections:
            if sec_title == "NAME":
                name_line = " ".join(sec_body.splitlines()).strip()
            elif sec_title == "SYNOPSIS":
                synopsis = sec_body
            else:
                body_sections.append({"title": sec_title, "body": sec_body})

        # Short summary from NAME (after " - ")
        summary = ""
        if " - " in name_line:
            summary = name_line.split(" - ", 1)[1].strip()
        elif name_line:
            summary = name_line

        entries_by_name.setdefault(cmd_name, []).append(
            {
                "title": f"{cmd_name}({sec_num})" if sec_num else cmd_name,
                "section": sec_num,
                "nameLine": name_line,
                "summary": summary,
                "synopsis": synopsis,
                "sections": body_sections,
            }
        )

    return entries_by_name


def pick_primary_tldr(platforms: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    for plat in PLATFORM_ORDER:
        if plat in platforms:
            return plat, platforms[plat]
    first = next(iter(platforms))
    return first, platforms[first]


def main() -> None:
    t0 = time.time()
    print("Parsing tldr-pages...")
    tldr_data = load_tldr_pages()
    print(f"  Loaded {len(tldr_data)} unique tldr commands.")

    print("Parsing man-pages-6.19.pdf...")
    man_data = load_man_pages()
    print(f"  Loaded {len(man_data)} unique man-page names.")

    all_names = sorted(set(tldr_data.keys()) | set(man_data.keys()), key=lambda s: s.lower())
    print(f"Total combined unique entries: {len(all_names)}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    CHUNKS_DIR.mkdir(parents=True, exist_ok=True)
    for old_file in CHUNKS_DIR.glob("*.json"):
        old_file.unlink()

    shards: dict[str, dict[str, Any]] = {f"{i:02x}": {} for i in range(NUM_SHARDS)}
    search_index: list[list[Any]] = []

    both_count = 0
    tldr_only = 0
    man_only = 0

    for slug in all_names:
        t_entry = tldr_data.get(slug)
        m_entries = man_data.get(slug)

        has_tldr = t_entry is not None
        has_man = m_entries is not None

        if has_tldr and has_man:
            both_count += 1
        elif has_tldr:
            tldr_only += 1
        else:
            man_only += 1

        # Summary preference: tldr primary summary first (usually concise), fallback to man summary
        summary = ""
        platforms_list: list[str] = []
        if t_entry:
            _, primary_t = pick_primary_tldr(t_entry["platforms"])
            summary = primary_t.get("summary", "")
            platforms_list = [p for p in PLATFORM_ORDER if p in t_entry["platforms"]]
            for p in t_entry["platforms"]:
                if p not in platforms_list:
                    platforms_list.append(p)

        man_sections_list: list[str] = []
        if m_entries:
            man_sections_list = [m["section"] for m in m_entries if m["section"]]
            if not summary:
                summary = m_entries[0].get("summary", "")

        # Compact summary for index (max 110 chars)
        short_summary = summary[:107] + "..." if len(summary) > 110 else summary
        shard_id = shard_for(slug)

        # Index tuple: [slug, shard, short_summary, platforms_csv, man_sections_csv]
        search_index.append(
            [
                slug,
                shard_id,
                short_summary,
                ",".join(platforms_list),
                ",".join(man_sections_list),
            ]
        )

        shards[shard_id][slug] = {
            "name": slug,
            "tldr": t_entry["platforms"] if t_entry else None,
            "man": m_entries if m_entries else None,
        }

    # Write search index
    index_path = OUT_DIR / "index.json"
    index_path.write_text(
        json.dumps(search_index, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # Write shards
    total_chunk_bytes = 0
    for shard_id, payload in shards.items():
        chunk_path = CHUNKS_DIR / f"{shard_id}.json"
        text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        chunk_path.write_text(text, encoding="utf-8")
        total_chunk_bytes += chunk_path.stat().st_size

    stats = {
        "totalEntries": len(all_names),
        "bothCount": both_count,
        "tldrOnlyCount": tldr_only,
        "manOnlyCount": man_only,
        "shards": NUM_SHARDS,
        "indexBytes": index_path.stat().st_size,
        "chunksBytes": total_chunk_bytes,
        "manRelease": "Linux man-pages 6.19",
    }
    (OUT_DIR / "stats.json").write_text(
        json.dumps(stats, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    elapsed = time.time() - t0
    total_mb = (index_path.stat().st_size + total_chunk_bytes) / (1024 * 1024)
    print(f"Done in {elapsed:.1f}s!")
    print(f"  index.json: {index_path.stat().st_size / 1024:.1f} KB")
    print(f"  chunks/: {total_chunk_bytes / (1024 * 1024):.2f} MB across {NUM_SHARDS} files")
    print(f"  Total data size: {total_mb:.2f} MB (GitHub Pages limit: 1024 MB)")
    print(f"  Both tldr+man: {both_count} | tldr only: {tldr_only} | man only: {man_only}")


if __name__ == "__main__":
    main()
