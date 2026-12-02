import json
import os
import re
import shutil
import requests
from bs4 import BeautifulSoup


def main():
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY secret bulunamadi.")

    with open("config.json", "r", encoding="utf-8") as f:
        cfg = json.load(f)

    if os.path.exists("source_law.txt"):
        shutil.copyfile("source_law.txt", "source_law.prev.txt")

    if cfg.get("url"):
        try:
            headers = {"User-Agent": "Mozilla/5.0"}
            resp = requests.get(cfg["url"], timeout=25, headers=headers)
            resp.raise_for_status()
            soup = BeautifulSoup(resp.text, "html.parser")
            lines = [
                line.strip()
                for line in soup.get_text("\n").splitlines()
                if line.strip()
            ]
            text = "\n".join(lines)
            if len(text) > 1000:
                with open("source_law.txt", "w", encoding="utf-8") as f:
                    f.write(text)
        except Exception as exc:
            print("Uyari: mevzuat.gov.tr otomatik cekilemedi:", exc)

    if not os.path.exists("source_law.txt"):
        raise RuntimeError(
            "source_law.txt yok. Mevzuat metnini kopyalayip source_law.txt olarak depoya ekleyin."
        )

    with open("source_law.txt", "r", encoding="utf-8") as f:
        law_excerpt = f.read()[:35000]

    skill_text = ""
    if os.path.exists("SKILL.md"):
        with open("SKILL.md", "r", encoding="utf-8") as f:
            skill_text = f.read()

    count = int(cfg.get("initial_question_count", 10))
    schema_example = (
        '{"id": "ANY-001", "source_ref": "Madde ...", "topic": "...", '
        '"stem": "...", "options": {"A": "...", "B": "...", "C": "...", "D": "...", "E": "..."}, '
        '"answer": "A", "explanation": "..."}'
    )

    prompt = (
        f"{skill_text}\n\n"
        f"Asagidaki mevzuat metnine dayanarak {count} adet KPSS A Grubu tarzinda "
        f"5 sikli (A, B, C, D, E) soru uret.\n"
        f"Yaniti SADECE gecerli bir JSON dizisi olarak ver, markdown code fence kullanma.\n"
        f"Her eleman su alanlara sahip olsun:\n{schema_example}\n\n"
        f"MEVZUAT METNI:\n{law_excerpt}"
    )

    endpoint = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={api_key}"
    )
    payload = {"contents": [{"parts": [{"text": prompt}]}]}
    response = requests.post(endpoint, json=payload, timeout=60)
    response.raise_for_status()

    raw = response.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
    raw = re.sub(r"^```[a-zA-Z]*\s*|\s*```$", "", raw, flags=re.MULTILINE).strip()
    questions = json.loads(raw)

    with open("questions.json", "w", encoding="utf-8") as f:
        json.dump(questions, f, ensure_ascii=False, indent=2)

    print(f"{len(questions)} soru yazildi.")


if __name__ == "__main__":
    main()
