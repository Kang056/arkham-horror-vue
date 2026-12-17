import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useCardCatalog } from '../src/composables/useCardCatalog';
import { CARDS } from '../src/data/cards';
import { FACTION_ORDER, INVESTIGATOR_RULES, SLOTS } from '../src/data/constants';
import type { Card, DeckItem } from '../src/types/card';
import { resolveCardImageUrl } from '../src/utils/assets';
import {
  createEmptyDeck,
  getDeckStats,
  getDeckValidationInfo,
  getInvestigatorRule,
  getMaxCopiesForCard,
  isCardLegalForInvestigator,
  isDeckSignatureOrWeakness,
} from '../src/utils/deckRules';
import {
  costLabel,
  escapeHtml,
  GAME_ICON_TOKEN_RE,
  getImageOrientClass,
  iconHtml,
  ORIGINAL_ICON_TOKEN_RE,
  renderGameIcons,
  renderOriginalIcons,
  renderSlotFilterLabel,
  renderStatIcons,
} from '../src/utils/iconRenderer';

describe('iconRenderer.ts 核心圖示渲染與邊界保護', () => {
  it('escapeHtml 正確跳脫 HTML 特殊字元避免 XSS', () => {
    expect(escapeHtml('<script>"alert&test"</script>')).toBe(
      '&lt;script&gt;&quot;alert&amp;test&quot;&lt;/script&gt;',
    );
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('renderGameIcons 保護 <strong> 等 HTML 標籤屬性與內容不被破壞', () => {
    const input = '<strong class="tip-combat">力量</strong>檢定：花費 X 費或 2 費';
    const rendered = renderGameIcons(input);
    // 標籤本身必須原樣保留，不能在 class="tip-combat" 內插入 SVG
    expect(rendered).toContain('<strong class="tip-combat">');
    expect(rendered).toContain('</strong>');
    // 標籤內的「力量」需轉成 combat icon（實際 cls 為 ah-icon-stat ah-icon-combat）
    expect(rendered).toContain('class="ah-icon ah-icon-stat ah-icon-combat"');
    // 「X 費」與「2 費」需正確轉成 resource icon
    expect(rendered).toContain('ah-icon-resource');
    expect(rendered).toContain('X<span class="ah-icon-label"> 費</span>');
    expect(rendered).toContain('2<span class="ah-icon-label"> 費</span>');
  });

  it('GAME_ICON_TOKEN_RE 負向後行斷言嚴格遵守「X 費」與「力量」邊界', () => {
    // 前面緊接英文字母（如 AX 費、XP 費）時，X 不可被誤判為「X 費」
    const noMatchX = renderGameIcons('AX 費測試');
    expect(noMatchX).not.toContain('X<span class="ah-icon-label"> 費</span>');
    // 獨立「X 費」或「x 費」應正確匹配（大小寫不敏感）
    expect(renderGameIcons('花費 X 費')).toContain('X<span class="ah-icon-label"> 費</span>');
    expect(renderGameIcons('花費 x 費')).toContain('x<span class="ah-icon-label"> 費</span>');

    // 前面緊接「術/惡/母/的/新/得/這/那/有/種/股」時，「力量」不可被誤轉為力量圖示
    const protectedWords = [
      '法術力量',
      '邪惡力量',
      '聖母力量',
      '神秘的力量',
      '新力量',
      '獲得力量',
      '這力量',
      '那力量',
      '有力量',
      '這種力量',
      '一股力量',
    ];
    for (const phrase of protectedWords) {
      expect(renderGameIcons(phrase), `${phrase} 不應被替換為 combat 圖示`).not.toContain(
        'ah-icon-combat',
      );
    }

    // 正常語境下的「力量」應轉成 combat 圖示
    expect(renderGameIcons('進行力量檢定 (+2 力量)')).toContain('ah-icon-combat');
  });

  it('renderOriginalIcons 僅替換實體卡面符號，絕不為純文字「力量」「線索」硬加圖示', () => {
    const raw = '⏩：進行一次調查。[智力]+2，獲得1個線索與[線索]，以及[求生者]支援。';
    const rendered = renderOriginalIcons(raw);
    expect(rendered).toContain('ah-icon-action');
    expect(rendered).toContain('ah-icon-intellect');
    expect(rendered).toContain('ah-icon-clue');
    expect(rendered).toContain('ah-icon-survivor');
    // 純文字「線索」仍保持純文字，不被誤加上圖示
    expect(rendered).toContain('獲得1個線索與');
    expect(ORIGINAL_ICON_TOKEN_RE.flags).toContain('g');
    expect(GAME_ICON_TOKEN_RE.flags).toContain('i');
  });

  it('renderStatIcons / iconHtml / costLabel / getImageOrientClass 輸出一致', () => {
    expect(renderStatIcons('—')).toBe('—');
    expect(renderStatIcons('')).toBe('—');
    expect(renderStatIcons('意志 3 / 力量 5')).toContain('ah-icon-willpower');

    expect(iconHtml('nonexistent-key')).toBe('');
    expect(iconHtml('unique')).toContain('ah-icon-unique');

    expect(costLabel({ type: '調查員', cost: null })).toBe('調查員');
    expect(costLabel({ type: '技能', cost: null })).toBe('無費用');
    expect(costLabel({ type: '事件', cost: 'X' })).toBe('X 費');
    expect(costLabel({ type: '支援', cost: 3 })).toBe('3 費');

    // public/img/ 已為轉正抽離圖檔，無論 landscape 或 backUpsideDown 均回傳空字串（維持零額外旋轉）
    expect(getImageOrientClass({ landscape: true }, 'front', 'img/AHC100/AHC100_1a.jpg')).toBe('');
    expect(
      getImageOrientClass({ backUpsideDown: true }, 'back', 'img/AHC100/AHC100_1b.jpg'),
    ).toBe('');
    expect(getImageOrientClass({ landscape: false }, 'front', 'img/AHC100/AHC100_2.jpg')).toBe('');
  });
});

describe('iconRenderer.ts Round 2 圖示強化與全量卡表契約', () => {
  /** 計算渲染後特定 CSS class 的圖示出現次數 */
  const countIconClass = (html: string, iconCls: string): number =>
    (html.match(new RegExp(`class="ah-icon [^"]*\\b${iconCls}\\b`, 'g')) || []).length;

  it('線索、毀滅、攻擊、生命（值）、躲避與資源（標記）皆輸出對應圖示與 label；方括號標記採 standalone fallback', () => {
    const labelCases: ReadonlyArray<{ term: string; iconCls: string }> = [
      { term: '線索', iconCls: 'ah-icon-clue' },
      { term: '線索標記', iconCls: 'ah-icon-clue' },
      { term: '線索閾值', iconCls: 'ah-icon-clue' },
      { term: '毀滅標記', iconCls: 'ah-icon-doom' },
      { term: '毀滅閾值', iconCls: 'ah-icon-doom' },
      { term: '毀滅', iconCls: 'ah-icon-doom' },
      { term: '攻擊', iconCls: 'ah-icon-combat' },
      { term: '生命', iconCls: 'ah-icon-damage' },
      { term: '生命值', iconCls: 'ah-icon-damage' },
      { term: '躲避', iconCls: 'ah-icon-agility' },
      { term: '資源', iconCls: 'ah-icon-resource' },
      { term: '資源標記', iconCls: 'ah-icon-resource' },
    ];

    for (const { term, iconCls } of labelCases) {
      const rendered = renderGameIcons(term);
      expect(countIconClass(rendered, iconCls), `「${term}」應輸出 1 個 ${iconCls}`).toBe(1);
      expect(rendered, `「${term}」應以 .ah-icon-label 包裹文字`).toContain(
        `<span class="ah-icon-label">${term}</span>`,
      );
      expect(rendered).not.toContain('ah-icon-fallback');
    }

    // [毀滅]、[毀滅標記]、[線索] 嚴格走 iconStandalone（含 .ah-icon-fallback）
    const standaloneCases: ReadonlyArray<{ token: string; iconCls: string }> = [
      { token: '[毀滅]', iconCls: 'ah-icon-doom' },
      { token: '[毀滅標記]', iconCls: 'ah-icon-doom' },
      { token: '[線索]', iconCls: 'ah-icon-clue' },
    ];

    for (const { token, iconCls } of standaloneCases) {
      const rendered = renderGameIcons(token);
      expect(countIconClass(rendered, iconCls), `${token} 應輸出 1 個 ${iconCls}`).toBe(1);
      expect(rendered, `${token} 應使用 .ah-icon-fallback`).toContain(
        `<span class="ah-icon-fallback">${token}</span>`,
      );
    }
  });

  it('複合詞（戰鬥攻擊/力量攻擊/敏捷躲避）防重複輸出；趁亂攻擊保留修飾詞；多屬性字串正確組合', () => {
    // 複合詞僅輸出單一圖示，避免連續兩個拳頭或雙腳
    const combatCompound1 = renderGameIcons('戰鬥攻擊');
    expect(countIconClass(combatCompound1, 'ah-icon-combat')).toBe(1);
    expect(combatCompound1).toContain('<span class="ah-icon-label">戰鬥攻擊</span>');

    const combatCompound2 = renderGameIcons('力量攻擊');
    expect(countIconClass(combatCompound2, 'ah-icon-combat')).toBe(1);
    expect(combatCompound2).toContain('<span class="ah-icon-label">力量攻擊</span>');

    const agilityCompound = renderGameIcons('敏捷躲避');
    expect(countIconClass(agilityCompound, 'ah-icon-agility')).toBe(1);
    expect(agilityCompound).toContain('<span class="ah-icon-label">敏捷躲避</span>');

    // 趁亂攻擊：輸出「趁亂」+ 單一 ah-icon-combat，於 hide-icon-text 隱藏 .ah-icon-label 後仍保留「趁亂」
    const aoAttack = renderGameIcons('會觸發趁亂攻擊');
    expect(countIconClass(aoAttack, 'ah-icon-combat')).toBe(1);
    expect(aoAttack).toContain('趁亂<span class="ah-icon');
    expect(aoAttack).toContain('<span class="ah-icon-label">攻擊</span>');
    const textWhenIconTextHidden = aoAttack
      .replace(/<span class="ah-icon [^"]*"[^>]*>[\s\S]*?<\/svg><\/span>/g, '')
      .replace(/<span class="ah-icon-label">[\s\S]*?<\/span>/g, '');
    expect(textWhenIconTextHidden).toBe('會觸發趁亂');

    // 多屬性與閾值組合字串
    const enemyStats = renderStatIcons('攻擊 4 / 生命 2 / 躲避 4');
    expect(countIconClass(enemyStats, 'ah-icon-combat')).toBe(1);
    expect(countIconClass(enemyStats, 'ah-icon-damage')).toBe(1);
    expect(countIconClass(enemyStats, 'ah-icon-agility')).toBe(1);

    const doomThreshold = renderStatIcons('毀滅閾值 3');
    expect(countIconClass(doomThreshold, 'ah-icon-doom')).toBe(1);
    expect(doomThreshold).toContain('<span class="ah-icon-label">毀滅閾值</span>');

    const clueThreshold = renderStatIcons('線索閾值 2[每位調查員]');
    expect(countIconClass(clueThreshold, 'ah-icon-clue')).toBe(1);
    expect(countIconClass(clueThreshold, 'ah-icon-per-inv')).toBe(1);
  });

  it('全量掃描 359 張卡牌：非原文展示欄位正確產出對應圖示，originalText 僅渲染卡面符號', () => {
    const keywordChecks: ReadonlyArray<{ keyword: string; iconCls: string }> = [
      { keyword: '線索', iconCls: 'ah-icon-clue' },
      { keyword: '毀滅', iconCls: 'ah-icon-doom' },
      { keyword: '攻擊', iconCls: 'ah-icon-combat' },
      { keyword: '生命', iconCls: 'ah-icon-damage' },
      { keyword: '躲避', iconCls: 'ah-icon-agility' },
      { keyword: '資源', iconCls: 'ah-icon-resource' },
    ];

    for (const card of CARDS) {
      const displayTexts: Array<{ field: string; value: string }> = [
        ...(card.stats ? [{ field: 'stats', value: card.stats }] : []),
        ...(card.healthSanity && card.healthSanity !== '—'
          ? [{ field: 'healthSanity', value: card.healthSanity }]
          : []),
        ...(card.traits ? [{ field: 'traits', value: card.traits }] : []),
        ...card.functions.map((fn, idx) => ({ field: `functions[${idx}]`, value: fn })),
        { field: 'summary', value: card.summary },
        ...card.steps.map((step, idx) => ({ field: `steps[${idx}]`, value: step })),
        ...(card.tip ? [{ field: 'tip', value: card.tip }] : []),
      ];

      for (const { field, value } of displayTexts) {
        const rendered = renderGameIcons(value);
        for (const { keyword, iconCls } of keywordChecks) {
          if (value.includes(keyword)) {
            expect(
              rendered,
              `卡牌 ${card.id} 的 ${field} 含有「${keyword}」應渲染 ${iconCls}`,
            ).toContain(iconCls);
          }
        }
      }

      // originalText 經 renderOriginalIcons 後，圖示數量必須精確等於實體卡面符號數量，絕不為純文字硬加 SVG
      const origTokens = card.originalText.match(ORIGINAL_ICON_TOKEN_RE) || [];
      const origRendered = renderOriginalIcons(card.originalText);
      const renderedIconCount = (origRendered.match(/class="ah-icon /g) || []).length;
      expect(
        renderedIconCount,
        `卡牌 ${card.id} originalText 渲染圖示數應與卡面符號數一致`,
      ).toBe(origTokens.length);
    }
  });

  it('混亂袋、全套 16 個圓形實體混亂標記（+1..0..-8 與 6 符號）與 8 個裝備槽位皆正確渲染且無誤傷', () => {
    // 1. 混亂袋與通用混亂標記文字
    expect(countIconClass(renderGameIcons('從混亂袋抽出混亂標記'), 'ah-icon-chaos-bag')).toBe(1);
    expect(countIconClass(renderGameIcons('從混亂袋抽出混亂標記'), 'ah-icon-chaos-token')).toBe(1);

    // 2. 全套 16 個圓形實體混亂標記方括號語法（供符號速查與未來混亂袋模擬器使用）
    const physicalTokens: ReadonlyArray<[string, string]> = [
      ['[混亂+1]', 'ah-icon-chaos-token-plus1'],
      ['[混亂0]', 'ah-icon-chaos-token-0'],
      ['[混亂-1]', 'ah-icon-chaos-token-minus1'],
      ['[混亂-2]', 'ah-icon-chaos-token-minus2'],
      ['[混亂-3]', 'ah-icon-chaos-token-minus3'],
      ['[混亂-4]', 'ah-icon-chaos-token-minus4'],
      ['[混亂-5]', 'ah-icon-chaos-token-minus5'],
      ['[混亂-6]', 'ah-icon-chaos-token-minus6'],
      ['[混亂-7]', 'ah-icon-chaos-token-minus7'],
      ['[混亂-8]', 'ah-icon-chaos-token-minus8'],
      ['[混亂遠古印記]', 'ah-icon-chaos-token-elder-sign'],
      ['[混亂大失敗]', 'ah-icon-chaos-token-autofail'],
      ['[混亂骷髏]', 'ah-icon-chaos-token-skull'],
      ['[混亂異教徒]', 'ah-icon-chaos-token-cultist'],
      ['[混亂碑匾]', 'ah-icon-chaos-token-tablet'],
      ['[混亂古老者]', 'ah-icon-chaos-token-elder-thing'],
    ];
    for (const [token, expectedCls] of physicalTokens) {
      const rendered = renderGameIcons(token);
      expect(countIconClass(rendered, expectedCls), `${token} 應渲染 ${expectedCls}`).toBe(1);
      expect(rendered).toContain('ah-icon-fallback');
    }

    // 3. 8 個裝備槽位 icon（含 card.slot 格式、白話敘述與否定修飾詞保留）
    const slotCases: ReadonlyArray<[string, string]> = [
      ['飾品槽×1', 'ah-icon-slot-accessory'],
      ['1 個飾品槽位', 'ah-icon-slot-accessory'],
      ['頭部槽×1', 'ah-icon-slot-head'],
      ['1 個頭部槽', 'ah-icon-slot-head'],
      ['身體槽×1', 'ah-icon-slot-body'],
      ['1 個身體槽', 'ah-icon-slot-body'],
      ['盟友槽×1', 'ah-icon-slot-ally'],
      ['1 個盟友槽位', 'ah-icon-slot-ally'],
      ['手部槽×1', 'ah-icon-slot-hand'],
      ['1 個手部槽', 'ah-icon-slot-hand'],
      ['單手槽', 'ah-icon-slot-hand'],
      ['手部槽×2', 'ah-icon-slot-two-hands'],
      ['2 個手部槽位', 'ah-icon-slot-two-hands'],
      ['雙手槽位', 'ah-icon-slot-two-hands'],
      ['法術槽×1', 'ah-icon-slot-arcane'],
      ['1 個法術槽位', 'ah-icon-slot-arcane'],
      ['法術槽×2', 'ah-icon-slot-two-arcane'],
      ['2 個法術槽位', 'ah-icon-slot-two-arcane'],
    ];
    for (const [phrase, expectedCls] of slotCases) {
      const rendered = renderGameIcons(phrase);
      expect(countIconClass(rendered, expectedCls), `「${phrase}」應渲染 1 個 ${expectedCls}`).toBe(
        1,
      );
      expect(rendered).toContain(`<span class="ah-icon-label">${phrase}</span>`);
    }

    // 4. FilterPanel 支援槽位篩選選項：7 個具槽位選項皆渲染對應 slot icon，全部/無槽位不加圖示
    const expectedSlotFilterMap: Record<string, string | null> = {
      全部: null,
      '手部（單手）': 'ah-icon-slot-hand',
      '手部（雙手）': 'ah-icon-slot-two-hands',
      盟友: 'ah-icon-slot-ally',
      法術: 'ah-icon-slot-arcane',
      飾品: 'ah-icon-slot-accessory',
      身體: 'ah-icon-slot-body',
      頭部: 'ah-icon-slot-head',
      無槽位: null,
    };
    for (const sl of SLOTS) {
      const rendered = renderSlotFilterLabel(sl);
      const expected = expectedSlotFilterMap[sl];
      if (expected) {
        expect(countIconClass(rendered, expected), `槽位篩選「${sl}」應渲染 ${expected}`).toBe(1);
      } else {
        expect(rendered).not.toContain('ah-icon-slot');
      }
    }

    // 5. 一般敘述中的「盟友」「法術」屬性詞不誤判為裝備槽位圖示
    expect(renderGameIcons('帶有「法術」屬性的支援卡，分配給盟友')).not.toContain('ah-icon-slot');

    // 6. 全量 89 張具裝備槽位卡牌：slot 與 steps 皆成功渲染裝備槽位圖示，且無相鄰重複槽位圖示
    const slottedCards = CARDS.filter((c) => !['無', '無槽位', '調查員'].includes(c.slot));
    expect(slottedCards).toHaveLength(89);
    for (const card of slottedCards) {
      expect(renderGameIcons(card.slot), `${card.id}.slot 應含槽位圖示`).toContain('ah-icon-slot');
      const stepsJoined = card.steps.map((s) => renderGameIcons(s)).join(' ');
      expect(stepsJoined, `${card.id}.steps 應含槽位圖示`).toContain('ah-icon-slot');
    }
  });
});

describe('assets.ts 子路徑與 URL 解析', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('預設與 GitHub Pages 子路徑（/arkham-horror-vue/）正確拼接 public/img/ 卡圖路徑', () => {
    vi.stubEnv('BASE_URL', '/arkham-horror-vue/');
    expect(resolveCardImageUrl('img/AHC100/AHC100_1a.jpg')).toBe(
      '/arkham-horror-vue/img/AHC100/AHC100_1a.jpg',
    );
    expect(resolveCardImageUrl('/img/reference/reference-1b.jpg')).toBe(
      '/arkham-horror-vue/img/reference/reference-1b.jpg',
    );
  });

  it('保留 data:、http(s): 與空字串輸入', () => {
    expect(resolveCardImageUrl('')).toBe('');
    expect(resolveCardImageUrl('data:image/jpeg;base64,ABC')).toBe('data:image/jpeg;base64,ABC');
    expect(resolveCardImageUrl('https://example.com/card.jpg')).toBe('https://example.com/card.jpg');
  });
});

describe('deckRules.ts 調查員組牌規則與統計邏輯', () => {
  const investigators = CARDS.filter((c) => c.type === '調查員');
  const getCard = (id: string): Card => {
    const found = CARDS.find((c) => c.id === id);
    if (!found) throw new Error(`找不到測試卡牌 ${id}`);
    return found;
  };

  it('涵蓋全部 10 位調查員且各自規則與專屬卡判定正確', () => {
    expect(investigators).toHaveLength(10);
    expect(Object.keys(INVESTIGATOR_RULES)).toHaveLength(10);

    const daniela = getCard('daniela-reyes');
    const danielaRule = getInvestigatorRule(daniela);
    expect(danielaRule).toEqual({
      deckSize: 30,
      summary: '守衛者 Lv.0–5 · 求生者 Lv.0–2 · 中立 Lv.0–5',
      allowed: [
        { faction: '守衛者', maxXp: 5 },
        { faction: '求生者', maxXp: 2 },
        { faction: '中立', maxXp: 5 },
      ],
    });
    expect(getInvestigatorRule(null)).toBeNull();
  });

  it('合法卡牌過濾正確區分主副職等級上限、中立、專屬卡與基礎弱點', () => {
    const daniela = getCard('daniela-reyes'); // 守衛者 0-5, 求生者 0-2, 中立 0-5
    const joe = getCard('joe-diamond'); // 探求者 0-5, 守衛者 0-2, 中立 0-5

    // 調查員本身、遭遇／劇本、規則速查永不合法
    expect(isCardLegalForInvestigator(daniela, daniela)).toBe(false);
    expect(isCardLegalForInvestigator(getCard('reference-1'), daniela)).toBe(false);
    const encounterCard = CARDS.find((c) => c.faction === '遭遇／劇本');
    expect(encounterCard).toBeDefined();
    expect(isCardLegalForInvestigator(encounterCard, daniela)).toBe(false);

    // 專屬卡僅對該調查員合法，對他人非法
    const danielaWrench = getCard('danielas-wrench');
    const inHarmsWay = getCard('in-harms-way');
    expect(isCardLegalForInvestigator(danielaWrench, daniela)).toBe(true);
    expect(isCardLegalForInvestigator(inHarmsWay, daniela)).toBe(true);
    expect(isCardLegalForInvestigator(danielaWrench, joe)).toBe(false);
    expect(isCardLegalForInvestigator(inHarmsWay, joe)).toBe(false);

    // 守衛者 Lv.3+ 卡牌：丹妮拉可用，喬（守衛者僅限 Lv.0-2）不可用
    const highGuardianCard = CARDS.find(
      (c) => c.faction === '守衛者' && c.xp >= 3 && !c.role.endsWith('專屬'),
    );
    expect(highGuardianCard).toBeDefined();
    expect(isCardLegalForInvestigator(highGuardianCard, daniela)).toBe(true);
    expect(isCardLegalForInvestigator(highGuardianCard, joe)).toBe(false);

    // 求生者 Lv.0-2 對丹妮拉合法，Lv.3+ 對丹妮拉非法
    const lowSurvivor = CARDS.find(
      (c) => c.faction === '求生者' && c.xp <= 2 && !c.role.endsWith('專屬'),
    );
    const highSurvivor = CARDS.find(
      (c) => c.faction === '求生者' && c.xp >= 3 && !c.role.endsWith('專屬'),
    );
    expect(lowSurvivor).toBeDefined();
    expect(highSurvivor).toBeDefined();
    expect(isCardLegalForInvestigator(lowSurvivor, daniela)).toBe(true);
    expect(isCardLegalForInvestigator(highSurvivor, daniela)).toBe(false);

    // 基礎弱點對任何調查員合法
    const basicWeakness = CARDS.find((c) => c.faction === '基礎弱點');
    expect(basicWeakness).toBeDefined();
    expect(isCardLegalForInvestigator(basicWeakness, daniela)).toBe(true);
    expect(isCardLegalForInvestigator(basicWeakness, joe)).toBe(true);
  });

  it('專屬卡與弱點張數上限為 1、不計入 30 張主牌庫與總 XP；一般牌上限為 2（限 1 張除外）', () => {
    const daniela = getCard('daniela-reyes');
    const danielaWrench = getCard('danielas-wrench');
    const inHarmsWay = getCard('in-harms-way');
    const basicWeakness = CARDS.find((c) => c.faction === '基礎弱點')!;
    const normalGuardian = CARDS.find(
      (c) =>
        c.faction === '守衛者' &&
        !c.role.endsWith('專屬') &&
        !c.originalText.includes('每個牌庫僅限1張') &&
        c.xp > 0,
    )!;
    const limitOneCard = CARDS.find((c) => c.originalText.includes('每個牌庫僅限1張'));
    expect(limitOneCard).toBeDefined();

    expect(isDeckSignatureOrWeakness(danielaWrench, daniela)).toBe(true);
    expect(isDeckSignatureOrWeakness(inHarmsWay, daniela)).toBe(true);
    expect(isDeckSignatureOrWeakness(basicWeakness, daniela)).toBe(true);
    expect(isDeckSignatureOrWeakness(normalGuardian, daniela)).toBe(false);

    expect(getMaxCopiesForCard(danielaWrench, daniela)).toBe(1);
    expect(getMaxCopiesForCard(basicWeakness, daniela)).toBe(1);
    expect(getMaxCopiesForCard(normalGuardian, daniela)).toBe(2);
    expect(getMaxCopiesForCard(limitOneCard!, daniela)).toBe(1);

    // 驗證統計邏輯：專屬/弱點計入 extraCount，一般牌計入 mainCount 與 totalXp
    const deck: DeckItem = {
      ...createEmptyDeck(),
      name: '丹妮拉測試牌組',
      investigatorId: daniela.id,
      cards: {
        [danielaWrench.id]: 1,
        [inHarmsWay.id]: 1,
        [basicWeakness.id]: 1,
        [normalGuardian.id]: 2,
      },
    };

    const stats = getDeckStats(deck);
    expect(stats.inv?.id).toBe('daniela-reyes');
    expect(stats.mainCount).toBe(2);
    expect(stats.extraCount).toBe(3);
    expect(stats.totalCount).toBe(5);
    expect(stats.totalXp).toBe(normalGuardian.xp * 2);

    const validation = getDeckValidationInfo(deck);
    expect(validation.deckSize).toBe(30);
    expect(validation.countClass).toBe('');
    expect(validation.isComplete).toBe(false);
  });
});

describe('useCardCatalog.ts 16 欄位搜尋、六維篩選、槽位邊界與排序邏輯', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('篩選改為滿版彈窗後，手機與桌機預設 filtersOpen 皆為 false 並可正確開關', () => {
    vi.stubGlobal('window', { innerWidth: 375 });
    const mobileCatalog = useCardCatalog({ favorites: ref(new Set<string>()) });
    expect(mobileCatalog.filtersOpen.value).toBe(false);

    vi.stubGlobal('window', { innerWidth: 1280 });
    const desktopCatalog = useCardCatalog({ favorites: ref(new Set<string>()) });
    expect(desktopCatalog.filtersOpen.value).toBe(false);

    desktopCatalog.toggleFiltersOpen();
    expect(desktopCatalog.filtersOpen.value).toBe(true);
    desktopCatalog.closeFilters();
    expect(desktopCatalog.filtersOpen.value).toBe(false);
  });

  it('16 欄位全文搜尋涵蓋等級（lv.X / X級）、遭遇組、卡號與提示文字', () => {
    const catalog = useCardCatalog({ favorites: ref(new Set<string>()) });

    // lv.3 等級字串搜尋
    catalog.search.value = 'lv.3';
    expect(catalog.filteredCards.value.length).toBeGreaterThan(0);
    expect(catalog.filteredCards.value.every((c) => c.xp === 3)).toBe(true);

    // 遭遇組搜尋（火舌蔓延／著火！等）
    catalog.search.value = '著火！';
    expect(catalog.filteredCards.value.length).toBeGreaterThan(0);

    // 產品編號與卡號搜尋
    catalog.search.value = 'AHC100_1';
    expect(catalog.filteredCards.value.some((c) => c.id === 'daniela-reyes')).toBe(true);
  });

  it('SLOTS 槽位邊界：單手/雙手精確映射，且「無槽位」嚴格限定 type === 支援', () => {
    const catalog = useCardCatalog({ favorites: ref(new Set<string>()) });

    catalog.setFilter('slot', '手部（單手）');
    expect(catalog.filteredCards.value.length).toBeGreaterThan(0);
    expect(catalog.filteredCards.value.every((c) => c.slot === '手部槽×1')).toBe(true);

    catalog.setFilter('slot', '手部（雙手）');
    expect(catalog.filteredCards.value.length).toBeGreaterThan(0);
    expect(catalog.filteredCards.value.every((c) => c.slot === '手部槽×2')).toBe(true);

    catalog.setFilter('slot', '無槽位');
    expect(catalog.filteredCards.value.length).toBeGreaterThan(0);
    expect(
      catalog.filteredCards.value.every(
        (c) => c.type === '支援' && (c.slot === '無' || c.slot === '無槽位'),
      ),
    ).toBe(true);
  });

  it('cost-asc / cost-desc 正確處理 null 與 "X" 費用邊界；faction 與 name 排序一致', () => {
    const catalog = useCardCatalog({ favorites: ref(new Set<string>()) });

    // cost-asc: 數字費用 -> "X" (98) -> null (99)
    catalog.sort.value = 'cost-asc';
    const asc = catalog.filteredCards.value;
    const ascKeys = asc.map((c) => (c.cost === null ? 99 : c.cost === 'X' ? 98 : Number(c.cost)));
    for (let i = 1; i < ascKeys.length; i += 1) {
      expect(ascKeys[i]).toBeGreaterThanOrEqual(ascKeys[i - 1]);
      if (ascKeys[i] === ascKeys[i - 1]) {
        expect(asc[i].number).toBeGreaterThan(asc[i - 1].number);
      }
    }
    const firstXAsc = asc.findIndex((c) => c.cost === 'X');
    const firstNullAsc = asc.findIndex((c) => c.cost === null);
    expect(firstXAsc).toBeGreaterThan(0);
    expect(firstNullAsc).toBeGreaterThan(firstXAsc);

    // cost-desc: "X" (98) -> 高費 -> 0費 -> null (-1)，同費依 number 升冪
    catalog.sort.value = 'cost-desc';
    const desc = catalog.filteredCards.value;
    expect(desc[0].cost).toBe('X');
    expect(desc[desc.length - 1].cost).toBeNull();
    const descKeys = desc.map((c) => (c.cost === null ? -1 : c.cost === 'X' ? 98 : Number(c.cost)));
    for (let i = 1; i < descKeys.length; i += 1) {
      expect(descKeys[i]).toBeLessThanOrEqual(descKeys[i - 1]);
      if (descKeys[i] === descKeys[i - 1]) {
        expect(desc[i].number).toBeGreaterThan(desc[i - 1].number);
      }
    }

    // faction: 依 FACTION_ORDER 排序
    catalog.sort.value = 'faction';
    const byFaction = catalog.filteredCards.value;
    const facOrders = byFaction.map((c) => FACTION_ORDER[c.faction] || 9);
    for (let i = 1; i < facOrders.length; i += 1) {
      expect(facOrders[i]).toBeGreaterThanOrEqual(facOrders[i - 1]);
    }

    // name: zh-Hant localeCompare
    catalog.sort.value = 'name';
    const byName = catalog.filteredCards.value;
    for (let i = 1; i < byName.length; i += 1) {
      expect(byName[i - 1].name.localeCompare(byName[i].name, 'zh-Hant')).toBeLessThanOrEqual(0);
    }
  });

  it('resetAllFilters 重置 8 項查詢條件且保留 sort / view / favorites', () => {
    const favorites = ref(new Set<string>(['daniela-reyes']));
    const catalog = useCardCatalog({ favorites });

    catalog.search.value = '扳手';
    catalog.setFilter('product', 'AHC100');
    catalog.setFilter('role', '丹妮拉·雷耶絲專屬');
    catalog.setFilter('faction', '守衛者');
    catalog.setFilter('type', '支援');
    catalog.setFilter('slot', '手部（單手）');
    catalog.setFilter('func', '戰鬥攻擊');
    catalog.toggleOnlyFav();
    catalog.sort.value = 'cost-desc';
    catalog.view.value = 'compact';

    expect(catalog.activeFilterCount.value).toBe(8);
    catalog.resetAllFilters();

    expect(catalog.activeFilterCount.value).toBe(0);
    expect(catalog.shownCount.value).toBe(359);
    expect(catalog.sort.value).toBe('cost-desc');
    expect(catalog.view.value).toBe('compact');
    expect(favorites.value.has('daniela-reyes')).toBe(true);
  });
});
