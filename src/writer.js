import { askClaudeJson } from './claude.js';
import { UPLOAD_DIR } from './paths.js';
import { ICONS } from './cardIcons.js';
import { isCardId } from './cards.js';

const sourceDigest = (sources, bodyChars) =>
  sources
    .map((s) => `[${s.id}] (${s.type === 'news' ? '뉴스' : '블로그'}) ${s.title}\n${s.body.slice(0, bodyChars)}`)
    .join('\n\n---\n\n');

// 네이버에서 모은 실제 검색어(자동완성·연관검색어)와 상위 블로그 제목
function keywordSection(post) {
  const { autocomplete = [], related = [] } = post.keywords || {};
  const blogTitles = post.sources.filter((s) => s.type === 'blog').map((s) => `- ${s.title}`);
  const lines = [];
  if (autocomplete.length) lines.push(`네이버 자동완성 검색어: ${autocomplete.join(', ')}`);
  if (related.length) lines.push(`네이버 연관검색어: ${related.join(', ')}`);
  const volumes = (post.keywords?.volumes || []).filter((v) => v.total != null);
  if (volumes.length) {
    const rows = [...volumes].sort((a, b) => b.total - a.total).slice(0, 25)
      .map((v) => `- ${v.keyword}: 월 ${v.total}회 (모바일 ${v.mobile}${v.competition ? `, 경쟁 ${v.competition}` : ''})`);
    lines.push(`네이버 월간 검색량 (검색광고 API 실측):\n${rows.join('\n')}\n` +
      '→ 검색량이 너무 적은(월 100회 미만) 말은 메인 키워드로 피하고, 경쟁이 "높음"인 아주 큰 키워드보다는 검색량이 적당하면서 구체적인 키워드를 메인으로 골라줘.');
  }
  const { search = [], shopping, advisor = [] } = post.keywords?.trends || {};
  const trends = [];
  if (search.length) trends.push(`데이터랩 검색 추이 (최근 7일, 그 전 7일과 비교): ${search.map((s) => `${s.keyword} ${s.change > 0 ? '+' : ''}${s.change}%`).join(', ')}`);
  if (shopping) trends.push(`데이터랩 쇼핑 인기검색어 (${shopping.category}): ${shopping.keywords.join(', ')}`);
  for (const g of advisor) trends.push(`크리에이터 어드바이저 검색 유입 트렌드 (${g.category}): ${g.items.map((i) => i.keyword + (i.up ? `(▲${i.up})` : '')).join(', ')}`);
  if (trends.length) {
    lines.push(`지금 뜨는 검색어:\n${trends.join('\n')}\n` +
      '→ 이 글의 제품·장소·경험과 **실제로 관련 있는 것만** 키워드와 해시태그에 활용해. 검색량이 비슷하면 오르는 말을 골라. 인기 있어도 글과 무관한 말은 절대 넣지 마.');
  }
  if (blogTitles.length) lines.push(`검색 상위 블로그 글 제목:\n${blogTitles.join('\n')}`);
  return lines.length
    ? lines.join('\n')
    : '수집된 검색어 자료가 없어. 관심분야와 글감을 보고 사람들이 실제로 검색창에 칠 만한 말을 직접 추려줘.';
}

// AI가 줄바꿈을 빼먹은 긴 문단은 문장 끝에서 줄을 바꿔 폰에서 읽기 좋게 만든다.
function mobileLines(text) {
  const t = String(text || '').trim();
  if (t.includes('\n') || t.length <= 40) return t;
  return t.replace(/([.!?…~])\s+(?=\S)/g, '$1\n');
}

