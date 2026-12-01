/**
 * 2709 Sayılı Anayasa Rehberi — Madde Arama, TBMM Çoğunlukları, Süreler, Kurullar ve 6771 Özeti
 */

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

export function initGuide(guideData) {
  if (!guideData) return;

  let activeSection = 'Tümü';
  let articleQuery = '';
  let sureQuery = '';

  // Subtab switcher
  const guideTabs = document.querySelectorAll('[data-guide-tab]');
  const guidePanels = document.querySelectorAll('.guide-panel');
  guideTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.guideTab;
      guideTabs.forEach((b) => b.classList.toggle('active', b === btn));
      guidePanels.forEach((p) => p.classList.toggle('active', p.id === `gpanel-${target}`));
    });
  });

  // Render section filter chips for articles
  const sections = ['Tümü', ...new Set(guideData.maddeler.map((m) => m.bolum))];
  const chipsContainer = document.getElementById('guide-section-chips');
  chipsContainer.innerHTML = sections
    .map((sec) => `<button type="button" class="filter-chip${sec === activeSection ? ' active' : ''}" data-gsec="${escapeHtml(sec)}">${escapeHtml(sec)}</button>`)
    .join('');

  chipsContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-chip');
    if (!btn) return;
    activeSection = btn.dataset.gsec;
    chipsContainer.querySelectorAll('.filter-chip').forEach((b) => b.classList.toggle('active', b === btn));
    renderArticles();
  });

  const searchInput = document.getElementById('guide-search-input');
  searchInput.addEventListener('input', (e) => {
    articleQuery = trLower(e.target.value.trim());
    renderArticles();
  });

  function renderArticles() {
    const listEl = document.getElementById('guide-articles-list');
    const filtered = guideData.maddeler.filter((m) => {
      const secMatch = activeSection === 'Tümü' || m.bolum === activeSection;
      if (!secMatch) return false;
      if (!articleQuery) return true;
      const hay = trLower(`madde ${m.no} ${m.baslik} ${m.bolum} ${m.metin}`);
      return hay.includes(articleQuery);
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state"><h3>Sonuç bulunamadı</h3><p>Farklı bir madde numarası (örn. 104, 159) veya anahtar kelime deneyin.</p></div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map(
        (m) => `
        <article class="article-card">
          <div class="article-head">
            <span class="article-no">MADDE ${escapeHtml(m.no)}</span>
            <span class="chip">${escapeHtml(m.bolum)}</span>
          </div>
          <h3 class="article-title">${escapeHtml(m.baslik)}</h3>
          <p class="article-text">${escapeHtml(m.metin)}</p>
        </article>`
      )
      .join('');
  }

  // Render TBMM Majorities table
  const cogTbody = document.querySelector('#table-cogunluklar tbody');
  cogTbody.innerHTML = guideData.cogunluklar
    .map(
      (row) => `
      <tr>
        <td class="td-highlight">${escapeHtml(row.sayi)}</td>
        <td><strong>${escapeHtml(row.oran)}</strong><br/><span style="color:var(--ink-muted);font-size:12.5px">${escapeHtml(row.tur)}</span></td>
        <td class="td-madde">${escapeHtml(row.madde)}</td>
        <td>${escapeHtml(row.aciklama)}</td>
      </tr>`
    )
    .join('');

  // Render Durations table with search
  const sureTbody = document.querySelector('#table-sureler tbody');
  function renderSureler() {
    const filtered = guideData.sureler.filter((s) => {
      if (!sureQuery) return true;
      return trLower(`${s.sure} ${s.konu} ${s.madde}`).includes(sureQuery);
    });
    if (!filtered.length) {
      sureTbody.innerHTML = `<tr><td colspan="3" style="text-align:center;color:var(--ink-muted);padding:20px;">Eşleşen süre bulunamadı.</td></tr>`;
      return;
    }
    sureTbody.innerHTML = filtered
      .map(
        (row) => `
        <tr>
          <td class="td-highlight">${escapeHtml(row.sure)}</td>
          <td>${escapeHtml(row.konu)}</td>
          <td class="td-madde">${escapeHtml(row.madde)}</td>
        </tr>`
      )
      .join('');
  }

  document.getElementById('sure-search-input').addEventListener('input', (e) => {
    sureQuery = trLower(e.target.value.trim());
    renderSureler();
  });

  // Render Institutions / Councils cards
  const kurullarEl = document.getElementById('guide-kurullar-list');
  kurullarEl.innerHTML = guideData.kurullar
    .map(
      (k) => `
      <article class="kurul-card">
        <div class="kurul-head">
          <h3>${escapeHtml(k.kurum)}</h3>
          <span class="chip chip-crimson mono">${escapeHtml(k.uye)}</span>
        </div>
        <div class="kurul-body">
          <p><strong>Oluşum / Seçim:</strong> ${escapeHtml(k.secim)}</p>
          <p><strong>KPSS Notu:</strong> ${escapeHtml(k.not)}</p>
          <p class="td-madde">Dayanak: ${escapeHtml(k.madde)}</p>
        </div>
      </article>`
    )
    .join('');

  // Render 6771 changes table
  const degTbody = document.querySelector('#table-6771 tbody');
  degTbody.innerHTML = guideData.degisiklikler6771
    .map(
      (d) => `
      <tr>
        <td><strong>${escapeHtml(d.konu)}</strong></td>
        <td style="color:var(--ink-muted)">${escapeHtml(d.eski)}</td>
        <td><strong>${escapeHtml(d.yeni)}</strong></td>
      </tr>`
    )
    .join('');

  renderArticles();
  renderSureler();
}
