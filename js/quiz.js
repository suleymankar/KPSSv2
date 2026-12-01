import { storage } from './storage.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function createQuizController({ getBank, onExit, onDataChanged, onEditQuestion, showToast }) {
  let session = null;
  let timerId = null;

  const elModeLabel = document.getElementById('quiz-mode-label');
  const elCounter = document.getElementById('quiz-counter');
  const elTimer = document.getElementById('quiz-timer');
  const elProgress = document.getElementById('quiz-progress-fill');
  const elQuizBody = document.getElementById('quiz-body');
  const elQuizResult = document.getElementById('quiz-result');

  const elBolum = document.getElementById('qview-bolum');
  const elMadde = document.getElementById('qview-madde');
  const elZorluk = document.getElementById('qview-zorluk');
  const elText = document.getElementById('qview-text');
  const elOptions = document.getElementById('qview-options');
  const elExpBox = document.getElementById('qview-explanation');
  const elExpStatus = document.getElementById('qview-exp-status');
  const elDayanak = document.getElementById('qview-dayanak');
  const elAciklama = document.getElementById('qview-aciklama');

  const btnFav = document.getElementById('btn-q-fav');
  const btnEdit = document.getElementById('btn-q-edit');
  const btnPrev = document.getElementById('btn-quiz-prev');
  const btnNext = document.getElementById('btn-quiz-next');
  const btnClearChoice = document.getElementById('btn-quiz-clear-choice');
  const btnExit = document.getElementById('btn-quiz-exit');
  const btnMap = document.getElementById('btn-quiz-map');

  const mapBackdrop = document.getElementById('map-sheet-backdrop');
  const mapGrid = document.getElementById('quiz-map-grid');
  const btnCloseMap = document.getElementById('btn-close-map');
  const btnFinishFromMap = document.getElementById('btn-finish-from-map');

  function getSectionName(bolumId) {
    const bank = getBank();
    const sec = (bank?.meta?.bolumler || []).find((b) => b.id === bolumId);
    return sec ? sec.ad : bolumId;
  }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function startSession({ mode, title, questions, durationSec = 0 }) {
    if (!questions || !questions.length) {
      showToast('Bu kategoride çözülecek soru bulunamadı.');
      return false;
    }

    stopTimer();
    session = {
      mode, // 'practice' | 'exam'
      title,
      questions,
      index: 0,
      answers: {}, // { [qId]: 'A'..'E' }
      durationSec,
      remainingSec: durationSec,
      startedAt: Date.now(),
      finished: false
    };

    elModeLabel.textContent = title;
    elQuizBody.classList.remove('hidden');
    elQuizResult.classList.add('hidden');
    elQuizResult.innerHTML = '';

    if (mode === 'exam' && durationSec > 0) {
      elTimer.classList.remove('hidden', 'warning');
      elTimer.textContent = formatTime(session.remainingSec);
      timerId = setInterval(() => {
        if (!session || session.finished) {
          stopTimer();
          return;
        }
        session.remainingSec -= 1;
        elTimer.textContent = formatTime(session.remainingSec);
        if (session.remainingSec <= 120) {
          elTimer.classList.add('warning');
        }
        if (session.remainingSec <= 0) {
          stopTimer();
          showToast('Süre doldu! KPSS deneme karnen hazırlanıyor.');
          finishSession();
        }
      }, 1000);
    } else {
      elTimer.classList.add('hidden');
    }

    renderCurrent();
    return true;
  }

  function renderCurrent() {
    if (!session) return;
    const q = session.questions[session.index];
    const total = session.questions.length;
    const chosen = session.answers[q.id] || null;
    const isExam = session.mode === 'exam';

    elCounter.textContent = `${session.index + 1} / ${total}`;
    elProgress.style.width = `${((session.index + 1) / total) * 100}%`;

    elBolum.textContent = getSectionName(q.bolumId);
    elMadde.textContent = q.madde || '2709';
    elZorluk.textContent = q.zorluk === 'kolay' ? 'Kolay' : q.zorluk === 'zor' ? 'Zor' : 'Orta';
    elText.textContent = q.soru;

    // Favorite state
    const fav = storage.isFav(q.id);
    btnFav.classList.toggle('is-fav', fav);
    btnFav.setAttribute('aria-pressed', String(fav));

    // Render 5 options (A-E)
    elOptions.innerHTML = LETTERS.map((letter) => {
      const text = q.secenekler?.[letter] ?? '';
      let cls = 'option-btn';
      let disabled = '';

      if (isExam) {
        if (chosen === letter) cls += ' selected';
      } else if (chosen) {
        disabled = 'disabled';
        if (letter === q.dogru) cls += ' correct';
        else if (letter === chosen && chosen !== q.dogru) cls += ' wrong';
      }

      return `
        <button type="button" class="${cls}" data-letter="${letter}" ${disabled}>
          <span class="option-letter">${letter}</span>
          <span>${escapeHtml(text)}</span>
        </button>`;
    }).join('');

    // Explanation box (only in practice mode after answering)
    if (!isExam && chosen) {
      const isRight = chosen === q.dogru;
      elExpBox.classList.remove('hidden');
      elExpStatus.className = `explanation-head ${isRight ? 'is-correct' : 'is-wrong'}`;
      elExpStatus.textContent = isRight
        ? `Doğru Cevap (${q.dogru})`
        : `Yanlış — Doğru Cevap: ${q.dogru} (Senin seçimin: ${chosen})`;
      elDayanak.textContent = q.dayanak || '';
      elAciklama.textContent = q.aciklama || '';
    } else {
      elExpBox.classList.add('hidden');
    }

    // Clear choice button (in exam mode if answered)
    btnClearChoice.classList.toggle('hidden', !(isExam && chosen));

    btnPrev.disabled = session.index === 0;
    const isLast = session.index === total - 1;
    btnNext.textContent = isLast ? (isExam ? 'Denemeyi Bitir' : 'Testi Bitir') : 'Sonraki';
  }

  function selectOption(letter) {
    if (!session || session.finished) return;
    const q = session.questions[session.index];

    if (session.mode === 'practice') {
      if (session.answers[q.id]) return; // already answered
      session.answers[q.id] = letter;
      storage.recordAnswer(q.id, letter === q.dogru);
      onDataChanged();
      renderCurrent();
    } else {
      // Exam mode: allow changing choice freely until finish
      session.answers[q.id] = letter;
      renderCurrent();
    }
  }

  function finishSession() {
    if (!session || session.finished) return;
    stopTimer();
    session.finished = true;
    closeMap();

    const total = session.questions.length;
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    const bySection = {};
    const wrongIds = [];

    session.questions.forEach((q) => {
      const ans = session.answers[q.id] || null;
      const secName = getSectionName(q.bolumId);
      if (!bySection[secName]) bySection[secName] = { total: 0, correct: 0, wrong: 0, blank: 0 };
      bySection[secName].total += 1;

      if (!ans) {
        blank += 1;
        bySection[secName].blank += 1;
      } else if (ans === q.dogru) {
        correct += 1;
        bySection[secName].correct += 1;
        if (session.mode === 'exam') storage.recordAnswer(q.id, true);
      } else {
        wrong += 1;
        wrongIds.push(q.id);
        bySection[secName].wrong += 1;
        if (session.mode === 'exam') storage.recordAnswer(q.id, false);
      }
    });

    // KPSS 4 Yanlış 1 Doğruyu Götürür Net Hesabı
    const net = Number((correct - wrong / 4).toFixed(2));
    const elapsedSec = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000));
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

    storage.addHistory({
      date: new Date().toISOString(),
      mode: session.mode,
      title: session.title,
      total,
      correct,
      wrong,
      blank,
      net,
      elapsedSec
    });
    onDataChanged();

    elQuizBody.classList.add('hidden');
    elQuizResult.classList.remove('hidden');

    const sectionRows = Object.entries(bySection)
      .map(([name, s]) => {
        const sNet = (s.correct - s.wrong / 4).toFixed(2);
        return `
          <div class="sp-row">
            <div class="sp-head">
              <span>${escapeHtml(name)}</span>
              <span class="mono">${s.correct}D · ${s.wrong}Y · ${s.blank}B · ${sNet} Net</span>
            </div>
            <div class="mini-bar"><div class="mini-bar-fill" style="width:${Math.round((s.correct / s.total) * 100)}%"></div></div>
          </div>`;
      })
      .join('');

    const reviewRows = session.questions
      .map((q, idx) => {
        const ans = session.answers[q.id] || null;
        const isOk = ans === q.dogru;
        const statusChip = !ans
          ? `<span class="chip">Boş</span>`
          : isOk
          ? `<span class="chip chip-emerald">Doğru (${ans})</span>`
          : `<span class="chip chip-crimson">Yanlış (${ans} → Doğru: ${q.dogru})</span>`;
        return `
          <div class="review-item">
            <div class="q-list-meta">
              <div class="q-list-tags">
                <span class="chip mono">#${idx + 1}</span>
                <span class="chip mono">${escapeHtml(q.madde)}</span>
                ${statusChip}
              </div>
            </div>
            <p class="q-list-text mt-8">${escapeHtml(q.soru)}</p>
            <div class="official-basis mt-8">
              <span class="basis-label">Doğru Şık: ${q.dogru} — ${escapeHtml(q.secenekler[q.dogru])}</span>
              <p>${escapeHtml(q.dayanak)}</p>
            </div>
            <p class="explanation-note">${escapeHtml(q.aciklama)}</p>
          </div>`;
      })
      .join('');

    elQuizResult.innerHTML = `
      <div class="card result-hero">
        <p class="eyebrow">${escapeHtml(session.title)} · Sonuç Karnesi</p>
        <div class="net-score-big">${net.toFixed(2)} NET</div>
        <p class="card-sub">4 yanlış 1 doğruyu götürür · Süre: ${formatTime(elapsedSec)} · Doğruluk: %${pct}</p>

        <div class="result-grid">
          <div class="res-cell c-ok"><strong>${correct}</strong><span>Doğru</span></div>
          <div class="res-cell c-err"><strong>${wrong}</strong><span>Yanlış</span></div>
          <div class="res-cell"><strong>${blank}</strong><span>Boş</span></div>
          <div class="res-cell"><strong>${total}</strong><span>Toplam</span></div>
        </div>

        <div class="form-actions" style="justify-content:center;">
          ${wrongIds.length ? `<button type="button" class="btn btn-primary" id="btn-retry-session-wrongs">Yanlışları Tekrar Çöz (${wrongIds.length})</button>` : ''}
          <button type="button" class="btn btn-outline" id="btn-result-home">Ana Ekrana Dön</button>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Bölüm Bazlı Net Analizi</h3></div>
        <div class="section-progress-list">${sectionRows}</div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Soru Soru Resmî Dayanaklı İnceleme</h3></div>
        <div>${reviewRows}</div>
      </div>
    `;

    const retryBtn = document.getElementById('btn-retry-session-wrongs');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        const wrongQs = session.questions.filter((q) => wrongIds.includes(q.id));
        startSession({
          mode: 'practice',
          title: 'Yanlış Sorular Tekrarı',
          questions: wrongQs
        });
      });
    }

    document.getElementById('btn-result-home').addEventListener('click', () => {
      exitQuiz();
    });
  }

  function openMap() {
    if (!session || session.finished) return;
    mapGrid.innerHTML = session.questions
      .map((q, idx) => {
        const ans = session.answers[q.id];
        let cls = 'map-dot';
        if (idx === session.index) cls += ' current';
        if (ans) {
          if (session.mode === 'exam') cls += ' answered';
          else cls += ans === q.dogru ? ' correct' : ' wrong';
        }
        return `<button type="button" class="${cls}" data-jump="${idx}">${idx + 1}</button>`;
      })
      .join('');
    mapBackdrop.classList.remove('hidden');
  }

  function closeMap() {
    mapBackdrop.classList.add('hidden');
  }

  function exitQuiz() {
    stopTimer();
    closeMap();
    session = null;
    onExit();
  }

  // Event bindings
  elOptions.addEventListener('click', (e) => {
    const btn = e.target.closest('.option-btn');
    if (!btn || btn.disabled) return;
    selectOption(btn.dataset.letter);
  });

  btnFav.addEventListener('click', () => {
    if (!session) return;
    const q = session.questions[session.index];
    const added = storage.toggleFav(q.id);
    btnFav.classList.toggle('is-fav', added);
    btnFav.setAttribute('aria-pressed', String(added));
    onDataChanged();
    showToast(added ? 'Favorilere eklendi.' : 'Favorilerden çıkarıldı.');
  });

  btnEdit.addEventListener('click', () => {
    if (!session) return;
    const q = session.questions[session.index];
    stopTimer();
    session = null;
    onEditQuestion(q.id);
  });

  btnClearChoice.addEventListener('click', () => {
    if (!session || session.mode !== 'exam') return;
    const q = session.questions[session.index];
    delete session.answers[q.id];
    renderCurrent();
  });

  btnPrev.addEventListener('click', () => {
    if (!session || session.index <= 0) return;
    session.index -= 1;
    renderCurrent();
  });

  btnNext.addEventListener('click', () => {
    if (!session) return;
    if (session.index < session.questions.length - 1) {
      session.index += 1;
      renderCurrent();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      if (session.mode === 'exam') {
        const answeredCount = Object.keys(session.answers).length;
        const unanswered = session.questions.length - answeredCount;
        if (unanswered > 0 && !confirm(`${unanswered} boş sorunuz var. Denemeyi bitirip netinizi hesaplamak istiyor musunuz?`)) {
          return;
        }
      }
      finishSession();
    }
  });

  btnExit.addEventListener('click', () => {
    if (session && !session.finished && session.mode === 'exam') {
      if (!confirm('Devam eden KPSS denemesinden çıkmak istediğinize emin misiniz?')) return;
    }
    exitQuiz();
  });

  btnMap.addEventListener('click', openMap);
  btnCloseMap.addEventListener('click', closeMap);
  mapBackdrop.addEventListener('click', (e) => {
    if (e.target === mapBackdrop) closeMap();
  });
  mapGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-jump]');
    if (!btn || !session) return;
    session.index = Number(btn.dataset.jump);
    closeMap();
    renderCurrent();
  });
  btnFinishFromMap.addEventListener('click', () => {
    if (!session) return;
    if (session.mode === 'exam' && !confirm('Denemeyi bitirip KPSS net karnenizi görmek istiyor musunuz?')) return;
    finishSession();
  });

  return {
    startSession,
    isActive: () => Boolean(session)
  };
}