// 1단계: 수집한 뉴스·블로그에서 블로그 글감을 3~5개 추천받는다.
export async function suggestTopics(post) {
  const prompt = `너는 네이버 블로그 콘텐츠 기획자야.
관심분야: ${post.interest}
${post.memo ? `블로그 주인의 메모: ${post.memo}\n` : ''}${post.media.length ? `블로그 주인이 직접 찍은 사진/동영상이 ${post.media.length}개 있어. 파일 설명: ${post.media.map((m) => m.note || m.originalName).join(', ')}\n` : ''}
이 블로그는 네이버 **검색 유입**이 대부분이야. 아래 최근 뉴스와 인기 블로그 글, 실제 검색어를 보고
사람들이 지금 검색창에 많이 칠 만한 블로그 글감 3~5개를 추천해줘.
블로그 주인의 메모와 사진이 있다면 그와 잘 어울리는 글감을 우선해줘.

[실제 검색어]
${keywordSection(post)}

[자료]
${post.sources.length ? sourceDigest(post.sources, 700) : '(수집된 자료 없음 — 블로그 주인의 메모와 사진을 바탕으로 정해줘)'}

글감마다 검색 키워드를 정해줘:
- keyword(메인 키워드): 검색창에 실제로 칠 법한 2~4단어 검색어 하나. 너무 넓은 한 단어(예: "여행")보다 구체적인 검색어(예: "제주 가을 여행 코스")가 좋아.
- subKeywords(세부 키워드): 같이 검색될 만한 롱테일 검색어 3~5개 (예: "제주 가을 여행 옷차림", "제주 억새 명소")
- 위 실제 검색어 중 글감과 맞는 것을 우선 활용해.
- 단, 메모에 체험단·협찬 가이드로 정해진 제목 키워드·본문 키워드가 있으면 그걸 keyword/subKeywords로 그대로 써.

마지막으로 글감 중 **가장 추천하는 하나**를 골라줘 (pick):
- index: topics에서 몇 번째인지 (0부터)
- reason: 왜 이 글감인지 검색을 잘 모르는 사람도 바로 알 수 있는 쉬운 말 한 문장, 50자 안쪽, 해요체. "롱테일", "유입" 같은 어려운 말은 쓰지 마
- 고르는 순서: ① 메모·사진의 실제 경험과 잘 맞는지 ② 메인 키워드 검색량이 너무 적지 않은지 ③ 최근 검색이 늘고 있는지. 검색량이 커도 경험과 안 맞으면 고르지 마

다른 설명 없이 아래 JSON 형식으로만 답해:
{"pick":{"index":0,"reason":"..."},"topics":[{"title":"글 제목 후보(메인 키워드를 앞쪽에)","keyword":"메인 키워드","subKeywords":["세부 키워드"],"angle":"어떤 관점/내용으로 쓸지 한두 문장","why":"왜 지금 이 글감이 좋은지(검색 수요 포함)","sourceIds":["n1","b2"]}]}`;
  const json = await askClaudeJson(prompt);
  if (!Array.isArray(json.topics) || !json.topics.length) throw new Error('AI가 글감을 추천하지 못했어요.');
  const best = json.topics[Number(json.pick?.index)];
  if (best && json.pick.index != null) {
    best.recommended = true;
    best.recommendReason = String(json.pick.reason || '').trim();
  }
  return json.topics;
}

const BLOCK_SCHEMA = `블록 종류:
- {"type":"heading","text":"소제목"}
- {"type":"paragraph","text":"문단. 강조할 부분은 **굵게** 표시 가능. 폰에서 읽기 좋게 한두 문장마다 \\n으로 줄을 바꾸고, 긴 문장은 의미가 끊기는 곳에서 한 번 더 \\n. 한 문단은 2~4줄."}
- {"type":"quote","text":"핵심 요약이나 인상적인 한 줄"}
- {"type":"list","items":["항목1","항목2"]}
- {"type":"media","mediaId":"m1","caption":"사진 설명(짧게, 선택)"}
- {"type":"divider"}`;

