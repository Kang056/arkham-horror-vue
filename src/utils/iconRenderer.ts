/**
 * @file 遊戲向量 SVG 圖示渲染與文字替換引擎（Icon Renderer）
 * 負責 HTML 安全跳脫、內嵌 SVG 漸層／濾鏡 ID 唯一化（防止隱藏容器遮蔽可見漸層）、
 * 白話敘述與原始卡面符號之單次掃描 SVG 替換，以及卡牌費用標籤與方向樣式計算。
 */
import { AH_ICONS } from '../data/icons';
import type { Card, CardSide } from '../types/card';

/**
 * 跳脫 HTML 特殊字元，防止使用者輸入名稱產生 XSS 或破壞 DOM 結構
 */
export function escapeHtml(str: string | null | undefined): string {
  // 依序將 &、<、>、" 轉換為對應 HTML 實體
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 遞增計數器：確保每個內嵌 SVG 內的 <defs> 漸層／濾鏡 ID 在整份 DOM 中全域唯一 */
let svgIdSeed = 0;

/**
 * 將 SVG 字串內的 id="..." 與對應的 url(#...) 加上唯一流水號後綴，
 * 避免手機版收合隱藏容器（display: none）內的同名漸層 ID 導致可見圖示填色失效變黑。
 */
export function uniquifySvgIds(svg: string): string {
  // 不含任何 id 屬性時直接原樣回傳
  if (!svg.includes('id="')) return svg;
  // 遞增全域流水號並產生本次唯一後綴
  svgIdSeed += 1;
  const suffix = `-${svgIdSeed}`;
  // 記錄所有被重命名的原始 ID，供後續同步替換 url(#id) 引用
  const ids: string[] = [];
  let result = svg.replace(/\bid="([^"]+)"/g, (_match, id: string) => {
    ids.push(id);
    return `id="${id}${suffix}"`;
  });
  // 將 SVG 內所有對應的 url(#id) 參考一併補上流水號後綴
  for (const id of ids) {
    result = result.replaceAll(`url(#${id})`, `url(#${id}${suffix})`);
  }
  return result;
}

/**
 * 產生單一向量 SVG 圖示之 HTML 片段
 */
export function iconHtml(key: string): string {
  // 由全域圖示字典查詢對應定義，不存在時回傳空字串
  const def = AH_ICONS[key];
  if (!def) return '';
  // 封裝為具無障礙標記的 span 並執行 SVG ID 唯一化
  return `<span class="ah-icon ${def.cls}" title="${def.label}" aria-label="${def.label}">${uniquifySvgIds(def.svg)}</span>`;
}

/**
 * 產生獨立符號圖示與隱藏 icon 時的純文字備援標籤
 */
function iconStandalone(key: string, fallback: string): string {
  return `${iconHtml(key)}<span class="ah-icon-fallback">${fallback}</span>`;
}

/**
 * 產生附帶文字標籤之圖示（支援「隱藏文字」切換）
 */
function iconWithLabel(key: string, text: string): string {
  return `${iconHtml(key)}<span class="ah-icon-label">${text}</span>`;
}

/**
 * 將所有卡牌文字敘述中的遊戲符號、標記、屬性、裝備槽位與陣營名稱一併以實卡向量 SVG 圖示呈現（單次掃描避免破壞 HTML 屬性）
 * 保留原始基準 index.html 負向後行斷言，並擴充支援線索、毀滅標記、攻擊、生命值、混亂袋／混亂標記與 8 種裝備槽位
 */
