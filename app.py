import os
import re
import json
import random
from flask import Flask, render_template, request, jsonify

app = Flask(__name__)

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")

# ── Local fallback predictor ─────────────────────────────────────────────────
FALLBACK_SEEDS = {
    "the ": [
        "the quick brown fox jumps over the lazy dog",
        "the best way to predict the future is to create it",
        "the only limit to our realization of tomorrow is our doubts of today",
        "the journey of a thousand miles begins with a single step",
        "the secret of getting ahead is getting started",
    ],
    "i ": [
        "i believe that everything happens for a reason",
        "i want to travel the world and explore new cultures",
        "i think therefore I am",
        "i have a dream that one day this nation will rise up",
        "i never dreamed about success, I worked for it",
    ],
    "how ": [
        "how to build a successful startup from scratch",
        "how to learn a new language in 30 days",
        "how to improve your productivity and focus",
        "how to write clean and maintainable code",
        "how to stay motivated when things get tough",
    ],
    "what ": [
        "what is the meaning of life and how do we find purpose",
        "what makes a great leader in today's world",
        "what are the most important skills for the future",
        "what is artificial intelligence and how does it work",
        "what would you do if you knew you could not fail",
    ],
    "why ": [
        "why consistency is more important than motivation",
        "why learning to fail is the key to success",
        "why emotional intelligence matters more than IQ",
        "why reading books will change your perspective",
        "why sleep is the most underrated productivity tool",
    ],
}

GENERIC_COMPLETIONS = [
    "machine learning is transforming every industry we know",
    "creativity is intelligence having fun and exploring ideas",
    "success comes to those who are willing to work hard consistently",
    "technology is best when it brings people together meaningfully",
    "the future belongs to those who believe in the beauty of their dreams",
    "innovation distinguishes between a leader and a follower always",
    "simplicity is the ultimate form of sophistication in design",
    "data is the new oil powering the digital economy forward",
    "collaboration beats competition when building something meaningful",
    "every expert was once a beginner who refused to give up",
]


def local_predict(text: str, n: int = 5) -> list[str]:
    text_lower = text.strip().lower()
    results = []

    for prefix, completions in FALLBACK_SEEDS.items():
        if text_lower.startswith(prefix) or text_lower in prefix:
            partial = text.strip()
            suffix_pool = [c for c in completions if c.lower().startswith(text_lower)]
            if not suffix_pool:
                suffix_pool = [partial.rstrip() + " " + c.split()[-1] for c in completions[:n]]
            results.extend(suffix_pool[:n])
            break

    if not results:
        words = text.strip().split()
        last = words[-1] if words else ""
        candidates = [c for c in GENERIC_COMPLETIONS if last.lower() in c]
        if not candidates:
            candidates = GENERIC_COMPLETIONS[:]
        random.shuffle(candidates)
        results = [text.strip() + " ... " + c for c in candidates[:n]]

    return results[:n]


def openai_predict(text: str, n: int = 5) -> list[str]:
    import urllib.request
    prompt = (
        f'Given the partial text: "{text}"\n\n'
        f"Generate {n} diverse, natural autocomplete completions. "
        "Return ONLY a JSON array of strings, no explanation. Example: "
        '["completion one", "completion two"]'
    )
    payload = json.dumps({
        "model": "gpt-3.5-turbo",
        "messages": [
            {"role": "system", "content": "You are an intelligent autocomplete assistant. Return only valid JSON arrays."},
            {"role": "user", "content": prompt},
        ],
        "max_tokens": 400,
        "temperature": 0.85,
    }).encode("utf-8")

    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {OPENAI_API_KEY}",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    raw = data["choices"][0]["message"]["content"].strip()
    # strip markdown fences if present
    raw = re.sub(r"^```[a-z]*\n?", "", raw)
    raw = re.sub(r"\n?```$", "", raw)
    return json.loads(raw)


# ── Routes ────────────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/predict", methods=["POST"])
def predict():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    if not text:
        return jsonify({"error": "No text provided"}), 400

    used_ai = False
    if OPENAI_API_KEY:
        try:
            suggestions = openai_predict(text, n=5)
            used_ai = True
        except Exception as e:
            app.logger.warning(f"OpenAI failed, falling back: {e}")
            suggestions = local_predict(text, n=5)
    else:
        suggestions = local_predict(text, n=5)

    return jsonify({"suggestions": suggestions, "used_ai": used_ai})


@app.route("/predict-multiple", methods=["POST"])
def predict_multiple():
    data = request.get_json(silent=True) or {}
    texts = data.get("texts", [])
    if not texts or not isinstance(texts, list):
        return jsonify({"error": "Provide a 'texts' list"}), 400

    results = []
    for text in texts[:5]:  # cap at 5 inputs
        t = (text or "").strip()
        if not t:
            continue
        if OPENAI_API_KEY:
            try:
                suggestions = openai_predict(t, n=3)
            except Exception:
                suggestions = local_predict(t, n=3)
        else:
            suggestions = local_predict(t, n=3)
        results.append({"input": t, "suggestions": suggestions})

    return jsonify({"results": results})


# ── Init & run ────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
