const $app = document.getElementById('app');
const $chips = document.getElementById('chips');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

const STATUS_LABEL = {
  draft: '자료 준비',
  researched: '글감 선택',
  written: '미리보기',
  drafted: '임시저장됨',
  published: '발행 완료',
};

async function api(path, { method = 'GET', body, form } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: form || (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new Error('Mac의 앱에 연결하지 못했어요. Mac 터미널에서 앱이 켜져 있는지, 같은 와이파이인지 확인해 주세요.');
  }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (res.status === 401 && data?.error === 'auth') {
    renderAuth();
    throw new Error('접속 코드가 필요해요.');
  }
  if (!res.ok) throw new Error(data?.error || `요청 실패 (${res.status}). 잠시 후 다시 시도해 주세요.`);
  return data;
}

// ---------------- 접속 코드 ----------------
function renderAuth() {
  $chips.innerHTML = '';
  $app.innerHTML = `
    <div class="card">
      <h1>접속 코드 입력</h1>
      <p class="hint">Mac 터미널에 표시된 6자리 접속 코드를 입력하세요. 한 번 입력하면 이 기기에서는 기억돼요.</p>
      <form id="authForm" class="row">
        <input type="text" inputmode="numeric" id="code" placeholder="123456" />
        <button class="primary">확인</button>
      </form>
      <p id="authMsg" class="error"></p>
    </div>`;
  document.getElementById('authForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/auth', { method: 'POST', body: { code: document.getElementById('code').value.trim() } });
      route().then(checkForUpdate);
    } catch (err) {
      document.getElementById('authMsg').textContent = err.message;
    }
  };
}

// ---------------- 상단 상태 ----------------
let naverLoggedIn = null;

async function refreshStatus() {
  try {
    const s = await api('/api/status');
    if (s.naver.loggedIn !== null) naverLoggedIn = s.naver.loggedIn;
    const setupClass = s.setup.status === 'ready' ? 'ok' : s.setup.status === 'error' ? 'bad' : 'wait';
    const naverClass = naverLoggedIn === true ? 'ok' : naverLoggedIn === false ? 'bad' : '';
    const naverText = naverLoggedIn === true ? '네이버 로그인됨' : naverLoggedIn === false ? '네이버 로그인 필요' : '네이버 로그인 확인';
    $chips.innerHTML = `
      <button class="chip ${setupClass}" id="setupChip" title="${esc(s.setup.message)}"><span class="dot"></span>${s.setup.status === 'ready' ? `브라우저 준비됨${s.setup.browser && s.setup.browser !== 'Chromium' ? ` (${esc(s.setup.browser)})` : ''}` : s.setup.status === 'error' ? '브라우저 준비 실패 (탭해서 자세히)' : esc(s.setup.message)}</button>
      <button class="chip ${naverClass}" id="naverChip"><span class="dot"></span>${naverText}</button>
      <button class="chip" id="aiChip"><span class="dot"></span>AI 연결 테스트</button>
      <button class="chip" id="settingsChip">⚙️ 설정</button>
      ${updateChipHtml()}`;
    document.getElementById('setupChip').onclick = () => onSetupChip(s.setup);
    document.getElementById('naverChip').onclick = onNaverChip;
    document.getElementById('aiChip').onclick = onAiChip;
    document.getElementById('updateChip').onclick = onUpdateChip;
    document.getElementById('settingsChip').onclick = openSettings;
    return s;
  } catch {
    return null;
  }
}

// ---------------- 업데이트 ----------------
let updateInfo = null; // { available, latest } 또는 { error }

function updateChipHtml() {
  if (!updateInfo) return `<button class="chip" id="updateChip"><span class="dot"></span>업데이트 확인</button>`;
  if (updateInfo.error) return `<button class="chip bad" id="updateChip"><span class="dot"></span>업데이트 확인 실패</button>`;
  if (updateInfo.available) return `<button class="chip wait" id="updateChip"><span class="dot"></span>새 버전 있음 · 업데이트</button>`;
  return `<button class="chip ok" id="updateChip"><span class="dot"></span>최신 버전</button>`;
}

async function checkForUpdate() {
  try {
    updateInfo = await api('/api/update/check');
  } catch (err) {
    updateInfo = { error: err.message };
  }
  refreshStatus();
}

async function onUpdateChip() {
  if (!updateInfo || !updateInfo.available) {
    if (updateInfo?.error) alert(updateInfo.error);
    return checkForUpdate();
  }
  if (!confirm(`새 버전으로 업데이트할까요?\n\n변경 내용: ${updateInfo.latest.message}\n\n글, 사진, 네이버 로그인은 그대로 유지돼요.`)) return;
  showOverlay('새 버전을 받는 중이에요...');
  try {
    await api('/api/update', { method: 'POST' });
  } catch (err) {
    hideOverlay();
    return alert(err.message);
  }
  showOverlay('업데이트 완료! 앱을 다시 시작하는 중이에요...<br><span class="hint">잠시 후 자동으로 새로고침돼요.</span>');
  await new Promise((r) => setTimeout(r, 3000));
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('/api/status');
      if (res.ok || res.status === 401) return location.reload();
    } catch {
      /* 아직 다시 켜지는 중 */
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  showOverlay('앱이 다시 켜지지 않았어요.<br><span class="hint">Mac 터미널에서 start.command를 다시 실행해 주세요.</span>');
}

function showOverlay(html) {
  let el = document.getElementById('overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'overlay';
    document.body.appendChild(el);
  }
  el.innerHTML = `<div class="card">${html}</div>`;
}

const hideOverlay = () => document.getElementById('overlay')?.remove();

async function onSetupChip(setup) {
  if (setup.status === 'installing') return alert(setup.message);
  if (setup.status === 'ready') return alert(setup.message);
  if (!confirm(`${setup.message}\n\n다시 시도할까요?`)) return;
  await api('/api/setup/retry', { method: 'POST' }).catch((e) => alert(e.message));
  refreshStatus();
  const timer = setInterval(async () => {
    const s = await refreshStatus();
    if (!s || s.setup.status !== 'installing') clearInterval(timer);
  }, 3000);
}

