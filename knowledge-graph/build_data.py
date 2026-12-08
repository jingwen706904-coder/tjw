"""Build a read-only snapshot from the knowledge repository.

Usage: python build_data.py [commit-or-branch]
The GitHub token is optional for public data. Set GITHUB_TOKEN to increase the API limit.
"""
import base64
import concurrent.futures
import datetime
import gzip
import json
import os
import re
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

REPO = "jingwen706904-coder/tjw"
API = f"https://api.github.com/repos/{REPO}"
ROOT = Path(__file__).resolve().parent
REF = sys.argv[1] if len(sys.argv) > 1 else "main"
HEADERS = {"Accept": "application/vnd.github+json", "User-Agent": "tjw-knowledge-graph"}
if os.environ.get("GITHUB_TOKEN"):
    HEADERS["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]


def request(path):
    for attempt in range(4):
        try:
            with urlopen(Request(API + path, headers=HEADERS), timeout=60) as response:
                return json.load(response)
        except (HTTPError, URLError, TimeoutError):
            if attempt == 3:
                raise
            time.sleep(1 + attempt * 2)


def contents(path, commit):
    obj = request("/contents/" + quote(path, safe="/") + "?ref=" + commit)
    if obj.get("encoding") != "base64":
        raise ValueError("Unexpected content encoding for " + path)
    return base64.b64decode(obj["content"]).decode("utf-8-sig")


def jsonlines(text):
    return [json.loads(row) for row in text.splitlines() if row.strip()]


def main():
    commit = request("/commits/" + quote(REF, safe=""))["sha"]
    world_paths = [f"batches/world-design-history-37/04-boundary/close-reading/extracts/ch{i:02}.json" for i in range(1, 38)]
    paths = world_paths + [
        "batches/book-2012/03-knowledge/UNIT-INDEX.md",
        "03-knowledge/units/_index.json", "02-sources/registry.yml",
        "02-sources/design-history-16/source-manifest.json",
        "04-processing/close-reading/design-history-16/catalogs/knowledge-unit-candidates.jsonl",
        "04-processing/close-reading/design-history-16/catalogs/knowledge-claims.jsonl",
        "04-processing/close-reading/design-history-16/catalogs/relation-claims.jsonl",
    ]
    print(f"Reading {len(paths)} source files at {commit[:12]}...", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        values = dict(zip(paths, pool.map(lambda path: contents(path, commit), paths)))

    nodes = []
    links = []
    ids = set()

    def add(id, parent, label, kind, group, **meta):
        if id in ids:
            raise ValueError("Duplicate node id: " + id)
        ids.add(id)
        record = {"id": id, "parent": parent, "label": str(label).strip() or "未命名", "kind": kind, "group": group}
        record.update({k: v for k, v in meta.items() if v not in (None, "", [], {})})
        nodes.append(record)

    add("root", None, "我的知识库", "root", "root", description="从文献、书籍与研究记录出发，探索设计知识之间的联系。")
    modules = [
        ("world1", "世界设计史 I", "第 1–19 章"), ("world2", "世界设计史 II", "第 20–37 章"),
        ("book", "装饰艺术运动", "2012 年书籍"), ("art", "Art Deco 文献", "20 篇研究文献"),
        ("papers-cn", "设计史文献 · 上", "第 1–6 篇"), ("papers-en", "设计史文献 · 下", "第 7–16 篇"),
        ("claims", "研究主张", "16 篇文献 · 待审"), ("relations", "关系线索", "16 篇文献 · 待审"),
    ]
    for group, label, desc in modules:
        add(group, "root", label, "module", group, description=desc)

    for path in world_paths:
        chapter = json.loads(values[path])
        chapter_id = chapter["chapter"]
        number = int(chapter_id[2:])
        group = "world1" if number <= 19 else "world2"
        label = re.sub(r"^\d+(?=第\d+章)", "", chapter.get("label", chapter_id)).strip()
        add(chapter_id, group, label, "chapter", group, source=path, description="《世界设计史》逐章精读记录")
        for section in chapter.get("sections", []):
            sid = section["sid"]
            add(sid, chapter_id, section.get("title", sid), "section", group, source=path,
                description="原文行段：" + "–".join(str(i) for i in section.get("span", [])))
            for unit in section.get("units", []):
                evidence = unit.get("evidence") or []
                snippet = evidence[0].get("quote", "") if evidence and isinstance(evidence[0], dict) else ""
                add(unit["uid"], sid, unit.get("name", "未命名"), "unit", group,
                    type=unit.get("type"), status=unit.get("decision"), source=path,
                    description=unit.get("type_basis"), evidence=snippet)
            for fig in section.get("figures", []):
                add(fig["fid"], sid, fig.get("caption_quote") or ("图 " + str(fig.get("caption_no", ""))),
                    "figure", group, source=path, status="图示记录", description=fig.get("shows"), evidence=fig.get("caption_quote"))
            for rel in section.get("relations", []):
                subject, obj = rel.get("subject_uid"), rel.get("object_uid")
                if subject and obj:
                    links.append({"source": subject, "target": obj, "predicate": rel.get("predicate"),
                                  "id": rel.get("rid"), "source_path": path, "status": "候选关系"})

    book_index = values["batches/book-2012/03-knowledge/UNIT-INDEX.md"]
    current_type = None
    for line in book_index.splitlines():
        heading = re.match(r"##\s+(.+?)（\d+）", line)
        if heading:
            current_type = heading.group(1)
            add("book-type-" + current_type, "book", current_type, "category", "book", source="batches/book-2012/03-knowledge/UNIT-INDEX.md")
        elif current_type:
            for title, path in re.findall(r"\[([^\]]+)\]\((units/[^)]+\.md)\)", line):
                source = "batches/book-2012/03-knowledge/" + path
                add("book-card-" + path, "book-type-" + current_type, title, "card", "book", type=current_type, status="知识卡", source=source)

    registry = json.loads(values["02-sources/registry.yml"])["sources"]
    formal = json.loads(values["03-knowledge/units/_index.json"])
    for doc_id, info in registry.items():
        add("art-" + doc_id, "art", info["citation"], "paper", "art", source=info["path"], description="论文来源 " + doc_id)
        for card in formal:
            if doc_id in card.get("sources", []):
                add("art-" + doc_id + "-" + card["ku_id"], "art-" + doc_id, card["title"], "card", "art",
                    type=card.get("type"), status="知识卡", source="03-knowledge/" + card["ku_id"] + ".md")

    manifest = json.loads(values["02-sources/design-history-16/source-manifest.json"])["sources"]
    candidate_rows = jsonlines(values["04-processing/close-reading/design-history-16/catalogs/knowledge-unit-candidates.jsonl"])
    claim_rows = jsonlines(values["04-processing/close-reading/design-history-16/catalogs/knowledge-claims.jsonl"])
    relation_rows = jsonlines(values["04-processing/close-reading/design-history-16/catalogs/relation-claims.jsonl"])
    for paper in manifest:
        sid = paper["source_id"]
        number = int(sid[-2:])
        group = "papers-cn" if number <= 6 else "papers-en"
        title = (paper.get("heading_candidates") or [sid])[0]
        if sid == "DH-MD-15":
            title = "题名待核 · Cameron Tonkinwise"
        source = f"04-processing/close-reading/design-history-16/articles/{sid}.md"
        add("paper-" + sid, group, title, "paper", group, source=source, description="逐篇精读 · " + sid)
        add("claims-" + sid, "claims", title, "paper", "claims", source=source)
        add("relations-" + sid, "relations", title, "paper", "relations", source=source)
        for row in candidate_rows:
            if row["source_id"] == sid:
                refs = row.get("source_refs") or []
                evidence = refs[0]["start_ref"]["quote"] if refs else ""
                add(row["candidate_id"], "paper-" + sid, row["candidate_name"], "candidate", group,
                    type=row.get("candidate_type_range"), status="待审候选", source=source,
                    description=row.get("boundary_note"), evidence=evidence)
        for row in claim_rows:
            if row["source_id"] == sid:
                add(row["candidate_id"], "claims-" + sid, row["claim_text"], "claim", "claims",
                    type=row.get("claim_kind"), status="待审主张", source=source)
        for row in relation_rows:
            if row["source_id"] == sid:
                label = f"{row['subject_literal']} · {row['predicate_literal']} · {row['object_literal']}"
                add(row["candidate_id"], "relations-" + sid, label, "relation", "relations",
                    status="待审关系", source=source, description="关系主张尚未进入正式关系图。")

    children = {row["parent"] for row in nodes if row["parent"]}
    for row in nodes:
        row["expandable"] = row["id"] in children
    semantic = [r for r in links if r["source"] in ids and r["target"] in ids]
    data = {"repository": REPO, "commit": commit, "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "nodes": nodes, "semantic_links": semantic,
            "stats": {"nodes": len(nodes), "world_units": sum(r["kind"] == "unit" for r in nodes),
                      "world_figures": sum(r["kind"] == "figure" for r in nodes),
                      "world_relations": len(semantic), "papers": len(manifest), "formal_cards": len(formal),
                      "book_cards": sum(r["group"] == "book" and r["kind"] == "card" for r in nodes),
                      "paper_candidates": len(candidate_rows), "paper_claims": len(claim_rows), "paper_relations": len(relation_rows)}}
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    data_dir = Path(os.environ.get("KNOWLEDGE_DATA_DIR", str(ROOT / "source-snapshot")))
    data_dir.mkdir(exist_ok=True)
    for pattern in ("part-[0-9][0-9][0-9].txt", "part-[0-9][0-9][0-9].bin"):
        for old in data_dir.glob(pattern):
            old.unlink()
    compressed = gzip.compress(payload.encode("utf-8"), compresslevel=9, mtime=0)
    parts = []
    for i in range(0, len(compressed), 400000):
        name = f"part-{len(parts) + 1:03d}.bin"
        (data_dir / name).write_bytes(compressed[i:i + 400000])
        parts.append(name)
    (data_dir / "manifest.json").write_text(json.dumps({"commit": commit, "encoding": "gzip", "parts": parts}, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"commit": commit, "stats": data["stats"], "bytes": len(payload.encode("utf-8")), "compressed_bytes": len(compressed), "parts": len(parts)}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
