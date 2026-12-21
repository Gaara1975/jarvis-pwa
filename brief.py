"""Morning brief: searches the news for your topics and writes notes/brief.md.

Run:  python brief.py
"""
import time
from datetime import datetime
from pathlib import Path

from ddgs import DDGS
from google import genai
from google.genai import types

MODEL = "gemini-3.6-flash"
BASE = Path(__file__).parent
TOPICS = {
    "EUR/USD": "EURUSD forecast technical analysis",
    "Barcelona": "FC Barcelona news",
    "Henry Cavill": "Henry Cavill news",
}


def gather(query: str) -> str:
    try:
        results = DDGS(timeout=10).news(query, max_results=6)
    except Exception as e:
        return f"(search failed: {e})"
    if not results:
        return "(no results)"
    return "\n".join(
        f"- {r['title']} [{r.get('source', '')}, {r.get('date', '')}]: {r['body']}"
        for r in results
    )


def build_prompt(today: str) -> str:
    projects_file = BASE / "memory" / "current-projects.md"
    projects = projects_file.read_text(encoding="utf-8") if projects_file.exists() else ""
    parts = []
    for name, q in TOPICS.items():
        print(f"searching: {name}...", flush=True)
        parts.append(f"### {name}\n{gather(q)}")
    sections = "\n\n".join(parts)
    return f"""Write a short morning brief for {today}. Plain text with these sections:

1. Good morning line with the date.
2. Projects: bullets from the projects list below.
3. EUR/USD: one line saying whether the sources lean bullish, bearish, mixed, or expect a reversal, then 2 short reasons. Base it only on the headlines given.
4. Barcelona: 3 short bullets.
5. Henry Cavill: 3 short bullets.
6. Suggested focus for today: 3 items based on the projects.

Rules: under 250 words, only use the information given, say "nothing new" if a topic has no news, no filler.

## Projects list
{projects}

## Search results
{sections}
"""


def main() -> None:
    today = datetime.now().strftime("%A, %d %B %Y")
    client = genai.Client(http_options=types.HttpOptions(timeout=60000))
    prompt = build_prompt(today)
    for attempt in range(4):
        print(f"asking Gemini (try {attempt + 1}/4)...", flush=True)
        try:
            text = client.models.generate_content(model=MODEL, contents=prompt).text
            break
        except Exception as e:
            print(f"  failed: {str(e)[:300]}", flush=True)
            if attempt == 3:
                return
            time.sleep(2 ** attempt * 5)
    out = BASE / "notes"
    out.mkdir(exist_ok=True)
    (out / "brief.md").write_text(f"# Brief {today}\n\n{text}\n", encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