async function onNaverChip(e) {
  const chip = e.currentTarget;
  chip.disabled = true;
  try {
    const s = await api('/api/login/check', { method: 'POST' });
    naverLoggedIn = s.loggedIn;
    if (s.loggedIn) {
      if (confirm('네이버에 로그인되어 있어요. 로그아웃할까요?')) {
        await api('/api/login/logout', { method: 'POST' });
        naverLoggedIn = false;
      }
    } else {
      openLogin();
    }
  } catch (err) {
    alert(err.message);
  } finally {
    refreshStatus();
  }
}

async function onAiChip(e) {
  const chip = e.currentTarget;
  chip.classList.add('wait');
  chip.lastChild.textContent = 'AI 확인 중...';
  try {
    const r = await api('/api/claude/check', { method: 'POST' });
    chip.className = 'chip ok';
    chip.lastChild.textContent = `AI: ${r.reply.slice(0, 20)}`;
  } catch (err) {
    chip.className = 'chip bad';
    chip.lastChild.textContent = 'AI 연결 실패';
    alert(err.message);
  }
}

// ---------------- 원격 로그인 ----------------
const $dialog = document.getElementById('loginDialog');
const $screen = document.getElementById('loginScreen');
const $loginMsg = document.getElementById('loginMsg');
let screenTimer = null;
let viewport = { width: 1200, height: 860 };

async function openLogin() {
  $loginMsg.textContent = 'Mac에서 로그인 화면을 여는 중...';
  $dialog.showModal();
  try {
    const r = await api('/api/login/start', { method: 'POST' });
    viewport = r.viewport;
    $loginMsg.textContent = '';
    refreshScreen();
  } catch (err) {
    $loginMsg.textContent = err.message;
  }
}

function refreshScreen() {
  clearTimeout(screenTimer);
  if (!$dialog.open) return;
  const img = new Image();
  img.onload = () => {
    $screen.src = img.src;
    screenTimer = setTimeout(refreshScreen, 700);
  };
  img.onerror = () => (screenTimer = setTimeout(refreshScreen, 1500));
  img.src = `/api/login/screen?t=${Date.now()}`;
}

$screen.addEventListener('click', async (e) => {
  const rect = $screen.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * viewport.width;
  const y = ((e.clientY - rect.top) / rect.height) * viewport.height;
  await api('/api/login/click', { method: 'POST', body: { x, y } }).catch((err) => ($loginMsg.textContent = err.message));
});

document.getElementById('loginTypeForm').onsubmit = async (e) => {
  e.preventDefault();
  const input = document.getElementById('loginText');
  if (!input.value) return;
  await api('/api/login/type', { method: 'POST', body: { text: input.value } }).catch((err) => ($loginMsg.textContent = err.message));
  input.value = '';
};

$dialog.querySelectorAll('[data-key]').forEach((b) => {
  b.onclick = () => api('/api/login/key', { method: 'POST', body: { key: b.dataset.key } }).catch(() => {});
});

document.getElementById('loginFinish').onclick = async () => {
  const r = await api('/api/login/finish', { method: 'POST' }).catch((err) => ({ error: err.message }));
  if (r.loggedIn) {
    naverLoggedIn = true;
    $dialog.close();
    refreshStatus();
  } else {
    $loginMsg.textContent = r.error || '아직 로그인이 확인되지 않았어요. 로그인을 끝까지 마쳐 주세요.';
  }
};

$dialog.querySelector('[data-close]').onclick = () => $dialog.close();
$dialog.addEventListener('close', () => clearTimeout(screenTimer));

// ---------------- 설정 (검색광고 API 키) ----------------
const $settings = document.getElementById('settingsDialog');
const $settingsMsg = document.getElementById('settingsMsg');
let searchAdReady = null;

async function loadSettings() {
  const s = await api('/api/settings');
  searchAdReady = s.searchAd.ready;
  return s;
}

function fillSettings(s) {
  const sa = s.searchAd;
  document.getElementById('settingsState').innerHTML = sa.ready
    ? '✅ 키가 저장되어 있어요.'
    : '⚠️ 아직 키가 없어요.';
  document.getElementById('saCustomer').value = sa.customerId;
  document.getElementById('saLicense').value = '';
  document.getElementById('saSecret').value = '';
  document.getElementById('saLicense').placeholder = sa.accessLicense ? `저장됨 ${sa.accessLicense} (바꿀 때만 입력)` : '0100000000...';
  document.getElementById('saSecret').placeholder = sa.secretKey ? `저장됨 ${sa.secretKey} (바꿀 때만 입력)` : 'AQAAAA...';
}

async function openSettings() {
  $settingsMsg.textContent = '';
  $settings.showModal();
  try {
    fillSettings(await loadSettings());
  } catch (err) {
    $settingsMsg.textContent = err.message;
  }
}

async function saveSettingsForm() {
  const s = await api('/api/settings/searchad', {
    method: 'PUT',
    body: {
      customerId: document.getElementById('saCustomer').value,
      accessLicense: document.getElementById('saLicense').value,
      secretKey: document.getElementById('saSecret').value,
    },
  });
  searchAdReady = s.searchAd.ready;
  fillSettings(s);
  return s;
}

document.getElementById('settingsForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const s = await saveSettingsForm();
    $settingsMsg.textContent = s.searchAd.ready ? '저장했어요. "연결 테스트"로 키가 맞는지 확인해 보세요.' : '저장했어요. 세 칸을 모두 채워야 검색량을 볼 수 있어요.';
  } catch (err) {
    $settingsMsg.textContent = err.message;
  }
};

