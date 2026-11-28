#!/usr/bin/env python3
"""Generate module/combos.mjs from the Combo Spell List snapshot (dev/docs/combos.md). Usage: build_combos.py <combos.md> <out.mjs>"""
import re, sys, json

SCHOOLS = ["gravity", "slashing", "piercing", "crushing", "heat", "cold", "radiation", "acid", "venomancy", "charm", "witchery",
           "summoning", "creation", "animation", "geomancy", "illusion", "arcanomancy"]

def clean(s):
    s = re.sub(r"\\([!*\[\]#_.()+=<>~`|{}-])", r"\1", s)   # Markdown escapes: the export writes "Gravity \+ Slashing"
    s = re.sub(r"\*+", "", s)
    return re.sub(r"\s+", " ", s).strip()

def logical_lines(text):
    """The doc's lines with soft line breaks joined: a line that continues the entry above it (not a new entry, heading, table row or bullet) is part of it."""
    out = []
    for raw in text.replace("\r", "").split("\n"):
        line = raw.strip()
        starts = not line or line.startswith(("**", "#", "|", "- ", "* "))
        if out and out[-1] and out[-1].startswith("**") and not starts:
            out[-1] += " " + line
        else:
            out.append(line)
    return out

def main(src, out):
    pairs, generic, bonus, illusion = {}, {}, {}, {}
    section = ""
    for line in logical_lines(open(src, encoding="utf8").read()):
        if line.startswith("## "):
            section = clean(line).lstrip("# ").strip()
            continue
        # "**Name:** ***Head.*** text", or with the head inside the bold: "**Name: *Head.*** text".
        m = re.match(r"^\*\*([^*]+?):\*\*\s*(?:\*\*\*([^*]+?)\*\*\*)?\s*(.*)$", line) or re.match(r"^\*\*([^*:]+?):\s*\*([^*]+?)\*\*\*\s*(.*)$", line)
        if not m:
            continue
        name, head, text = clean(m.group(1)), clean(m.group(2) or ""), clean(m.group(3))
        low = name.lower()
        if low in SCHOOLS or low in ("hex", "witchery"):
            low = "hex" if low == "witchery" else low                       # the doc calls the Witchery bonus "Witchery" (it used to say "Hex"); the code keys it as hex
            (illusion if section == "Illusion Combos" else bonus)[low] = text
            continue
        if low.startswith("any t1/t2/t3 + "):
            generic[low.split("+")[1].strip()] = {"head": head, "text": text}
            continue
        if low.startswith("any t1/t2/t3/t4 + ") or low.startswith("t1/t2/t3/t4 + "):
            generic["arcanomancy"] = {"head": head, "text": text}
            continue
        parts = [p.strip() for p in low.split("+")]
        if len(parts) == 2 and all(p in SCHOOLS for p in parts):
            pairs["+".join(sorted(parts))] = {"head": head, "text": text}
    if not pairs or not generic:
        sys.exit(f"build_combos: found {len(pairs)} listed pairs and {len(generic)} generic combos in {src}: the doc's format isn't what this reads. Nothing written.")
    body = "// Generated from the Combo Spell List by tools/build_combos.py. Don't edit by hand; re-run the converter.\n"
    body += "export const COMBO_PAIRS = " + json.dumps(pairs, indent=1, ensure_ascii=False) + ";\n"
    body += "export const COMBO_GENERIC = " + json.dumps(generic, indent=1, ensure_ascii=False) + ";\n"
    body += "export const COMBO_BONUS = " + json.dumps(bonus, indent=1, ensure_ascii=False) + ";\n"
    body += "export const COMBO_ILLUSION = " + json.dumps(illusion, indent=1, ensure_ascii=False) + ";\n"
    open(out, "w", encoding="utf8", newline="\n").write(body)
    print(f"{len(pairs)} listed pairs, {len(generic)} generic combos, {len(bonus)} bonus effects, {len(illusion)} illusion effects")

main(sys.argv[1], sys.argv[2])
