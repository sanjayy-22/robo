const INSTABOX_API_URL = "https://8000-agrexp2yef53osfz2n3kvp2oea.instabox.tech";

async function handlePredictFrame(message) {
    try {
        const res = await fetch(`${INSTABOX_API_URL}/predict/base64`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                image: message.image,
                confidence: message.confidence ?? 0.4,
                overlap: 0.45
            })
        });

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
    } catch (err) {
        return {
            ok: false,
            status: 0,
            error: err?.message || "Failed to reach InstaBox server"
        };
    }
}

async function handleLookupSign(rawText) {
    const cleaned = String(rawText || "").trim();
    if (!cleaned) {
        return { ok: false, error: "Please enter a word or phrase." };
    }

    const slug = cleaned
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-");

    if (!slug) {
        return { ok: false, error: `No valid search term in "${cleaned}".` };
    }

    const pageUrl = `https://www.signasl.org/sign/${encodeURIComponent(slug)}`;
    try {
        const res = await fetch(pageUrl, { method: "GET" });
        if (!res.ok) {
            return { ok: false, error: `Sign lookup failed (HTTP ${res.status}).` };
        }

        const html = await res.text();
        const matches = Array.from(
            html.matchAll(/<source[^>]+src=["']([^"']+\.mp4)["']/gi),
            (m) => m[1]
        );
        const videos = [...new Set(matches)];

        if (videos.length === 0) {
            return { ok: false, error: `No sign video found for "${cleaned}".` };
        }

        return { ok: true, word: cleaned, videos, pageUrl };
    } catch (err) {
        return { ok: false, error: err?.message || "Failed to fetch sign video." };
    }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "PREDICT_FRAME") {
        handlePredictFrame(message).then(sendResponse);
        return true;
    }

    if (message?.type === "LOOKUP_SIGN") {
        handleLookupSign(message.text).then(sendResponse);
        return true;
    }

    return false;
});