document.getElementById('saTest').onclick = async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  $settingsMsg.textContent = '확인 중...';
  try {
    await saveSettingsForm(); // 입력한 값이 있으면 먼저 저장
    const r = await api('/api/settings/searchad/test', { method: 'POST' });
    $settingsMsg.textContent = `✅ 연결 성공! 예: "블로그" 월간 검색량 ${fmtCount(r.sample.total)}회`;
  } catch (err) {
    $settingsMsg.textContent = `❌ ${err.message}`;
  } finally {
    btn.disabled = false;
  }
};

document.getElementById('saClear').onclick = async () => {
  if (!confirm('저장한 검색광고 API 키를 지울까요?')) return;
  const s = await api('/api/settings/searchad', { method: 'DELETE' }).catch((err) => alert(err.message));
  if (s) {
    searchAdReady = false;
    fillSettings(s);
    $settingsMsg.textContent = '키를 지웠어요.';
  }
};

$settings.querySelector('[data-close]').onclick = () => $settings.close();

// ---------------- 키워드 검색량 ----------------
const fmtCount = (n) => (n == null ? '-' : n < 10 ? '10 미만' : n.toLocaleString('ko-KR'));
const fmtCell = (n, label) => (label && label.includes('<') ? '10 미만' : fmtCount(n));

function volumeTable(rows, { title = '' } = {}) {
  if (!rows.length) return '';
  return `
    ${title ? `<p class="vol-title">${title}</p>` : ''}
    <div class="vol-wrap"><table class="vol">
      <thead><tr><th>키워드</th><th>월간 합계</th><th>모바일</th><th>PC</th><th>경쟁</th></tr></thead>
      <tbody>${rows.map((r) => r.notFound
        ? `<tr><td>${esc(r.keyword)}</td><td colspan="4" class="hint">검색량 정보 없음 (너무 적거나 등록되지 않은 말)</td></tr>`
        : `<tr><td>${esc(r.keyword)}</td><td><b>${fmtCount(r.total)}</b></td><td>${fmtCell(r.mobile, r.mobileLabel)}</td><td>${fmtCell(r.pc, r.pcLabel)}</td>
            <td>${r.competition ? `<span class="comp ${r.competitionLevel}">${esc(r.competition)}</span>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
}

function volumeResultHtml({ results, related }) {
  return volumeTable(results, { title: '입력한 키워드' }) + volumeTable(related, { title: '함께 검색되는 키워드 (검색량 많은 순)' });
}

const noKeyHtml = () => `<p class="hint">검색량을 보려면 위쪽 <b>⚙️ 설정</b>에서 네이버 검색광고 API 키를 먼저 넣어 주세요.</p>`;

async function lookupVolumes(keywords, $out, btn) {
  if (!searchAdReady) {
    await loadSettings().catch(() => {});
    if (!searchAdReady) {
      $out.innerHTML = noKeyHtml();
      return openSettings();
    }
  }
  const label = btn?.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = '조회 중...';
  }
  try {
    $out.innerHTML = volumeResultHtml(await api('/api/keywords/volume', { method: 'POST', body: { keywords } }));
  } catch (err) {
    $out.innerHTML = `<p class="error">${esc(err.message)}</p>`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = label;
    }
  }
}

// 글감 수집 때 같이 조회해 둔 검색량을 키워드로 찾는다 (띄어쓰기·대소문자 무시)
function savedVolume(post, keyword) {
  const key = String(keyword || '').replace(/\s+/g, '').toUpperCase();
  return (post.keywords?.volumes || []).find((v) => String(v.keyword).replace(/\s+/g, '').toUpperCase() === key);
}
// 숫자를 볼 줄 몰라도 알 수 있게 쉬운 말을 붙인다 (100회는 글쓰기 지시문의 기준과 같다)
const volLevel = (n) => (n < 100 ? ['low', '적어요'] : n < 10000 ? ['good', '적당해요'] : ['big', '많지만 경쟁도 커요']);
const volBadge = (v) => {
  if (!v || v.total == null) return '';
  const [level, word] = volLevel(v.total);
  return ` <span class="vol-badge ${level}">월 ${fmtCount(v.total)} · ${word}</span>`;
};

// 데이터랩·연관검색어·크리에이터 어드바이저 점검 결과
function renderTrends(t) {
  if (!t) return '';
  const chips = (words) => words.map((w) => `<span class="kw">${esc(w)}</span>`).join(' ');
  return `
    <div class="card seo" style="margin-top:0">
      <h2>📈 지금 뜨는 검색어 점검</h2>
      <ul class="checks">${t.status.map((s) => `<li>${s.ok ? '✅' : '⚠️'} ${esc(s.name)} <span class="hint">${esc(s.note)}</span></li>`).join('')}</ul>
      ${t.shopping || t.advisor.length ? `<details><summary>인기 검색어 보기</summary>
        ${t.shopping ? `<p class="vol-title">데이터랩 쇼핑 · ${esc(t.shopping.category)}</p>${chips(t.shopping.keywords)}` : ''}
        ${t.advisor.map((g) => `<p class="vol-title">크리에이터 어드바이저 · ${esc(g.category)}</p>${chips(g.items.map((i) => i.keyword + (i.up ? ` ▲${i.up}` : '')))}`).join('')}
      </details>` : ''}
      <div class="row"><span class="hint">글감은 그대로 두고 검색어만 다시 확인해요.</span><span class="spacer"></span><button id="trendsBtn">검색어만 다시 점검</button></div>
    </div>`;
}

// ---------------- 작업 폴링 ----------------
async function watchJob(jobId, $log) {
  for (;;) {
    const job = await api(`/api/jobs/${jobId}`);
    if ($log) {
      $log.hidden = false;
      $log.innerHTML = linkifyLogs(job.logs.map((l) => esc(l.msg)).join('\n') + (job.error ? `\n<span class="error">${esc(job.error)}</span>` : ''));
      $log.scrollTop = $log.scrollHeight;
    }
    if (job.status !== 'running') return job;
    await new Promise((r) => setTimeout(r, 1500));
  }
}

const lastLogs = {}; // 글별 마지막 작업 기록 (완료 후에도 보이게)
const linkifyLogs = (text) => text.replace(/\/api\/logs\/[\w.-]+\.png/g, (m) => `<a href="${m}" target="_blank">${m}</a>`);

// ---------------- 홈 ----------------
async function renderHome() {
  const posts = await api('/api/posts');
  $app.innerHTML = `
    <form class="card" id="newForm">
      <h1>새 글 만들기</h1>
      <label for="interest">관심분야 / 키워드</label>
      <input type="text" id="interest" placeholder="예: 가을 캠핑, 제주 여행, 홈카페" required />
      <label for="memo">메모 (선택)</label>
      <textarea id="memo" placeholder="직접 경험한 내용, 꼭 넣고 싶은 이야기, 원하는 분위기 등을 적어 주세요. AI가 글에 반영해요."></textarea>
      <label>내가 찍은 사진·동영상 (선택, 최우선으로 사용)</label>
      <input type="file" id="files" accept="image/*,video/*" multiple />
      <div class="media-grid" id="picked"></div>
      <div class="row"><span class="spacer"></span><button class="primary" id="createBtn">글감 찾기 시작</button></div>
      <p id="newMsg" class="error"></p>
    </form>
    <div class="card">
      <h2>🔎 키워드 월간 검색량</h2>
      <p class="hint">네이버에서 한 달 동안 몇 번 검색됐는지 보여줘요 (네이버 검색광고 API). 쉼표나 줄바꿈으로 여러 개 넣을 수 있어요.</p>
      <form class="row" id="volForm" style="margin-top:0">
        <input type="text" id="volInput" placeholder="예: 고양이 간식, 동결건조 간식, 캣닢" />
        <button class="primary" id="volBtn">조회</button>
      </form>
      <div id="volOut"></div>
    </div>
    <div class="card">
      <h2>내 글</h2>
      <div class="list">
        ${posts.length ? posts.map((p) => `
          <a class="post-item" href="#/post/${p.id}">
            <span><strong>${esc(p.article?.title || p.topic?.title || p.interest)}</strong><br>
              <span class="hint">${esc(p.interest)} · 사진/동영상 ${p.media.length}개 · ${new Date(p.createdAt).toLocaleString('ko-KR')}</span></span>
            <span class="badge ${p.status}">${STATUS_LABEL[p.status] || p.status}</span>
          </a>`).join('') : '<p class="hint">아직 만든 글이 없어요.</p>'}
      </div>
    </div>`;

  document.getElementById('volForm').onsubmit = (e) => {
    e.preventDefault();
    const keywords = document.getElementById('volInput').value.split(/[,\n]+/).map((k) => k.trim()).filter(Boolean);
    if (!keywords.length) return;
    lookupVolumes(keywords, document.getElementById('volOut'), document.getElementById('volBtn'));
  };

  const $files = document.getElementById('files');
  const $picked = document.getElementById('picked');
  $files.onchange = () => {
    $picked.innerHTML = [...$files.files].map((f, i) => {
      const url = URL.createObjectURL(f);
      const view = f.type.startsWith('video/') ? `<video src="${url}" muted playsinline></video>` : `<img src="${url}" alt="">`;
      return `<div class="media-tile">${view}<div class="body"><input type="text" data-note="${i}" placeholder="설명 (선택)" /></div></div>`;
    }).join('');
  };

  document.getElementById('newForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = document.getElementById('createBtn');
    btn.disabled = true;
    btn.textContent = '업로드 중...';
    try {
      const form = new FormData();
      form.append('interest', document.getElementById('interest').value);
      form.append('memo', document.getElementById('memo').value);
      [...$files.files].forEach((f, i) => {
        form.append('files', f);
        form.append('notes', $picked.querySelector(`[data-note="${i}"]`)?.value || '');
      });
      const post = await api('/api/posts', { method: 'POST', form });
      const { jobId } = await api(`/api/posts/${post.id}/research`, { method: 'POST' });
      location.hash = `#/post/${post.id}?job=${jobId}`;
    } catch (err) {
      document.getElementById('newMsg').textContent = err.message;
      btn.disabled = false;
      btn.textContent = '글감 찾기 시작';
    }
  };
}

