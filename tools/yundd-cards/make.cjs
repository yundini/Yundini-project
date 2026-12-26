// 윤뜨마켓 카드뉴스 만들기: 목록(JSON) → 인스타 피드용 JPG (1080×1350, 4:5)
//
// 사용: node tools/yundd-cards/make.cjs 카드.json 결과폴더
//   카드.json 형식은 옆의 example.json 참고. 사진 경로는 카드.json이 있는 폴더 기준.
//   글이 칸을 넘치면 "넘침" 경고를 내고 종료 코드 1로 끝난다 → 글을 줄여 다시 실행.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { pathToFileURL } = require("url");
const { chromium } = require("playwright");

const [, , specPath, outDir] = process.argv;
if (!specPath || !outDir) {
  console.error("사용: node make.cjs 카드.json 결과폴더");
  process.exit(2);
}
const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));
const base = path.dirname(path.resolve(specPath));
const W = 1080, H = 1350;

// 글꼴은 저장소에 넣지 않고 처음 한 번 구글 폰트 저장소에서 받아 둔다.
const FONTS = {
  "Gowun Batang": "gowunbatang/GowunBatang-Bold.ttf",
  "Gowun Dodum": "gowundodum/GowunDodum-Regular.ttf",
  "Jua": "jua/Jua-Regular.ttf",
};
const fontDir = path.join(os.homedir(), ".cache", "yundd-cards");
fs.mkdirSync(fontDir, { recursive: true });
const fontCss = Object.entries(FONTS).map(([name, file]) => {
  const dst = path.join(fontDir, path.basename(file));
  if (!fs.existsSync(dst)) {
    execFileSync("curl", ["-sSfL", "--retry", "3", "-o", dst + ".part",
      "https://raw.githubusercontent.com/google/fonts/main/ofl/" + file]);
    fs.renameSync(dst + ".part", dst);
  }
  return `@font-face{font-family:"${name}";src:url("${pathToFileURL(dst)}")}`;
}).join("\n");

// 윤뜨마켓 색. ivory=작품·일상, brown=마켓 소식, green=명함과 같은 초록
const THEMES = {
  ivory: { bg: "#F7F4EC", ink: "#26332B", sub: "#5A6B60", accent: "#3E7A5A", line: "#CFC6B3", box: "#FFFFFF" },
  brown: { bg: "#463426", ink: "#F4EBDD", sub: "#D9CBB8", accent: "#9ED3BE", line: "#7F7560", box: "#523F30" },
  green: { bg: "#2F5540", ink: "#F7F4EC", sub: "#D5E0D4", accent: "#F0C063", line: "#6C8B77", box: "#3A634C" },
};
// 제목 글꼴. batang=차분한 감성(기본), jua=귀여운 소품
const TITLE_FONTS = { batang: "Gowun Batang", jua: "Jua" };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const text = (s) => esc(s).replace(/\n/g, "<br>");
const p = (cls, s) => (s ? `<p class="${cls}">${text(s)}</p>` : "");
const file = (f) => {
  const full = path.resolve(base, f);
  if (!fs.existsSync(full)) throw new Error("파일이 없어요: " + full);
  return pathToFileURL(full).href;
};
// 사진: "a.jpg" 또는 {"src":"a.jpg","pos":"30% 50%","zoom":1.4}  (pos=보여 줄 위치, 가로 세로)
const photo = (v, cls = "") => {
  const o = typeof v === "string" ? { src: v } : v;
  const pos = esc(o.pos || "50% 50%");
  return `<div class="ph ${cls}"><img src="${esc(file(o.src))}" style="object-position:${pos};transform-origin:${pos};transform:scale(${Number(o.zoom) || 1})"></div>`;
};

