import { playwright, launchExtras } from './setup.js';
import { withNaverBrowser, hasSessionCookies } from './browser.js';
import { askClaudeJson } from './claude.js';
import { interestKeywords } from './research.js';

// 지금 뜨는 검색어 점검: 네이버 데이터랩(쇼핑 인기검색어·검색어 추이) + 크리에이터 어드바이저(트렌드 탭).
// 공식 API가 아니라 화면이 쓰는 주소를 읽으므로 네이버가 화면을 바꾸면 못 읽을 수 있다.
// 그래서 하나가 실패해도 나머지와 글쓰기는 계속하고, 왜 못 읽었는지 status로 남긴다.

const SHOPPING = {
  패션의류: '50000000', 패션잡화: '50000001', '화장품/미용': '50000002', '디지털/가전': '50000003', '가구/인테리어': '50000004',
  '출산/육아': '50000005', 식품: '50000006', '스포츠/레저': '50000007', '생활/건강': '50000008', '여가/생활편의': '50000009',
};
const PET = '반려동물'; // 데이터랩에서는 생활/건강 아래에 있어서 번호를 찾아 쓴다
const BLOG_TOPICS = [
  '문학·책', '영화', '미술·디자인', '공연·전시', '음악', '드라마', '스타·연예인', '만화·애니', '방송', '일상·생각', '육아·결혼', '반려동물',
  '좋은글·이미지', '패션·미용', '인테리어·DIY', '요리·레시피', '상품리뷰', '원예·재배', '게임', '스포츠', '사진', '자동차', '취미',
  '국내여행', '세계여행', '맛집', 'IT·컴퓨터', '사회·정치', '건강·의학', '비즈니스·경제', '어학·외국어', '교육·학문',
];
const DATALAB = 'https://datalab.naver.com';
const ADVISOR = 'https://creator-advisor.naver.com';
const DAY = 86400000;

// 한국 날짜 기준 n일 전 (YYYY-MM-DD)
export const kstDay = (daysAgo, now = Date.now()) => new Date(now + 9 * 3600000 - daysAgo * DAY).toISOString().slice(0, 10);

async function pickTopic(post) {
  const json = await askClaudeJson(`네이버 블로그 글의 분야를 골라줘.
관심분야: ${post.interest}
${post.memo ? `메모: ${post.memo.slice(0, 500)}\n` : ''}
- shopping: 제품 글이면 가장 가까운 쇼핑 분야 하나, 제품과 무관하면 "". 후보: ${[...Object.keys(SHOPPING), PET].join(', ')}
- blog: 가장 가까운 블로그 주제 하나. 후보: ${BLOG_TOPICS.join(', ')}
다른 설명 없이 JSON으로만 답해: {"shopping":"...","blog":"..."}`);
  return {
    shopping: json.shopping in SHOPPING || json.shopping === PET ? json.shopping : '',
    blog: BLOG_TOPICS.includes(json.blog) ? json.blog : '',
  };
}