export const GAME_ICON_TOKEN_RE =
  /\[每位調查員\]|［每位調查員］|\[異教徒\]|\[石板\]|\[古神\]|\[自動失敗\]|\[大失敗\]|\[法典\]|\[聖典\]|\[codex\]|\[線索\]|\[毀滅標記\]|\[毀滅\]|\[求生者\]|\[傷害\]|\[恐懼\]|\[資源\]|\[弱點\]|\[混亂袋\]|\[混亂標記\]|\[混亂\+1\]|\[混亂0\]|\[混亂-[1-8]\]|\[混亂遠古印記\]|\[混亂大失敗\]|\[混亂骷髏\]|\[混亂異教徒\]|\[混亂碑匾\]|\[混亂古老者\]|\[飾品槽位?\]|\[頭部槽位?\]|\[身體槽位?\]|\[盟友槽位?\]|\[雙手槽位?\]|\[手部槽位?\]|\[雙法術槽位?\]|\[法術槽位?\]|⏩|↩|⚡|🔄|☆|💀|✦|（★）|◆|每位調查員|自動失敗|大失敗|舊印|骷髏|異教徒標記|「異教徒」|石板|古神標記|「古神」|法典|毀滅標記|毀滅閾值|毀滅|線索標記|線索閾值|線索|混亂袋|混亂標記|手部槽×2|手部槽×1|法術槽×2|法術槽×1|盟友槽×1|飾品槽×1|身體槽×1|頭部槽×1|手部（雙手）|手部（單手）|2\s*個手部槽位?|1\s*個手部槽位?|雙手槽位?|單手槽位?|手部槽位?|2\s*個法術槽位?|1\s*個法術槽位?|雙法術槽位?|法術槽位?|1\s*個盟友槽位?|盟友槽位?|1\s*個飾品槽位?|飾品槽位?|1\s*個身體槽位?|身體槽位?|1\s*個頭部槽位?|頭部槽位?|雙手|單手|手部|飾品|身體|頭部|米斯卡塔尼克大學|阿卡姆幫派|阿卡姆居民|火舌蔓延|煙與鏡|灰燼女王|灰燼朝聖者|宇宙邪祟|駭人知識|著火！|瘋狂科學|秘術鎖鑰|惡劣天氣|飛行懼物|三聲夜鶯|惡臭腐朽|苦痛折磨|基礎弱點|下水道|阿卡姆|異教徒|旁人|幻覺|死路|無費用|資源標記|資源|費用|(?:\d+|(?<![A-Za-z])X)\s*費|(?:高|低|零|減|降|付)費|弱點|意志|智力|戰鬥攻擊|力量攻擊|(?<![術惡母的新得這那有種股])力量|戰鬥|攻擊|敏捷躲避|敏捷|躲避|萬能|守衛者|探求者|流浪者|潛修者|求生者|生命值|傷害|恐懼|生命|神智/gi;

/**
 * 渲染白話敘述、步驟、提示與標籤內的遊戲向量 SVG 圖示
 */
