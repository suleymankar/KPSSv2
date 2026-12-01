/**
 * GitHub REST Contents API helper for zero-build Android commits
 * Handles UTF-8 Turkish characters cleanly via TextEncoder / TextDecoder
 */

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function buildHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

function friendlyError(status, apiMsg) {
  if (status === 401) return 'Token geçersiz veya süresi dolmuş (401). Tokenını kontrol et.';
  if (status === 403) return 'Yetki reddedildi (403). Token için Contents: Read and write iznini kontrol et.';
  if (status === 404) return 'Repo, dal veya dosya yolu bulunamadı (404). Owner/Repo/Branch bilgilerini kontrol et.';
  if (status === 409) return 'Dosya başka bir commit ile güncellenmiş (409). Tekrar deneyin.';
  return `GitHub API hatası (${status}): ${apiMsg || 'Bilinmeyen hata'}`;
}

export async function testGithubConnection({ owner, repo, branch, path, token }) {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: buildHeaders(token), cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(friendlyError(res.status, data.message));
  }
  return {
    sha: data.sha,
    size: data.size,
    htmlUrl: data.html_url
  };
}

export async function fetchRemoteBank({ owner, repo, branch, path, token }) {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: buildHeaders(token), cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(friendlyError(res.status, data.message));
  }
  if (!data.content) {
    throw new Error('Uzak dosya içeriği okunamadı.');
  }
  const text = base64ToUtf8(data.content);
  const parsed = JSON.parse(text);
  return { bank: parsed, sha: data.sha };
}

export async function commitBankToGithub({ owner, repo, branch, path, token, message, bankObject }) {
  if (!token || !token.trim()) {
    throw new Error('Commit için GitHub Personal Access Token (PAT) girmelisin.');
  }

  // 1. Fetch current SHA so GitHub updates cleanly without conflict
  const getUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}?ref=${encodeURIComponent(branch)}`;
  const getRes = await fetch(getUrl, { headers: buildHeaders(token), cache: 'no-store' });

  let currentSha = null;
  if (getRes.ok) {
    const existing = await getRes.json();
    currentSha = existing.sha;
  } else if (getRes.status !== 404) {
    const errData = await getRes.json().catch(() => ({}));
    throw new Error(friendlyError(getRes.status, errData.message));
  }

  // 2. Serialize pretty JSON and update meta timestamp
  const updatedBank = {
    ...bankObject,
    meta: {
      ...(bankObject.meta || {}),
      sonGuncelleme: new Date().toISOString().slice(0, 10)
    }
  };
  const jsonText = JSON.stringify(updatedBank, null, 2) + '\n';
  const encodedContent = utf8ToBase64(jsonText);

  const putUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}`;
  const body = {
    message: (message || 'Telefondan soru bankası güncellendi').trim(),
    content: encodedContent,
    branch
  };
  if (currentSha) body.sha = currentSha;

  const putRes = await fetch(putUrl, {
    method: 'PUT',
    headers: {
      ...buildHeaders(token),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  const putData = await putRes.json().catch(() => ({}));
  if (!putRes.ok) {
    throw new Error(friendlyError(putRes.status, putData.message));
  }

  return {
    commitSha: putData.commit?.sha?.slice(0, 7) || '',
    commitUrl: putData.commit?.html_url || `https://github.com/${owner}/${repo}/commits/${branch}`,
    fileUrl: putData.content?.html_url || `https://github.com/${owner}/${repo}/blob/${branch}/${path}`,
    updatedBank
  };
}