// ---- 데이터랩 ----
// 데이터랩 페이지 안에서 요청해야 받아 준다
const ask = (page, url, form) => page.evaluate(async ([u, f]) => {
  const res = await fetch(u, {
    method: f ? 'POST' : 'GET',
    headers: { 'X-Requested-With': 'XMLHttpRequest', ...(f ? { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' } : {}) },
    body: f ? new URLSearchParams(f).toString() : undefined,
  });
  if (!res.ok) throw new Error(`데이터랩 응답 ${res.status}`);
  return res.json();
}, [url, form || null]);

async function shoppingRank(page, name) {
  await page.goto(`${DATALAB}/shoppingInsight/sCategory.naver`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  let cid = SHOPPING[name];
  if (name === PET) {
    const tree = await ask(page, `/shoppingInsight/getCategory.naver?cid=${SHOPPING['생활/건강']}`);
    cid = (tree.childList || []).find((c) => c.name === PET)?.cid;
  }
  if (!cid) throw new Error('쇼핑 분야를 찾지 못했어요');
  const json = await ask(page, '/shoppingInsight/getCategoryKeywordRank.naver', {
    cid: String(cid), timeUnit: 'date', startDate: kstDay(8), endDate: kstDay(1), age: '', gender: '', device: '', page: '1', count: '20',
  });
  const words = (json.ranks || []).map((r) => r.keyword).filter(Boolean);
  if (!words.length) throw new Error('인기검색어가 비어 있어요');
  return words;
}

// 최근 7일 평균을 그 전 7일과 비교한다 (요일 차이가 섞이지 않게 7일씩)
export function weeklyChange(data) {
  const values = (data || []).map((d) => Number(d.value ?? d.ratio) || 0);
  if (values.length < 14) return null;
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const before = sum(values.slice(-14, -7));
  return before ? Math.round((sum(values.slice(-7)) / before - 1) * 100) : null;
}

async function searchTrend(page, keywords) {
  await page.goto(`${DATALAB}/keyword/trendSearch.naver`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  const compact = (d) => d.replace(/-/g, '');
  const { hashKey, message } = await ask(page, '/qcHash.naver', {
    qcType: '',
    queryGroups: keywords.map((k) => `${k}__SZLIG__${k}`).join('__OUML__'),
    startDate: compact(kstDay(31)), endDate: compact(kstDay(1)), timeUnit: 'date', gender: '', age: '', device: '',
  });
  if (!hashKey) throw new Error(`검색어 추이를 받지 못했어요${message ? ` (${message})` : ''}`);
  // 결과 화면의 스크립트가 숫자를 지우기 전에, 서버가 보낸 원본에서 읽는다
  const raw = await page.evaluate(async (u) => {
    const html = await (await fetch(u)).text();
    return new DOMParser().parseFromString(html, 'text/html').querySelector('#graph_data')?.textContent || '';
  }, `/keyword/trendResult.naver?hashKey=${encodeURIComponent(hashKey)}`);
  if (!raw.trim()) throw new Error('추이 결과 화면에서 숫자를 찾지 못했어요');
  const groups = JSON.parse(raw);
  return groups.map((g) => ({ keyword: g.title, change: weeklyChange(g.data) })).filter((g) => g.keyword && g.change !== null);
}

// ---- 크리에이터 어드바이저 ----
// 응답 모양이 바뀌어도 읽히게, "주제 이름 + 검색어 목록"처럼 생긴 부분을 찾아낸다
export function findTrendGroups(json) {
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    const category = node.category ?? node.categoryName;
    for (const value of Object.values(node)) {
      if (typeof category === 'string' && Array.isArray(value) && typeof value[0]?.query === 'string') {
        out.push({
          category,
          items: value.filter((v) => v?.query).slice(0, 20).map((v) => ({ keyword: String(v.query), up: Number(v.rankChange) > 0 ? Number(v.rankChange) : 0 })),
        });
      } else walk(value);
    }
  };
  walk(json);
  return out;
}

// 주제 이름 없이 검색어 목록만 온 응답에서 첫 목록을 찾는다
function findQueryList(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node) && typeof node[0]?.query === 'string') return node;
  for (const v of Object.values(node)) {
    const hit = findQueryList(v);
    if (hit) return hit;
  }
  return null;
}

async function advisorTrends(ctx, topic) {
  if (!(await hasSessionCookies(ctx))) throw new Error('네이버 로그인이 필요해요');
  const page = await ctx.newPage();
  const groups = new Map();
  const seen = []; // 실패했을 때 원인을 알 수 있게 받은 응답의 경로와 번호만 남긴다
  const add = (json) => findTrendGroups(json).forEach((g) => groups.has(g.category) || groups.set(g.category, g));
  const reading = [];
  page.on('response', (res) => {
    const url = new URL(res.url());
    if (url.origin !== ADVISOR || !url.pathname.startsWith('/api/')) return;
    seen.push(`${url.pathname.replace(/^\/api\//, '')} ${res.status()}`);
    if (/trend/i.test(url.pathname) && res.ok()) reading.push(res.json().then(add).catch(() => {}));
  });
  const open = (url) => page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  const onLoginPage = () => page.url().startsWith('https://nid.naver.com');
  const waitForGroups = async () => {
    for (let i = 0; i < 16 && !groups.size; i++) await page.waitForTimeout(500);
    await Promise.all(reading);
  };
  try {
    await open(ADVISOR);
    await page.waitForTimeout(3000); // 첫 화면이 내 블로그 화면으로 넘어갈 시간
    if (onLoginPage()) throw new Error('네이버가 다시 로그인하라고 해요');

    // 길 1: 트렌드 탭이 쓰는 주소에 글 주제로 직접 물어본다 (어제 자료가 아직 없으면 그제)
    const category = topic || '상품리뷰';
    for (const daysAgo of [1, 2]) {
      if (groups.has(category) || !page.url().startsWith(ADVISOR)) break;
      const qs = new URLSearchParams({
        categories: category, contentType: 'text', date: kstDay(daysAgo), hasRankChange: 'true', interval: 'day', limit: '20', service: 'naver_blog',
      });
      const json = await page.evaluate((u) => fetch(u, { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)).catch(() => null), `/api/v6/trend/category?${qs}`);
      add(json);
      const list = groups.size ? null : findQueryList(json);
      if (list) add({ category, list });
    }

    // 길 2: 화면의 "트렌드" 메뉴를 누른다
    if (!groups.size) {
      await page.getByText('트렌드', { exact: true }).first().click({ timeout: 4000 }).then(waitForGroups).catch(() => {});
    }

    // 길 3: 내 블로그 주소로 트렌드 탭을 바로 연다
    if (!groups.size) {
      let blogId = page.url().match(/naver_blog\/([\w-]+)/)?.[1];
      if (!blogId) {
        await open('https://blog.naver.com/MyBlog.naver');
        blogId = page.url().match(/^https:\/\/blog\.naver\.com\/([\w-]+)\/?(?:\?|$)/)?.[1];
      }
      if (blogId) {
        await open(`${ADVISOR}/naver_blog/${blogId}/trends`);
        await waitForGroups();
      }
    }
    if (!groups.size) {
      if (onLoginPage()) throw new Error('네이버가 다시 로그인하라고 해요');
      const at = new URL(page.url());
      throw new Error(`트렌드를 읽지 못했어요 (화면: ${at.host}${at.pathname} / 응답: ${[...new Set(seen)].slice(-6).join(', ') || '없음'})`);
    }
  } finally {
    await page.close().catch(() => {});
  }
  return topic && groups.has(topic) ? [groups.get(topic)] : [...groups.values()].slice(0, 4);
}

// 돌려주는 것: { shopping, search, advisor, status: [{ name, ok, note }] }
export async function collectTrends(post, keywords, log) {
  const out = { shopping: null, search: [], advisor: [], status: [] };
  const step = async (name, fn) => {
    try {
      const note = await fn();
      out.status.push({ name, ok: true, note });
      log(`✅ ${name}: ${note}`);
    } catch (err) {
      // 영어로 된 기술 오류는 화면에 쉬운 말로 보여 주고, 원문은 터미널에 남긴다
      const raw = String(err.message).split('\n')[0];
      if (!/^[가-힣]/.test(raw)) console.error(`[trends] ${name}: ${raw}`);
      const note = /^[가-힣]/.test(raw) ? raw : `네이버에서 읽지 못했어요 (원인: ${raw.replace(/^page\.\w+: /, '').slice(0, 80)})`;
      out.status.push({ name, ok: false, note });
      log(`⚠️ ${name} 건너뜀: ${note}`);
    }
  };
  log('지금 뜨는 검색어 점검 중 (데이터랩 · 크리에이터 어드바이저)...');
  const topic = await pickTopic(post).catch(() => ({ shopping: '', blog: '' }));

  let browser;
  try {
    const { chromium } = await playwright();
    browser = await chromium.launch({ headless: true, ...launchExtras() });
    const page = await (await browser.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul' })).newPage();
    const words = [...new Set([...interestKeywords(post.interest), ...keywords.autocomplete, ...keywords.related].filter((k) => k.length <= 30))].slice(0, 5);
    await step('데이터랩 검색어 추이', async () => {
      out.search = await searchTrend(page, words);
      if (!out.search.length) throw new Error('검색량이 적어 추이가 없어요');
      return out.search.map((s) => `${s.keyword} ${s.change > 0 ? '+' : ''}${s.change}%`).join(', ');
    });
    if (topic.shopping) {
      await step('데이터랩 쇼핑 인기검색어', async () => {
        out.shopping = { category: topic.shopping, keywords: await shoppingRank(page, topic.shopping) };
        return `${topic.shopping} ${out.shopping.keywords.length}개`;
      });
    }
  } catch (err) {
    log(`데이터랩 점검을 건너뛰었어요: ${err.message}`);
    out.status.push({ name: '데이터랩', ok: false, note: '브라우저를 열지 못했어요' });
  } finally {
    await browser?.close().catch(() => {});
  }

  const found = keywords.autocomplete.length + keywords.related.length;
  out.status.push({ name: '자동완성·연관검색어', ok: found > 0, note: `자동완성 ${keywords.autocomplete.length}개, 연관 ${keywords.related.length}개` });

  await step('크리에이터 어드바이저 트렌드', async () => {
    out.advisor = await withNaverBrowser('트렌드 점검', (ctx) => advisorTrends(ctx, topic.blog));
    return out.advisor.map((g) => `${g.category} ${g.items.length}개`).join(', ');
  });
  return out;
}
