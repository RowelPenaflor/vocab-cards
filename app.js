// Vocab Cards: 10-word learning loop with a saved learned pile and review

const STORAGE_PROGRESS = "vocabCardsProgress";
const STORAGE_OLD_LEARNED = "vocabCardsLearned";
const STORAGE_MUTED = "vocabCardsMuted";
const SET_SIZE = 10;
const CORRECT_TO_LEARN = 2;
const REVIEW_EVERY = 10;

let cards = [];
let byWord = new Map();
let progress = { learning: [], learned: [], streak: {} };
let muted = loadJSON(STORAGE_MUTED, false) === true;
let currentCard = null;
let currentSentence = null;
let isReview = false;
let cardsShown = 0;
let lastWord = null;
let recentReviews = [];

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

function saveProgress() {
  saveJSON(STORAGE_PROGRESS, progress);
}

// Load saved progress, migrate the older learned list, and drop unknown words
function restoreProgress() {
  const saved = loadJSON(STORAGE_PROGRESS, null);
  if (saved && Array.isArray(saved.learning) && Array.isArray(saved.learned)) {
    progress = { learning: saved.learning, learned: saved.learned, streak: saved.streak || {} };
  } else {
    progress.learned = loadJSON(STORAGE_OLD_LEARNED, []);
  }
  const known = (w) => byWord.has(w);
  progress.learned = [...new Set(progress.learned.filter(known))];
  progress.learning = [...new Set(progress.learning.filter((w) => known(w) && !progress.learned.includes(w)))];
  Object.keys(progress.streak).forEach((w) => {
    if (!progress.learning.includes(w)) delete progress.streak[w];
  });
}

// Words not yet in learning or learned
function bankWords() {
  const used = new Set([...progress.learning, ...progress.learned]);
  return cards.map((c) => c.word).filter((w) => !used.has(w));
}

// Top up the learning set with random words from the bank
function refillLearning() {
  const bank = bankWords();
  while (progress.learning.length < SET_SIZE && bank.length > 0) {
    const i = Math.floor(Math.random() * bank.length);
    progress.learning.push(bank.splice(i, 1)[0]);
  }
  saveProgress();
}

function randomFrom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

async function loadCards() {
  try {
    const response = await fetch("words.json", { cache: "no-store" });
    cards = await response.json();
    byWord = new Map(cards.map((c) => [c.word, c]));
    restoreProgress();
    refillLearning();
    pickNext();
  } catch (error) {
    el("prompt").textContent = "Could not load words.json.";
    console.error(error);
  }
}

// Choose the next card: mostly the learning set, sometimes a learned word for review
function pickNext() {
  refillLearning();
  updateCounter();
  cardsShown += 1;

  const reviewDue = cardsShown % REVIEW_EVERY === 0 && progress.learned.length > 0;
  if (reviewDue || (progress.learning.length === 0 && progress.learned.length > 0)) {
    let pool = progress.learned.filter((w) => !recentReviews.includes(w));
    if (pool.length === 0) pool = progress.learned;
    const word = randomFrom(pool);
    recentReviews.push(word);
    while (recentReviews.length > Math.min(5, progress.learned.length - 1)) recentReviews.shift();
    if (progress.learning.length > 0 || reviewDue) {
      showCard(byWord.get(word), true);
      return;
    }
  }

  if (progress.learning.length === 0) {
    showAllLearned();
    return;
  }

  let pool = progress.learning.filter((w) => w !== lastWord);
  if (pool.length === 0) pool = progress.learning;
  showCard(byWord.get(randomFrom(pool)), false);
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

function showCard(card, review) {
  currentCard = card;
  isReview = review;
  lastWord = card.word;
  currentSentence = card.sentences[Math.floor(Math.random() * card.sentences.length)];

  const status = el("card-status");
  status.hidden = false;
  status.classList.toggle("review", review);
  if (review) {
    status.textContent = "Review";
  } else {
    const streak = progress.streak[card.word] || 0;
    status.textContent = "Learning · " + streak + " of " + CORRECT_TO_LEARN + " correct";
  }

  el("front-label").hidden = false;
  renderMarked(el("prompt"), currentSentence.prompt);
  renderMarked(el("answer"), currentSentence.answer);
  el("word").textContent = card.word;
  el("meaning").textContent = card.meaning;
  renderPartners(card.partners);

  el("again-btn").textContent = review ? "Still learning" : "Again";
  el("back").hidden = true;
  el("back-controls").hidden = true;
  el("front-controls").hidden = false;
  updateSoundUI();
}

function showAllLearned() {
  currentCard = null;
  el("card-status").hidden = true;
  el("front-label").hidden = true;
  el("prompt").textContent =
    "You've learned all " + cards.length + " words! Open ✅ Learned to practice some again.";
  el("back").hidden = true;
  el("back-controls").hidden = true;
  el("front-controls").hidden = true;
}

function updateCounter() {
  const total = cards.length;
  const done = progress.learned.length;
  el("counter").textContent =
    "Learning " + progress.learning.length + " · Learned " + done + " · Bank " + bankWords().length;
  el("progress-bar").style.width = total ? (done / total) * 100 + "%" : "0";
  el("learned-btn").textContent = "✅ Learned (" + done + ")";
}

function flipCard() {
  el("back").hidden = false;
  el("front-controls").hidden = true;
  el("back-controls").hidden = false;
  speakBack();
}

// Missed it: reset the streak, or pull a reviewed word back into learning
function again() {
  if (!currentCard) return;
  const w = currentCard.word;
  if (isReview) {
    progress.learned = progress.learned.filter((x) => x !== w);
    if (!progress.learning.includes(w)) progress.learning.push(w);
  }
  progress.streak[w] = 0;
  saveProgress();
  pickNext();
}

// Knew it: count toward learned, or keep a reviewed word in the learned pile
function gotIt() {
  if (!currentCard) return;
  const w = currentCard.word;
  if (!isReview) {
    progress.streak[w] = (progress.streak[w] || 0) + 1;
    if (progress.streak[w] >= CORRECT_TO_LEARN) {
      progress.learning = progress.learning.filter((x) => x !== w);
      if (!progress.learned.includes(w)) progress.learned.push(w);
      delete progress.streak[w];
    }
  }
  saveProgress();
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
  pickNext();
}

function renderLearnedList() {
  const list = el("learned-list");
  list.innerHTML = "";
  const words = [...progress.learned].sort();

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
      progress.learned = progress.learned.filter((x) => x !== word);
      if (!progress.learning.includes(word)) progress.learning.push(word);
      progress.streak[word] = 0;
      saveProgress();
      updateCounter();
      renderLearnedList();
    });
    item.appendChild(label);
    item.appendChild(btn);
    list.appendChild(item);
  });
}

function resetAll() {
  if (!window.confirm("Start over? All words go back to the bank.")) return;
  progress = { learning: [], learned: [], streak: {} };
  saveProgress();
  refillLearning();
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
el("reset-btn").addEventListener("click", resetAll);
el("speak-front-btn").addEventListener("click", speakFront);
el("speak-back-btn").addEventListener("click", speakBack);
el("flip-btn").addEventListener("click", flipCard);
el("again-btn").addEventListener("click", again);
el("gotit-btn").addEventListener("click", gotIt);

updateSoundUI();
loadCards();