function mediaSection(post) {
  if (!post.media.length) return '블로그 주인이 첨부한 사진/동영상은 없어. media 블록은 쓰지 마.';
  const lines = post.media.map((m) => {
    const note = m.note ? ` / 주인 메모: ${m.note}` : '';
    return m.kind === 'image'
      ? `- ${m.id}: 사진 파일 ${m.path}${note}`
      : `- ${m.id}: 동영상 (${m.originalName})${note} — 동영상은 네가 볼 수 없으니 메모와 파일명을 참고해 배치해`;
  });
  return `블로그 주인이 직접 찍은 사진/동영상 (가장 우선해서 사용해야 해):
${lines.join('\n')}

사진은 Read 도구로 파일을 직접 열어서 보고,
1) 글 주제와 어울리는지 판단하고 (흐리거나, 개인정보가 보이거나, 주제와 무관하면 제외)
2) 어울리는 사진은 내용에 맞는 위치에 media 블록으로 배치해.
   순서는 항상 **사진(media 블록) 먼저 → 그 사진을 설명하는 문단은 바로 뒤에**.
   독자가 사진을 먼저 보고 아래 설명을 읽도록, 사진 내용을 말하는 문단을 사진보다 앞에 두지 마.
   "아래 사진처럼", "다음 사진을 보면" 같은 말 대신 "사진처럼", "보시는 것처럼"으로 써.
3) 블로그 주인은 가로 사진을 선호해. 세로 사진은 가로(4:3)로 잘라 쓸지 판단해서 mediaReview에 적어:
   - "orientation": "landscape" = 가로로 자르기, "keep" = 그대로 (이미 가로 사진이면 "keep")
   - 세로 사진은 기본적으로 "landscape". 단, 잘랐을 때 사람 전신·제품 전체처럼 꼭 필요한 부분이 잘리면 "keep"
   - "focusY": 가로로 자를 때 남길 부분의 세로 중심 (0 = 맨 위, 0.5 = 가운데, 1 = 맨 아래). 주인공(사람 얼굴, 제품, 간판 등)이 가운데 오도록
   - "rotate": 사진이 옆으로 눕거나 뒤집혀 보이면 바로 서도록 시계 방향으로 돌릴 각도 (90, 180, 270). 정상이면 0
동영상은 블로그 주인이 올린 것이므로 제외하지 말고 적절한 위치에 배치해.`;
}

