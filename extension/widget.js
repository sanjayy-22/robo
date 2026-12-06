const form = document.getElementById("search-form");
const input = document.getElementById("query-input");
const clearBtn = document.getElementById("clear-btn");
const searchBtn = document.getElementById("search-btn");
const placeholder = document.getElementById("placeholder");
const video = document.getElementById("sign-video");
const nav = document.getElementById("nav");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const counter = document.getElementById("counter");
const errorBox = document.getElementById("error-box");

let videos = [];
let currentIndex = 0;

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.style.display = "block";
}

function clearError() {
  errorBox.textContent = "";
  errorBox.style.display = "none";
}

function renderVideo() {
  if (videos.length === 0) {
    video.style.display = "none";
    video.removeAttribute("src");
    placeholder.style.display = "block";
    nav.style.display = "none";
    return;
  }

  placeholder.style.display = "none";
  video.style.display = "block";
  video.src = videos[currentIndex];
  video.play().catch(() => {});

  if (videos.length > 1) {
    nav.style.display = "flex";
    counter.textContent = `${currentIndex + 1} / ${videos.length}`;
  } else {
    nav.style.display = "none";
  }
}

async function searchSign(text) {
  clearError();
  const query = text.trim();
  if (!query) {
    showError("Please enter a word to search.");
    return;
  }

  searchBtn.disabled = true;
  searchBtn.textContent = "...";
  placeholder.textContent = "LOADING SIGN...";

  try {
    const res = await chrome.runtime.sendMessage({
      type: "LOOKUP_SIGN",
      text: query
    });

    if (!res?.ok) {
      videos = [];
      renderVideo();
      placeholder.textContent = "ENTER TEXT TO SEE SIGN";
      showError(res?.error || "Unable to fetch sign video.");
      return;
    }

    videos = res.videos || [];
    currentIndex = 0;
    renderVideo();
  } catch (err) {
    videos = [];
    renderVideo();
    placeholder.textContent = "ENTER TEXT TO SEE SIGN";
    showError(err?.message || "Extension lookup failed.");
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = "SEARCH";
  }
}

input.addEventListener("input", () => {
  clearBtn.style.display = input.value ? "inline-block" : "none";
});

clearBtn.addEventListener("click", () => {
  input.value = "";
  clearBtn.style.display = "none";
  clearError();
  videos = [];
  placeholder.textContent = "ENTER TEXT TO SEE SIGN";
  renderVideo();
  input.focus();
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  searchSign(input.value);
});

prevBtn.addEventListener("click", () => {
  if (videos.length <= 1) return;
  currentIndex = (currentIndex - 1 + videos.length) % videos.length;
  renderVideo();
});

nextBtn.addEventListener("click", () => {
  if (videos.length <= 1) return;
  currentIndex = (currentIndex + 1) % videos.length;
  renderVideo();
});