// 쪽 표시: 코바늘 도안의 짧은뜨기 기호(×)를 장수만큼 한 줄로 뜨고, 지금까지 온 만큼 진하게
const stitches = (i, n) => `<div class="stitch">${Array.from({ length: n }, (_, k) =>
  `<svg viewBox="0 0 20 20" class="${k <= i ? "on" : ""}"><path d="M4 4 16 16M16 4 4 16"/></svg>`).join("")}</div>`;

const head = (c) => p("label", c.label) + (c.title ? `<h1>${text(c.title)}</h1>` : "");
// 문구를 사진 안에 넣는 모양 (style: full=사진 꽉 차게, frame=위아래 여백). at=문구 위치 "bottom"(기본)/"top"
const STYLES = ["split", "full", "frame"];
const over = (c, style) => `<div class="over ${style} ${c.at === "top" ? "top" : ""} ${c.type}">${photo(c.photo, "fill")}
  <section>${head(c)}${p("body", c.body)}</section></div>`;
const LAYOUTS = {
  // 표지: 사진 전체 + 아래 색면에 제목
  cover: (c) => `${photo(c.photo, "grow")}<section class="copy cover">${head(c)}${p("body", c.body)}</section>`,
  // 사진 한 장 + 설명
  photo: (c) => `${photo(c.photo, "grow")}<section class="copy">${head(c)}${p("body", c.body)}</section>`,
  // 사진 2~4장 + 설명
  photos: (c) => `<div class="grid grow n${c.photos.length}">${c.photos.map((x) =>
    `<figure>${photo(x)}${x.caption ? `<figcaption>${text(x.caption)}</figcaption>` : ""}</figure>`).join("")}</div>
    <section class="copy">${head(c)}${p("body", c.body)}</section>`,
  // 글만: 이야기, 후기 인용
  text: (c) => `<section class="copy full">${head(c)}${p("body big", c.body)}${p("from", c.from)}</section>`,
  // 정보표: 사이즈·가격·소재, 마켓 날짜·장소
  info: (c) => `<section class="copy full">${head(c)}<dl>${c.rows.map(([k, v]) =>
    `<div><dt>${text(k)}</dt><dd>${text(v)}</dd></div>`).join("")}</dl>${p("body", c.body)}</section>`,
  // 순서가 있는 내용: 제작 과정, 세탁·관리법, 주문 방법
  steps: (c) => `<section class="copy full">${head(c)}<ol>${c.steps.map((s, k) =>
    `<li><b>${k + 1}</b><span>${text(s)}</span></li>`).join("")}</ol>${p("body", c.body)}</section>`,
  // 마지막 장: 로고 + 어디서 만나는지
  end: (c) => `<section class="copy full center">${c.logo ? `<img class="logo" src="${esc(file(c.logo))}">` : `<div class="word">yundd market</div>`}
    ${head(c)}${p("body", c.body)}${(c.where || []).length ? `<div class="where">${c.where.map(([k, v]) =>
    `<div><span>${text(k)}</span><b>${text(v)}</b></div>`).join("")}</div>` : ""}${c.search ? `<div class="shops">${text(c.shops)}</div>
    <div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><b>${text(c.search)}</b><span>검색</span></div>` : ""}</section>`,
};