export function renderGameIcons(text: string | null | undefined): string {
  // 空值直接回傳空字串
  if (!text) return '';
  // 先依 HTML 標籤切段，僅針對純文字區段進行單次正則替換以避免破壞標籤屬性
  return String(text)
    .split(/(<[^>]+>)/g)
    .map((part) => {
      // 保留既有的 HTML 標籤原貌不動
      if (part.startsWith('<') && part.endsWith('>')) return part;
      return part.replace(GAME_ICON_TOKEN_RE, (match) => {
        // 小寫版本供不區分大小寫之標記（如 [codex]）比對
        const low = match.toLowerCase();
        // 1. 符號字元與方括號標記（直接轉為實卡圖示；隱藏 icon 時自動顯示純文字備援）
        if (match === '[每位調查員]' || match === '［每位調查員］')
          return iconStandalone('perInv', '[每位調查員]');
        if (match === '[異教徒]') return iconStandalone('cultist', '[異教徒]');
        if (match === '[石板]') return iconStandalone('tablet', '[石板]');
        if (match === '[古神]') return iconStandalone('elderThing', '[古神]');
        if (match === '[自動失敗]' || match === '[大失敗]')
          return iconStandalone('autofail', match);
        if (low === '[法典]' || low === '[聖典]' || low === '[codex]')
          return iconStandalone('codex', '[法典]');
        if (match === '[線索]') return iconStandalone('clue', '[線索]');
        if (match === '[毀滅標記]' || match === '[毀滅]') return iconStandalone('doom', match);
        if (match === '[求生者]') return iconStandalone('survivor', '[求生者]');
        if (match === '[傷害]') return iconStandalone('damage', '[傷害]');
        if (match === '[恐懼]') return iconStandalone('horror', '[恐懼]');
        if (match === '[資源]') return iconStandalone('resource', '[資源]');
        if (match === '[弱點]') return iconStandalone('weakness', '[弱點]');
        if (match === '[混亂袋]') return iconStandalone('chaosBag', '[混亂袋]');
        if (match === '[混亂標記]') return iconStandalone('chaosToken', '[混亂標記]');
        if (match === '[混亂+1]') return iconStandalone('chaosTokenPlus1', '[+1]');
        if (match === '[混亂0]') return iconStandalone('chaosToken0', '[0]');
        // 動態匹配 [混亂-1] 至 [混亂-8] 負值實體標記
        const chaosMinus = match.match(/^\[混亂-([1-8])\]$/);
        if (chaosMinus)
          return iconStandalone(`chaosTokenMinus${chaosMinus[1]}`, `[-${chaosMinus[1]}]`);
        if (match === '[混亂遠古印記]') return iconStandalone('chaosTokenElderSign', '[遠古印記]');
        if (match === '[混亂大失敗]') return iconStandalone('chaosTokenAutofail', '[大失敗]');
        if (match === '[混亂骷髏]') return iconStandalone('chaosTokenSkull', '[骷髏]');
        if (match === '[混亂異教徒]') return iconStandalone('chaosTokenCultist', '[異教徒]');
        if (match === '[混亂碑匾]') return iconStandalone('chaosTokenTablet', '[碑匾]');
        if (match === '[混亂古老者]') return iconStandalone('chaosTokenElderThing', '[古老者]');
        if (match === '[飾品槽]' || match === '[飾品槽位]')
          return iconStandalone('slotAccessory', match);
        if (match === '[頭部槽]' || match === '[頭部槽位]')
          return iconStandalone('slotHead', match);
        if (match === '[身體槽]' || match === '[身體槽位]')
          return iconStandalone('slotBody', match);
        if (match === '[盟友槽]' || match === '[盟友槽位]')
          return iconStandalone('slotAlly', match);
        if (match === '[雙手槽]' || match === '[雙手槽位]')
          return iconStandalone('slotTwoHands', match);
        if (match === '[手部槽]' || match === '[手部槽位]')
          return iconStandalone('slotHand', match);
        if (match === '[雙法術槽]' || match === '[雙法術槽位]')
          return iconStandalone('slotTwoArcane', match);
        if (match === '[法術槽]' || match === '[法術槽位]')
          return iconStandalone('slotArcane', match);
        if (match === '⏩') return iconStandalone('action', '⏩');
        if (match === '↩') return iconStandalone('reaction', '↩');
        if (match === '⚡') return iconStandalone('free', '⚡');
        if (match === '🔄') return iconStandalone('exhaust', '🔄');
        if (match === '☆') return iconStandalone('elderSign', '☆');
        if (match === '💀') return iconStandalone('skull', '💀');
        if (match === '✦') return iconStandalone('unique', '✦');
        if (match === '（★）') return `（${iconStandalone('unique', '★')}）`;
        if (match === '◆') return iconStandalone('bullet', '◆');
        // 2. 文字敘述中提及的遊戲圖示（於詞彙前方加上實卡圖示，並以 .ah-icon-label 包裹對應文字以支援「隱藏文字」切換）
        if (match === '每位調查員')
          return `<span class="ah-icon-label">每位</span>${iconHtml('perInv')}<span class="ah-icon-label">調查員</span>`;
        if (match === '自動失敗' || match === '大失敗') return iconWithLabel('autofail', match);
        if (match === '舊印') return iconWithLabel('elderSign', match);
        if (match === '骷髏') return iconWithLabel('skull', match);
        if (match === '異教徒標記' || match === '「異教徒」')
          return iconWithLabel('cultist', match);
        if (match === '石板') return iconWithLabel('tablet', match);
        if (match === '古神標記' || match === '「古神」')
          return iconWithLabel('elderThing', match);
        if (match === '法典') return iconWithLabel('codex', match);
        if (match === '毀滅標記' || match === '毀滅閾值' || match === '毀滅')
          return iconWithLabel('doom', match);
        if (match === '線索標記' || match === '線索閾值' || match === '線索')
          return iconWithLabel('clue', match);
        if (match === '混亂袋') return iconWithLabel('chaosBag', match);
        if (match === '混亂標記') return iconWithLabel('chaosToken', match);
        if (
          match === '手部槽×2' ||
          match === '手部（雙手）' ||
          /^2\s*個手部槽位?$/.test(match) ||
          /^雙手槽位?$/.test(match) ||
          match === '雙手'
        )
          return iconWithLabel('slotTwoHands', match);
        if (
          match === '手部槽×1' ||
          match === '手部（單手）' ||
          /^1\s*個手部槽位?$/.test(match) ||
          /^單手槽位?$/.test(match) ||
          /^手部槽位?$/.test(match) ||
          match === '單手' ||
          match === '手部'
        )
          return iconWithLabel('slotHand', match);
        if (
          match === '法術槽×2' ||
          /^2\s*個法術槽位?$/.test(match) ||
          /^雙法術槽位?$/.test(match)
        )
          return iconWithLabel('slotTwoArcane', match);
        if (
          match === '法術槽×1' ||
          /^1\s*個法術槽位?$/.test(match) ||
          /^法術槽位?$/.test(match)
        )
          return iconWithLabel('slotArcane', match);
        if (
          match === '盟友槽×1' ||
          /^1\s*個盟友槽位?$/.test(match) ||
          /^盟友槽位?$/.test(match)
        )
          return iconWithLabel('slotAlly', match);
        if (
          match === '飾品槽×1' ||
          /^1\s*個飾品槽位?$/.test(match) ||
          /^飾品槽位?$/.test(match) ||
          match === '飾品'
        )
          return iconWithLabel('slotAccessory', match);
        if (
          match === '身體槽×1' ||
          /^1\s*個身體槽位?$/.test(match) ||
          /^身體槽位?$/.test(match) ||
          match === '身體'
        )
          return iconWithLabel('slotBody', match);
        if (
          match === '頭部槽×1' ||
          /^1\s*個頭部槽位?$/.test(match) ||
          /^頭部槽位?$/.test(match) ||
          match === '頭部'
        )
          return iconWithLabel('slotHead', match);
        if (match === '意志') return iconWithLabel('willpower', match);
        if (match === '智力') return iconWithLabel('intellect', match);
        if (
          match === '戰鬥攻擊' ||
          match === '力量攻擊' ||
          match === '力量' ||
          match === '戰鬥' ||
          match === '攻擊'
        )
          return iconWithLabel('combat', match);
        if (match === '敏捷躲避' || match === '敏捷' || match === '躲避')
          return iconWithLabel('agility', match);
        if (match === '萬能') return iconWithLabel('wild', match);
        if (match === '守衛者') return iconWithLabel('guardian', match);
        if (match === '探求者') return iconWithLabel('seeker', match);
        if (match === '流浪者') return iconWithLabel('rogue', match);
        if (match === '潛修者') return iconWithLabel('mystic', match);
        if (match === '求生者') return iconWithLabel('survivor', match);
        if (match === '生命值' || match === '傷害' || match === '生命')
          return iconWithLabel('damage', match);
        if (match === '恐懼' || match === '神智') return iconWithLabel('horror', match);
        if (match === '資源標記' || match === '資源' || match === '費用')
          return iconWithLabel('resource', match);
        if (match === '無費用')
          return `${iconHtml('resource')}無<span class="ah-icon-label">費用</span>`;
        // 匹配「數字費」或「X 費」（例如 2 費、X費），於前方加上資源圖示並包裹「費」字
        const numCost = match.match(/^(\d+|X)(\s*費)$/i);
        if (numCost)
          return `${iconHtml('resource')}${numCost[1]}<span class="ah-icon-label">${numCost[2]}</span>`;
        // 匹配前綴形容詞費用（高費、低費、零費、減費、降費、付費）
        const prefCost = match.match(/^([高低零減降付])(費)$/);
        if (prefCost)
          return `${iconHtml('resource')}${prefCost[1]}<span class="ah-icon-label">${prefCost[2]}</span>`;
        if (match === '基礎弱點' || match === '弱點') return iconWithLabel('weakness', match);
        if (match === '火舌蔓延') return iconWithLabel('spreadingFlames', match);
        if (match === '煙與鏡') return iconWithLabel('smokeAndMirrors', match);
        if (match === '灰燼女王') return iconWithLabel('queenOfAsh', match);
        if (match === '宇宙邪祟') return iconWithLabel('cosmicEvil', match);
        if (match === '駭人知識') return iconWithLabel('horrificKnowledge', match);
        if (match === '著火！') return iconWithLabel('onFire', match);
        if (match === '幻覺') return iconWithLabel('hallucinations', match);
        if (match === '瘋狂科學') return iconWithLabel('madScience', match);
        if (match === '秘術鎖鑰') return iconWithLabel('lockedDoors', match);
        if (match === '惡劣天氣') return iconWithLabel('badWeather', match);
        if (match === '死路') return iconWithLabel('deadEnds', match);
        if (match === '惡臭腐朽') return iconWithLabel('foulDecay', match);
        if (match === '苦痛折磨') return iconWithLabel('torment', match);
        if (match === '灰燼朝聖者') return iconWithLabel('ashenPilgrims', match);
        if (match === '旁人') return iconWithLabel('bystanders', match);
        if (match === '飛行懼物') return iconWithLabel('wingedTerrors', match);
        if (match === '阿卡姆幫派') return iconWithLabel('arkhamGangs', match);
        if (match === '阿卡姆居民') return iconWithLabel('arkhamCitizens', match);
        if (match === '三聲夜鶯') return iconWithLabel('whippoorwills', match);
        if (match === '異教徒') return iconWithLabel('cultistsSet', match);
        if (match === '米斯卡塔尼克大學') return iconWithLabel('miskatonicUniversity', match);
        if (match === '阿卡姆') return iconWithLabel('arkham', match);
        if (match === '下水道') return iconWithLabel('sewers', match);
        return match;
      });
    })
    .join('');
}