// ---------------- 글 상세 ----------------
function mediaTag(post, m, attrs = '') {
  const src = `/media/${post.id}/${m.editedFile || m.file}`; // 가로로 자른 편집본이 있으면 그것을 보여준다
  return m.kind === 'video' ? `<video src="${src}" controls playsinline ${attrs}></video>` : `<img src="${src}" alt="" ${attrs}>`;
}

const isCard = (b) => String(b.mediaId || '').startsWith('card-');

function renderPreview(post) {
  const a = post.article;
  const byId = Object.fromEntries([...post.media, ...Object.values(post.cards || {})].map((m) => [m.id, m]));
  // 발행 때와 같이: 사진+설명 묶음 뒤 다음 사진·소제목 앞에 빈 줄 6개
  let afterMedia = false;
  let textAfterMedia = false;
  const gap = (b) => {
    if (!(afterMedia && textAfterMedia)) return '';
    afterMedia = textAfterMedia = false;
    return `<div class="gap" style="height:${(b.type === 'heading' ? 4 : 5) * 1.6}em"></div>`;
  };
  const body = a.blocks.map((b) => {
    let pre = '';
    if (b.type === 'media' && byId[b.mediaId]) {
      pre = gap(b);
      afterMedia = !isCard(b); // 제목·총평 그림 뒤에는 묶음 구분용 빈 줄이 없다
      textAfterMedia = false;
    } else if (b.type === 'heading') pre = gap(b);
    else if (afterMedia) textAfterMedia = true;
    return pre + renderBlock(b);
  }).join('');
  function renderBlock(b) {
    switch (b.type) {
      case 'heading': return `<h3>${esc(b.text)}</h3>`;
      case 'paragraph': return `<p>${String(b.text || '').split('\n').map(inline).join('<br>')}</p>`;
      case 'quote': return `<blockquote>“ ${inline(b.text)} ”</blockquote>`;
      case 'list': return `<ul>${(b.items || []).map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`;
      case 'info': return `<div class="gap" style="height:${4 * 1.6}em"></div><div class="place-info"><h3>${esc(b.title)}</h3>${(b.items || []).map((i) => `<p>${esc(i)}</p>`).join('')}</div>`;
      case 'divider': return '<hr>';
      case 'media': {
        const m = byId[b.mediaId];
        return m ? `<figure>${mediaTag(post, m)}${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>` : '';
      }
      default: return '';
    }
  }
  return `<div class="preview"><div class="p-title">${esc(a.title)}</div>${body}<p class="tags">${(a.tags || []).map((t) => `#${esc(t)}`).join(' ')}</p></div>`;
}