// 장소(카페·식당·전시 등) 리뷰면 웹 검색으로 주소·영업시간·주차·인스타그램을 찾는다.
// 제품 리뷰면 가격·용량·구매처를 찾아 product에 담는다. 둘 다 아니면 { isPlace: false, product: null }.
export async function findPlaceInfo(post) {
  const topic = post.topic || {};
  const prompt = `너는 네이버 블로그 리뷰 글의 사실 확인 담당이야.
아래 글이 특정 장소(카페, 식당, 술집, 빵집, 전시장, 팝업스토어, 매장, 병원·피부과, 숙소, 체험 공간 등)를 리뷰하는 글인지 먼저 판단해.
장소 글이 아니라 특정 제품을 리뷰하는 글이면 isPlace는 false로 하고 product를 채워. 특정 장소도 제품도 없는 글이면 {"isPlace":false,"product":null} 만 답해.

관심분야: ${post.interest}
글감: ${topic.title || ''} ${topic.angle || ''}
${post.memo ? `블로그 주인의 메모: ${post.memo}\n` : ''}${post.media.length ? `사진 설명: ${post.media.map((m) => m.note || m.originalName).join(', ')}\n` : ''}
장소 글이면 WebSearch·WebFetch로 그 장소를 찾아(네이버 플레이스, 카카오맵, 구글 지도, 공식 인스타그램·홈페이지를 우선) 아래를 채워:
- name: 정확한 상호 (지점명 포함)
- address: 도로명 주소
- hours: 영업시간. 요일별로 다르면 "월~금 11:00~21:00 / 토·일 10:00~22:00 (화요일 휴무)"처럼 한 줄로, 라스트오더·브레이크타임이 있으면 덧붙이기. 전시는 운영 기간도
- parking: 주차 가능 여부와 조건 (예: "건물 내 주차 2시간 무료", "주차 불가, 근처 공영주차장 이용")
- instagram: 공식 인스타그램 계정 @아이디 (없으면 "")
제품 글이면 WebSearch·WebFetch로 공식 판매처를 확인해 product를 채워:
- name: 정확한 제품 이름
- price: 가격 (정가·할인가가 다르면 짧게 함께)
- volume: 용량·구성 (예: "100g x 10봉")
- seller: 구매처 (예: "공식 스마트스토어, 쿠팡")
- extras: 이 제품을 살 때 꼭 궁금해할 정보만 0~3개, {"label":"짧은 이름","value":"내용"}.
  예: 화장품은 피부 타입·사용 순서, 반려동물 제품은 급여 대상·급여량, 식품은 조리법·보관, 전자·생활용품은 크기·호환 기기·구성품. 확인된 것만 넣고 없으면 []
규칙:
- 블로그 주인의 메모에 적힌 정보가 있으면 그게 우선이야
- 메모의 체험단 가이드에 가격을 적지 말라는 조건이 있으면 price를 "언급 금지"로 적어
- 찾지 못했거나 확실하지 않은 칸은 지어내지 말고 "" 로 둬
- 같은 이름의 다른 지점과 헷갈리지 않게 메모·사진의 지역을 확인해

다른 설명 없이 아래 JSON 형식으로만 답해:
{"isPlace":true,"name":"...","address":"...","hours":"...","parking":"...","instagram":"@..."}
또는 {"isPlace":false,"product":{"name":"...","price":"...","volume":"...","seller":"...","extras":[{"label":"...","value":"..."}]}}`;
  const json = await askClaudeJson(prompt, { allowedTools: ['WebSearch', 'WebFetch'] });
  const pick = (v) => String(v || '').trim();
  if (!json.isPlace) {
    const p = json.product;
    return {
      isPlace: false,
      product: p && pick(p.name)
        ? {
            name: pick(p.name), price: pick(p.price), volume: pick(p.volume), seller: pick(p.seller),
            extras: (Array.isArray(p.extras) ? p.extras : [])
              .map((x) => ({ label: pick(x?.label), value: pick(x?.value) })).filter((x) => x.label && x.value).slice(0, 3),
          }
        : null,
    };
  }
  const insta = pick(json.instagram).replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
  return {
    isPlace: true,
    name: pick(json.name),
    address: pick(json.address),
    hours: pick(json.hours),
    parking: pick(json.parking),
    instagram: insta && !insta.startsWith('@') ? `@${insta}` : insta,
  };
}

// 장소 글 맨 끝에 항상 같은 모양으로 붙이는 기본 정보
export function placeInfoBlock(info) {
  const v = (s) => s || '(확인 필요)';
  return {
    type: 'info',
    title: `📌 ${info.name || '매장'} 기본 정보`,
    items: [
      `⏰ 영업시간 : ${v(info.hours)}`,
      `🚗 주차 : ${v(info.parking)}`,
      `📍 주소 : ${v(info.address)}`,
      `📷 인스타그램 : ${v(info.instagram)}`,
    ],
  };
}

// 제품 글 맨 끝에 붙이는 기본 정보 (가격·용량·구매처는 항상, 나머지는 제품에 맞는 것만)
export function productInfoBlock(p) {
  const v = (s) => s || '(확인 필요)';
  return {
    type: 'info',
    title: `📌 ${p.name} 기본 정보`,
    items: [
      ...(p.price === '언급 금지' ? [] : [`💰 가격 : ${v(p.price)}`]),
      `📦 용량·구성 : ${v(p.volume)}`,
      `🛒 구매처 : ${v(p.seller)}`,
      ...p.extras.map((x) => `✔ ${x.label} : ${x.value}`),
    ],
  };
}