const css = `${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
body{width:${W}px}
article{width:${W}px;height:${H}px;position:relative;overflow:hidden;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font-family:"Gowun Dodum";word-break:keep-all;overflow-wrap:anywhere}
.grow{flex:1;min-height:0}
.ph{position:relative;overflow:hidden;width:100%}
.ph img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.copy{padding:56px 80px 128px;display:flex;flex-direction:column;gap:22px}
.copy.full{flex:1;min-height:0;justify-content:center;padding-top:88px;gap:32px}
.label{font-size:32px;color:var(--accent)}
h1{font-family:var(--title);font-weight:400;font-size:66px;line-height:1.3;letter-spacing:-.01em}
.cover h1{font-size:92px;line-height:1.2}
.full h1{font-size:74px}
.body{font-size:38px;line-height:1.6;color:var(--sub)}
.body.big{font-size:44px;line-height:1.75;color:var(--ink)}
.from{font-size:34px;color:var(--accent)}
.grid{display:grid;gap:12px}
.n2{grid-template-columns:1fr 1fr}.n3{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}.n3 figure:first-child{grid-row:span 2}.n4{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}
figure{position:relative;min-height:0;display:flex}
figcaption{position:absolute;left:24px;bottom:24px;background:var(--bg);color:var(--ink);font-size:32px;line-height:1.3;padding:10px 22px;border-radius:12px}
dl div{display:flex;gap:32px;align-items:baseline;padding:30px 0;border-bottom:3px dashed var(--line)}
dl div:first-child{border-top:3px dashed var(--line)}
dt{width:190px;flex:none;font-size:34px;color:var(--accent)}
dd{font-size:44px;line-height:1.4}
ol{list-style:none;display:grid;gap:22px}
li{display:flex;gap:30px;align-items:center;background:var(--box);border-radius:24px;padding:30px 36px;font-size:40px;line-height:1.45}
li b{font-family:var(--title);font-weight:400;font-size:52px;color:var(--accent);width:44px;flex:none;text-align:center}
.center{align-items:center;text-align:center}
.logo{height:360px;max-width:640px;object-fit:contain}
.word{font-family:"Jua";font-size:64px;color:var(--accent)}
.over{position:relative;overflow:hidden;width:100%;color:#fff}
.over.full{height:100%}.over.frame{height:1080px;margin-top:135px}
.fill{position:absolute;inset:0}
.over section{position:absolute;left:0;right:0;bottom:0;padding:200px 72px 64px;display:flex;flex-direction:column;gap:18px;background:linear-gradient(to top,rgba(38,26,17,.66),rgba(38,26,17,.42) 55%,rgba(38,26,17,0));text-shadow:0 2px 14px rgba(38,26,17,.45)}
.over.full section{padding-bottom:150px}
.over.top section{bottom:auto;top:0;padding:64px 72px 170px;background:linear-gradient(to bottom,rgba(38,26,17,.62),rgba(38,26,17,.4) 50%,rgba(38,26,17,0))}
.over h1{font-size:72px}.over.cover h1{font-size:96px;line-height:1.2}
.over .label{color:#fff}.over .body{color:#fff;font-size:40px;line-height:1.5}
.over.full::after{content:"";position:absolute;left:0;right:0;bottom:0;height:200px;background:linear-gradient(to top,rgba(38,26,17,.6),rgba(38,26,17,0))}
.credit{justify-content:flex-end}
.onphoto{color:#fff;text-shadow:0 1px 8px rgba(38,26,17,.8)}
.shops{font-size:42px;color:var(--ink)}
.search{display:flex;align-items:center;gap:24px;width:100%;padding:30px 40px;border-radius:999px;background:#fff;color:#26332B}
.search svg{width:52px;height:52px;fill:none;stroke:#3E7A5A;stroke-width:2;stroke-linecap:round}
.search b{font-family:var(--title);font-weight:400;font-size:54px;flex:1;text-align:left}.search span{font-size:36px;color:#3E7A5A}
.where{display:grid;gap:18px;width:100%}
.where div{display:flex;justify-content:space-between;align-items:baseline;gap:24px;padding:26px 36px;background:var(--box);border-radius:24px;text-align:left}
.where span{font-size:34px;color:var(--sub)}.where b{font-weight:400;font-size:42px}
footer{position:absolute;left:80px;right:80px;bottom:52px;display:flex;justify-content:space-between;align-items:center;font-size:28px;color:var(--sub)}
.stitch{display:flex;gap:10px}
.stitch svg{width:26px;height:26px;fill:none;stroke:var(--line);stroke-width:3;stroke-linecap:round}
.stitch .on{stroke:var(--accent)}`;

