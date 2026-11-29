// Vocab Cards: flashcard practice with spoken answers

let cards = [];
let queue = [];
let currentSentence = null;
let roundDone = false;
let muted = loadMuted();

const el = (id) => document.getElementById(id);

// Read saved mute setting; storage may be unavailable
function loadMuted() {
  try {
    return localStorage.getItem("vocabCardsMuted") === "true";
  } catch (error) {
    return false;
  }
}

function saveMuted() {
  try {
    localStorage.setItem("vocabCardsMuted", String(muted));
  } catch (error) {
    // Setting lasts for this visit only
  }
}

// Load card data; bypass cache so newly added words appear
async function loadCards() {
  try {
    const response = await fetch("words.json", { cache: "no-store" });
    cards = await response.json();
    startRound();
  } catch (error) {
    el("prompt").textContent = "Could not load words.json.";
    console.error(error);
  }
}

// Build a shuffled queue of all cards
function startRound() {
  queue = cards.map((_, i) => i);
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  roundDone = false;
  showCurrent();
}

// Render text with *marked* segments as underlined spans
function renderMarked(element, text) {
  element.textContent = "";
  text.split("*").forEach((part, i) => {
    if (i % 2 === 1) {
      const span = document.createElement("span");
      span.className = "hl";
      span.textContent = part;
      element.appendChild(span);
    } else {
      element.appendChild(document.createTextNode(part));
    }
  });
}

// Text without highlight markers
function plain(text) {
  return text.replace(/\*/g, "");
}

// Only the *marked* segments, joined
function marked(text) {
  return text.split("*").filter((_, i) => i % 2 === 1).join(", ");
}

// Build the word partner list; supports plain strings or { phrase, example }
function renderPartners(partners) {
  const list = el("partners");
  list.innerHTML = "";
  partners.forEach((partner) => {
    const phrase = typeof partner === "string" ? partner : partner.phrase;
    const example = typeof partner === "string" ? "" : partner.example || "";

    const item = document.createElement("li");
    const phraseEl = document.createElement("span");
    phraseEl.className = "partner-phrase";
    phraseEl.textContent = phrase;
    item.appendChild(phraseEl);

    if (example) {
      const exampleEl = document.createElement("span");
      exampleEl.className = "partner-example";
      renderMarked(exampleEl, example);
      item.appendChild(exampleEl);
    }

    item.addEventListener("click", () => speak([plain(example || phrase)]));
    list.appendChild(item);
  });
}

// Render the card at the front of the queue, or the round-complete screen
function showCurrent() {
  el("back").hidden = true;
  el("back-controls").hidden = true;
  el("front-controls").hidden = false;

  if (queue.length === 0) {
    roundDone = true;
    el("counter").textContent = "";
    el("prompt").textContent =
      "Round complete! You went through all " + cards.length + " words.";
    el("flip-btn").textContent = "Start Again";
    updateSoundUI();
    el("speak-front-btn").hidden = true;
    return;
  }

  const card = cards[queue[0]];
  currentSentence =
    card.sentences[Math.floor(Math.random() * card.sentences.length)];

  el("counter").textContent = queue.length + " of " + cards.length + " left";
  renderMarked(el("prompt"), currentSentence.prompt);
  renderMarked(el("answer"), currentSentence.answer);
  el("word").textContent = card.word;
  el("meaning").textContent = card.meaning;
  renderPartners(card.partners);

  el("flip-btn").textContent = "Show Answer";
  updateSoundUI();
}

// Speak the prompt, then the words to replace
function speakFront() {
  const p = currentSentence.prompt;
  const phrases = [plain(p)];
  const target = marked(p);
  if (target) phrases.push("The words to replace are: " + target);
  speak(phrases);
}

// Speak the answer, then the new words on their own
function speakBack() {
  const a = currentSentence.answer;
  const phrases = [plain(a)];
  const target = marked(a);
  if (target) phrases.push("The new words are: " + target);
  speak(phrases);
}

// Reveal the answer and read it aloud
function flipCard() {
  if (roundDone) {
    startRound();
    return;
  }
  el("back").hidden = false;
  el("front-controls").hidden = true;
  el("back-controls").hidden = false;
  speakBack();
}

// Speak a list of phrases in order; silent when muted
function speak(phrases) {
  if (muted || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  phrases.forEach((text) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  });
}

// Reflect mute state in the toggle and speaker buttons
function updateSoundUI() {
  const btn = el("mute-btn");
  btn.textContent = muted ? "🔇 Muted" : "🔊 Sound on";
  btn.classList.toggle("muted", muted);
  el("speak-front-btn").hidden = muted;
  el("speak-back-btn").hidden = muted;
}

function toggleMute() {
  muted = !muted;
  if (muted && "speechSynthesis" in window) window.speechSynthesis.cancel();
  saveMuted();
  updateSoundUI();
}

// Remove the card from this round
function gotIt() {
  queue.shift();
  showCurrent();
}

// Return the card to the queue a few positions later
function again() {
  const index = queue.shift();
  queue.splice(Math.min(3, queue.length), 0, index);
  showCurrent();
}

el("mute-btn").addEventListener("click", toggleMute);
el("speak-front-btn").addEventListener("click", speakFront);
el("speak-back-btn").addEventListener("click", speakBack);
el("flip-btn").addEventListener("click", flipCard);
el("again-btn").addEventListener("click", again);
el("gotit-btn").addEventListener("click", gotIt);

updateSoundUI();
loadCards();
