import { isCardId } from './cards.js';

// 글 블록을 네이버 스마트에디터에 붙여넣을 HTML로 변환한다.
// 에디터가 붙여넣기 때 살려주는 서식(굵게, 글자 크기, 색, 정렬) 위주로 만든다.

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
// 네이버 에디터는 서식을 적지 않으면 윗줄(예: 회색 가운데 캡션)의 서식을 이어 쓴다.
// 그래서 모든 줄에 정렬·색·굵기·크기를 빠짐없이 적는다.
const BLACK = '#000000';
const GREEN = '#2e7d5b';
const line = (html, { align = 'left', size = 16, color = BLACK, bold = false } = {}) =>
  `<p style="text-align:${align}"><span style="font-size:${size}px;color:${color};font-weight:${bold ? 'bold' : 'normal'}">${html}</span></p>`;
const blank = line('<br>');
// 사진+설명 묶음이 끝나고 다음 사진·소제목이 시작될 때 넣는 빈 줄 (구분용)
export const GROUP_GAP = 6;

export function blockToHtml(block) {
  switch (block.type) {
    case 'heading':
      return `${blank}${line(esc(block.text), { size: 24, color: GREEN, bold: true })}${blank}`;
    case 'paragraph':
      // 폰에서 읽기 좋게 나눈 줄(\n)을 한 줄씩 넣는다
      return String(block.text ?? '').split('\n').filter((s) => s.trim()).map((s) => line(inline(s.trim()))).join('') + blank;
    case 'gap':
      return blank.repeat(block.lines || GROUP_GAP);
    case 'quote':
      return `${line(`“ ${inline(block.text)} ”`, { align: 'center', size: 19, color: GREEN, bold: true })}${blank}`;
    case 'list':
      return (block.items || []).map((it) => line(`✔ ${inline(it)}`)).join('') + blank;
    case 'info': // 장소 글 맨 끝의 기본 정보 (주소·영업시간·주차·인스타)
      return `${blank}${line(esc(block.title || '📌 기본 정보'), { size: 19, color: BLACK, bold: true })}${blank}`
        + (block.items || []).map((it) => line(esc(it))).join('') + blank;
    case 'divider':
      return `${line('· · ·', { align: 'center', color: '#bbbbbb' })}${blank}`;
    case 'tags':
      return line(esc(block.text), { size: 15, color: GREEN });
    case 'caption':
      return `${line(esc(block.text), { align: 'center', size: 13, color: '#888888' })}${blank}`;
    default:
      return '';
  }
}

export function blockToText(block) {
  if (block.type === 'list') return (block.items || []).map((i) => `✔ ${i}`).join('\n') + '\n\n';
  if (block.type === 'divider') return '· · ·\n\n';
  if (block.type === 'gap') return '\n'.repeat(block.lines || GROUP_GAP);
  if (block.type === 'info') return `${block.title || ''}\n${(block.items || []).join('\n')}\n\n`;
  return String(block.text ?? '').replace(/\*\*(.+?)\*\*/g, '$1') + '\n\n';
}

// 연속된 텍스트 블록은 한 번에 붙여넣고, 사진/동영상에서 끊는다.
export const hashtagLine = (tags = []) =>
  tags.map((t) => `#${String(t).replace(/^#/, '').replace(/\s+/g, '')}`).filter((t) => t.length > 1).join(' ');

// tags를 주면 본문 맨 마지막 줄에 해시태그로 붙인다 (미리보기와 같은 모양).
export function toSegments(blocks, media, tags = []) {
  const byId = new Map(media.map((m) => [m.id, m]));
  const segments = [];
  let text = [];
  const flush = () => {
    if (!text.length) return;
    segments.push({ kind: 'text', html: text.map(blockToHtml).join(''), plain: text.map(blockToText).join('') });
    text = [];
  };
  let afterMedia = false; // 사진 뒤에 설명 글이 이어지는 중
  let textAfterMedia = false;
  const gapBefore = (block) => {
    if (!(afterMedia && textAfterMedia)) return;
    // 앞 문단 끝에 빈 줄 하나, 소제목 앞에도 빈 줄 하나가 이미 있어 그만큼 덜 넣는다 (합쳐서 6줄)
    text.push({ type: 'gap', lines: GROUP_GAP - (block.type === 'heading' ? 2 : 1) });
    afterMedia = textAfterMedia = false;
  };
  for (const block of blocks) {
    if (block.type === 'media') {
      const m = byId.get(block.mediaId);
      if (!m) continue;
      gapBefore(block);
      flush();
      afterMedia = !isCardId(m.id); // 제목·총평 그림 뒤에는 묶음 구분용 빈 줄을 넣지 않는다
      textAfterMedia = false;
      segments.push({ kind: m.kind, media: m });
      if (block.caption) text.push({ type: 'caption', text: block.caption });
    } else {
      if (block.type === 'info') {
        // 기본 정보는 항상 본문과 확실히 떨어지게 빈 줄을 넣는다
        text.push({ type: 'gap', lines: GROUP_GAP - 2 });
        afterMedia = textAfterMedia = false;
      } else if (block.type === 'heading') gapBefore(block);
      else if (afterMedia) textAfterMedia = true;
      text.push(block);
    }
  }
  const line = hashtagLine(tags);
  if (line) text.push({ type: 'tags', text: line });
  flush();
  return segments;
}