const n = spec.cards.length;
const cards = spec.cards.map((c, i) => {
  const layout = LAYOUTS[c.type];
  if (!layout) throw new Error(`${i + 1}번 카드 type "${c.type}"은 없어요. 쓸 수 있는 것: ${Object.keys(LAYOUTS).join(", ")}`);
  const themeName = c.theme || spec.theme || "ivory";
  const theme = THEMES[themeName];
  if (!theme) throw new Error(`theme "${themeName}"은 없어요. 쓸 수 있는 것: ${Object.keys(THEMES).join(", ")}`);
  const style = c.style || spec.style || "split";
  if (!STYLES.includes(style)) throw new Error(`style "${style}"은 없어요. 쓸 수 있는 것: ${STYLES.join(", ")}`);
  const inPhoto = style !== "split" && (c.type === "cover" || c.type === "photo");
  const credit = spec.credit || "@yundd_market  |  윤뜨마켓";
  const foot = style === "split"
    ? `<footer>${stitches(i, n)}<span>${esc(spec.handle || "@yundd_market")}</span></footer>`
    : `<footer class="credit ${inPhoto && style === "full" ? "onphoto" : ""}"><span style="white-space:pre">${esc(credit)}</span></footer>`;
  const vars = Object.entries(theme).map(([k, v]) => `--${k}:${v}`).join(";");
  return `<article style="${vars};--title:'${TITLE_FONTS[spec.font] || TITLE_FONTS.batang}'">${inPhoto ? over(c, style) : layout(c)}
    ${foot}</article>`;
});

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  // 장수나 파일 이름이 바뀌어도 예전 카드가 섞이지 않게, 번호로 시작하는 JPG만 비운다.
  for (const f of fs.readdirSync(outDir)) if (/^\d{2}_.*\.jpg$/.test(f)) fs.unlinkSync(path.join(outDir, f));
  const html = path.join(os.tmpdir(), `yundd-cards-${process.pid}.html`);
  fs.writeFileSync(html, `<!DOCTYPE html><meta charset="utf-8"><style>${css}</style>${cards.join("\n")}`);
  const browser = await chromium.launch();
  let bad = 0;
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    await page.goto(pathToFileURL(html).href);
    await page.evaluate(() => document.fonts.ready);
    const els = await page.$$("article");
    for (let i = 0; i < els.length; i++) {
      const name = String(spec.cards[i].name || spec.cards[i].type).replace(/[\s/\\]+/g, "_");
      const f = path.join(outDir, `${String(i + 1).padStart(2, "0")}_${name}.jpg`);
      await els[i].screenshot({ path: f, type: "jpeg", quality: 96 });
      const why = await els[i].evaluate((a) => {
        const box = a.getBoundingClientRect(), foot = a.querySelector("footer").getBoundingClientRect();
        for (const e of a.querySelectorAll("p,h1,dl,ol,.where,.search,.shops,.logo,.word,dd,b")) {
          const r = e.getBoundingClientRect();
          if (r.bottom > foot.top - 8 || r.top < box.top + 40 || r.right > box.right - 40) return "글이 칸을 넘쳐요: " + e.textContent.slice(0, 20);
        }
        const g = a.querySelector(".grow");
        if (g && g.getBoundingClientRect().height < 560) return "글이 많아 사진이 너무 작아요";
        const sec = a.querySelector(".over section");
        if (sec && sec.getBoundingClientRect().height > 760) return "글이 사진을 너무 많이 가려요";
        const broken = [...a.querySelectorAll("img")].find((m) => !m.naturalWidth);
        return broken ? "사진을 열 수 없어요 (HEIC면 JPG로 바꾸세요): " + broken.src : "";
      });
      if (why) bad++;
      console.log(`${f}${why ? "  ⚠️ 넘침/오류 — " + why : ""}`);
    }
  } finally {
    await browser.close();
    fs.unlinkSync(html);
  }
  process.exit(bad ? 1 : 0);
})();
