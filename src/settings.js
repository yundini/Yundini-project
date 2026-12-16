import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './paths.js';

// 대시보드에서 입력한 설정(API 키 등)은 data/settings.json에만 저장한다.
// data/ 폴더는 .gitignore에 있어서 GitHub에 올라가지 않고, 업데이트해도 그대로 남는다.
const FILE = path.join(DATA_DIR, 'settings.json');

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return {};
  }
}

let settings = load();

function save() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2), { mode: 0o600 }); // 이 Mac 사용자만 읽을 수 있게
  fs.renameSync(tmp, FILE);
}

export function getSearchAd() {
  const s = settings.searchAd || {};
  return { customerId: s.customerId || '', accessLicense: s.accessLicense || '', secretKey: s.secretKey || '' };
}

export const searchAdReady = () => Object.values(getSearchAd()).every(Boolean);

// 비밀키는 대시보드로 돌려보내지 않고, 앞뒤 몇 글자만 보여준다.
const mask = (v) => (!v ? '' : v.length <= 8 ? '•'.repeat(v.length) : `${v.slice(0, 4)}••••${v.slice(-4)}`);

export function publicSettings() {
  const s = getSearchAd();
  return {
    searchAd: {
      ready: searchAdReady(),
      customerId: s.customerId,
      accessLicense: mask(s.accessLicense),
      secretKey: mask(s.secretKey),
    },
  };
}

// 빈 칸으로 보낸 값은 기존 값을 그대로 둔다 (가려진 키를 다시 입력하지 않아도 되게).
export function updateSearchAd(input = {}) {
  const current = getSearchAd();
  const next = { ...current };
  for (const key of ['customerId', 'accessLicense', 'secretKey']) {
    const v = String(input[key] ?? '').trim();
    if (v) next[key] = v;
  }
  if (next.customerId && !/^\d+$/.test(next.customerId)) throw new Error('CUSTOMER_ID는 숫자만 입력해 주세요.');
  settings = { ...settings, searchAd: next };
  save();
  return publicSettings();
}

export function clearSearchAd() {
  const { searchAd, ...rest } = settings;
  settings = rest;
  save();
  return publicSettings();
}
