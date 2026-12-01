import { storage } from './storage.js';
import { testGithubConnection, fetchRemoteBank, commitBankToGithub } from './github.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function trLower(str) {
  return String(str || '').toLocaleLowerCase('tr-TR');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createEditorController({ getBank, setBank, resetToRepoBank, showToast }) {
  const form = document.getElementById('question-form');
  const formTitle = document.getElementById('form-mode-title');
  const btnCancelEdit = document.getElementById('btn-cancel-edit');
  const btnSaveAndCommit = document.getElementById('btn-save-and-commit');

  const fId = document.getElementById('q-id');
  const fBolum = document.getElementById('q-bolum');
  const fZorluk = document.getElementById('q-zorluk');
  const fMadde = document.getElementById('q-madde');
  const fSoru = document.getElementById('q-soru');
  const fDayanak = document.getElementById('q-dayanak');
  const fAciklama = document.getElementById('q-aciklama');

  const listSearch = document.getElementById('editor-search-input');
  const listEl = document.getElementById('editor-question-list');
  const countBadge = document.getElementById('count-editor-list');

  // GitHub fields
  const ghOwner = document.getElementById('gh-owner');
  const ghRepo = document.getElementById('gh-repo');
  const ghBranch = document.getElementById('gh-branch');
  const ghPath = document.getElementById('gh-path');
  const ghToken = document.getElementById('gh-token');
  const ghRemember = document.getElementById('gh-remember-token');
  const ghCommitMsg = document.getElementById('gh-commit-msg');
  const ghStatusChip = document.getElementById('gh-status-chip');
  const ghResultBox = document.getElementById('gh-result-box');

  const btnToggleToken = document.getElementById('btn-toggle-token');
  const btnGhCommit = document.getElementById('btn-gh-commit');
  const btnGhTest = document.getElementById('btn-gh-test');
  const btnGhPull = document.getElementById('btn-gh-pull');

  // JSON tools
  const btnCopyJson = document.getElementById('btn-copy-json');
  const btnDownloadJson = document.getElementById('btn-download-json');
  const inputImportFile = document.getElementById('input-import-file');
  const jsonImportText = document.getElementById('json-import-text');
  const btnImportMerge = document.getElementById('btn-import-merge');
  const btnImportReplace = document.getElementById('btn-import-replace');
  const btnResetLocal = document.getElementById('btn-reset-local-bank');

  // Subtab switcher
  const editorTabs = document.querySelectorAll('[data-editor-tab]');
  const editorPanels = document.querySelectorAll('.editor-panel');

  function switchEditorSubtab(target) {
    editorTabs.forEach((b) => b.classList.toggle('active', b.dataset.editorTab === target));
    editorPanels.forEach((p) => p.classList.toggle('active', p.id === `epanel-${target}`));
  }

  editorTabs.forEach((btn) => {
    btn.addEventListener('click', () => switchEditorSubtab(btn.dataset.editorTab));
  });

  // Load saved GitHub config
  function loadGhConfig() {
    const cfg = storage.getGithubConfig();
    ghOwner.value = cfg.owner;
    ghRepo.value = cfg.repo;
    ghBranch.value = cfg.branch;
    ghPath.value = cfg.path;
    ghToken.value = cfg.token || '';
    ghRemember.checked = cfg.rememberToken;
  }

  function readGhConfig() {
    const cfg = {
      owner: ghOwner.value.trim() || 'suleymankar',
      repo: ghRepo.value.trim() || 'KPSSv2',
      branch: ghBranch.value.trim() || 'main',
      path: ghPath.value.trim() || 'data/anayasa.json',
      token: ghToken.value.trim(),
      rememberToken: ghRemember.checked
    };
    storage.setGithubConfig(cfg);
    return cfg;
  }

  function showGhResult(type, htmlMsg) {
    ghResultBox.className = `gh-result ${type}`;
    ghResultBox.innerHTML = htmlMsg;
    ghResultBox.classList.remove('hidden');
  }

  function populateSectionSelect() {
    const bank = getBank();
    const bolumler = bank?.meta?.bolumler || [];
    fBolum.innerHTML = bolumler
      .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.ad)} (${escapeHtml(b.aralik)})</option>`)
      .join('');
  }

  function generateNextId() {
    const bank = getBank();
    const ids = (bank?.sorular || []).map((q) => {
      const m = String(q.id || '').match(/(\d+)$/);
      return m ? Number(m[1]) : 0;
    });
    const maxNum = ids.length ? Math.max(...ids) : 0;
    return `anayasa-${String(maxNum + 1).padStart(3, '0')}`;
  }

  function resetForm() {
    form.reset();
    fId.value = '';
    formTitle.textContent = 'Yeni 5 Şıklı Soru Ekle';
    btnCancelEdit.classList.add('hidden');
  }

  function loadQuestionIntoForm(questionId) {
    const bank = getBank();
    const q = (bank?.sorular || []).find((item) => item.id === questionId);
    if (!q) return;
    populateSectionSelect();
    fId.value = q.id;
    fBolum.value = q.bolumId;
    fZorluk.value = q.zorluk || 'orta';
    fMadde.value = q.madde || '';
    fSoru.value = q.soru || '';
    LETTERS.forEach((l) => {
      document.getElementById(`q-opt-${l}`).value = q.secenekler?.[l] || '';
    });
    const radio = form.querySelector(`input[name="q-dogru"][value="${q.dogru}"]`);
    if (radio) radio.checked = true;
    fDayanak.value = q.dayanak || '';
    fAciklama.value = q.aciklama || '';

    formTitle.textContent = `Soruyu Düzenle (${q.id})`;
    btnCancelEdit.classList.remove('hidden');
    switchEditorSubtab('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function collectFormQuestion() {
    if (!form.reportValidity()) return null;
    const dogruRadio = form.querySelector('input[name="q-dogru"]:checked');
    if (!dogruRadio) {
      showToast('Lütfen doğru şıkkı (A–E) seçin.');
      return null;
    }

    const secenekler = {};
    for (const l of LETTERS) {
      const val = document.getElementById(`q-opt-${l}`).value.trim();
      if (!val) {
        showToast(`${l} şıkkını doldurun.`);
        return null;
      }
      secenekler[l] = val;
    }

    return {
      id: fId.value.trim() || generateNextId(),
      bolumId: fBolum.value,
      madde: fMadde.value.trim(),
      zorluk: fZorluk.value,
      soru: fSoru.value.trim(),
      secenekler,
      dogru: dogruRadio.value,
      dayanak: fDayanak.value.trim(),
      aciklama: fAciklama.value.trim()
    };
  }

  function saveQuestionToBank(qObj) {
    const bank = structuredClone(getBank());
    const idx = bank.sorular.findIndex((item) => item.id === qObj.id);
    if (idx >= 0) {
      bank.sorular[idx] = qObj;
    } else {
      bank.sorular.push(qObj);
    }
    bank.meta.sonGuncelleme = new Date().toISOString().slice(0, 10);
    setBank(bank, true);
    renderEditorList();
    return idx >= 0 ? 'updated' : 'added';
  }

  function renderEditorList() {
    const bank = getBank();
    const sorular = bank?.sorular || [];
    countBadge.textContent = String(sorular.length);

    const query = trLower(listSearch.value.trim());
    const filtered = sorular.filter((q) => {
      if (!query) return true;
      return trLower(`${q.id} ${q.madde} ${q.soru} ${q.bolumId}`).includes(query);
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state"><h3>Soru bulunamadı</h3><p>Arama filtrenizi temizleyin veya yeni soru ekleyin.</p></div>`;
      return;
    }

    const secMap = Object.fromEntries((bank.meta?.bolumler || []).map((b) => [b.id, b.ad]));
    listEl.innerHTML = filtered
      .slice()
      .reverse()
      .map(
        (q) => `
        <article class="q-list-item">
          <div class="q-list-meta">
            <div class="q-list-tags">
              <span class="chip mono">${escapeHtml(q.id)}</span>
              <span class="chip chip-navy">${escapeHtml(secMap[q.bolumId] || q.bolumId)}</span>
              <span class="chip mono">${escapeHtml(q.madde)}</span>
              <span class="chip chip-emerald mono">Doğru: ${escapeHtml(q.dogru)}</span>
            </div>
          </div>
          <p class="q-list-text">${escapeHtml(q.soru)}</p>
          <div class="q-list-actions">
            <button type="button" class="btn btn-outline btn-sm" data-edit-q="${escapeHtml(q.id)}">Düzenle</button>
            <button type="button" class="btn btn-ghost btn-sm" data-delete-q="${escapeHtml(q.id)}">Sil</button>
          </div>
        </article>`
      )
      .join('');
  }

  async function runGithubCommit(customMessage) {
    const cfg = readGhConfig();
    if (!cfg.token) {
      switchEditorSubtab('github');
      showGhResult('err', 'Commit için önce aşağıdan <strong>GitHub Personal Access Token</strong> girmen gerekiyor.');
      ghToken.focus();
      return;
    }

    btnGhCommit.disabled = true;
    btnSaveAndCommit.disabled = true;
    ghStatusChip.textContent = 'Gönderiliyor...';

    try {
      const res = await commitBankToGithub({
        ...cfg,
        message: customMessage || ghCommitMsg.value.trim() || 'Telefondan 2709 Anayasa soru bankası güncellendi',
        bankObject: getBank()
      });

      setBank(res.updatedBank, false);
      ghStatusChip.textContent = `Commit: ${res.commitSha}`;
      showGhResult(
        'ok',
        `<strong>Başarıyla GitHub'a commit edildi!</strong> (${escapeHtml(res.commitSha)})<br/>` +
          `<a href="${escapeHtml(res.commitUrl)}" target="_blank" rel="noopener">Commit'i GitHub'da Gör ↗</a> · ` +
          `GitHub Pages birkaç saniye içinde güncellenecektir.`
      );
      showToast('data/anayasa.json GitHub\'a commit edildi!');
    } catch (err) {
      ghStatusChip.textContent = 'Hata';
      showGhResult('err', escapeHtml(err.message));
      showToast('GitHub commit başarısız.');
    } finally {
      btnGhCommit.disabled = false;
      btnSaveAndCommit.disabled = false;
    }
  }

  function validateAndParseQuestions(rawText) {
    const parsed = JSON.parse(rawText);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.sorular) ? parsed.sorular : null;
    if (!arr || !arr.length) {
      throw new Error('Geçerli bir soru dizisi ("sorular": [...]) bulunamadı.');
    }

    const validBolumIds = new Set((getBank()?.meta?.bolumler || []).map((b) => b.id));
    const cleaned = arr.map((q, i) => {
      if (!q.soru || !q.secenekler || !LETTERS.every((l) => q.secenekler[l]) || !LETTERS.includes(q.dogru)) {
        throw new Error(`${i + 1}. soru eksik: soru metni, 5 şık (A-E) ve doğru cevap zorunludur.`);
      }
      return {
        id: q.id || `anayasa-imp-${Date.now()}-${i + 1}`,
        bolumId: validBolumIds.has(q.bolumId) ? q.bolumId : 'genel-esaslar',
        madde: q.madde || '2709 Sayılı Anayasa',
        zorluk: ['kolay', 'orta', 'zor'].includes(q.zorluk) ? q.zorluk : 'orta',
        soru: String(q.soru).trim(),
        secenekler: Object.fromEntries(LETTERS.map((l) => [l, String(q.secenekler[l]).trim()])),
        dogru: q.dogru,
        dayanak: String(q.dayanak || '').trim(),
        aciklama: String(q.aciklama || '').trim()
      };
    });

    return { parsed, cleaned };
  }

  function applyImport(rawText, mode) {
    try {
      const { cleaned } = validateAndParseQuestions(rawText);
      const bank = structuredClone(getBank());
      if (mode === 'replace') {
        bank.sorular = cleaned;
      } else {
        const existingMap = new Map(bank.sorular.map((q) => [q.id, q]));
        cleaned.forEach((q) => existingMap.set(q.id, q));
        bank.sorular = Array.from(existingMap.values());
      }
      bank.meta.sonGuncelleme = new Date().toISOString().slice(0, 10);
      setBank(bank, true);
      renderEditorList();
      jsonImportText.value = '';
      showToast(`${cleaned.length} soru başarıyla içe aktarıldı (${mode === 'replace' ? 'değiştirildi' : 'birleştirildi'}).`);
    } catch (err) {
      showToast(`İçe aktarma hatası: ${err.message}`);
    }
  }

  // Form listeners
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const qObj = collectFormQuestion();
    if (!qObj) return;
    const action = saveQuestionToBank(qObj);
    resetForm();
    showToast(action === 'updated' ? `${qObj.id} güncellendi (cihaza kaydedildi).` : `${qObj.id} eklendi (cihaza kaydedildi).`);
  });

  btnSaveAndCommit.addEventListener('click', async () => {
    const qObj = collectFormQuestion();
    if (!qObj) return;
    const action = saveQuestionToBank(qObj);
    resetForm();
    switchEditorSubtab('github');
    const autoMsg = action === 'updated'
      ? `Soru güncellendi: ${qObj.id} (${qObj.madde})`
      : `Yeni 2709 Anayasa sorusu eklendi: ${qObj.id} (${qObj.madde})`;
    ghCommitMsg.value = autoMsg;
    await runGithubCommit(autoMsg);
  });

  btnCancelEdit.addEventListener('click', resetForm);

  listSearch.addEventListener('input', renderEditorList);
  listEl.addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-edit-q]');
    if (editBtn) {
      loadQuestionIntoForm(editBtn.dataset.editQ);
      return;
    }
    const delBtn = e.target.closest('[data-delete-q]');
    if (delBtn) {
      const id = delBtn.dataset.deleteQ;
      if (!confirm(`${id} kodlu soruyu listeden silmek istediğinize emin misiniz?`)) return;
      const bank = structuredClone(getBank());
      bank.sorular = bank.sorular.filter((q) => q.id !== id);
      setBank(bank, true);
      renderEditorList();
      showToast(`${id} silindi. GitHub'a yansıtmak için Commit edebilirsiniz.`);
    }
  });

  // GitHub listeners
  btnToggleToken.addEventListener('click', () => {
    const isPass = ghToken.type === 'password';
    ghToken.type = isPass ? 'text' : 'password';
    btnToggleToken.textContent = isPass ? 'Gizle' : 'Göster';
  });

  [ghOwner, ghRepo, ghBranch, ghPath, ghToken, ghRemember].forEach((el) => {
    el.addEventListener('change', readGhConfig);
  });

  btnGhTest.addEventListener('click', async () => {
    const cfg = readGhConfig();
    btnGhTest.disabled = true;
    ghStatusChip.textContent = 'Test ediliyor...';
    try {
      const info = await testGithubConnection(cfg);
      ghStatusChip.textContent = 'Bağlı';
      showGhResult(
        'ok',
        `Bağlantı başarılı! Dosya boyutu: <strong>${(info.size / 1024).toFixed(1)} KB</strong>, SHA: <code>${escapeHtml(info.sha.slice(0, 7))}</code>.`
      );
    } catch (err) {
      ghStatusChip.textContent = 'Bağlantı Hatası';
      showGhResult('err', escapeHtml(err.message));
    } finally {
      btnGhTest.disabled = false;
    }
  });

  btnGhCommit.addEventListener('click', () => runGithubCommit());

  btnGhPull.addEventListener('click', async () => {
    const cfg = readGhConfig();
    btnGhPull.disabled = true;
    try {
      const { bank, sha } = await fetchRemoteBank(cfg);
      setBank(bank, false);
      renderEditorList();
      populateSectionSelect();
      showGhResult('ok', `GitHub'dan güncel <strong>${bank.sorular.length} soru</strong> çekildi (SHA: <code>${escapeHtml(sha.slice(0, 7))}</code>).`);
      showToast('Güncel soru bankası GitHub\'dan çekildi.');
    } catch (err) {
      showGhResult('err', escapeHtml(err.message));
    } finally {
      btnGhPull.disabled = false;
    }
  });

  // JSON export / import
  btnCopyJson.addEventListener('click', async () => {
    const text = JSON.stringify(getBank(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Tüm anayasa.json panoya kopyalandı!');
    } catch {
      jsonImportText.value = text;
      jsonImportText.select();
      showToast('Metin kutusuna aktarıldı, seçip kopyalayabilirsin.');
    }
  });

  btnDownloadJson.addEventListener('click', () => {
    const text = JSON.stringify(getBank(), null, 2) + '\n';
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'anayasa.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('anayasa.json indirildi.');
  });

  inputImportFile.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    applyImport(text, 'merge');
    inputImportFile.value = '';
  });

  btnImportMerge.addEventListener('click', () => {
    if (!jsonImportText.value.trim()) return showToast('Önce JSON metni yapıştırın.');
    applyImport(jsonImportText.value, 'merge');
  });

  btnImportReplace.addEventListener('click', () => {
    if (!jsonImportText.value.trim()) return showToast('Önce JSON metni yapıştırın.');
    if (!confirm('Mevcut soru bankası yapıştırdığınız JSON ile tamamen değiştirilecek. Onaylıyor musunuz?')) return;
    applyImport(jsonImportText.value, 'replace');
  });

  btnResetLocal.addEventListener('click', async () => {
    if (!confirm('Cihazdaki kaydedilmemiş yerel soru değişiklikleri silinip repodaki orijinal data/anayasa.json yüklensin mi?')) return;
    await resetToRepoBank();
    populateSectionSelect();
    renderEditorList();
    showToast('Repodaki orijinal soru bankasına dönüldü.');
  });

  loadGhConfig();

  return {
    refresh: () => {
      populateSectionSelect();
      renderEditorList();
    },
    openForEdit: loadQuestionIntoForm,
    openGithubTab: () => switchEditorSubtab('github')
  };
}