// ---------------- 검색 키워드 점검 ----------------
const squash = (s) => String(s || '').replace(/\*\*/g, '').replace(/\s+/g, '').toLowerCase();
const countIn = (text, kw) => (kw ? squash(text).split(squash(kw)).length - 1 : 0);
const blockText = (b) => (b.type === 'list' ? (b.items || []).join(' ') : b.type === 'media' ? b.caption || '' : b.text || '');

function seoChecks(a) {
  const kw = a.seo?.mainKeyword;
  if (!kw) return [];
  const blocks = a.blocks || [];
  const firstPara = blocks.find((b) => b.type === 'paragraph');
  const headings = blocks.filter((b) => b.type === 'heading');
  const keyHeadings = headings.filter((b) => countIn(b.text, kw) || (a.seo.subKeywords || []).some((k) => countIn(b.text, k)));
  const body = countIn(blocks.map(blockText).join(' '), kw);
  const titleAt = squash(String(a.title || '').replace(/^\s*\[[^\]]*\]/, '')).indexOf(squash(kw)); // [서울/군자동.군자역] 같은 지역 말머리는 빼고 본다
  const tags = a.tags || [];
  return [
    [titleAt >= 0 && titleAt <= 6, titleAt < 0 ? '제목에 메인 키워드가 없어요' : titleAt <= 6 ? '제목 앞쪽에 메인 키워드가 있어요' : '메인 키워드를 제목 앞쪽으로 옮기면 좋아요'],
    [!!firstPara && countIn(firstPara.text, kw) > 0, countIn(firstPara?.text, kw) ? '첫 문단에 메인 키워드가 있어요' : '첫 문단에 메인 키워드를 넣어 주세요'],
    [body >= 3 && body <= 8, `본문에 메인 키워드 ${body}번 (3~8번이 적당)`],
    [keyHeadings.length >= 2, `키워드가 들어간 소제목 ${keyHeadings.length}개 / ${headings.length}개 (2개 이상 권장)`],
    [tags.length >= 10, `해시태그 ${tags.length}개 (10~15개 권장)`],
  ];
}

function renderSeo(post) {
  const a = post.article;
  const seo = a.seo || {};
  const checks = seoChecks(a);
  const tagLine = (a.tags || []).map((t) => `#${t}`).join(' ');
  return `
    <div class="seo">
      <h3>🔎 검색 키워드 점검</h3>
      ${seo.mainKeyword ? `<p><b>메인 키워드</b> <span class="kw main">${esc(seo.mainKeyword)}</span></p>` : '<p class="hint">메인 키워드 정보가 없어요. "다시 쓰기"를 하면 함께 만들어져요.</p>'}
      ${seo.subKeywords?.length ? `<p><b>세부 키워드</b> ${seo.subKeywords.map((k) => `<span class="kw">${esc(k)}</span>`).join(' ')}</p>` : ''}
      ${seo.mainKeyword ? `<div class="row" style="margin-top:6px"><span class="spacer"></span><button class="ghost" id="seoVolBtn">📊 키워드 검색량 보기</button></div><div id="seoVolOut"></div>` : ''}
      ${checks.length ? `<ul class="checks">${checks.map(([ok, msg]) => `<li>${ok ? '✅' : '⚠️'} ${esc(msg)}</li>`).join('')}</ul>` : ''}
      ${seo.tip ? `<p class="hint">💡 ${esc(seo.tip)}</p>` : ''}
      ${tagLine ? `
      <label for="tagCopy">추천 해시태그 (발행할 때 자동으로 들어가요 · 인스타 등에 쓸 때 복사)</label>
      <textarea id="tagCopy" rows="3" readonly>${esc(tagLine)}</textarea>
      <div class="row" style="margin-top:6px"><span class="spacer"></span><button class="ghost" id="copyTags">해시태그 복사</button></div>` : ''}
    </div>`;
}

// ---------------- 본문 그림 (제목 그림 / 총평 그림) ----------------
const CARD_FORMS = {
  title: {
    name: '제목 그림', where: '후킹 멘트 바로 다음에 들어가요.',
    fields: [
      ['label', '위쪽 손글씨', '예: 성수동 · 성수역'], ['title', '제목 (최대 2줄)', '성수 오마카세 추천\n오사이초밥 솔직 후기', 2],
      ['sub', '아래 작은 글씨', '예: 한 점씩 천천히 즐긴 저녁'],
    ],
  },
  review: {
    name: '총평 그림', where: '글 끝, 글자로 된 기본 정보 바로 위에 들어가요.',
    fields: [
      ['name', '가게·제품 이름', '예: 오사이초밥 성수점'], ['sub', '이름 아래 작은 글씨', '예: 성수 오마카세 후기'],
      ['verdict', '한 줄 총평', '예: 부담 없이 즐기는 오마카세'], ['recommend', '이런 분께 추천 (한 줄에 하나, 최대 4개)', '오마카세가 처음인 분', 4],
    ],
  },
};

