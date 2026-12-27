import fs from 'node:fs';
import path from 'node:path';
import { playwright, launchExtras } from './setup.js';
import { ROOT, UPLOAD_DIR } from './paths.js';
import { ICONS } from './cardIcons.js';

// 본문에 넣는 그림 두 장: 제목 그림(후킹 멘트 다음), 총평 그림(한 줄 총평 + 이런 분께 추천, 글 끝).
// 글자와 그림을 HTML로 배치하고 사진 편집과 같은 브라우저로 찍어 JPG로 저장한다
// (AI 이미지 생성이 아니라 글자가 깨지지 않는다).

const PREFIX = 'card-';
const CARD_KEYS = ['title', 'review'];
const CARD_NAMES = { title: '제목 그림', review: '총평 그림' };
// 제목 그림은 제목이 돋보이게 블로그 이름만, 총평 그림에는 인스타 계정도 함께 넣는다
const SIGNATURE = { title: '윤지니의 일상로그', review: '@treasure.hhh  |  윤지니의 일상로그' };
const FONT_DIR = path.join(ROOT, 'assets', 'fonts');

export const isCardId = (id) => String(id || '').startsWith(PREFIX);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const text = (v, max) => String(v ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const lines = (v, count, max) =>
  (Array.isArray(v) ? v : String(v ?? '').split('\n')).map((l) => text(l, max)).filter(Boolean).slice(0, count);

// AI 응답이나 사용자가 고친 값을 그림에 맞게 다듬는다. 꼭 필요한 내용이 없으면 null.
export function normalizeCard(key, raw) {
  if (!raw || typeof raw !== 'object') return null;
  const icon = ICONS[raw.icon] ? raw.icon : 'shop';
  if (key === 'title') {
    const title = lines(raw.title, 2, 30);
    return title.length ? { icon, label: text(raw.label, 24), title, sub: text(raw.sub, 40) } : null;
  }
  const verdict = text(raw.verdict, 60);
  const recommend = lines(raw.recommend, 4, 40);
  const name = text(raw.name, 40);
  return name && verdict && recommend.length ? { icon, name, sub: text(raw.sub, 40), verdict, recommend } : null;
}

let fontCss;
function fonts() {
  if (fontCss) return fontCss;
  const face = (family, file) =>
    ['korean', 'latin'].map((set) => {
      const data = fs.readFileSync(path.join(FONT_DIR, file.replace('*', set))).toString('base64');
      // 영문·숫자는 latin 파일, 나머지는 korean 파일에서 가져온다
      const range = set === 'latin' ? 'unicode-range:U+0000-00FF,U+2013-2014,U+2018-201D,U+2022,U+2026;' : '';
      return `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${data}) format("woff2");${range}}`;
    }).join('');
  fontCss = face('CardTitle', 'gowun-batang-*-700-normal.woff2')
    + face('CardBody', 'gowun-dodum-*-400-normal.woff2')
    + face('CardHand', 'hi-melody-*-400-normal.woff2');
  return fontCss;
}

const art = (icon) => `<svg class="art" viewBox="0 0 460 300"><defs><filter id="pencil" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="wobble"/>
        <feDisplacementMap in="SourceGraphic" in2="wobble" scale="5" result="shape"/>
        <feTurbulence type="fractalNoise" baseFrequency=".6 .14" numOctaves="3" seed="9" result="grain"/>
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .92  1.5 0 0 0 -.8" result="light"/>
        <feComposite in="light" in2="shape" operator="in" result="speck"/>
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 .3  0 0 0 0 .18  0 0 0 0 .1  0 1.3 0 0 -.52" result="dark"/>
        <feComposite in="dark" in2="shape" operator="in" result="stroke"/>
        <feMerge><feMergeNode in="shape"/><feMergeNode in="stroke"/><feMergeNode in="speck"/></feMerge>
      </filter></defs><g filter="url(#pencil)">${ICONS[icon].svg}</g></svg>`;

const BASE_CSS = `
    *{box-sizing:border-box;margin:0}
    body{width:1080px;background:#f3f0ea;-webkit-font-smoothing:antialiased}
    #card{width:1080px;padding:100px 80px 44px;background:#f3f0ea;color:#2b2724;font-family:CardBody,"Apple SD Gothic Neo",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
    h1{font:700 60px/1.25 CardTitle,serif;letter-spacing:-1px}
    .sub{font-size:30px;line-height:1.6;color:#6f6862}
    .label{font:46px/1.1 CardHand,cursive;color:#9b5a3c;-webkit-text-stroke:.9px #9b5a3c}
    .cell{background:#fffefa;border-radius:18px;padding:38px 40px 40px;margin-bottom:20px}
    svg.art{overflow:visible}
    footer{display:flex;justify-content:flex-end;font-size:23px;color:#8c857d}`;

// 제목 그림은 가로로 긴 절반 높이(2:1)
const TITLE_CSS = `
    #card{height:540px;padding:44px 64px 32px;display:flex;flex-direction:column}
    .stage{flex:1;min-height:0;display:flex;align-items:center;gap:28px}
    .head{flex:1;min-width:0}
    .label{font-size:42px}
    h1{font-size:60px;line-height:1.32;margin:18px 0 14px}
    .sub{font-size:28px}
    svg.art{flex:0 0 370px;width:370px;height:242px}`;

const REVIEW_CSS = `
    header{display:flex;align-items:center;gap:36px;min-height:300px;margin-bottom:50px}
    .head{flex:1;min-width:0}
    h1{margin-bottom:22px}
    svg.art{flex:0 0 400px;width:400px;height:270px}
    .verdict{font:700 46px/1.45 CardTitle,serif;letter-spacing:-.5px;margin-top:20px}
    ul{list-style:none;padding:0;margin-top:20px}
    li{display:flex;gap:18px;font-size:36px;line-height:1.45;margin-top:12px}
    li svg{flex:0 0 32px;width:32px;height:32px;margin-top:11px}
    footer{margin-top:58px}`;

const CHECK = '<svg viewBox="0 0 32 32"><path d="M4 17 L13 26 L28 6" fill="none" stroke="#9b5a3c" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function cardHtml(key, c) {
  const body = key === 'title'
    ? `<div class="stage"><div class="head">
       ${c.label ? `<div class="label fit" data-min="32">${esc(c.label)}</div>` : ''}
       <h1>${c.title.map((l) => `<div class="fit" data-min="40">${esc(l)}</div>`).join('')}</h1>
       ${c.sub ? `<div class="sub fit" data-min="24">${esc(c.sub)}</div>` : ''}</div>${art(c.icon)}</div>`
    : `<header><div class="head"><h1 class="fit" data-min="44">${esc(c.name)}</h1>${c.sub ? `<div class="sub fit" data-min="24">${esc(c.sub)}</div>` : ''}</div>${art(c.icon)}</header>
       <div class="cell"><div class="label">한 줄 총평</div><div class="verdict">${esc(c.verdict)}</div></div>
       <div class="cell"><div class="label">이런 분께 추천</div><ul>${c.recommend.map((r) => `<li>${CHECK}<span>${esc(r)}</span></li>`).join('')}</ul></div>`;
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><style>${fonts()}${BASE_CSS}${key === 'title' ? TITLE_CSS : REVIEW_CSS}</style>
    <body><div id="card">${body}<footer>${esc(SIGNATURE[key])}</footer></div></body></html>`;
}

// 브라우저 안에서 실행: 긴 글자는 한 줄에 들어갈 때까지 줄이고, 그래도 길면 두 줄로 둔다.
function fitText() {
  for (const el of document.querySelectorAll('.fit')) {
    const base = parseFloat(getComputedStyle(el).fontSize);
    const min = Number(el.dataset.min);
    el.style.whiteSpace = 'nowrap';
    let size = base;
    while (size > min && el.scrollWidth > el.clientWidth) el.style.fontSize = `${--size}px`;
    if (el.scrollWidth > el.clientWidth) {
      el.style.whiteSpace = 'normal';
      el.style.fontSize = `${Math.max(min, Math.round(base * 0.8))}px`;
    }
  }
  // 두 줄 제목은 작은 쪽 크기에 맞춘다
  const titles = [...document.querySelectorAll('h1 .fit')];
  const size = Math.min(...titles.map((el) => parseFloat(getComputedStyle(el).fontSize)));
  for (const el of titles) el.style.fontSize = `${size}px`;
}

export async function renderCard(key, data) {
  const { chromium } = await playwright();
  const browser = await chromium.launch({ headless: true, ...launchExtras() });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 2 });
    await page.setContent(cardHtml(key, data), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(fitText);
    return await page.locator('#card').screenshot({ type: 'jpeg', quality: 93 });
  } finally {
    await browser.close();
  }
}

export function requireCardKey(key) {
  if (!CARD_KEYS.includes(key)) throw new Error('그림 종류를 알 수 없어요.');
  return key;
}

export function removeCardFile(card) {
  if (card?.path) fs.rmSync(card.path, { force: true });
}

// 그림을 그려서 저장하고, 사진(media)과 같은 모양의 정보를 돌려준다.
// edited: 사용자가 직접 고친 그림이면 true (다시 쓰기를 해도 그대로 둔다)
export async function createCard(post, key, raw, { edited = false } = {}) {
  const data = normalizeCard(key, raw);
  if (!data) return null;
  const jpeg = await renderCard(key, data);
  const dir = path.join(UPLOAD_DIR, post.id);
  fs.mkdirSync(dir, { recursive: true });
  const file = `${PREFIX}${key}-${Date.now()}.jpg`;
  fs.writeFileSync(path.join(dir, file), jpeg);
  removeCardFile(post.cards?.[key]);
  return { id: PREFIX + key, kind: 'image', path: path.join(dir, file), file, originalName: CARD_NAMES[key], note: '', data, edited };
}

// 그림을 정해진 자리에 넣는다. 제목 그림: 후킹 멘트 바로 다음 / 총평 그림: 글자 기본 정보 바로 앞(없으면 맨 끝)
export function placeCards(blocks, cards = {}) {
  const out = blocks.filter((b) => !(b.type === 'media' && isCardId(b.mediaId)));
  const block = (key) => ({ type: 'media', mediaId: PREFIX + key, caption: '' });
  if (cards.title) out.splice(out[0]?.type === 'quote' ? 1 : 0, 0, block('title'));
  if (cards.review) {
    const info = out.findIndex((b) => b.type === 'info');
    out.splice(info < 0 ? out.length : info, 0, block('review'));
  }
  return out;
}

// 글을 쓴 뒤 그림을 만든다. 직접 고친 그림은 그대로 쓰고, 뺀 그림(cardOff)은 다시 만들지 않는다.
export async function createCards(post, log = () => {}) {
  const cards = { ...post.cards };
  for (const key of CARD_KEYS) {
    if (post.cardOff?.[key] || cards[key]?.edited) continue;
    try {
      const card = await createCard(post, key, post.article.cards?.[key]);
      if (card) {
        cards[key] = card;
        log(`${CARD_NAMES[key]}을 만들었어요.`);
      } else {
        removeCardFile(cards[key]);
        delete cards[key];
        log(`${CARD_NAMES[key]}에 넣을 내용이 부족해 건너뛰었어요. 미리보기에서 직접 적어 만들 수 있어요.`);
      }
    } catch (err) {
      log(`${CARD_NAMES[key]}을 만들지 못했어요(건너뜀): ${err.message.split('\n')[0]}`);
    }
  }
  return cards;
}

// 발행에 쓸 전체 사진 목록 (내 사진 + 그림)
export const allMedia = (post) => [...post.media, ...Object.values(post.cards || {}).filter(Boolean)];
