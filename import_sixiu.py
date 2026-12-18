"""Import 思想道德与法治题库2026年1月版.doc after saving a Word .docx copy."""
import json
import re
import sys
from collections import Counter

from import_bank import NUMBER, OPTION, ROOT, paragraphs

ANSWER = re.compile(r"答案：\s*([A-E]+)")
BLANK = re.compile(r"[（(]\s*[）)]")
# These four numbers are absent in the original. Keep the printed numbering.
SECTIONS = (
    ("一、单项选择题", "single", 183, {16, 146}),
    ("二、多项选择题", "multi", 99, {6, 62}),
)


def source_lines(path):
    for line in paragraphs(path):
        # Multiple-choice 33 has option A after a soft break in the stem paragraph.
        if NUMBER.match(line) and (first := OPTION.search(line)):
            yield line[:first.start()].strip()
            line = line[first.start():]
        yield line


def extract(path):
    lines = source_lines(path)
    # The supplied filename identifies this edition. The internal title is older.
    if next(lines, None) != "思想道德与法治-题库（2025.4.9）":
        raise ValueError("Unexpected source title")
    questions = []
    for heading, kind, last, gaps in SECTIONS:
        if next(lines, None) != heading:
            raise ValueError(f"Expected {heading}")
        for number in range(1, last + 1):
            if number in gaps:
                continue
            qid = f"SX{kind[0].upper()}{number:03d}"
            line = next(lines, "")
            match = NUMBER.match(line)
            if not match or int(match[1]) != number or not line[match.end():]:
                raise ValueError(f"Expected {qid}, got {line!r}")
            stem = line[match.end():]
            # Multiple-choice 55 has one extra opening parenthesis in its blank.
            if qid == "SXM055":
                stem = stem.replace("(( )", "( )")
            stem = BLANK.sub("（　　）", stem)
            options = []
            line = next(lines, "")
            while option := OPTION.match(line):
                options.append({"key": option[1], "text": line[option.end():]})
                line = next(lines, "")
            keys = "".join(o["key"] for o in options)
            if keys not in ("ABCD", "ABCDE") or not all(o["text"] for o in options):
                raise ValueError(f"Invalid options for {qid}: {options}")
            answer = ANSWER.fullmatch(line)
            if not answer or answer[1] != "".join(k for k in keys if k in answer[1]):
                raise ValueError(f"Invalid answer for {qid}: {line!r}")
            if (len(answer[1]) == 1) != (kind == "single"):
                raise ValueError(f"Unexpected answer type for {qid}: {line!r}")
            questions.append({"id": qid, "kind": kind, "number": number, "stem": stem,
                              "options": options, "answer": answer[1]})
    if extra := next(lines, None):
        raise ValueError(f"Unexpected trailing paragraph: {extra!r}")
    return {"course": "思想道德与法治", "term": "2026 年 1 月版", "questions": questions}


if __name__ == "__main__":
    bank = extract(sys.argv[1])
    (ROOT / "site" / "sixiu.json").write_text(
        json.dumps(bank, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )
    print(len(bank["questions"]), "questions", dict(Counter(q["kind"] for q in bank["questions"])))
