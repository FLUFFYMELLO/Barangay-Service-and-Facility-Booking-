from flask import Flask, jsonify, request
from flask_cors import CORS
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

app = Flask(__name__)
CORS(app)  # Allows requests from your Live Server frontend

training_data = [
    ("how do I book a facility", "booking"),
    ("reserve basketball court or hall", "booking"),
    ("book equipment or service", "booking"),
    ("when are you open", "hours"),
    ("what are your operating hours", "hours"),
    ("is the hall available", "availability"),
    ("check facility availability", "availability"),
    ("cancel my reservation", "cancellation"),
    ("how do I cancel a booking", "cancellation"),
]

responses = {
    "booking": "You can book a facility or equipment from the booking page by choosing your date, time slot, and service.",
    "hours": "Operating hours depend on the facility—check the Availability page for current open slots.",
    "availability": "You can view live facility and service status on the Availability page.",
    "cancellation": "You can request a cancellation through your booking options or contact the barangay admin desk.",
    "fallback": "I'm not sure how to help with that yet. Try asking about booking, availability, hours, or cancellations.",
}

texts = [item[0] for item in training_data]
labels = [item[1] for item in training_data]

model = make_pipeline(TfidfVectorizer(lowercase=True), LogisticRegression())
model.fit(texts, labels)


def get_bot_reply(user_message: str) -> str:
    probs = model.predict_proba([user_message])[0]
    best_idx = probs.argmax()
    if probs[best_idx] < 0.35:
        return responses["fallback"]
    return responses[model.classes_[best_idx]]


@app.route("/chat", methods=["POST"])
def chat():
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    if not message:
        return jsonify({"reply": "Please type a question first."}), 400
    return jsonify({"reply": get_bot_reply(message)})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)