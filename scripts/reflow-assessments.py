"""Re-flows the two-column assessment papers in imported-study-content.json.

The PDF text extraction kept both columns on the same lines, so question 1 and question 6 were
interleaved. This splits each line at the right column's start, reads the left column first, then
the right, and joins each question and option onto its own line. Run once:
    python scripts/reflow-assessments.py
"""
import json
import re
from collections import Counter
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "src" / "lib" / "imported-study-content.json"
KEYS = {"amr-assessment", "cobot-assessment", "robot-assessment"}
QUESTION = re.compile(r"^(\d{1,2})\.\s*(.*)$")
OPTION = re.compile(r"^([A-Da-d])[\).]\s*(.*)$")


def right_column_start(lines):
    """The most common start of text that follows a wide gap in the right half of the page."""
    width = max((len(l) for l in lines), default=0)
    starts = Counter()
    for line in lines:
        for m in re.finditer(r"\S", line):
            pos = m.start()
            if pos > width * 0.4 and (pos == 0 or line[max(0, pos - 4):pos].strip() == ""):
                starts[pos] += 1
                break
    if not starts:
        return None
    best, _ = starts.most_common(1)[0]
    # The column can start a character or two earlier on some lines.
    return min(p for p in starts if abs(p - best) <= 3)


def reflow(text):
    lines = text.replace("�", "'").split("\n")
    col = right_column_start(lines)
    if col is None:
        return text
    left, right = [], []
    for line in lines:
        left.append(line[:col].strip())
        right.append(line[col:].strip())
    out, current = [], None

    def flush():
        nonlocal current
        if current:
            out.append(current)
        current = None

    for raw in left + right:
        if not raw:
            continue
        if QUESTION.match(raw):
            flush(); out.append("")
            num, rest = QUESTION.match(raw).groups()
            current = f"{num}. {rest}".strip()
        elif OPTION.match(raw):
            flush()
            letter, rest = OPTION.match(raw).groups()
            current = f"{letter.upper()}) {rest}".strip()
        elif current is not None:
            current = f"{current} {raw}"
        else:
            out.append(raw)  # page header lines
    flush()
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()


def main():
    data = json.loads(PATH.read_text(encoding="utf-8"))
    for item in data:
        if item["key"] in KEYS:
            for section in item["sections"]:
                section["content"] = reflow(section["content"])
    ending = "\n" if PATH.read_text(encoding="utf-8").endswith("\n") else ""
    PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + ending, encoding="utf-8")


if __name__ == "__main__":
    main()