function renderCardForms(post) {
  return Object.entries(CARD_FORMS).map(([key, form]) => {
    const card = post.cards?.[key];
    const d = card?.data || post.article.cards?.[key] || {};
    const fields = form.fields.map(([f, label, ph, rows]) => {
      const attrs = `id="card-${key}-${f}" data-field="${f}" placeholder="${esc(ph)}"`;
      const value = Array.isArray(d[f]) ? d[f].join('\n') : d[f] || '';
      return `<label for="card-${key}-${f}">${label}</label>` + (rows ? `<textarea ${attrs} rows="${rows}">${esc(value)}</textarea>` : `<input type="text" ${attrs} value="${esc(value)}" />`);
    }).join('');
    return `
    <details class="card-edit" data-card="${key}">
      <summary>🖼 ${form.name} ${card ? '고치기' : '만들기'}</summary>
      <p class="hint">${form.where}</p>
      ${fields}
      <label for="card-${key}-icon">그림</label><select id="card-${key}-icon" data-field="icon" data-now="${esc(d.icon || '')}"></select>
      <div class="row">${card ? '<button class="ghost danger" data-card-remove>그림 빼기</button>' : ''}<span class="spacer"></span><button class="primary" data-card-save>${card ? '다시 그리기' : '만들기'}</button></div>
    </details>`;
  }).join('');
}

function bindCardForms(id) {
  const forms = document.querySelectorAll('[data-card]');
  api('/api/card-icons').then((icons) => forms.forEach((form) => {
    const sel = form.querySelector('select');
    sel.innerHTML = icons.map((i) => `<option value="${esc(i.id)}" ${i.id === sel.dataset.now ? 'selected' : ''}>${esc(i.label)}</option>`).join('');
  })).catch(() => {});
  forms.forEach((form) => {
    const url = `/api/posts/${id}/cards/${form.dataset.card}`;
    form.querySelector('[data-card-save]').onclick = async (e) => {
      const btn = e.currentTarget;
      const body = Object.fromEntries([...form.querySelectorAll('[data-field]')].map((el) => [el.dataset.field, el.value]));
      btn.disabled = true;
      btn.textContent = '그리는 중...';
      try {
        await api(url, { method: 'PUT', body });
        renderPost(id);
      } catch (err) {
        alert(err.message); // 적은 내용이 사라지지 않게 화면은 그대로 둔다
        btn.disabled = false;
        btn.textContent = '다시 시도';
      }
    };
    const remove = form.querySelector('[data-card-remove]');
    if (remove) {
      remove.onclick = async () => {
        if (!confirm('이 그림을 글에서 뺄까요? 나중에 다시 만들 수 있어요.')) return;
        await api(url, { method: 'DELETE' }).catch((e) => alert(e.message));
        renderPost(id);
      };
    }
  });
}

function renderEditor(post) {
  const a = post.article;
  const blocks = a.blocks.map((b, i) => {
    if (b.type === 'divider' || isCard(b)) return ''; // 제목·총평 그림은 따로 고친다
    const kind = { heading: '소제목', paragraph: '문단', quote: '인용구', list: '목록 (줄마다 한 항목)', info: '기본 정보 (줄마다 한 항목)', media: '사진/동영상 설명' }[b.type] || b.type;
    const value = b.type === 'list' || b.type === 'info' ? (b.items || []).join('\n') : b.type === 'media' ? b.caption || '' : b.text;
    return `<div class="edit-block"><div class="kind">${kind}${b.type === 'media' ? ` (${esc(b.mediaId)})` : ''}</div>
      <textarea data-block="${i}" rows="${b.type === 'paragraph' || b.type === 'info' ? 4 : 2}">${esc(value)}</textarea></div>`;
  }).join('');
  return `
    <label>제목</label><input type="text" id="editTitle" value="${esc(a.title)}" />
    <label>메인 검색 키워드</label><input type="text" id="editKeyword" value="${esc(a.seo?.mainKeyword || '')}" placeholder="예: 제주 가을 여행 코스" />
    <label>태그 (쉼표로 구분)</label><input type="text" id="editTags" value="${esc((a.tags || []).join(', '))}" />
    <label>본문</label>${blocks}
    <div class="row"><span class="spacer"></span><button class="ghost" id="cancelEdit">취소</button><button class="primary" id="saveEdit">저장</button></div>`;
}

