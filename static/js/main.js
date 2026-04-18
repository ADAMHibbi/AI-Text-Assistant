// ── Theme ─────────────────────────────────────────────────────────
const root   = document.documentElement;
const toggle = document.getElementById('theme-toggle');
const icon   = toggle ? toggle.querySelector('.theme-icon') : null;

function applyTheme(theme) {
  root.setAttribute('data-theme', theme);
  if (icon) icon.textContent = theme === 'dark' ? '☀' : '🌙';
}

(function init() {
  applyTheme(localStorage.getItem('theme') || 'dark');
})();

toggle?.addEventListener('click', () => {
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  localStorage.setItem('theme', next);
});

// ── Random prompts ────────────────────────────────────────────────
const PROMPTS = [
  "The future of artificial intelligence will",
  "What if humans could",
  "The most important skill in the 21st century is",
  "Technology is fundamentally changing how we",
  "To build a better world we need to",
  "The secret to a fulfilling life is",
  "In the next decade, renewable energy will",
  "The biggest challenge facing humanity today is",
  "What makes great design is",
  "Learning a new language helps you",
];

// ── Elements ──────────────────────────────────────────────────────
const input        = document.getElementById('user-input');
const charCount    = document.getElementById('char-count');
const clearBtn     = document.getElementById('clear-btn');
const predictBtn   = document.getElementById('predict-btn');
const randomBtn    = document.getElementById('random-btn');
const resultsSection = document.getElementById('results-section');
const resultsList  = document.getElementById('results-list');
const aiBadge      = document.getElementById('ai-badge');
const copyAllBtn   = document.getElementById('copy-all-btn');
const errorBox     = document.getElementById('error-box');
const errorMsg     = document.getElementById('error-msg');
const multiInput   = document.getElementById('multi-input');
const multiBtn     = document.getElementById('multi-btn');
const multiResults = document.getElementById('multi-results');

// ── Helpers ───────────────────────────────────────────────────────
function showToast(msg) {
  document.querySelectorAll('.copied-toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'copied-toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2000);
}

function setLoading(btn, loading) {
  const text    = btn.querySelector('.btn-text');
  const spinner = btn.querySelector('.btn-spinner');
  btn.disabled = loading;
  if (text)    text.textContent = loading ? 'Generating…' : 'Generate suggestions';
  if (spinner) spinner.hidden   = !loading;
}

function showError(msg) {
  errorBox.hidden   = false;
  errorMsg.textContent = msg;
  resultsSection.hidden = true;
}

function clearError() {
  errorBox.hidden = true;
}

function renderResults(suggestions, usedAi) {
  clearError();
  resultsList.innerHTML = '';
  suggestions.forEach((s, i) => {
    const item = document.createElement('div');
    item.className = 'result-item';
    item.style.animationDelay = `${i * 60}ms`;
    item.innerHTML = `
      <span class="result-num">${String(i + 1).padStart(2, '0')}</span>
      <span class="result-text">${escHtml(s)}</span>
      <button class="result-copy" title="Copy">⧉</button>
    `;
    item.querySelector('.result-copy').addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(s).then(() => showToast('Copied!'));
    });
    item.addEventListener('click', () => {
      input.value = s;
      updateCount();
    });
    resultsList.appendChild(item);
  });

  aiBadge.textContent = usedAi ? '✦ AI powered' : '⟳ Local fallback';
  aiBadge.className   = 'badge-source ' + (usedAi ? 'ai' : 'local');
  resultsSection.hidden = false;
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function updateCount() {
  const n = input.value.length;
  charCount.textContent = `${n} character${n !== 1 ? 's' : ''}`;
}

// ── Events ────────────────────────────────────────────────────────
input.addEventListener('input', updateCount);

input.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    predictBtn.click();
  }
});

clearBtn.addEventListener('click', () => {
  input.value = '';
  updateCount();
  resultsSection.hidden = true;
  clearError();
  input.focus();
});

randomBtn.addEventListener('click', () => {
  input.value = PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
  updateCount();
  input.focus();
});

predictBtn.addEventListener('click', async () => {
  const text = input.value.trim();
  if (!text) { showError('Please enter some text first.'); return; }

  setLoading(predictBtn, true);
  clearError();

  try {
    const res  = await fetch('/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server error');
    renderResults(data.suggestions, data.used_ai);
  } catch (err) {
    showError(`Something went wrong: ${err.message}`);
  } finally {
    setLoading(predictBtn, false);
  }
});

copyAllBtn.addEventListener('click', () => {
  const all = [...resultsList.querySelectorAll('.result-text')]
    .map(el => el.textContent).join('\n');
  navigator.clipboard.writeText(all).then(() => showToast('All copied!'));
});

// ── Batch predict ─────────────────────────────────────────────────
multiBtn?.addEventListener('click', async () => {
  const lines = (multiInput.value || '').split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) { alert('Please enter at least one prompt.'); return; }

  multiBtn.textContent = 'Running…';
  multiBtn.disabled    = true;
  multiResults.innerHTML = '';

  try {
    const res  = await fetch('/predict-multiple', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: lines }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server error');

    data.results.forEach(({ input: inp, suggestions }) => {
      const group = document.createElement('div');
      group.className = 'multi-group';
      group.innerHTML = `
        <div class="multi-group-header">${escHtml(inp)}</div>
        <div class="multi-group-body">
          ${suggestions.map(s => `<div class="multi-suggestion" onclick="navigator.clipboard.writeText(this.textContent)">${escHtml(s)}</div>`).join('')}
        </div>
      `;
      multiResults.appendChild(group);
    });
  } catch (err) {
    multiResults.innerHTML = `<p style="color:#fca5a5;font-size:14px;">Error: ${err.message}</p>`;
  } finally {
    multiBtn.textContent = 'Run batch';
    multiBtn.disabled    = false;
  }
});