/**
 * 原始卡牌文字專屬圖示渲染：嚴格與實體卡面一致，僅將卡面實際印有圖示的標記轉為 SVG icon，純文字絕不硬加多餘圖示
 */
export const ORIGINAL_ICON_TOKEN_RE =
  /\[每位調查員\]|［每位調查員］|\[意志\]|\[智力\]|\[力量\]|\[敏捷\]|\[萬能\]|\[異教徒\]|\[石板\]|\[古神\]|\[自動失敗\]|\[大失敗\]|\[法典\]|\[聖典\]|\[codex\]|\[線索\]|\[守衛者\]|\[探求者\]|\[流浪者\]|\[潛修者\]|\[求生者\]|⏩|↩|⚡|☆|💀|✦|（★）|◆/gi;

/**
 * 渲染原始卡牌文字與背景引言內的實體卡面符號
 */
export function renderOriginalIcons(text: string | null | undefined): string {
  // 空值直接回傳空字串
  if (!text) return '';
  // 避開既有 HTML 標籤，僅針對實體卡面明確印有的符號進行替換
  return String(text)
    .split(/(<[^>]+>)/g)
    .map((part) => {
      if (part.startsWith('<') && part.endsWith('>')) return part;
      return part.replace(ORIGINAL_ICON_TOKEN_RE, (match) => {
        // 小寫版本供 [codex] 等英文關鍵字比對
        const low = match.toLowerCase();
        if (match === '[每位調查員]' || match === '［每位調查員］')
          return iconStandalone('perInv', '[每位調查員]');
        if (match === '[意志]') return iconStandalone('willpower', '意志');
        if (match === '[智力]') return iconStandalone('intellect', '智力');
        if (match === '[力量]') return iconStandalone('combat', '力量');
        if (match === '[敏捷]') return iconStandalone('agility', '敏捷');
        if (match === '[萬能]') return iconStandalone('wild', '萬能');
        if (match === '[異教徒]') return iconStandalone('cultist', '[異教徒]');
        if (match === '[石板]') return iconStandalone('tablet', '[石板]');
        if (match === '[古神]') return iconStandalone('elderThing', '[古神]');
        if (match === '[自動失敗]' || match === '[大失敗]')
          return iconStandalone('autofail', match);
        if (low === '[法典]' || low === '[聖典]' || low === '[codex]')
          return iconStandalone('codex', '[法典]');
        if (match === '[線索]') return iconStandalone('clue', '[線索]');
        if (match === '[毀滅標記]' || match === '[毀滅]') return iconStandalone('doom', match);
        if (match === '[守衛者]') return iconStandalone('guardian', '守衛者');
        if (match === '[探求者]') return iconStandalone('seeker', '探求者');
        if (match === '[流浪者]') return iconStandalone('rogue', '流浪者');
        if (match === '[潛修者]') return iconStandalone('mystic', '潛修者');
        if (match === '[求生者]') return iconStandalone('survivor', '求生者');
        if (match === '⏩') return iconStandalone('action', '⏩');
        if (match === '↩') return iconStandalone('reaction', '↩');
        if (match === '⚡') return iconStandalone('free', '⚡');
        if (match === '☆') return iconStandalone('elderSign', '☆');
        if (match === '💀') return iconStandalone('skull', '💀');
        if (match === '✦') return iconStandalone('unique', '✦');
        if (match === '（★）') return `（${iconStandalone('unique', '★')}）`;
        if (match === '◆') return iconStandalone('bullet', '◆');
        return match;
      });
    })
    .join('');
}

