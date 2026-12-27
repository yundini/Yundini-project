// 기본 정보 카드 오른쪽 위에 들어가는 색연필 느낌 그림들 (viewBox 0 0 460 300).
// 모두 직접 그린 단순한 모양이고, 색연필 질감은 infoCard.js의 필터가 입힌다.

const LINE = 'stroke="#4a3b32" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const shadow = (cx, cy, rx) =>
  `<g stroke="#b9b2a8" stroke-width="2.5" stroke-linecap="round">${[0, 1, 2, 3].map((i) =>
    `<path d="M${cx - rx + i * 14} ${cy + i * 5} L${cx + rx - i * 10} ${cy - 3 + i * 5}"/>`).join('')}</g>`;
const steam = (x, y) => `<path d="M${x} ${y} q-14 -18 0 -36 t0 -36" fill="none" stroke="#b9a999" stroke-width="5" stroke-linecap="round"/>`;

export const ICONS = {
  sushi: {
    label: '초밥·일식',
    svg: `${shadow(350, 212, 95)}${shadow(160, 282, 150)}
      <path d="M262 92 L438 92 L430 212 Q350 226 270 212 Z" fill="#3f5148" ${LINE}/>
      ${[[290, 72], [335, 62], [385, 64], [420, 78], [312, 92], [360, 88], [402, 96]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="31" ry="21" fill="#e5a443" stroke="#a86f24" stroke-width="3"/>`).join('')}
      <path d="M48 222 Q46 278 160 280 Q276 278 272 222 Z" fill="#fffdf6" ${LINE}/>
      ${[[80, 245], [110, 262], [140, 246], [170, 264], [200, 247], [230, 260], [100, 236], [165, 236], [235, 240]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="12" ry="6" transform="rotate(${i * 37} ${x} ${y})" fill="none" stroke="#cfc6b6" stroke-width="2.5"/>`).join('')}
      <path d="M14 226 Q40 128 160 126 Q280 130 306 226 Q290 246 262 226 Q160 190 58 228 Q28 246 14 226 Z" fill="#ec8a5b" stroke="#b85c34" stroke-width="3"/>
      ${['M70 160 Q96 180 98 208', 'M116 138 Q142 164 140 198', 'M166 130 Q192 160 188 200', 'M216 140 Q238 168 232 210', 'M258 164 Q274 188 268 222'].map((d) => `<path d="${d}" fill="none" stroke="#fbe0cf" stroke-width="7" stroke-linecap="round"/>`).join('')}`,
  },
  cafe: {
    label: '카페·커피',
    svg: `${shadow(200, 268, 170)}${steam(170, 92)}${steam(220, 92)}
      <ellipse cx="195" cy="256" rx="150" ry="20" fill="#f3e6d3" ${LINE}/>
      <path d="M300 140 Q372 136 362 184 Q350 222 286 214" fill="none" stroke="#c98d63" stroke-width="16"/>
      <path d="M88 116 L302 116 Q300 244 236 250 L154 250 Q90 244 88 116 Z" fill="#dca57c" ${LINE}/>
      <ellipse cx="195" cy="116" rx="107" ry="22" fill="#7a4f35" ${LINE}/>
      <path d="M195 128 C150 112 168 98 195 108 C222 98 240 112 195 128 Z" fill="#f5e3cb"/>
      <g transform="rotate(-24 400 238)"><ellipse cx="400" cy="238" rx="26" ry="17" fill="#8a5a3c" ${LINE}/><path d="M376 238 Q400 230 424 238" fill="none" stroke="#4a3b32" stroke-width="3"/></g>`,
  },
  bakery: {
    label: '빵·디저트',
    svg: `${shadow(230, 268, 170)}
      <path d="M130 170 L330 170 L304 268 L156 268 Z" fill="#e7a9a0" ${LINE}/>
      ${[165, 200, 235, 270, 300].map((x) => `<path d="M${x} 176 L${232 + (x - 232) * 0.76} 262" stroke="#c47d74" stroke-width="4"/>`).join('')}
      <path d="M108 172 Q96 128 148 122 Q150 74 208 80 Q238 44 282 80 Q330 82 322 126 Q364 134 350 172 Q230 196 108 172 Z" fill="#fbeedb" ${LINE}/>
      <path d="M150 140 Q210 162 300 134 M190 100 Q230 116 274 98" fill="none" stroke="#dcc3a0" stroke-width="5" stroke-linecap="round"/>
      <path d="M232 64 Q206 24 236 20 Q268 22 244 64 Z" fill="#d9574a" ${LINE}/><path d="M238 22 Q250 2 270 8" fill="none" stroke="#5d7a4a" stroke-width="5" stroke-linecap="round"/>`,
  },
  meal: {
    label: '한식·밥집',
    svg: `${shadow(220, 272, 170)}${steam(170, 84)}${steam(230, 76)}${steam(286, 84)}
      <path d="M84 142 Q98 92 228 88 Q358 92 370 142 Z" fill="#fffdf6" ${LINE}/>
      ${[[150, 124], [186, 108], [222, 122], [258, 106], [296, 124], [330, 130], [120, 134]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="13" ry="6" transform="rotate(${i * 41} ${x} ${y})" fill="none" stroke="#cfc6b6" stroke-width="2.5"/>`).join('')}
      <path d="M66 140 L388 140 Q382 246 290 264 L166 264 Q74 246 66 140 Z" fill="#7f9c8a" ${LINE}/>
      <path d="M80 170 Q226 190 376 170" fill="none" stroke="#e8efe6" stroke-width="7"/>
      <path d="M404 74 L426 262 M436 74 L442 262" stroke="#a7683f" stroke-width="10" stroke-linecap="round"/>`,
  },
  noodle: {
    label: '면·분식',
    svg: `${shadow(220, 272, 170)}
      <path d="M250 150 L396 24 M270 156 L424 44" stroke="#a7683f" stroke-width="10" stroke-linecap="round"/>
      <ellipse cx="222" cy="146" rx="164" ry="36" fill="#e9a15c" ${LINE}/>
      ${[0, 1, 2, 3, 4].map((i) => `<path d="M${100 + i * 12} ${146 + i * 4} Q${160 + i * 10} ${112 + i * 9} ${220 + i * 6} ${144 + i * 4} T${326 - i * 6} ${142 + i * 5}" fill="none" stroke="#fbe7b2" stroke-width="7" stroke-linecap="round"/>`).join('')}
      <ellipse cx="150" cy="134" rx="32" ry="17" fill="#fffdf6" ${LINE}/><ellipse cx="152" cy="134" rx="15" ry="9" fill="#efab35"/>
      <path d="M58 150 Q222 216 386 150 Q380 250 288 266 L160 266 Q66 250 58 150 Z" fill="#c9614c" ${LINE}/>
      <path d="M78 190 Q222 236 366 190" fill="none" stroke="#f8e2cf" stroke-width="7"/>`,
  },
  meat: {
    label: '고기·구이',
    svg: `${shadow(226, 272, 180)}${steam(130, 86)}${steam(330, 86)}
      <ellipse cx="226" cy="190" rx="190" ry="68" fill="#6b625c" ${LINE}/><ellipse cx="226" cy="180" rx="172" ry="56" fill="#8a807a"/>
      ${[-3, -2, -1, 0, 1, 2, 3].map((i) => `<path d="M${226 + i * 46} 128 L${226 + i * 46} 234" stroke="#5a524d" stroke-width="5"/>`).join('')}
      <path d="M92 176 Q94 128 168 132 Q236 134 232 180 Q226 222 160 218 Q92 216 92 176 Z" fill="#d9705f" ${LINE}/>
      <path d="M116 168 Q150 150 206 168 M122 192 Q160 178 208 194" fill="none" stroke="#fbe3d8" stroke-width="9" stroke-linecap="round"/>
      <path d="M256 180 Q262 146 312 150 Q366 156 356 190 Q344 220 298 214 Q254 210 256 180 Z" fill="#c95f50" ${LINE}/><path d="M280 180 Q306 166 336 182" fill="none" stroke="#fbe3d8" stroke-width="9" stroke-linecap="round"/>`,
  },
  drink: {
    label: '술집·바',
    svg: `${shadow(220, 274, 160)}
      <path d="M262 128 Q338 124 330 184 Q322 232 258 224" fill="none" stroke="#d8c7a8" stroke-width="16"/>
      <path d="M100 100 L268 100 L260 266 L110 266 Z" fill="#edb547" ${LINE}/>
      ${[134, 184, 234].map((x) => `<path d="M${x} 142 L${x} 248" stroke="#fbe0a0" stroke-width="10" stroke-linecap="round"/>`).join('')}
      <path d="M84 112 Q70 70 116 70 Q130 34 176 52 Q214 26 244 58 Q296 56 284 108 Q272 134 250 116 Q222 136 196 116 Q166 140 146 118 Q112 140 84 112 Z" fill="#fffdf6" ${LINE}/>
      <path d="M352 150 L436 150 Q436 206 394 210 Q352 206 352 150 Z" fill="#b6516a" ${LINE}/><path d="M394 210 L394 262 M366 266 L422 266" ${LINE} fill="none"/>`,
  },
  beauty: {
    label: '뷰티·화장품',
    svg: `${shadow(226, 276, 160)}
      <rect x="116" y="104" width="112" height="168" rx="22" fill="#e9b7ae" ${LINE}/><rect x="148" y="70" width="48" height="36" fill="#f6e9dc" ${LINE}/>
      <path d="M150 72 L150 50 L98 50 L98 66" fill="none" stroke="#8a6a5a" stroke-width="13" stroke-linejoin="round"/>
      <rect x="134" y="156" width="76" height="62" rx="6" fill="#fffaf2"/><path d="M148 178 L196 178 M148 194 L182 194" stroke="#c08a7e" stroke-width="5" stroke-linecap="round"/>
      <rect x="252" y="196" width="128" height="76" rx="14" fill="#a9bfa6" ${LINE}/><rect x="246" y="166" width="140" height="36" rx="9" fill="#f6e9dc" ${LINE}/>
      <path d="M340 146 Q318 84 376 62 Q400 116 340 146 Z" fill="#8caa7c" ${LINE}/><path d="M342 144 Q352 104 372 72" fill="none" stroke="#5d7a4a" stroke-width="4"/>`,
  },
  pet: {
    label: '반려동물',
    svg: `${shadow(200, 278, 170)}
      <path d="M92 270 Q76 176 136 158 L236 158 Q292 178 276 270 Z" fill="#e8b27a" ${LINE}/>
      <path d="M98 64 L128 24 L156 52 Q184 46 214 52 L244 24 L272 64 Q292 160 184 166 Q80 160 98 64 Z" fill="#f0bf89" ${LINE}/>
      <path d="M170 52 L172 78 M186 50 L186 82 M202 52 L200 78" stroke="#b97a42" stroke-width="7" stroke-linecap="round"/>
      <circle cx="146" cy="102" r="8" fill="#3c312b"/><circle cx="224" cy="102" r="8" fill="#3c312b"/>
      <path d="M178 116 L192 116 L185 125 Z" fill="#d97b6c"/><path d="M185 125 Q176 138 165 130 M185 125 Q194 138 205 130" fill="none" stroke="#4a3b32" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M118 112 L78 106 M118 124 L80 130 M252 112 L292 106 M252 124 L290 130" stroke="#8d6a4c" stroke-width="3" stroke-linecap="round"/>
      <path d="M308 222 Q372 192 434 222 Z" fill="#8a5a3c" ${LINE}/><path d="M298 222 L444 222 L428 272 L314 272 Z" fill="#8fb0b8" ${LINE}/>`,
  },
  knit: {
    label: '뜨개·공예',
    svg: `${shadow(210, 276, 160)}
      <path d="M96 34 L300 236 M330 30 L138 236" stroke="#c08a58" stroke-width="11" stroke-linecap="round"/><circle cx="94" cy="32" r="12" fill="#d9705f"/><circle cx="332" cy="28" r="12" fill="#d9705f"/>
      <circle cx="210" cy="172" r="98" fill="#a9b98f" ${LINE}/>
      ${['M128 124 Q210 90 288 134', 'M116 150 Q206 112 300 162', 'M114 182 Q200 140 304 196', 'M160 88 Q120 170 168 260', 'M192 78 Q146 176 206 268', 'M250 84 Q300 170 236 266'].map((d) => `<path d="${d}" fill="none" stroke="#7b8d62" stroke-width="5" stroke-linecap="round"/>`).join('')}
      <path d="M290 230 Q340 290 380 250 T440 262" fill="none" stroke="#a9b98f" stroke-width="8" stroke-linecap="round"/>`,
  },
  culture: {
    label: '전시·공연',
    svg: `${shadow(220, 280, 170)}
      <rect x="70" y="40" width="220" height="230" fill="#c99a62" ${LINE}/><rect x="94" y="64" width="172" height="182" fill="#dfe8e4" ${LINE}/>
      <circle cx="220" cy="106" r="20" fill="#eeb04f"/><path d="M96 208 Q140 130 182 188 Q214 146 264 206 L264 244 L96 244 Z" fill="#7f9c8a"/><path d="M96 226 Q170 198 264 230 L264 244 L96 244 Z" fill="#5f7f6e"/>
      <g transform="rotate(12 370 200)"><path d="M312 156 L428 156 L428 186 A14 14 0 0 0 428 214 L428 244 L312 244 L312 214 A14 14 0 0 0 312 186 Z" fill="#e39a86" ${LINE}/><path d="M344 162 L344 238" stroke="#fff4ea" stroke-width="4" stroke-dasharray="8 8"/><path d="M362 186 L412 186 M362 204 L400 204" stroke="#fff4ea" stroke-width="6" stroke-linecap="round"/></g>`,
  },
  stay: {
    label: '숙소·여행',
    svg: `${shadow(210, 276, 190)}
      <path d="M96 138 L324 138 L324 270 L96 270 Z" fill="#f5e6cf" ${LINE}/><path d="M66 146 L210 40 L354 146 Z" fill="#cc7a5c" ${LINE}/>
      <path d="M182 270 L182 200 Q210 174 238 200 L238 270 Z" fill="#8a5a3c" ${LINE}/><circle cx="228" cy="236" r="4" fill="#f5d27a"/>
      <rect x="116" y="170" width="44" height="42" fill="#bcd6dc" ${LINE}/><rect x="260" y="170" width="44" height="42" fill="#bcd6dc" ${LINE}/>
      <path d="M396 270 L396 180" stroke="#8a5a3c" stroke-width="12"/><path d="M396 80 Q444 130 432 180 Q396 210 360 180 Q348 130 396 80 Z" fill="#7f9c74" ${LINE}/>`,
  },
  food: {
    label: '식품·간식',
    svg: `${shadow(220, 276, 160)}
      <path d="M110 64 L280 64 L292 268 L98 268 Z" fill="#e3b26b" ${LINE}/><path d="M106 64 L122 44 L268 44 L284 64 Z" fill="#f3d9a8" ${LINE}/>
      <ellipse cx="195" cy="164" rx="66" ry="54" fill="#fffaf0"/><path d="M195 198 C140 164 168 126 195 148 C222 126 250 164 195 198 Z" fill="#d9705f"/>
      <circle cx="352" cy="232" r="38" fill="#c98d56" ${LINE}/>${[[338, 220], [362, 216], [350, 238], [372, 240], [334, 246]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#6d4630"/>`).join('')}`,
  },
  gadget: {
    label: '전자·생활용품',
    svg: `${shadow(220, 276, 170)}
      <path d="M160 232 L250 232 L258 266 L152 266 Z" fill="#b9b2a8" ${LINE}/><rect x="72" y="58" width="266" height="178" rx="14" fill="#6f7f86" ${LINE}/><rect x="90" y="76" width="230" height="142" rx="5" fill="#dbe7e8"/>
      <path d="M120 180 Q160 110 200 160 T290 120" fill="none" stroke="#e0875f" stroke-width="8" stroke-linecap="round"/>
      <rect x="360" y="140" width="72" height="130" rx="13" fill="#e8c9a6" ${LINE}/><rect x="370" y="156" width="52" height="88" rx="3" fill="#fffaf0"/><circle cx="396" cy="257" r="5" fill="#4a3b32"/>`,
  },
  shop: {
    label: '쇼핑·기타 제품',
    svg: `${shadow(220, 276, 160)}
      <path d="M156 116 Q156 36 208 36 Q260 36 260 116" fill="none" stroke="#a7683f" stroke-width="10"/><path d="M106 104 L310 104 L326 268 L90 268 Z" fill="#d98f73" ${LINE}/>
      <path d="M208 220 C156 184 184 146 208 170 C232 146 260 184 208 220 Z" fill="#fff4ea"/>
      <rect x="318" y="186" width="106" height="84" fill="#a9bfa6" ${LINE}/><path d="M371 186 L371 270 M318 214 L424 214" stroke="#fff4ea" stroke-width="9"/><path d="M371 184 Q332 146 340 180 Q352 190 371 184 Q410 146 402 180 Q390 190 371 184 Z" fill="#fff4ea" ${LINE}/>`,
  },
};

export const DEFAULT_ICON = { place: 'stay', product: 'shop' };
export const iconList = () => Object.entries(ICONS).map(([id, v]) => ({ id, label: v.label }));
