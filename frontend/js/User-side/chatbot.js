// Sends user chat messages to the Flask scikit-learn API and displays replies
document.addEventListener("DOMContentLoaded", () => {
    const launcher = document.getElementById("chat-launcher");
    const chatWidget = document.getElementById("chat-widget");
    const minimizeBtn = document.getElementById("chat-minimize");
    const input = document.getElementById("chat-input");
    const sendBtn = document.getElementById("chat-send");
    const messages = document.getElementById("chat-messages");

    if (!launcher || !chatWidget || !minimizeBtn || !input || !sendBtn || !messages) return;

    // Keep the chat window minimized until the resident opens it.
    function minimizeChat() {
        chatWidget.hidden = true;
        launcher.hidden = false;
        launcher.setAttribute("aria-expanded", "false");
        launcher.focus();
    }

    launcher.addEventListener("click", () => {
        chatWidget.hidden = false;
        launcher.hidden = true;
        launcher.setAttribute("aria-expanded", "true");
        input.focus();
    });

    minimizeBtn.addEventListener("click", minimizeChat);

    function appendMessage(sender, text) {
        const p = document.createElement("p");
        const label = document.createElement("strong");
        label.textContent = `${sender}: `;
        p.append(label, document.createTextNode(text));
        messages.appendChild(p);
        messages.scrollTop = messages.scrollHeight;
    }

    async function sendMessage() {
        const text = input.value.trim();
        if (!text) return;

        appendMessage("You", text);
        input.value = "";

        try {
            const res = await fetch("http://127.0.0.1:5000/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: text }),
            });
            const data = await res.json();
            appendMessage("Bot", data.reply);
        } catch (err) {
            appendMessage("Bot", "Cannot reach the chatbot server. Make sure api.py is running.");
        }
    }

    sendBtn.addEventListener("click", sendMessage);
    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") sendMessage();
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !chatWidget.hidden) {
            minimizeChat();
        }
    });
});