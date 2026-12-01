const KEYS = {
  THEME: 'kpss2709_theme',
  PROGRESS: 'kpss2709_progress',
  WRONGS: 'kpss2709_wrongs',
  FAVS: 'kpss2709_favs',
  HISTORY: 'kpss2709_history',
  LOCAL_BANK: 'kpss2709_local_bank',
  GH_CONFIG: 'kpss2709_gh_config'
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('localStorage yazılamadı:', err);
  }
}

export const storage = {
  getTheme() {
    const saved = localStorage.getItem(KEYS.THEME);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  },

  setTheme(theme) {
    localStorage.setItem(KEYS.THEME, theme);
  },

  getProgress() {
    return readJSON(KEYS.PROGRESS, {});
  },

  recordAnswer(questionId, isCorrect) {
    const progress = this.getProgress();
    const prev = progress[questionId] || { attempts: 0, correctCount: 0, lastCorrect: false };
    progress[questionId] = {
      attempts: prev.attempts + 1,
      correctCount: prev.correctCount + (isCorrect ? 1 : 0),
      lastCorrect: isCorrect,
      updatedAt: new Date().toISOString()
    };
    writeJSON(KEYS.PROGRESS, progress);

    if (isCorrect) {
      // Optionally keep or remove from wrongs: remove when answered right in review
      this.removeWrong(questionId);
    } else {
      this.addWrong(questionId);
    }
  },

  resetProgress() {
    localStorage.removeItem(KEYS.PROGRESS);
    localStorage.removeItem(KEYS.WRONGS);
    localStorage.removeItem(KEYS.HISTORY);
  },

  getWrongs() {
    return readJSON(KEYS.WRONGS, []);
  },

  addWrong(id) {
    const list = this.getWrongs();
    if (!list.includes(id)) {
      list.unshift(id);
      writeJSON(KEYS.WRONGS, list);
    }
  },

  removeWrong(id) {
    const list = this.getWrongs().filter((item) => item !== id);
    writeJSON(KEYS.WRONGS, list);
  },

  clearWrongs() {
    writeJSON(KEYS.WRONGS, []);
  },

  getFavs() {
    return readJSON(KEYS.FAVS, []);
  },

  isFav(id) {
    return this.getFavs().includes(id);
  },

  toggleFav(id) {
    const list = this.getFavs();
    const idx = list.indexOf(id);
    let added = false;
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.unshift(id);
      added = true;
    }
    writeJSON(KEYS.FAVS, list);
    return added;
  },

  getHistory() {
    return readJSON(KEYS.HISTORY, []);
  },

  addHistory(entry) {
    const list = this.getHistory();
    list.unshift(entry);
    writeJSON(KEYS.HISTORY, list.slice(0, 25));
  },

  getLocalBank() {
    return readJSON(KEYS.LOCAL_BANK, null);
  },

  setLocalBank(bankObj) {
    writeJSON(KEYS.LOCAL_BANK, bankObj);
  },

  clearLocalBank() {
    localStorage.removeItem(KEYS.LOCAL_BANK);
  },

  getGithubConfig() {
    return {
      owner: 'suleymankar',
      repo: 'KPSSv2',
      branch: 'main',
      path: 'data/anayasa.json',
      token: '',
      rememberToken: true,
      ...readJSON(KEYS.GH_CONFIG, {})
    };
  },

  setGithubConfig(cfg) {
    const toSave = {
      owner: cfg.owner || 'suleymankar',
      repo: cfg.repo || 'KPSSv2',
      branch: cfg.branch || 'main',
      path: cfg.path || 'data/anayasa.json',
      rememberToken: Boolean(cfg.rememberToken),
      token: cfg.rememberToken ? (cfg.token || '') : ''
    };
    writeJSON(KEYS.GH_CONFIG, toSave);
  }
};
