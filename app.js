// Vocab Cards: random-pick flashcards with a saved "learned" pile

const STORAGE_LEARNED = "vocabCardsLearned";
const STORAGE_MUTED = "vocabCardsMuted";
const RECENT_LIMIT = 10;

let cards = [];
let learned = new Set(loadJSON(STORAGE_LEARNED, []));
let muted = loadJSON(STORAGE_MUTED, false) === true;
let recent = [];
let currentCard = null;
let currentSentence = null;

const el = (id) => document.getElementById(id);

// Storage helpers; storage may be unavailable in some browsers
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (error) {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Setting lasts for this visit only
  }
}

function saveLearned() {
  saveJSON(STORAGE_LEARNED, [...learned]);
}

// Load card data; bypass cache so newly added words appear
async function loadCards() {
  try {
    const response = await fetch("words.json", { cache: "no-store" });
    cards = await response.json();
    const known = new Set(cards.map((c) => c.word));
    learned = new Set([...learned].filter((w) => known.has(w)));
    saveLearned();
    pickNext();
  } catch (error) {
    el("prompt").textContent = "Could not load words.json.";
    console.error(error);
  }
}

// Cards still in practice
function activeCards() {
  return cards.filter((c) => !learned.has(c.word));
}

// Pick a random active card, avoiding recently shown ones when possible
function pickNext() {
  const pool = activeCards();
  updateCounter();

  if (pool.length === 0) {
    showAllLearned();
    return;
  }

  let choices = pool.filter((c) => !recent.includes(c.word));
  if (choices.length === 0) choices = pool.filter((c) => c !== currentCard);
  if (choices.length === 0) choices = pool;

  currentCard = choices[Math.floor(Math.random() * choices.length)];
  recent.push(currentCard.word);
  const limit = Math.min(RECENT_LIMIT, Math.max(pool.length - 1, 0));
  while (recent.length > limit) recent.shift();

  showCard(currentCard);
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

function plain(text) {
  return text.replace(/\*/g, "");
}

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

function showCard(card) {
  currentSentence =
    card.sentences[Math.floor(Math.random() * card.sentences.length)];

  el("front-label").hidden = false;
  renderMarked(el("prompt"), currentSentence.prompt);
  renderMarked(el("answer"), currentSentence.answer);
  el("word").textContent = card.word;
  el("meaning").textContent = card.meaning;
  renderPartners(card.partners);

  el("back").hidden = true;
  el("back-controls").hidden = true;
  el("front-controls").hidden = false;
  el("flip-btn").hidden = false;
  updateSoundUI();
}

function showAllLearned() {
  currentCard = null;
  el("front-label").hidden = true;
  el("prompt").textContent =
    "You've learned all " + cards.length + " words! Open ✅ Learned to put some back for review.";
  el("back").hidden = true;
  el("back-controls").hidden = true;
  el("front-controls").hidden = true;
}

function updateCounter() {
  const total = cards.length;
  const done = learned.size;
  el("counter").textContent =
    "Learned " + done + " of " + total + " · " + (total - done) + " left to practice";
  el("progress-bar").style.width = total ? (done / total) * 100 + "%" : "0";
  el("learned-btn").textContent = "✅ Learned (" + done + ")";
}

function flipCard() {
  el("back").hidden = false;
  el("front-controls").hidden = true;
  el("back-controls").hidden = false;
  speakBack();
}

// Keep the card in practice and move on
function nextCard() {
  pickNext();
}

// Move the card to the learned pile
function gotIt() {
  if (!currentCard) return;
  learned.add(currentCard.word);
  saveLearned();
  pickNext();
}

// Learned panel
function openLearned() {
  renderLearnedList();
  el("practice-view").hidden = true;
  el("learned-panel").hidden = false;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

function closeLearned() {
  el("learned-panel").hidden = true;
  el("practice-view").hidden = false;
  if (!currentCard || learned.has(currentCard.word)) pickNext();
  else updateCounter();
}

function renderLearnedList() {
  const list = el("learned-list");
  list.innerHTML = "";
  const words = cards.map((c) => c.word).filter((w) => learned.has(w)).sort();

  if (words.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No learned words yet.";
    list.appendChild(item);
  }

  words.forEach((word) => {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = word;
    const btn = document.createElement("button");
    btn.className = "putback-btn";
    btn.textContent = "Put back";
    btn.addEventListener("click", () => {
      learned.delete(word);
      saveLearned();
      updateCounter();
      renderLearnedList();
    });
    item.appendChild(label);
    item.appendChild(btn);
    list.appendChild(item);
  });

  el("reset-btn").hidden = words.length === 0;
}

function resetLearned() {
  if (!window.confirm("Put all learned words back into practice?")) return;
  learned.clear();
  saveLearned();
  updateCounter();
  renderLearnedList();
}

// Speech
function speakFront() {
  const p = currentSentence.prompt;
  const phrases = [plain(p)];
  const target = marked(p);
  if (target) phrases.push("The words to replace are: " + target);
  speak(phrases);
}

function speakBack() {
  const a = currentSentence.answer;
  const phrases = [plain(a)];
  const target = marked(a);
  if (target) phrases.push("The new words are: " + target);
  speak(phrases);
}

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
  saveJSON(STORAGE_MUTED, muted);
  updateSoundUI();
}

el("mute-btn").addEventListener("click", toggleMute);
el("learned-btn").addEventListener("click", openLearned);
el("close-learned-btn").addEventListener("click", closeLearned);
el("reset-btn").addEventListener("click", resetLearned);
el("speak-front-btn").addEventListener("click", speakFront);
el("speak-back-btn").addEventListener("click", speakBack);
el("flip-btn").addEventListener("click", flipCard);
el("next-btn").addEventListener("click", nextCard);
el("gotit-btn").addEventListener("click", gotIt);

updateSoundUI();
loadCards();
