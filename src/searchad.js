import crypto from 'node:crypto';
import { getSearchAd, searchAdReady } from './settings.js';

// 네이버 검색광고 API — 키워드 도구(/keywordstool)로 월간 검색수를 가져온다.
// 문서: https://naver.github.io/searchad-apidoc/
const BASE = 'https://api.searchad.naver.com';
const MAX_HINTS = 5; // 한 번에 넣을 수 있는 키워드 수

function sign(secretKey, timestamp, method, uri) {
  return crypto.createHmac('sha256', secretKey).update(`${timestamp}.${method}.${uri}`).digest('base64');
}

// API는 띄어쓰기 없는 키워드만 받고, 결과도 띄어쓰기 없이 돌려준다.
export const squashKeyword = (k) => String(k || '').replace(/\s+/g, '').toUpperCase();

// "< 10"처럼 오는 값은 숫자 5로 보고, 화면에는 원래 표시를 쓴다.
const toNumber = (v) => (typeof v === 'number' ? v : /</.test(String(v)) ? 5 : Number(String(v).replace(/[^\d.]/g, '')) || 0);

const COMPETITION = { 높음: 'high', 중간: 'mid', 낮음: 'low' };

function normalize(item) {
  const pc = toNumber(item.monthlyPcQcCnt);
  const mobile = toNumber(item.monthlyMobileQcCnt);
  return {
    keyword: item.relKeyword,
    pc,
    mobile,
    total: pc + mobile,
    pcLabel: String(item.monthlyPcQcCnt),
    mobileLabel: String(item.monthlyMobileQcCnt),
    competition: item.compIdx || '',
    competitionLevel: COMPETITION[item.compIdx] || '',
  };
}

async function callKeywordTool(hints) {
  const { customerId, accessLicense, secretKey } = getSearchAd();
  const uri = '/keywordstool';
  const timestamp = String(Date.now());
  const qs = new URLSearchParams({ hintKeywords: hints.join(','), showDetail: '1' });
  let res;
  try {
    res = await fetch(`${BASE}${uri}?${qs}`, {
      headers: {
        'X-Timestamp': timestamp,
        'X-API-KEY': accessLicense,
        'X-Customer': customerId,
        'X-Signature': sign(secretKey, timestamp, 'GET', uri),
      },
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('네이버 검색광고 서버에 연결하지 못했어요. Mac의 인터넷 연결을 확인해 주세요.');
  }
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* JSON이 아닌 오류 응답 */
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error('검색광고 API 키가 맞지 않아요. 설정에서 CUSTOMER_ID·액세스라이선스·비밀키를 다시 확인해 주세요.');
  }
  if (res.status === 429) throw new Error('검색량 조회를 너무 자주 했어요. 잠시 후 다시 시도해 주세요.');
  if (!res.ok) throw new Error(`검색량 조회 실패 (${res.status}): ${json?.title || json?.detail || text.slice(0, 120)}`);
  return (json?.keywordList || []).map(normalize);
}

// keywords: 조회할 키워드 목록 (최대 20개 정도).
// 돌려주는 것: { results: 입력한 키워드별 검색량(없으면 null), related: 함께 나온 연관 키워드(검색량 많은 순) }
export async function keywordVolumes(keywords, { relatedLimit = 30 } = {}) {
  if (!searchAdReady()) throw new Error('검색광고 API 키가 없어요. 위쪽 "⚙️ 설정"에서 먼저 입력해 주세요.');
  const wanted = [];
  const seen = new Set();
  for (const k of keywords) {
    const word = String(k || '').trim();
    const key = squashKeyword(word);
    if (!key || key.length > 40 || seen.has(key)) continue;
    seen.add(key);
    wanted.push({ word, key });
  }
  if (!wanted.length) throw new Error('조회할 키워드를 입력해 주세요.');

  const all = new Map();
  for (let i = 0; i < wanted.length; i += MAX_HINTS) {
    const batch = wanted.slice(i, i + MAX_HINTS).map((w) => w.key);
    for (const item of await callKeywordTool(batch)) all.set(squashKeyword(item.keyword), item);
  }

  const results = wanted.map(({ word, key }) => {
    const hit = all.get(key);
    return hit ? { ...hit, keyword: word } : { keyword: word, pc: null, mobile: null, total: null, notFound: true };
  });
  const related = [...all.entries()]
    .filter(([key]) => !seen.has(key))
    .map(([, v]) => v)
    .sort((a, b) => b.total - a.total)
    .slice(0, relatedLimit);
  return { results, related };
}

export { searchAdReady };
