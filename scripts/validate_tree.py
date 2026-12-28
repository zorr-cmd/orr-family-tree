#!/usr/bin/env python3
"""Standalone zero-dependency validator for the Orr & Nguyen Family Tree repo.

Run after any edit to data/tree.json, artifacts/, or UI build files:
    python3 scripts/validate_tree.py
"""

from __future__ import annotations

import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
TREE_PATH = ROOT / "data" / "tree.json"
ARTIFACTS_DIR = ROOT / "artifacts"
ALLOWED_IMG_EXTS = {".webp", ".jpg", ".jpeg", ".png", ".gif", ".svg"}
BASE_PREFIX = "/orr-family-tree/artifacts/"


def fail(msg: str) -> int:
  print(f"VALIDATION FAILED: {msg}", file=sys.stderr)
  return 1


def main() -> int:
  if not TREE_PATH.is_file():
    return fail(f"Missing {TREE_PATH}")

  raw = TREE_PATH.read_text(encoding="utf-8")
  try:
    data = json.loads(raw)
  except json.JSONDecodeError as exc:
    return fail(f"Invalid JSON in {TREE_PATH}: {exc}")

  required = ("people", "artifacts", "events", "places", "stories", "chapters", "sources")
  for key in required:
    if not isinstance(data.get(key), list):
      return fail(f"Top-level '{key}' must be a list")

  ids_by_section: dict[str, set[str]] = {}
  for key in required:
    seen: set[str] = set()
    for idx, item in enumerate(data[key]):
      item_id = item.get("id")
      if not isinstance(item_id, str) or not item_id.strip():
        return fail(f"{key}[{idx}] is missing a non-empty string 'id'")
      if item_id in seen:
        return fail(f"Duplicate id '{item_id}' in {key}")
      seen.add(item_id)
    ids_by_section[key] = seen

  people_ids = ids_by_section["people"]
  art_ids = ids_by_section["artifacts"]
  event_ids = ids_by_section["events"]
  place_ids = ids_by_section["places"]
  source_ids = ids_by_section["sources"]

  # 1. Validate people references and living-person privacy guardrails.
  for p in data["people"]:
    pid = p["id"]
    for rel_field in ("fatherId", "motherId"):
      target = p.get(rel_field)
      if target and target not in people_ids:
        return fail(f"Person '{pid}' has dangling {rel_field}='{target}'")
    for list_field in ("spouseIds", "childrenIds", "siblingIds"):
      for target in p.get(list_field) or []:
        if target not in people_ids:
          return fail(f"Person '{pid}' has dangling {list_field} entry '{target}'")
    for pl_field in ("birthPlaceId", "deathPlaceId"):
      pl = p.get(pl_field)
      if pl and pl not in place_ids:
        return fail(f"Person '{pid}' has dangling {pl_field}='{pl}'")
    for sid in p.get("sourceIds") or []:
      if sid not in source_ids:
        return fail(f"Person '{pid}' has dangling sourceId '{sid}'")
    for aid in p.get("artifactIds") or []:
      if aid not in art_ids:
        return fail(f"Person '{pid}' has dangling artifactId '{aid}'")
    for text_field in ("summary", "bio", "notes"):
      val = p.get(text_field) or ""
      if "[[person:" in val:
        return fail(
            f"Person '{pid}' {text_field} contains [[person:...]] token "
            "(PersonDrawer renders raw text; use [[person:...]] only in chapters)"
        )
    if p.get("living") is True:
      bdate = (p.get("birthDate") or "").strip()
      if bdate and not re.fullmatch(r"(?:c\.\s*)?\d{4}", bdate):
        return fail(
            f"Living person '{pid}' has exact birthDate='{bdate}'; "
            "keep year-only (YYYY) for living relatives"
        )

  # 2. Validate artifacts and local image files.
  for a in data["artifacts"]:
    aid = a["id"]
    iu = a.get("imageUrl") or ""
    if not iu.startswith(BASE_PREFIX):
      return fail(f"Artifact '{aid}' imageUrl must start with '{BASE_PREFIX}' (got '{iu}')")
    fname = iu[len(BASE_PREFIX) :]
    fpath = ARTIFACTS_DIR / fname
    if not fpath.is_file() or fpath.stat().st_size == 0:
      return fail(f"Artifact '{aid}' points to missing/empty file: artifacts/{fname}")
    if fpath.suffix.lower() not in ALLOWED_IMG_EXTS:
      return fail(f"Artifact '{aid}' has unsupported extension: {fpath.suffix}")
    if fpath.stat().st_size > 25 * 1024 * 1024:
      return fail(f"Artifact '{aid}' file exceeds 25 MiB ({fpath.stat().st_size} B): {fname}")
    if a.get("placeId") and a["placeId"] not in place_ids:
      return fail(f"Artifact '{aid}' has dangling placeId='{a['placeId']}'")
    for pid in a.get("personIds") or []:
      if pid not in people_ids:
        return fail(f"Artifact '{aid}' has dangling personId '{pid}'")
    for eid in a.get("eventIds") or []:
      if eid not in event_ids:
        return fail(f"Artifact '{aid}' has dangling eventId '{eid}'")
    for cid in a.get("compareIds") or []:
      if cid not in art_ids:
        return fail(f"Artifact '{aid}' has dangling compareId '{cid}'")
    for pp in a.get("pinpoints") or []:
      if pp.get("personId") and pp["personId"] not in people_ids:
        return fail(f"Artifact '{aid}' pinpoint has dangling personId '{pp['personId']}'")

  # 3. Validate events, stories, and chapters.
  for ev in data["events"]:
    eid = ev["id"]
    if ev.get("personId") not in people_ids:
      return fail(f"Event '{eid}' has dangling personId='{ev.get('personId')}'")
    if ev.get("placeId") and ev["placeId"] not in place_ids:
      return fail(f"Event '{eid}' has dangling placeId='{ev['placeId']}'")
    for pid in ev.get("relatedPersonIds") or []:
      if pid not in people_ids:
        return fail(f"Event '{eid}' has dangling relatedPersonId '{pid}'")
    for aid in ev.get("artifactIds") or []:
      if aid not in art_ids:
        return fail(f"Event '{eid}' has dangling artifactId '{aid}'")
    for sid in ev.get("sourceIds") or []:
      if sid not in source_ids:
        return fail(f"Event '{eid}' has dangling sourceId '{sid}'")

  for st in data["stories"]:
    stid = st["id"]
    if st.get("placeId") and st["placeId"] not in place_ids:
      return fail(f"Story '{stid}' has dangling placeId='{st['placeId']}'")
    if st.get("artifactId") and st["artifactId"] not in art_ids:
      return fail(f"Story '{stid}' has dangling artifactId='{st['artifactId']}'")
    for pid in st.get("personIds") or []:
      if pid not in people_ids:
        return fail(f"Story '{stid}' has dangling personId '{pid}'")
    for sid in st.get("sourceIds") or []:
      if sid not in source_ids:
        return fail(f"Story '{stid}' has dangling sourceId '{sid}'")

  person_token_re = re.compile(r"\[\[person:([^|\]]+)\|([^\]]+)\]\]")
  footnote_re = re.compile(r"\[\^([^\]]+)\]")
  for ch in data["chapters"]:
    chid = ch["id"]
    for idx, para in enumerate(ch.get("paragraphs") or []):
      txt = para.get("text") or ""
      for m in person_token_re.finditer(txt):
        if m.group(1) not in people_ids:
          return fail(f"Chapter '{chid}' para {idx} links unknown person '{m.group(1)}'")
      for m in footnote_re.finditer(txt):
        if m.group(1) not in source_ids:
          return fail(f"Chapter '{chid}' para {idx} cites unknown source '{m.group(1)}'")
      fig = para.get("figure")
      if fig:
        faid = fig.get("artifactId")
        if faid not in art_ids:
          return fail(f"Chapter '{chid}' para {idx} figure has dangling artifactId='{faid}'")

  # 4. Privacy & search-engine opt-out checks.
  if re.search(r"\b[0-9]{3}-[0-9]{2}-[0-9]{4}\b", raw):
    return fail("SSN-like pattern detected in data/tree.json")
  if re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", raw):
    return fail("Email address detected in data/tree.json; omit private emails")

  idx_path = ROOT / "index.html"
  robots_path = ROOT / "robots.txt"
  if not idx_path.is_file() or "noindex" not in idx_path.read_text(encoding="utf-8"):
    return fail("index.html is missing the noindex robots meta tag")
  if not robots_path.is_file() or "Disallow: /" not in robots_path.read_text(encoding="utf-8"):
    return fail("robots.txt is missing 'Disallow: /'")

  print(
      f"VALIDATION: PASS ({len(people_ids)} people, {len(art_ids)} artifacts, "
      f"{len(event_ids)} events, {len(place_ids)} places, {len(data['stories'])} stories, "
      f"{len(data['chapters'])} chapters, {len(source_ids)} sources)"
  )
  return 0


if __name__ == "__main__":
  sys.exit(main())