/**
 * 基礎屬性與投入圖示統一複用 renderGameIcons
 */
export function renderStatIcons(text: string | null | undefined): string {
  if (!text || text === '—') return text || '—';
  return renderGameIcons(text);
}

/**
 * 支援槽位篩選選項專屬圖示渲染（補齊「盟友」「法術」於槽位篩選列顯示對應槽位圖示，避免在一般敘述中誤傷屬性詞彙）
 */
export function renderSlotFilterLabel(slotOption: string): string {
  if (slotOption === '盟友') return iconWithLabel('slotAlly', '盟友');
  if (slotOption === '法術') return iconWithLabel('slotArcane', '法術');
  return renderGameIcons(slotOption);
}

/**
 * 計算卡牌費用顯示字串（例：「2 費」、「X 費」、「無費用」或特殊卡類型名稱）
 */
export function costLabel(card: Pick<Card, 'type' | 'cost'>): string {
  // 調查員、地點、密謀、場景與參考卡直接顯示其卡牌類型名稱
  if (['調查員', '地點', '密謀', '場景', '劇本參考', '規則參考'].includes(card.type)) {
    return card.type;
  }
  // 可變費用顯示為「X 費」
  if (card.cost === 'X') return 'X 費';
  // 技能卡或無費用卡顯示為「無費用」
  if (card.type === '技能' || card.cost === null) return '無費用';
  // 其餘一般數值費用顯示為「N 費」
  return `${card.cost} 費`;
}

/**
 * 取得卡圖方向 CSS class
 * 由於 public/img/ 內所有卡圖皆已自基準 index.html 轉正抽離完畢，
 * 必須比照原始 Base64 渲染維持零額外旋轉，不可僅因路徑以 img/ 開頭就套用 .img-no-exif 或 .img-rotate-180。
 */
export function getImageOrientClass(
  _card: Pick<Card, 'landscape' | 'backUpsideDown'>,
  _side: CardSide,
  _src: string,
): string {
  return '';
}