async function renderPost(id, jobFromUrl) {
  let post = await api(`/api/posts/${id}`);
  const jobId = jobFromUrl || post.runningJobId;
  const excluded = new Set((post.article?.mediaReview || []).filter((r) => !r.use).map((r) => r.id));
  const reviewById = Object.fromEntries((post.article?.mediaReview || []).map((r) => [r.id, r]));

  $app.innerHTML = `
    <div class="card">
      <div class="row" style="margin-top:0">
        <h1 style="margin:0">${esc(post.interest)}</h1>
        <span class="badge ${post.status}">${STATUS_LABEL[post.status] || post.status}</span>
        <span class="spacer"></span>
        <button class="danger ghost" id="deletePost">삭제</button>
      </div>
      ${post.memo ? `<p class="hint">메모: ${esc(post.memo)}</p>` : ''}
      <pre class="log" id="jobLog" hidden></pre>
    </div>

    <div class="card">
      <h2>내 사진·동영상 (${post.media.length})</h2>
      <div class="media-grid">
        ${post.media.map((m) => `
          <div class="media-tile ${excluded.has(m.id) ? 'excluded' : ''}">
            ${mediaTag(post, m, 'preload="metadata"')}
            <div class="body">${esc(m.note || m.originalName)}
              ${reviewById[m.id] ? `<br><span class="hint">${reviewById[m.id].use ? '✅ 사용' : '⛔ 제외'}: ${esc(reviewById[m.id].reason)}</span>` : ''}
              ${m.edit ? `<br><span class="hint">✂️ ${[m.edit.rotate && '바로 세움', m.edit.landscape && '가로로 자름'].filter(Boolean).join(' · ')}</span>` : ''}
              <div class="tile-actions">
                ${m.kind === 'image' ? (m.edit
                  ? `<button class="ghost" data-edit-media="${m.id}" data-mode="original">원본으로</button>`
                  : `<button class="ghost" data-edit-media="${m.id}" data-mode="landscape">가로로 자르기</button>`) : ''}
                ${m.kind === 'image' ? `<button class="ghost" data-edit-media="${m.id}" data-mode="rotate">돌리기 ↻</button>` : ''}
                <button class="ghost danger" data-del-media="${m.id}">빼기</button>
              </div>
            </div>
          </div>`).join('')}
      </div>
      <div class="row"><input type="file" id="addFiles" accept="image/*,video/*" multiple /><button id="addBtn">추가</button></div>
    </div>

    ${post.sources.length ? `
    <div class="card">
      <details><summary>수집한 자료 ${post.sources.length}개</summary>
        ${post.keywords && [...(post.keywords.autocomplete || []), ...(post.keywords.related || [])].length ? `
        <p class="hint">🔎 사람들이 검색하는 말: ${[...(post.keywords.autocomplete || []), ...(post.keywords.related || [])].map(esc).join(', ')}</p>` : ''}
        ${post.keywords?.volumes?.length ? volumeTable([...post.keywords.volumes].sort((a, b) => b.total - a.total).slice(0, 20), { title: '📊 월간 검색량 (글감 찾을 때 조회)' }) : ''}
        <ul class="sources">${post.sources.map((s) => `<li>[${s.type === 'news' ? '뉴스' : '블로그'}] <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join('')}</ul>
      </details>
    </div>` : ''}

    ${renderTrends(post.keywords?.trends)}

    <div class="card">
      <h2>1. 글감 고르기</h2>
      ${post.topics.length ? `<p class="hint">고르기 어려우면 ⭐ 추천을 누르세요. "월 ○○"은 한 달 동안 네이버에서 검색된 횟수예요. 숫자가 없으면 확인하지 못한 말이에요.</p>` : ''}
      ${post.topics.length ? post.topics.map((t, i) => `
        <button class="topic ${t.recommended ? 'best' : ''}" data-topic="${i}">
          ${t.recommended ? `<span class="best-line"><b>⭐ 추천</b> ${esc(t.recommendReason || '')}</span>` : ''}
          <strong>${post.topic?.title === t.title ? '✅ ' : ''}${esc(t.title)}</strong>
          ${t.keyword ? `<span>🔎 <b>${esc(t.keyword)}</b>${volBadge(savedVolume(post, t.keyword))}${t.subKeywords?.length ? ` · ${t.subKeywords.map((k) => esc(k) + volBadge(savedVolume(post, k))).join(' · ')}` : ''}</span>` : ''}
          <span>${esc(t.angle)}</span><span>💡 ${esc(t.why || '')}</span>
        </button>`).join('') : `<p class="hint">아직 글감이 없어요.</p>`}
      <div class="row"><input type="text" id="customTopic" placeholder="직접 글감 입력하기" /><button id="customBtn">이걸로 쓰기</button></div>
      <div class="row"><span class="spacer"></span><button id="researchBtn">${post.topics.length ? '글감 다시 찾기' : '글감 찾기'}</button></div>
    </div>

    ${post.article ? `
    <div class="card">
      <div class="row" style="margin-top:0"><h2 style="margin:0">2. 미리보기</h2><span class="spacer"></span><button id="editBtn">직접 수정</button></div>
      ${renderCardForms(post)}
      <div id="previewArea">${renderPreview(post)}</div>
      ${renderSeo(post)}
      <label for="feedback">AI에게 수정 요청</label>
      <div class="row" style="margin-top:0"><input type="text" id="feedback" placeholder="예: 더 짧게, 도입부를 재밌게, 가격 정보 강조" /><button id="rewriteBtn">다시 쓰기</button></div>
    </div>

    <div class="card">
      <h2>3. 발행</h2>
      ${post.publishedUrl ? `<p>✅ 발행된 글: <a href="${esc(post.publishedUrl)}" target="_blank" rel="noopener">${esc(post.publishedUrl)}</a></p>` : ''}
      <p class="hint">발행하면 Mac에서 브라우저가 열리고 네이버 블로그 에디터에 글, 사진, 동영상, 서식이 자동으로 입력돼요.</p>
      <div class="row wrap">
        <button id="draftBtn">임시저장만 하기</button>
        <span class="spacer"></span>
        <button class="primary" id="publishBtn">네이버 블로그에 발행</button>
      </div>
    </div>` : ''}`;

  const $log = document.getElementById('jobLog');
  if (lastLogs[id]) {
    $log.hidden = false;
    $log.innerHTML = lastLogs[id];
  }
  const runJob = async (promise) => {
    document.querySelectorAll('main button').forEach((b) => (b.disabled = true));
    try {
      const { jobId } = await promise;
      const job = await watchJob(jobId, $log);
      lastLogs[id] = $log.innerHTML;
      if (job.status === 'error') {
        document.querySelectorAll('main button').forEach((b) => (b.disabled = false));
        return;
      }
      renderPost(id);
      refreshStatus();
    } catch (err) {
      $log.hidden = false;
      $log.innerHTML += `\n<span class="error">${esc(err.message)}</span>`;
      document.querySelectorAll('main button').forEach((b) => (b.disabled = false));
    }
  };

  if (jobId) {
    history.replaceState(null, '', `#/post/${id}`);
    runJob(Promise.resolve({ jobId }));
  }

  document.getElementById('deletePost').onclick = async () => {
    if (!confirm('이 글과 첨부한 사진·동영상을 삭제할까요?')) return;
    await api(`/api/posts/${id}`, { method: 'DELETE' }).then(() => (location.hash = '#/')).catch((e) => alert(e.message));
  };

  document.querySelectorAll('[data-edit-media]').forEach((b) => {
    b.onclick = async () => {
      const m = post.media.find((x) => x.id === b.dataset.editMedia);
      const rotateNow = m.edit?.rotate || 0;
      const body =
        b.dataset.mode === 'original' ? { landscape: false, rotate: 0 }
        : b.dataset.mode === 'landscape' ? { landscape: true, rotate: rotateNow }
        : { landscape: !!m.edit?.landscape, rotate: (rotateNow + 90) % 360 };
      b.disabled = true;
      b.textContent = '처리 중...';
      await api(`/api/posts/${id}/media/${m.id}/edit`, { method: 'POST', body }).catch((e) => alert(e.message));
      renderPost(id);
    };
  });

  document.querySelectorAll('[data-del-media]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/posts/${id}/media/${b.dataset.delMedia}`, { method: 'DELETE' }).catch((e) => alert(e.message));
      renderPost(id);
    };
  });

  document.getElementById('addBtn').onclick = async () => {
    const files = document.getElementById('addFiles').files;
    if (!files.length) return;
    const form = new FormData();
    [...files].forEach((f) => {
      form.append('files', f);
      form.append('notes', '');
    });
    await api(`/api/posts/${id}/media`, { method: 'POST', form }).catch((e) => alert(e.message));
    renderPost(id);
  };

  const $trends = document.getElementById('trendsBtn');
  if ($trends) $trends.onclick = () => runJob(api(`/api/posts/${id}/trends`, { method: 'POST' }));
  document.getElementById('researchBtn').onclick = () => runJob(api(`/api/posts/${id}/research`, { method: 'POST' }));
  document.querySelectorAll('[data-topic]').forEach((b) => {
    b.onclick = () => runJob(api(`/api/posts/${id}/write`, { method: 'POST', body: { topicIndex: Number(b.dataset.topic) } }));
  });
  document.getElementById('customBtn').onclick = () => {
    const customTopic = document.getElementById('customTopic').value.trim();
    if (customTopic) runJob(api(`/api/posts/${id}/write`, { method: 'POST', body: { customTopic } }));
  };

  if (!post.article) return;
  bindCardForms(id);

  document.getElementById('rewriteBtn').onclick = () => {
    const feedback = document.getElementById('feedback').value.trim();
    if (!feedback) return alert('어떻게 고칠지 적어 주세요.');
    runJob(api(`/api/posts/${id}/write`, { method: 'POST', body: { feedback } }));
  };

  const $seoVol = document.getElementById('seoVolBtn');
  if ($seoVol) {
    $seoVol.onclick = () => {
      const seo = post.article.seo || {};
      lookupVolumes([seo.mainKeyword, ...(seo.subKeywords || [])], document.getElementById('seoVolOut'), $seoVol);
    };
  }

  const $copy = document.getElementById('copyTags');
  if ($copy) {
    $copy.onclick = async () => {
      const ta = document.getElementById('tagCopy');
      try {
        await navigator.clipboard.writeText(ta.value); // http 접속에서는 막혀 있을 수 있어 아래 방식으로 대신한다
      } catch {
        ta.focus();
        ta.setSelectionRange(0, ta.value.length);
        document.execCommand('copy');
      }
      $copy.textContent = '복사됐어요 ✓';
      setTimeout(() => ($copy.textContent = '해시태그 복사'), 1500);
    };
  }

  document.getElementById('editBtn').onclick = () => {
    const area = document.getElementById('previewArea');
    area.innerHTML = renderEditor(post);
    document.getElementById('cancelEdit').onclick = () => renderPost(id);
    document.getElementById('saveEdit').onclick = async () => {
      const article = structuredClone(post.article);
      article.title = document.getElementById('editTitle').value.trim();
      article.seo = { ...article.seo, mainKeyword: document.getElementById('editKeyword').value.trim() };
      article.tags = document.getElementById('editTags').value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
      area.querySelectorAll('[data-block]').forEach((ta) => {
        const b = article.blocks[Number(ta.dataset.block)];
        if (b.type === 'list' || b.type === 'info') b.items = ta.value.split('\n').map((s) => s.trim()).filter(Boolean);
        else if (b.type === 'media') b.caption = ta.value.trim();
        else b.text = ta.value.trim();
      });
      article.blocks = article.blocks.filter((b) => b.type === 'media' || b.type === 'divider' || (b.type === 'list' || b.type === 'info' ? b.items.length : b.text));
      await api(`/api/posts/${id}`, { method: 'PATCH', body: { article } }).catch((e) => alert(e.message));
      renderPost(id);
    };
  };

  document.getElementById('draftBtn').onclick = () => runJob(api(`/api/posts/${id}/publish`, { method: 'POST', body: { mode: 'draft' } }));
  document.getElementById('publishBtn').onclick = () => {
    if (!confirm('미리보기 내용 그대로 네이버 블로그에 발행할까요?')) return;
    runJob(api(`/api/posts/${id}/publish`, { method: 'POST', body: { mode: 'publish' } }));
  };
}

// ---------------- 라우팅 ----------------
async function route() {
  const hash = location.hash || '#/';
  const m = hash.match(/^#\/post\/([\w-]+)(?:\?job=([\w-]+))?/);
  try {
    const status = await refreshStatus();
    if (!status) {
      // 401이면 api()가 인증 화면을 그렸다
      await api('/api/status');
    }
    if (m) await renderPost(m[1], m[2]);
    else await renderHome();
  } catch (err) {
    if (err.message !== '접속 코드가 필요해요.') $app.innerHTML = `<div class="card error">${esc(err.message)}</div>`;
  }
}

window.addEventListener('hashchange', route);
setInterval(() => document.visibilityState === 'visible' && refreshStatus(), 15000);
route().then(checkForUpdate);
