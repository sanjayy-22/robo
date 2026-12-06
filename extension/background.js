const INSTABOX_API_URL = "https://8000-agrexp2yef53osfz2n3kvp2oea.instabox.tech";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "PREDICT_FRAME") {
        return false;
    }

    fetch(`${INSTABOX_API_URL}/predict/base64`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            image: message.image,
            confidence: message.confidence ?? 0.4,
            overlap: 0.45
        })
    })
        .then(async (res) => {
            if (!res.ok) {
                return {
                    ok: false,
                    status: res.status,
                    error: res.status === 503
                        ? "InstaBox server paused (503)"
                        : `Server error (${res.status})`
                };
            }
            const data = await res.json();
            return { ok: true, status: res.status, data };
        })
        .catch((err) => ({
            ok: false,
            status: 0,
            error: err?.message || "Failed to reach InstaBox server"
        }))
        .then(sendResponse);

    return true;
});
