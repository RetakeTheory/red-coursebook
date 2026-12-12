"""Import the authorized 2026-12 中国近现代史纲要 PDF, preserving printed keys and numbering."""
import json
import re
import sys
from pathlib import Path

import pdfplumber

from import_bank import KEY, ROOT

OPTION = re.compile(r"([A-E])\s*[.．、：:]?\s*")
NUMBER = re.compile(r"(?m)^(\d+)\s*[.．、]\s*")


def section(text, kind, count):
    pieces = NUMBER.split(text)
    numbers = list(map(int, pieces[1::2]))
    if pieces[0].strip() or numbers != list(range(1, count + 1)):
        raise ValueError(f"Check {kind} numbering and page boundaries")
    for number, block in zip(numbers, pieces[2::2]):
        qid = ("S" if kind == "single" else "M") + f"{number:02d}"
        matches = list(KEY.finditer(block))
        if len(matches) != 1:
            raise ValueError(f"{qid} needs exactly one printed answer")
        key = matches[0]
        # Some adjacent options have no separating space. Start after the answer
        # so that neither the printed key nor an earlier line break becomes a label.
        labels = list(OPTION.finditer(block, key.end()))
        alphabet = "".join(label[1] for label in labels)
        answer = "".join(sorted(re.findall("[A-E]", key[1])))
        if (alphabet not in {"ABCD", "ABCDE"} or len(set(answer)) != len(answer)
                or not set(answer) <= set(alphabet) or (len(answer) == 1) != (kind == "single")):
            raise ValueError(f"{qid} has inconsistent options or key")
        stem = KEY.sub("（　　）", block[:labels[0].start()]).strip().replace("\n", "")
        options = []
        for index, label in enumerate(labels):
            end = labels[index + 1].start() if index + 1 < len(labels) else len(block)
            value = block[label.end():end].strip().replace("\n", "")
            if not value or not stem or "�" in value + stem:
                raise ValueError(f"Empty or unreadable text in {qid}")
            options.append({"key": label[1], "text": value})
        yield dict(id=qid, kind=kind, number=number, stem=stem, options=options, answer=answer)


def extract(path):
    pages = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            pages.append(page.extract_text(x_tolerance=3, y_tolerance=4))
            page.close()
    text = "\n".join(pages).translate(str.maketrans("ＡＢＣＤＥ", "ABCDE"))
    # Word exports emphasis dots on their own lines below the marked words.
    text = re.sub(r"(?m)^．+\s*$", "", text).strip()
    single, multi = text.removeprefix("单项选择题").split("二、多项选择题")
    questions = [*section(single, "single", 370), *section(multi, "multi", 130)]
    return {"course": "中国近现代史纲要", "term": "2026 年 12 月修订", "questions": questions}


if __name__ == "__main__":
    bank = extract(Path(sys.argv[1]))
    (ROOT / "site" / "history.json").write_text(
        json.dumps(bank, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(bank["questions"]), "questions,", sum(len(q["options"]) for q in bank["questions"]), "options")