// 2단계: 선택한 글감으로 사진을 검토하고 블로그 글을 쓴다.
export async function writeArticle(post, { feedback } = {}) {
  const topic = post.topic;
  const related = topic.sourceIds?.length ? post.sources.filter((s) => topic.sourceIds.includes(s.id)) : [];
  const refs = related.length ? related : post.sources;

  const previous = feedback && post.article
    ? `\n이전에 쓴 글(JSON):\n${JSON.stringify({ title: post.article.title, blocks: post.article.blocks.filter((b) => !isCardId(b.mediaId)) })}\n\n블로그 주인의 수정 요청: ${feedback}\n위 요청을 반영해서 글을 다시 써줘.\n`
    : '';

  const keywordPlan = topic.keyword
    ? `메인 키워드: ${topic.keyword}\n세부 키워드: ${(topic.subKeywords || []).join(', ') || '(직접 골라줘)'}`
    : '메인 키워드와 세부 키워드는 아직 없어. 아래 실제 검색어와 글감을 보고 네가 정해줘.';

  const prompt = `너는 네이버 블로그를 운영하는 친근하고 믿음직한 블로거야.
아래 글감과 참고 자료를 바탕으로 **완전히 새로운** 블로그 글을 써줘.
이 블로그는 네이버 **검색 유입**이 대부분이라, 검색에 잘 걸리도록 단어를 고르는 게 중요해.

[글감]
제목 후보: ${topic.title}
방향: ${topic.angle}
관심분야: ${post.interest}

[검색 키워드]
${keywordPlan}
※ 블로그 주인의 메모에 체험단·협찬 가이드(꼭 넣을 키워드, 제목 키워드, 반복 횟수, 글자 수, 매장 위치·이벤트 안내 등)가 있으면
  그 조건이 아래 모든 규칙보다 **우선**이야. 지정된 제목 키워드를 메인 키워드로 쓰고, 지정된 횟수·분량을 꼭 지켜.

${post.placeInfo?.isPlace ? `[장소 기본 정보] — 사실 확인용. 글 맨 끝에 앱이 영업시간·주차·주소·인스타그램을 정해진 모양으로 자동으로 붙이니,
본문에 이 정보를 목록으로 다시 나열하지 마 (주차가 편했다 같은 경험 이야기는 자연스럽게 써도 돼)
${JSON.stringify(post.placeInfo)}

` : ''}${post.placeInfo?.product ? `[제품 기본 정보] — 사실 확인용. 글 맨 끝에 앱이 정해진 모양으로 자동으로 붙이니, 본문에 목록으로 다시 나열하지 마
${JSON.stringify(post.placeInfo.product)}

` : ''}[실제 검색어 자료]
${keywordSection(post)}
${post.memo ? `블로그 주인의 메모(경험/의견, 적극 반영): ${post.memo}\n` : ''}
[참고 자료] — 사실 확인용이야. 문장을 그대로 베끼지 말고, 여러 자료를 종합해 내 말로 다시 써.
${sourceDigest(refs, 2500)}

[사진/동영상]
${mediaSection(post)}

[글쓰기 규칙]
- 분량: 공백 포함 1,500~2,500자
- 말투: 편안한 존댓말(~해요체), 블로그 주인이 직접 경험하고 쓴 것처럼 자연스럽게
- 구성: 후킹 멘트(hook) → 도입(공감/궁금증 유발) → 소제목 3~5개로 나눈 본문 → 마무리(요약 + 한마디)

[후킹 멘트(hook) 규칙] — 글 맨 처음, 제목 바로 아래에 크게 들어가는 **짧은 한 문장**이야
- 이 블로그는 **리뷰·후기** 블로그야. 직접 써 본 사람만 말할 수 있는 **반응·변화·결과 하나**만 콕 집어서
  "이거 진짜 좋은가 보다" 하고 바로 끌리게 써
- **한 문장, 공백 포함 15~30자.** 설명을 덧붙이지 말고 포인트 하나만. 쉼표로 이어 붙이지 마
- 무엇에 대한 글인지 드러나게 제품·주제 이름을 짧게 넣기
- **기준 예시(블로그 주인이 고른 딱 좋은 느낌): "한 봉지가 사흘 만에 끝났어요"**
  → 결과 하나를 숫자·장면으로 짧게 보여 줘서 "그 정도야?" 싶게 만드는 것. 이 길이와 느낌에 맞춰
- 비슷한 예: "오리 사료에 얼굴을 파묻었어요", "충전하면서 USB까지 한 번에"
  나쁜 예(너무 김): "닭고기만 먹던 아이들이 처음 먹는 오리 생육사료에 얼굴을 파묻고 정신없이 먹었어요"
- "정말 좋아요", "강력 추천" 같은 뻔한 말만으로 끝내지 마
- 블로그 주인의 메모·사진에 근거가 있는 내용만. 없는 경험이나 효과를 지어내지 마
- 이모지·물음표 금지
- hook은 JSON의 "hook"에만 적고, blocks에는 다시 넣지 마 (앱이 자동으로 맨 위에 넣어)
- 가독성: 대부분 **폰으로** 읽어. paragraph 안에서 한두 문장마다 줄바꿈(\\n)을 넣고,
  한 줄이 25자를 넘는 긴 문장은 의미가 끊기는 곳(쉼표, "~해서", "~인데" 뒤 등)에서 한 번 더 \\n.
  예: "처음 줬는데\\n냄새부터 한참 맡더라고요.\\n그러더니 그릇에 얼굴을 파묻었어요."
  한 문단은 2~4줄. 핵심은 **굵게**, 필요하면 목록과 인용구 사용
- 사진·동영상은 설명하는 문단보다 **먼저** 배치: [소제목] → [사진] → [그 사진 설명 문단] 순서
- 참고 자료에 없는 수치나 사실을 지어내지 마

[검색 유입 규칙]
- 제목: 메인 키워드를 **맨 앞쪽에** 그대로 넣고, 세부 키워드 하나를 자연스럽게 덧붙여 25~35자. 특수문자·이모지 남발 금지
- **지역 말머리**: 특정 장소·지역이 있는 글(맛집, 카페, 가게, 병원, 여행지, 체험 등)이면 제목 맨 앞에 [시·도/동네.역] 말머리를 붙여
  형식: "[서울/군자동.군자역] 메인 키워드가 들어간 제목"  예: "[서울/성수동.성수역] 성수 카페 추천, 루프탑 뷰 맛집"
  - 시·도는 "서울", "경기", "부산"처럼 짧게. 동네는 동 이름. 가까운 지하철역이 있으면 ".○○역"을 붙이고, 없으면 "[제주/애월읍]"처럼 역 없이
  - 메모·사진·자료로 확인되는 지역만 써. 확실하지 않은 동네나 역은 지어내지 말고 아는 부분만 (예: "[서울/군자동]")
  - 지역과 상관없는 글(온라인으로 산 제품 리뷰 등)에는 말머리를 붙이지 마
  - 25~35자는 말머리를 뺀 메인 제목 길이야
- 첫 문단(도입 2~3문장 안)에 메인 키워드를 그대로 한 번 넣기
- 본문 전체에 메인 키워드를 띄어쓰기까지 똑같이 4~6번, 세부 키워드는 각각 1~2번. 같은 문단에 반복하지 말고 고르게, 읽을 때 어색하지 않게
- 소제목 3~5개 중 2개 이상에 메인/세부 키워드를 넣기 (사람들이 궁금해하는 질문형도 좋아, 예: "○○ 가격은 얼마?")
- 검색하는 사람이 바로 찾는 정보(가격, 위치, 장단점, 방법, 추천 대상 등)를 구체적인 단어로 적기. "이것", "여기"처럼 흐릿한 말보다 이름을 직접 쓰기
- 사진 설명(caption)에도 키워드를 자연스럽게 섞기
- 마무리 문단에 메인 키워드를 한 번 더 넣어 요약
- 태그(해시태그) 10~15개, # 없이, 띄어쓰기 없이 붙여서:
  메인 키워드 → 세부 키워드(롱테일) → 연관 검색어 → 지역·상황·대상 키워드 순서로.
  "일상", "소통", "맞팔"처럼 글과 무관한 태그나 같은 말 반복은 빼
- seo.tip: 이 글이 검색에 더 잘 걸리려면 블로그 주인이 해 볼 만한 것 한두 문장 (예: 직접 찍은 사진 추가, 가격 정보 보완)

[본문 그림(cards) 규칙] — 앱이 이 내용으로 그림 두 장을 그려 넣어. blocks에는 다시 넣지 마
- cards.title: 후킹 멘트 바로 다음에 들어가는 제목 그림
  - label: 짧은 분류 한 줄, 14자 안쪽. 장소는 "성수동 · 성수역", 제품은 "고양이 간식 · 솔직 후기"처럼
  - title: 글 제목을 지역 말머리 없이 두 줄로 나눈 배열. 한 줄에 12자 안쪽, 메인 키워드 포함
  - sub: 글 분위기를 담은 한마디, 18자 안쪽 (후킹 멘트와 다른 말)
- cards.review: 글 끝에 들어가는 총평 그림
  - name: 상호나 제품 이름, sub: 짧은 설명 15자 안쪽
  - verdict: **한 줄 총평**. 써 본 느낌을 솔직하게 한 문장, 35자 안쪽
  - recommend: **이런 분께 추천** 3개. 구체적인 상황으로 "~한 분", 각 24자 안쪽
- 메모·사진·본문에 근거가 있는 내용만 쓰고, 없는 경험이나 효과를 지어내지 마. 메모에 "내돈내산"이라고 없으면 그 말을 쓰지 마
- icon(두 그림 같은 것): 가장 잘 어울리는 하나 — ${Object.entries(ICONS).map(([id, v]) => `${id}(${v.label})`).join(', ')}
${previous}
${BLOCK_SCHEMA}

다른 설명 없이 아래 JSON 형식으로만 답해:
{"title":"...","hook":"후킹 멘트","seo":{"mainKeyword":"메인 키워드","subKeywords":["세부 키워드"],"tip":"..."},"tags":["..."],"mediaReview":[{"id":"m1","use":true,"reason":"판단 이유","orientation":"landscape","focusY":0.4,"rotate":0}],"cards":{"title":{"icon":"cafe","label":"...","title":["첫 줄","둘째 줄"],"sub":"..."},"review":{"icon":"cafe","name":"...","sub":"...","verdict":"...","recommend":["...","...","..."]}},"blocks":[...]}`;

  const json = await askClaudeJson(prompt, {
    allowedTools: post.media.some((m) => m.kind === 'image') ? ['Read'] : [],
    addDirs: [UPLOAD_DIR],
  });

  if (!json.title || !Array.isArray(json.blocks) || !json.blocks.length) {
    throw new Error('AI가 쓴 글의 형식이 올바르지 않아요.');
  }
  const mediaIds = new Set(post.media.map((m) => m.id));
  json.blocks = json.blocks.filter((b) => b.type !== 'media' || mediaIds.has(b.mediaId));
  json.tags = [...new Set((json.tags || []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '').trim()).filter(Boolean))].slice(0, 15);
  const seo = json.seo || {};
  json.seo = {
    mainKeyword: String(seo.mainKeyword || topic.keyword || '').trim(),
    subKeywords: (Array.isArray(seo.subKeywords) ? seo.subKeywords : topic.subKeywords || []).map((k) => String(k).trim()).filter(Boolean),
    tip: String(seo.tip || '').trim(),
  };
  json.mediaReview = json.mediaReview || [];
  json.blocks = json.blocks.map((b) => (b.type === 'paragraph' ? { ...b, text: mobileLines(b.text) } : b));
  // 후킹 멘트는 항상 글 맨 처음(제목 바로 아래)에 인용구로 넣는다
  const hook = String(json.hook || '').trim();
  if (hook) {
    const same = (t) => String(t || '').replace(/[\s“”"*]/g, '') === hook.replace(/[\s“”"*]/g, '');
    json.blocks = [{ type: 'quote', text: hook }, ...json.blocks.filter((b) => !(b.type === 'quote' && same(b.text)))];
  }
  // 장소·제품 글이면 맨 끝에 글자로 된 기본 정보를 붙인다
  json.blocks = json.blocks.filter((b) => b.type !== 'info');
  if (post.placeInfo?.isPlace) json.blocks.push(placeInfoBlock(post.placeInfo));
  else if (post.placeInfo?.product) json.blocks.push(productInfoBlock(post.placeInfo.product));
  return json;
}
