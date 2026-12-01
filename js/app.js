import { storage } from './storage.js';
import { initGuide } from './guide.js';
import { createQuizController } from './quiz.js';
import { createEditorController } from './editor.js';

let bankData = null;
let repoBankSnapshot = null;
let hasLocalOverride = false;
let selectedExamCount = 15;
let deferredInstallPrompt = null;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function showToast(msg) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

// Theme management
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#0E131B' : '#14213D');
  storage.setTheme(theme);
}

// Navigation
let activeTab = 'calis';

function showTab(tabName) {
  activeTab = tabName;
  document.querySelectorAll('.tab-view').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${tabName}`);
  });
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  const isQuiz = tabName === 'quiz';
  document.getElementById('bottom-nav').classList.toggle('hidden', isQuiz);

  if (tabName === 'defterim') renderDefterim();
  if (tabName === 'calis') renderHome();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// Render Home (Çalış)
function renderHome() {
  if (!bankData) return;
  const sorular = bankData.sorular || [];
  const bolumler = bankData.meta?.bolumler || [];
  const progress = storage.getProgress();
  const wrongs = storage.getWrongs();

  // Metrics
  const totalQ = sorular.length;
  const solvedIds = sorular.filter((q) => progress[q.id]);
  const correctIds = solvedIds.filter((q) => progress[q.id].lastCorrect);
  const acc = solvedIds.length ? Math.round((correctIds.length / solvedIds.length) * 100) : 0;

  document.getElementById('stat-total-questions').textContent = String(totalQ);
  document.getElementById('stat-solved-count').textContent = String(solvedIds.length);
  document.getElementById('stat-accuracy').textContent = `%${acc}`;

  // Update "All" exam button text dynamically
  const allBtn = document.getElementById('exam-opt-all');
  if (allBtn) {
    const mins = Math.max(15, Math.round(totalQ * 1.15));
    allBtn.dataset.examCount = String(totalQ);
    allBtn.textContent = `Tümü (${totalQ}) · ${mins} dk`;
  }

  // Wrong badges on nav
  const validWrongs = wrongs.filter((id) => sorular.some((q) => q.id === id));
  ['dbadge-wrong', 'bbadge-wrong'].forEach((id) => {
    const badge = document.getElementById(id);
    if (!badge) return;
    badge.textContent = String(validWrongs.length);
    badge.classList.toggle('hidden', validWrongs.length === 0);
  });

  // Local changes banner
  document.getElementById('local-changes-banner').classList.toggle('hidden', !hasLocalOverride);

  // Topics grid
  const grid = document.getElementById('topics-grid');
  grid.innerHTML = bolumler
    .map((b, idx) => {
      const qs = sorular.filter((q) => q.bolumId === b.id);
      const solved = qs.filter((q) => progress[q.id]).length;
      const pct = qs.length ? Math.round((solved / qs.length) * 100) : 0;
      return `
        <button type="button" class="topic-card" data-start-topic="${escapeHtml(b.id)}">
          <div class="topic-top">
            <span class="topic-num">BÖLÜM ${idx + 1}</span>
            <span class="topic-range">${escapeHtml(b.aralik)}</span>
          </div>
          <div class="topic-title">${escapeHtml(b.ad)}</div>
          <p class="topic-desc">${escapeHtml(b.aciklama)}</p>
          <div class="topic-foot">
            <div class="topic-foot-row">
              <span>${qs.length} soru</span>
              <span class="mono">${solved}/${qs.length} çözüldü</span>
            </div>
            <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%"></div></div>
          </div>
        </button>`;
    })
    .join('');
}

// Render Defterim (Yanlışlarım, Favorilerim, İstatistikler)
function renderDefterim() {
  if (!bankData) return;
  const sorular = bankData.sorular || [];
  const qMap = new Map(sorular.map((q) => [q.id, q]));
  const secMap = Object.fromEntries((bankData.meta?.bolumler || []).map((b) => [b.id, b.ad]));

  const wrongQs = storage.getWrongs().map((id) => qMap.get(id)).filter(Boolean);
  const favQs = storage.getFavs().map((id) => qMap.get(id)).filter(Boolean);

  document.getElementById('count-yanlislar').textContent = String(wrongQs.length);
  document.getElementById('count-favoriler').textContent = String(favQs.length);

  document.getElementById('btn-solve-wrongs').disabled = wrongQs.length === 0;
  document.getElementById('btn-clear-wrongs').disabled = wrongQs.length === 0;
  document.getElementById('btn-solve-favs').disabled = favQs.length === 0;

  // Wrongs list
  const wrongListEl = document.getElementById('wrong-list');
  if (!wrongQs.length) {
    wrongListEl.innerHTML = `<div class="empty-state"><h3>Yanlış listen tertemiz!</h3><p>Konu testlerinde veya KPSS denemelerinde yanlış yaptığın sorular otomatik olarak burada toplanır.</p></div>`;
  } else {
    wrongListEl.innerHTML = wrongQs
      .map(
        (q) => `
        <article class="q-list-item">
          <div class="q-list-meta">
            <div class="q-list-tags">
              <span class="chip chip-navy">${escapeHtml(secMap[q.bolumId] || q.bolumId)}</span>
              <span class="chip mono">${escapeHtml(q.madde)}</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-remove-wrong="${escapeHtml(q.id)}">Kaldır</button>
          </div>
          <p class="q-list-text">${escapeHtml(q.soru)}</p>
          <div class="q-list-actions">
            <button type="button" class="btn btn-outline btn-sm" data-solve-single="${escapeHtml(q.id)}">Bu Soruyu Çöz</button>
          </div>
        </article>`
      )
      .join('');
  }

  // Favorites list
  const favListEl = document.getElementById('fav-list');
  if (!favQs.length) {
    favListEl.innerHTML = `<div class="empty-state"><h3>Henüz favori sorun yok</h3><p>Soru çözerken sağ üstteki yıldız simgesine dokunarak kritik maddeleri favorilerine ekleyebilirsin.</p></div>`;
  } else {
    favListEl.innerHTML = favQs
      .map(
        (q) => `
        <article class="q-list-item">
          <div class="q-list-meta">
            <div class="q-list-tags">
              <span class="chip chip-gold">${escapeHtml(secMap[q.bolumId] || q.bolumId)}</span>
              <span class="chip mono">${escapeHtml(q.madde)}</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-remove-fav="${escapeHtml(q.id)}">Favoriden Çıkar</button>
          </div>
          <p class="q-list-text">${escapeHtml(q.soru)}</p>
          <div class="q-list-actions">
            <button type="button" class="btn btn-outline btn-sm" data-solve-single="${escapeHtml(q.id)}">Bu Soruyu Çöz</button>
          </div>
        </article>`
      )
      .join('');
  }

  // Stats & history
  const progress = storage.getProgress();
  const solvedEntries = sorular.map((q) => progress[q.id]).filter(Boolean);
  const totalAttempts = solvedEntries.reduce((acc, p) => acc + p.attempts, 0);
  const totalCorrect = solvedEntries.reduce((acc, p) => acc + p.correctCount, 0);
  const history = storage.getHistory();
  const examHistory = history.filter((h) => h.mode === 'exam');
  const bestNet = examHistory.length ? Math.max(...examHistory.map((h) => h.net)).toFixed(2) : '—';

  document.getElementById('stats-summary-grid').innerHTML = `
    <div class="stat-box"><div class="stat-box-val">${solvedEntries.length}/${sorular.length}</div><div class="stat-box-lbl">Görülen Soru</div></div>
    <div class="stat-box"><div class="stat-box-val">${totalAttempts}</div><div class="stat-box-lbl">Toplam Çözüm</div></div>
    <div class="stat-box"><div class="stat-box-val">%${totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0}</div><div class="stat-box-lbl">Genel Başarı</div></div>
    <div class="stat-box"><div class="stat-box-val">${bestNet}</div><div class="stat-box-lbl">En İyi Deneme Neti</div></div>
  `;

  document.getElementById('section-progress-list').innerHTML = (bankData.meta?.bolumler || [])
    .map((b) => {
      const qs = sorular.filter((q) => q.bolumId === b.id);
      const solved = qs.filter((q) => progress[q.id]);
      const right = solved.filter((q) => progress[q.id].lastCorrect).length;
      const pct = solved.length ? Math.round((right / solved.length) * 100) : 0;
      return `
        <div class="sp-row">
          <div class="sp-head">
            <span>${escapeHtml(b.ad)}</span>
            <span class="mono">${right}/${qs.length} doğru (%${pct})</span>
          </div>
          <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%"></div></div>
        </div>`;
    })
    .join('');

  const histEl = document.getElementById('exam-history-list');
  if (!history.length) {
    histEl.innerHTML = `<p class="card-sub">Henüz tamamlanmış test veya KPSS denemesi bulunmuyor.</p>`;
  } else {
    histEl.innerHTML = history
      .slice(0, 10)
      .map((h) => {
        const dt = new Date(h.date).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
        return `
          <div class="history-row">
            <div>
              <strong>${escapeHtml(h.title)}</strong><br/>
              <span style="color:var(--ink-muted);font-size:12px">${dt} · ${h.correct}D ${h.wrong}Y ${h.blank}B</span>
            </div>
            <span class="chip chip-crimson mono">${Number(h.net).toFixed(2)} Net</span>
          </div>`;
      })
      .join('');
  }
}

// Bootstrap Application
async function initApp() {
  applyTheme(storage.getTheme());

  // Theme toggle
  document.getElementById('btn-theme-toggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Load JSON banks
  try {
    const [bankRes, guideRes] = await Promise.all([
      fetch('data/anayasa.json', { cache: 'no-store' }),
      fetch('data/rehber.json')
    ]);
    repoBankSnapshot = await bankRes.json();
    const guideData = await guideRes.json();

    const localOverride = storage.getLocalBank();
    if (localOverride && Array.isArray(localOverride.sorular) && localOverride.sorular.length) {
      bankData = localOverride;
      hasLocalOverride = true;
    } else {
      bankData = structuredClone(repoBankSnapshot);
      hasLocalOverride = false;
    }

    initGuide(guideData);
  } catch (err) {
    console.error(err);
    showToast('Veri dosyaları yüklenemedi. İnternet bağlantısını kontrol edin.');
    return;
  }

  // Initialize controllers
  const editor = createEditorController({
    getBank: () => bankData,
    setBank: (newBank, isLocal) => {
      bankData = newBank;
      hasLocalOverride = isLocal;
      if (isLocal) storage.setLocalBank(newBank);
      else storage.clearLocalBank();
      renderHome();
      renderDefterim();
    },
    resetToRepoBank: async () => {
      storage.clearLocalBank();
      try {
        const res = await fetch('data/anayasa.json', { cache: 'no-store' });
        repoBankSnapshot = await res.json();
      } catch {
        // fallback to in-memory snapshot
      }
      bankData = structuredClone(repoBankSnapshot);
      hasLocalOverride = false;
      renderHome();
      renderDefterim();
    },
    showToast
  });

  const quiz = createQuizController({
    getBank: () => bankData,
    onExit: () => showTab('calis'),
    onDataChanged: () => {
      renderHome();
      renderDefterim();
    },
    onEditQuestion: (qId) => {
      showTab('ekle');
      editor.openForEdit(qId);
    },
    showToast
  });

  editor.refresh();
  renderHome();
  renderDefterim();

  // Top & bottom navigation clicks
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (quiz.isActive() && !confirm('Aktif sorudan ayrılmak istiyor musunuz?')) return;
      showTab(btn.dataset.tab);
    });
  });

  document.getElementById('brand-home').addEventListener('click', (e) => {
    e.preventDefault();
    if (quiz.isActive() && !confirm('Aktif sorudan ayrılmak istiyor musunuz?')) return;
    showTab('calis');
  });

  document.getElementById('btn-goto-sync').addEventListener('click', () => {
    showTab('ekle');
    editor.openGithubTab();
  });

  // Exam segmented selector
  document.querySelectorAll('[data-exam-count]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-exam-count]').forEach((b) => b.classList.toggle('active', b === btn));
      selectedExamCount = Number(btn.dataset.examCount);
    });
  });

  // Start Timed KPSS Exam
  document.getElementById('btn-start-exam').addEventListener('click', () => {
    const all = bankData.sorular || [];
    const count = Math.min(selectedExamCount, all.length);
    const chosen = shuffle(all).slice(0, count);
    const durationSec = Math.max(10, Math.round(count * 1.15)) * 60;
    if (quiz.startSession({ mode: 'exam', title: `KPSS Anayasa Denemesi (${count} Soru)`, questions: chosen, durationSec })) {
      showTab('quiz');
    }
  });

  // Topic card click
  document.getElementById('topics-grid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-start-topic]');
    if (!card) return;
    const bolumId = card.dataset.startTopic;
    const sec = (bankData.meta?.bolumler || []).find((b) => b.id === bolumId);
    const qs = (bankData.sorular || []).filter((q) => q.bolumId === bolumId);
    if (quiz.startSession({ mode: 'practice', title: sec ? sec.ad : 'Konu Testi', questions: qs })) {
      showTab('quiz');
    }
  });

  // Quick mixed / unsolved buttons
  document.getElementById('btn-quick-mixed').addEventListener('click', () => {
    const qs = shuffle(bankData.sorular || []).slice(0, 15);
    if (quiz.startSession({ mode: 'practice', title: 'Karışık Alıştırma (15 Soru)', questions: qs })) {
      showTab('quiz');
    }
  });

  document.getElementById('btn-filter-unsolved').addEventListener('click', () => {
    const progress = storage.getProgress();
    const qs = (bankData.sorular || []).filter((q) => !progress[q.id]);
    if (!qs.length) {
      showToast('Tebrikler! Bankadaki tüm soruları çözdün.');
      return;
    }
    if (quiz.startSession({ mode: 'practice', title: `Çözülmemiş Sorular (${qs.length})`, questions: qs })) {
      showTab('quiz');
    }
  });

  // Defterim subtabs
  document.querySelectorAll('[data-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.subtab;
      document.querySelectorAll('[data-subtab]').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      document.querySelectorAll('.subtab-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${target}`));
    });
  });

  // Defterim actions
  document.getElementById('btn-solve-wrongs').addEventListener('click', () => {
    const ids = storage.getWrongs();
    const qs = (bankData.sorular || []).filter((q) => ids.includes(q.id));
    if (quiz.startSession({ mode: 'practice', title: `Yanlışlarım (${qs.length})`, questions: qs })) {
      showTab('quiz');
    }
  });

  document.getElementById('btn-clear-wrongs').addEventListener('click', () => {
    if (!confirm('Yanlışlarım listesini temizlemek istiyor musunuz?')) return;
    storage.clearWrongs();
    renderDefterim();
    renderHome();
    showToast('Yanlışlarım listesi temizlendi.');
  });

  document.getElementById('btn-solve-favs').addEventListener('click', () => {
    const ids = storage.getFavs();
    const qs = (bankData.sorular || []).filter((q) => ids.includes(q.id));
    if (quiz.startSession({ mode: 'practice', title: `Favorilerim (${qs.length})`, questions: qs })) {
      showTab('quiz');
    }
  });

  document.getElementById('btn-reset-progress').addEventListener('click', () => {
    if (!confirm('Tüm çözüm istatistikleri, yanlışlar ve deneme geçmişi sıfırlansın mı?')) return;
    storage.resetProgress();
    renderDefterim();
    renderHome();
    showToast('Çalışma ilerlemesi sıfırlandı.');
  });

  // Delegate clicks in wrong/fav lists
  document.getElementById('view-defterim').addEventListener('click', (e) => {
    const rmWrong = e.target.closest('[data-remove-wrong]');
    if (rmWrong) {
      storage.removeWrong(rmWrong.dataset.removeWrong);
      renderDefterim();
      renderHome();
      return;
    }
    const rmFav = e.target.closest('[data-remove-fav]');
    if (rmFav) {
      storage.toggleFav(rmFav.dataset.removeFav);
      renderDefterim();
      return;
    }
    const solveOne = e.target.closest('[data-solve-single]');
    if (solveOne) {
      const q = (bankData.sorular || []).find((item) => item.id === solveOne.dataset.solveSingle);
      if (q && quiz.startSession({ mode: 'practice', title: q.madde || 'Tekli Tekrar', questions: [q] })) {
        showTab('quiz');
      }
    }
  });

  // Handle PWA shortcut hashes (#deneme, #rehber, #ekle, #defterim)
  const hash = window.location.hash.replace('#', '');
  if (hash === 'rehber' || hash === 'ekle' || hash === 'defterim') {
    showTab(hash);
  } else if (hash === 'deneme') {
    document.getElementById('deneme-panel')?.scrollIntoView({ behavior: 'smooth' });
  }

  // Register Service Worker & Android PWA Install prompt
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW kayıt hatası:', err));
  }

  const installBtn = document.getElementById('btn-install-pwa');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.classList.remove('hidden');
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installBtn.classList.add('hidden');
    if (outcome === 'accepted') showToast('Uygulama Android ana ekranına eklendi!');
  });
}

initApp();
