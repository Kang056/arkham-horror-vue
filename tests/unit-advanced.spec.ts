import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDeckBuilder } from '../src/composables/useDeckBuilder';
import { CARDS } from '../src/data/cards';
import {
  CHAOS_SCENARIO_LIST,
  CHAOS_SCENARIO_PRESETS,
  CHAOS_TOKEN_META,
  CHAOS_TOKEN_ORDER,
  ROUND_PHASES,
  createEmptyTokenCounts,
} from '../src/data/chaosBagPresets';
import { HOME_EXPANSIONS, HOME_FEATURES } from '../src/data/homeMeta';
import type {
  Card,
  ChaosDifficulty,
  ChaosScenarioId,
  ChaosTokenKey,
  DeckItem,
} from '../src/types/card';
import {
  BACKUP_CRYPTO_PASSWORD,
  ENCRYPTED_BACKUP_PREFIX,
  decodeDeckShareParam,
  decryptAndValidateBackup,
  decryptBackupString,
  encodeDeckShareParam,
  encryptBackupString,
  exportBackupJson,
  exportEncryptedBackup,
  formatDeckAsText,
  generateDeckShareUrl,
  isEncryptedBackupString,
  parseAndValidateBackup,
} from '../src/utils/backupCodec';
import { diffCardCapabilities, getCardUpgradeFamily } from '../src/utils/cardUpgrades';
import {
  adjustPoolCount,
  calculateChaosOdds,
  createChaosBagFromPreset,
  drawChaosToken,
  finishChaosCheck,
  getRemainingTokenCounts,
  getTotalRemainingCount,
  sealChaosToken,
  setTokenPoolCount,
  unsealChaosToken,
} from '../src/utils/chaosBagEngine';
import {
  computeUpgradeDeltaXp,
  createEmptyDeck,
  ensureSignatureCardsInDeck,
  getDeckStats,
  getDeckValidationInfo,
  getEffectiveCardXp,
  getMaxCopiesForCard,
  getSignatureCardsForInvestigator,
  isCardLegalForMode,
  isExceptionalCard,
  isLockedSignatureCard,
  isPermanentCard,
} from '../src/utils/deckRules';
import { calculateDeckChartStats } from '../src/utils/deckStats';
import {
  buildDrawLibrary,
  drawInitialOpeningHand,
  performMulligan,
} from '../src/utils/mulligan';

/** 依 ID 取得真實卡牌，找不到時立即失敗 */
function getCardById(id: string): Card {
  const found = CARDS.find((c) => c.id === id);
  if (!found) {
    throw new Error(`找不到測試卡牌：${id}`);
  }
  return found;
}

/** 建立可重現的確定性假亂數產生器（Linear Congruential Generator） */
function createSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('R1 組牌進階規則驗證（deckRules.ts）', () => {
  it('卓越卡判定：精確識別 3 張收錄卓越卡、上限為 1 張、有效 XP 自動加倍，且涵蓋假設性 xp=0 邊界', () => {
    const exceptionalIds = CARDS.filter((c) => isExceptionalCard(c)).map((c) => c.id);
    expect(exceptionalIds.sort()).toEqual(['player-106', 'player-111', 'player-133']);

    const trish = getCardById('trish-scarborough'); // 流浪者 Lv.0-5
    const blackFan = getCardById('player-106'); // 《黑色扇子》Lv.3 流浪者卓越卡
    const redClock = getCardById('player-111'); // 《紅色鬧鐘》Lv.3 流浪者卓越卡
    const dexter = getCardById('dexter-drake'); // 潛修者 Lv.0-5
    const curse = getCardById('player-133'); // 《阿撒托斯的駭人詛咒》Lv.3 潛修者卓越卡

    expect(getMaxCopiesForCard(blackFan, trish)).toBe(1);
    expect(getMaxCopiesForCard(redClock, trish)).toBe(1);
    expect(getMaxCopiesForCard(curse, dexter)).toBe(1);

    expect(getEffectiveCardXp(blackFan)).toBe(6);
    expect(getEffectiveCardXp(redClock)).toBe(6);
    expect(getEffectiveCardXp(curse)).toBe(6);

    const deck: DeckItem = {
      ...createEmptyDeck('campaign'),
      investigatorId: trish.id,
      cards: {
        [blackFan.id]: 1,
        [redClock.id]: 1,
      },
    };
    const stats = getDeckStats(deck);
    expect(stats.mainCount).toBe(2);
    expect(stats.totalXp).toBe(12);
    expect(stats.starterViolations).toContain(blackFan.id);
    expect(stats.starterViolations).toContain(redClock.id);

    // 假設性 xp=0 卓越卡邊界：上限仍為 1、有效 XP 為 0，起始模式合法
    const hypotheticalZeroXpExceptional: Card = {
      ...blackFan,
      id: 'mock-zero-exceptional',
      name: '零費卓越測試卡',
      xp: 0,
      originalText: '卓越。\n測試效果。',
    };
    expect(isExceptionalCard(hypotheticalZeroXpExceptional)).toBe(true);
    expect(getMaxCopiesForCard(hypotheticalZeroXpExceptional, trish)).toBe(1);
    expect(getEffectiveCardXp(hypotheticalZeroXpExceptional)).toBe(0);
    expect(isCardLegalForMode(hypotheticalZeroXpExceptional, trish, 'starter')).toBe(true);
  });

  it('永久卡判定：精確識別 6 張收錄永久卡，不計入主牌庫張數上限但仍計入 XP 與職階/起始等級限制', () => {
    const permanentIds = CARDS.filter((c) => isPermanentCard(c)).map((c) => c.id);
    expect(permanentIds.sort()).toEqual([
      'player-137',
      'player-175',
      'player-176',
      'player-59',
      'player-90',
      'scenario-253',
    ]);

    const joe = getCardById('joe-diamond'); // 探求者 0-5, 守衛者 0-2, 中立 0-5
    const daniela = getCardById('daniela-reyes'); // 守衛者 0-5, 求生者 0-2, 中立 0-5
    const studied = getCardById('player-59'); // 《苦心鑽研》探求者 Lv.3 永久
    const charisma = getCardById('player-175'); // 《魅力超凡》中立 Lv.3 永久
    const arcane = getCardById('player-137'); // 《秘法歷練》潛修者 Lv.3 永久

    // 職階與等級限制依然適用
    expect(isCardLegalForMode(studied, joe, 'campaign')).toBe(true);
    expect(isCardLegalForMode(studied, daniela, 'campaign')).toBe(false);
    expect(isCardLegalForMode(arcane, daniela, 'campaign')).toBe(false);

    // 起始模式 (Lv.0) 依然擋下 Lv.3 永久卡
    expect(isCardLegalForMode(studied, joe, 'starter')).toBe(false);
    expect(isCardLegalForMode(charisma, joe, 'starter')).toBe(false);

    // 牌組統計：不計入 mainCount，獨立計入 permanentCount 與 extraCount，且計入 totalXp
    const normalLv0 = CARDS.find(
      (c) => c.faction === '探求者' && c.xp === 0 && !c.role.endsWith('專屬') && !isPermanentCard(c),
    )!;
    const deck: DeckItem = {
      ...createEmptyDeck('campaign'),
      investigatorId: joe.id,
      cards: {
        [studied.id]: 1,
        [charisma.id]: 1,
        [normalLv0.id]: 2,
      },
    };
    const stats = getDeckStats(deck);
    expect(stats.mainCount).toBe(2);
    expect(stats.permanentCount).toBe(2);
    expect(stats.extraCount).toBe(2);
    expect(stats.totalCount).toBe(4);
    expect(stats.totalXp).toBe(6);
    expect(stats.starterViolations).toEqual(expect.arrayContaining([studied.id, charisma.id]));
  });

  it('專屬卡與專屬弱點：涵蓋全 10 位調查員（安德烈·皮特爾 4 張，其餘 9 位各 2 張）且不可移除自動補齊', () => {
    const investigators = CARDS.filter((c) => c.type === '調查員');
    expect(investigators).toHaveLength(10);

    for (const inv of investigators) {
      const sigs = getSignatureCardsForInvestigator(inv);
      if (inv.id === 'starter_investigator-8') {
        expect(sigs, '安德烈·皮特爾應有 4 張專屬卡／弱點').toHaveLength(4);
      } else {
        expect(sigs, `${inv.name} 應有 2 張專屬卡／弱點`).toHaveLength(2);
      }
      for (const sc of sigs) {
        expect(isLockedSignatureCard(sc, inv)).toBe(true);
        // 專屬卡對其他調查員應非鎖定專屬
        const other = investigators.find((x) => x.id !== inv.id)!;
        expect(isLockedSignatureCard(sc, other)).toBe(false);
      }
      expect(isLockedSignatureCard(inv, inv)).toBe(false);
    }

    // ensureSignatureCardsInDeck 自動補齊缺失或被歸零之專屬卡，保留既有合法卡
    const andre = getCardById('starter_investigator-8');
    const andreSigs = getSignatureCardsForInvestigator(andre);
    const partialDeck: DeckItem = {
      ...createEmptyDeck('starter'),
      investigatorId: andre.id,
      cards: {
        [andreSigs[0].id]: 0,
      },
    };
    const ensured = ensureSignatureCardsInDeck(partialDeck);
    for (const sc of andreSigs) {
      expect(ensured.cards[sc.id]).toBe(1);
    }

    // 未選調查員或無效調查員時不崩潰
    const noInvDeck = ensureSignatureCardsInDeck(createEmptyDeck());
    expect(noInvDeck.cards).toEqual({});
    const invalidInvDeck = ensureSignatureCardsInDeck({
      ...createEmptyDeck(),
      investigatorId: 'non-existent-inv',
    });
    expect(invalidInvDeck.cards).toEqual({});
  });

  it('起始模式 vs 劇本模式合規性與升級 XP 差額精算（含基準快照、同卡名配對、純新增 Lv.0 與卓越卡 ×2）', () => {
    const daniela = getCardById('daniela-reyes');
    const tommy = getCardById('starter_investigator-2');
    const m1911Lv0A = getCardById('m1911-pistol'); // 《M1911手槍》Lv.0
    const m1911Lv0B = getCardById('player-34'); // 《M1911手槍》Lv.0 (另一卡號)
    const m1911Lv2 = getCardById('player-45'); // 《M1911手槍》Lv.2
    const guardianLv0 = CARDS.find(
      (c) =>
        c.faction === '守衛者' &&
        c.xp === 0 &&
        !c.role.endsWith('專屬') &&
        c.name !== 'M1911手槍',
    )!;
    const guardianLv3 = CARDS.find(
      (c) => c.faction === '守衛者' && c.xp >= 3 && !c.role.endsWith('專屬'),
    )!;

    // 起始模式僅允許 Lv.0 與自身專屬卡
    expect(isCardLegalForMode(m1911Lv0A, daniela, 'starter')).toBe(true);
    expect(isCardLegalForMode(m1911Lv2, daniela, 'starter')).toBe(false);
    expect(isCardLegalForMode(m1911Lv2, daniela, 'campaign')).toBe(true);
    expect(isCardLegalForMode(guardianLv3, daniela, 'starter')).toBe(false);
    expect(isCardLegalForMode(guardianLv3, daniela, 'campaign')).toBe(true);

    // 起始模式下即使主牌庫滿 30 張，只要含 Lv.1+ 卡牌仍不可標記為 isComplete
    const fillerCards = CARDS.filter(
      (c) =>
        c.faction === '守衛者' &&
        c.xp === 0 &&
        !c.role.endsWith('專屬') &&
        !isPermanentCard(c),
    ).slice(0, 14);
    const cardsMap: Record<string, number> = { [m1911Lv2.id]: 2 };
    for (const c of fillerCards) {
      cardsMap[c.id] = 2; // 14 * 2 + 2 = 30 張
    }
    const starterViolationDeck = ensureSignatureCardsInDeck({
      ...createEmptyDeck('starter'),
      investigatorId: daniela.id,
      cards: cardsMap,
    });
    const starterValidation = getDeckValidationInfo(starterViolationDeck);
    expect(starterValidation.stats.mainCount).toBe(30);
    expect(starterValidation.hasStarterViolation).toBe(true);
    expect(starterValidation.isComplete).toBe(false);

    // 切為劇本模式即為完整合規
    const campaignValidation = getDeckValidationInfo({
      ...starterViolationDeck,
      mode: 'campaign',
    });
    expect(campaignValidation.hasStarterViolation).toBe(false);
    expect(campaignValidation.isComplete).toBe(true);

    // 1. 無基準快照：upgradeDeltaXp 等於總 XP（含卓越卡 ×2，排除專屬與弱點）
    const trish = getCardById('trish-scarborough');
    const blackFan = getCardById('player-106'); // Lv.3 卓越 (6 XP)
    expect(
      computeUpgradeDeltaXp(
        {
          [blackFan.id]: 1,
          [getSignatureCardsForInvestigator(trish)[0].id]: 1,
        },
        undefined,
        CARDS,
        trish,
      ),
    ).toBe(6);

    // 2. 同 ID 保留：差額嚴格為 0 XP
    expect(
      computeUpgradeDeltaXp(
        { [m1911Lv0A.id]: 2, [guardianLv3.id]: 1 },
        { [m1911Lv0A.id]: 2, [guardianLv3.id]: 1 },
        CARDS,
        tommy,
      ),
    ).toBe(0);

    // 3. 同卡名升級配對：《M1911手槍》Lv.0 -> Lv.2（1 張差額 2 XP）；純新增第 2 張 Lv.2（2 XP）；純新增 Lv.0 卡牌（至少 1 XP）
    const baseline = {
      [m1911Lv0A.id]: 1,
      [m1911Lv0B.id]: 1,
    };
    const upgraded = {
      [m1911Lv0A.id]: 1, // 保留同 ID，0 XP
      [m1911Lv2.id]: 2, // 1 張配對掉 m1911Lv0B (2-0=2 XP)，第 2 張純新增 (+2 XP)
      [guardianLv0.id]: 1, // 純新增 Lv.0 卡牌，至少花費 1 XP
    };
    expect(computeUpgradeDeltaXp(upgraded, baseline, CARDS, tommy)).toBe(5);

    // 4. 卓越卡由無到有升級加入：花費 2 × XP
    expect(
      computeUpgradeDeltaXp(
        { [blackFan.id]: 1 },
        { [guardianLv0.id]: 1 },
        CARDS,
        trish,
      ),
    ).toBe(6);

    // 5. 同卡名高階升級為更高階，若差額為 0（同卡名跨版本重印替換）仍至少 1 XP，且專屬卡／弱點異動為 0 XP
    const danielaSigs = getSignatureCardsForInvestigator(daniela);
    expect(
      computeUpgradeDeltaXp(
        { [m1911Lv0B.id]: 1, [danielaSigs[0].id]: 1 },
        { [m1911Lv0A.id]: 1 },
        CARDS,
        daniela,
      ),
    ).toBe(1);
  });
});

describe('R2 備份編解碼、純文字牌表與 URL 分享驗證（backupCodec.ts）', () => {
  it('exportBackupJson 與 parseAndValidateBackup 完整往返並保護顯示偏好互斥規則', () => {
    const daniela = getCardById('daniela-reyes');
    const charisma = getCardById('player-175'); // 永久 Lv.3
    const m1911 = getCardById('m1911-pistol');
    const sigs = getSignatureCardsForInvestigator(daniela);

    const sampleDecks: DeckItem[] = [
      {
        id: 'deck_test_1',
        name: '丹妮拉劇本測試',
        investigatorId: daniela.id,
        cards: {
          [sigs[0].id]: 1,
          [sigs[1].id]: 1,
          [charisma.id]: 1,
          [m1911.id]: 2,
        },
        updatedAt: 1700000000000,
        mode: 'campaign',
        baselineCards: {
          [sigs[0].id]: 1,
          [sigs[1].id]: 1,
          [m1911.id]: 2,
        },
      },
      {
        id: 'deck_test_2',
        name: '起始空牌組',
        investigatorId: null,
        cards: {},
        updatedAt: 1700000000123,
        mode: 'starter',
      },
    ];

    const json = exportBackupJson(
      {
        favorites: ['daniela-reyes', 'm1911-pistol', 'daniela-reyes'],
        decks: sampleDecks,
        displayPreferences: { hideIcons: true, hideIconText: true },
      },
      { download: false },
    );

    const parsed = parseAndValidateBackup(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.warnings).toEqual([]);
    expect(parsed.payload.version).toBe(1);
    expect(parsed.payload.app).toBe('arkham-horror-vue');
    expect(parsed.payload.favorites).toEqual(['daniela-reyes', 'm1911-pistol']);
    expect(parsed.payload.displayPreferences).toEqual({
      hideIcons: true,
      hideIconText: false, // 互斥修正
    });
    expect(parsed.payload.decks).toHaveLength(2);
    expect(parsed.payload.decks[0]).toMatchObject({
      id: 'deck_test_1',
      name: '丹妮拉劇本測試',
      investigatorId: 'daniela-reyes',
      mode: 'campaign',
      baselineCards: sampleDecks[0].baselineCards,
    });
    expect(parsed.payload.decks[0].cards[charisma.id]).toBe(1);
    expect(parsed.payload.decks[0].cards[m1911.id]).toBe(2);
    expect(parsed.payload.decks[1].mode).toBe('starter');
  });

  it('AES-256-GCM 加密與解密備份字串完整往返（密碼 AHC100-AHC105、隨機鹽值與竄改防護）', async () => {
    expect(BACKUP_CRYPTO_PASSWORD).toBe('AHC100-AHC105');

    const daniela = getCardById('daniela-reyes');
    const sigs = getSignatureCardsForInvestigator(daniela);
    const m1911 = getCardById('m1911-pistol');
    const input = {
      favorites: ['daniela-reyes', 'm1911-pistol'],
      decks: [
        {
          id: 'deck_aes_1',
          name: 'AES加密測試牌組',
          investigatorId: daniela.id,
          cards: {
            [sigs[0].id]: 1,
            [sigs[1].id]: 1,
            [m1911.id]: 2,
          },
          updatedAt: 1700000000999,
          mode: 'campaign' as const,
        },
      ],
      displayPreferences: { hideIcons: false, hideIconText: true },
    };

    const encryptedA = await exportEncryptedBackup(input, { download: false });
    const encryptedB = await exportEncryptedBackup(input, { download: false });

    // 必須是指定前綴的純字串、不包含明文、且因隨機 salt/iv 兩次加密密文不相同
    expect(isEncryptedBackupString(encryptedA)).toBe(true);
    expect(encryptedA.startsWith(ENCRYPTED_BACKUP_PREFIX)).toBe(true);
    expect(encryptedA).not.toContain('AES加密測試牌組');
    expect(encryptedA).not.toContain('daniela-reyes');
    expect(encryptedA).not.toBe(encryptedB);

    // 使用預設密碼 AHC100-AHC105 解密並驗證還原完整資料
    const restored = await decryptAndValidateBackup(encryptedA);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.payload.favorites).toEqual(['daniela-reyes', 'm1911-pistol']);
    expect(restored.payload.decks).toHaveLength(1);
    expect(restored.payload.decks[0].name).toBe('AES加密測試牌組');
    expect(restored.payload.decks[0].cards[m1911.id]).toBe(2);
    expect(restored.payload.displayPreferences).toEqual({
      hideIcons: false,
      hideIconText: true,
    });

    // 密碼錯誤、竄改密文或直接傳入明文 JSON 皆須拒絕
    await expect(decryptBackupString(encryptedA, 'WRONG-PASS')).rejects.toThrow(/解密失敗/);
    const tampered = `${encryptedA.slice(0, -4)}AAAA`;
    const tamperedRes = await decryptAndValidateBackup(tampered);
    expect(tamperedRes.ok).toBe(false);

    const plainAttempt = await decryptAndValidateBackup(
      exportBackupJson(input, { download: false }),
    );
    expect(plainAttempt.ok).toBe(false);

    // 直接測試 encryptBackupString / decryptBackupString 明文往返
    const rawCipher = await encryptBackupString('{"hello":"arkham"}');
    expect(await decryptBackupString(rawCipher)).toBe('{"hello":"arkham"}');
  });

  it('parseAndValidateBackup 對損毀格式回傳明確錯誤，對髒欄位安全清洗並自動補齊專屬卡', () => {
    expect(parseAndValidateBackup('{not-json').ok).toBe(false);
    expect(parseAndValidateBackup('[]').ok).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ version: 2, decks: [], favorites: [] })).ok).toBe(
      false,
    );
    expect(
      parseAndValidateBackup(JSON.stringify({ version: 1, app: 'other-app', decks: [], favorites: [] }))
        .ok,
    ).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ version: 1, favorites: [] })).ok).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ version: 1, decks: [] })).ok).toBe(false);

    const trish = getCardById('trish-scarborough');
    const trishSigs = getSignatureCardsForInvestigator(trish);
    const blackFan = getCardById('player-106'); // 卓越，上限 1
    const illegalGuardianLv5 = CARDS.find(
      (c) => c.faction === '守衛者' && c.xp >= 3 && !c.role.endsWith('專屬'),
    )!;
    const rogueLv0 = CARDS.find(
      (c) => c.faction === '流浪者' && c.xp === 0 && !c.role.endsWith('專屬'),
    )!;

    const dirtyPayload = JSON.stringify({
      version: 1,
      app: 'arkham-horror-vue',
      favorites: ['trish-scarborough', 'nonexistent-card', 123],
      decks: [
        'invalid-deck-item',
        {
          id: 'dirty-trish',
          name: '髒資料特里希',
          investigatorId: trish.id,
          // 故意缺少專屬卡、投入超上限與非法卡、含無效 ID
          cards: {
            [blackFan.id]: 3,
            [rogueLv0.id]: 9,
            [illegalGuardianLv5.id]: 1,
            'fake-card-id': 2,
          },
        },
        {
          id: 'bad-inv',
          name: '無效調查員降級',
          investigatorId: 'not-an-investigator',
          cards: {},
        },
      ],
    });

    const result = parseAndValidateBackup(dirtyPayload);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.payload.favorites).toEqual(['trish-scarborough']);
    expect(result.payload.decks).toHaveLength(2);
    expect(result.warnings.length).toBeGreaterThanOrEqual(4);

    const cleanedTrish = result.payload.decks[0];
    expect(cleanedTrish.cards[blackFan.id]).toBe(1);
    expect(cleanedTrish.cards[rogueLv0.id]).toBe(2);
    expect(cleanedTrish.cards[illegalGuardianLv5.id]).toBeUndefined();
    expect(cleanedTrish.cards['fake-card-id']).toBeUndefined();
    // 自動補齊專屬卡與弱點
    for (const sc of trishSigs) {
      expect(cleanedTrish.cards[sc.id]).toBe(1);
    }

    expect(result.payload.decks[1].investigatorId).toBeNull();
  });

  it('formatDeckAsText 完整呈現標題、調查員、模式、各分類區段（含永久/卓越/弱點標籤）與張數', () => {
    const trish = getCardById('trish-scarborough');
    const charisma = getCardById('player-175'); // 永久 Lv.3
    const blackFan = getCardById('player-106'); // 支援 卓越 Lv.3
    const rogueEvent = CARDS.find(
      (c) => c.faction === '流浪者' && c.type === '事件' && !c.role.endsWith('專屬'),
    )!;
    const rogueSkill = CARDS.find(
      (c) => c.faction === '流浪者' && c.type === '技能' && !c.role.endsWith('專屬'),
    )!;
    const basicWeakness = CARDS.find((c) => c.faction === '基礎弱點')!;

    const deck = ensureSignatureCardsInDeck({
      ...createEmptyDeck('campaign'),
      name: '特里希實戰測試',
      investigatorId: trish.id,
      cards: {
        [charisma.id]: 1,
        [blackFan.id]: 1,
        [rogueEvent.id]: 2,
        [rogueSkill.id]: 2,
        [basicWeakness.id]: 1,
      },
    });

    const text = formatDeckAsText(deck);
    expect(text).toContain('【詭鎮奇談牌組】特里希實戰測試');
    expect(text).toContain('調查員：特里希·斯卡波羅');
    expect(text).toContain('模式：劇本升級模式｜主牌庫：5/30 張｜專屬／弱點：3 張｜永久卡：1 張｜總經驗：9 XP');
    expect(text).toContain('--- 永久卡 (1) ---');
    expect(text).toContain('1× 魅力超凡 (Lv.3) [永久]');
    expect(text).toContain('--- 專屬與弱點 (3) ---');
    expect(text).toContain('[弱點]');
    expect(text).toContain('--- 支援 (1) ---');
    expect(text).toContain('1× 黑色扇子 (Lv.3) [卓越]');
    expect(text).toContain('--- 事件 (2) ---');
    expect(text).toContain(`2× ${rogueEvent.name} (Lv.${rogueEvent.xp})`);
    expect(text).toContain('--- 技能 (2) ---');
    expect(text).toContain(`2× ${rogueSkill.name} (Lv.${rogueSkill.xp})`);

    // 空牌組與起始模式預設文案
    const emptyText = formatDeckAsText(createEmptyDeck('starter'));
    expect(emptyText).toContain('【詭鎮奇談牌組】未命名牌組');
    expect(emptyText).toContain('調查員：尚未選擇');
    expect(emptyText).toContain('模式：起始牌組模式 (Lv.0)');
  });

  it('encodeDeckShareParam / decodeDeckShareParam / generateDeckShareUrl 往返還原與防呆', () => {
    const andre = getCardById('starter_investigator-8');
    const andreSigs = getSignatureCardsForInvestigator(andre);
    const blackFan = getCardById('player-106');
    const charisma = getCardById('player-175');
    const rogueCards = CARDS.filter(
      (c) =>
        c.faction === '流浪者' &&
        !c.role.endsWith('專屬') &&
        !isExceptionalCard(c) &&
        !isPermanentCard(c),
    ).slice(0, 14);

    const cardMap: Record<string, number> = {
      [blackFan.id]: 1,
      [charisma.id]: 1,
    };
    for (const c of rogueCards) {
      cardMap[c.id] = 2;
    }

    // 故意省略部分專屬卡，確認解碼後會自動補齊 4 張
    const sourceDeck: DeckItem = {
      ...createEmptyDeck('starter'),
      name: '安德烈·多行動分享組',
      investigatorId: andre.id,
      cards: cardMap,
    };

    const encoded = encodeDeckShareParam(sourceDeck);
    expect(encoded.startsWith('v2.')).toBe(true);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(encoded.length).toBeLessThan(650);

    const decoded = decodeDeckShareParam(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.name).toBe('安德烈·多行動分享組');
    expect(decoded!.investigatorId).toBe(andre.id);
    expect(decoded!.mode).toBe('starter');
    expect(decoded!.cards[blackFan.id]).toBe(1);
    expect(decoded!.cards[charisma.id]).toBe(1);
    for (const c of rogueCards) {
      expect(decoded!.cards[c.id]).toBe(2);
    }
    for (const sc of andreSigs) {
      expect(decoded!.cards[sc.id]).toBe(1);
    }

    // 即使日後擴充卡牌導致陣列順序改變，v2 仍以穩定 card.id 精準還原
    const reversedCards = [...CARDS].reverse();
    const decodedAfterReorder = decodeDeckShareParam(encoded, reversedCards);
    expect(decodedAfterReorder).not.toBeNull();
    expect(decodedAfterReorder!.investigatorId).toBe(andre.id);
    expect(decodedAfterReorder!.cards[blackFan.id]).toBe(1);
    expect(decodedAfterReorder!.cards[charisma.id]).toBe(1);

    // 向下相容舊版 v1（陣列索引）分享連結
    const invIdx = CARDS.findIndex((c) => c.id === andre.id);
    const blackFanIdx = CARDS.findIndex((c) => c.id === blackFan.id);
    const legacyPayload = JSON.stringify({
      n: '舊版 v1 分享測試',
      i: invIdx,
      m: 0,
      c: [[blackFanIdx, 1]],
    });
    const legacyB64 = Buffer.from(legacyPayload, 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const decodedLegacy = decodeDeckShareParam(`v1.${legacyB64}`);
    expect(decodedLegacy).not.toBeNull();
    expect(decodedLegacy!.name).toBe('舊版 v1 分享測試');
    expect(decodedLegacy!.investigatorId).toBe(andre.id);
    expect(decodedLegacy!.cards[blackFan.id]).toBe(1);

    // 分享網址組裝支援 GitHub Pages 子路徑並清除既有查詢與 hash
    const url = generateDeckShareUrl(sourceDeck, 'https://example.github.io/arkham-horror-vue/?old=1#/cards');
    expect(url).toBe(`https://example.github.io/arkham-horror-vue/#/deck?share=${encoded}`);

    // 損毀與非法格式皆安全回傳 null
    expect(decodeDeckShareParam('')).toBeNull();
    expect(decodeDeckShareParam('v2.abc')).toBeNull();
    expect(decodeDeckShareParam('v1.')).toBeNull();
    expect(decodeDeckShareParam('v1.!!!invalid_base64!!!')).toBeNull();
    const badInvPayload = `v1.${btoa(JSON.stringify({ n: 'bad', i: 9999, m: 0, c: [] }))}`;
    expect(decodeDeckShareParam(badInvPayload)).toBeNull();
  });
});

describe('R4 統計圖表、起手模擬與同名升級卡對照（deckStats / mulligan / cardUpgrades）', () => {
  it('calculateDeckChartStats 正確計算費用曲線（排除 null 與永久卡、處理 X 與 5+）、類型比例與頓號技能圖示', () => {
    const daniela = getCardById('daniela-reyes');
    const charisma = getCardById('player-175'); // 永久 (cost: null)
    const xCostCard = CARDS.find((c) => c.cost === 'X' && c.type !== '調查員')!;
    const highCostCard = CARDS.find(
      (c) => typeof c.cost === 'number' && c.cost >= 5 && c.type !== '調查員',
    )!;
    const cost2Card = CARDS.find(
      (c) => c.cost === 2 && c.type === '支援' && !c.role.endsWith('專屬'),
    )!;
    const skillCard = CARDS.find(
      (c) => c.type === '技能' && c.cost === null && c.icons.includes('、'),
    )!;
    const multiIconCard = CARDS.find((c) => c.icons === '意志×1、智力×1、萬能×1')!;
    expect(xCostCard).toBeDefined();
    expect(highCostCard).toBeDefined();
    expect(skillCard).toBeDefined();
    expect(multiIconCard).toBeDefined();

    // 額外模擬一張帶非 null 費用的永久卡，驗證不會混入費用曲線
    const mockPaidPermanent: Card = {
      ...charisma,
      id: 'mock-paid-permanent',
      cost: 2,
      icons: '—',
    };

    const testCards = [...CARDS, mockPaidPermanent];
    const deck: DeckItem = {
      ...createEmptyDeck('campaign'),
      investigatorId: daniela.id,
      cards: {
        [xCostCard.id]: 1,
        [highCostCard.id]: 1,
        [cost2Card.id]: 2,
        [skillCard.id]: 2, // cost === null
        [multiIconCard.id]: 2, // 意志×1、智力×1、萬能×1 => 各 +2
        [mockPaidPermanent.id]: 1, // 永久卡即使有 cost: 2 也不計入費用曲線
      },
    };

    const stats = calculateDeckChartStats(deck, testCards);
    const costMap = Object.fromEntries(stats.costCurve.map((b) => [b.label, b.count]));
    expect(Object.keys(costMap)).toEqual(['0', '1', '2', '3', '4', '5+', 'X']);
    expect(costMap['X']).toBe(1);
    expect(costMap['5+']).toBe(1);

    // 計算預期各桶位（加上 multiIconCard 與 xCostCard/highCostCard/cost2Card）
    let expected2 = 2;
    if (multiIconCard.cost === 2) expected2 += 2;
    expect(costMap['2']).toBe(expected2);
    // 總費用曲線數量必排除 skillCard (2 張) 與 mockPaidPermanent (1 張)
    const totalCurveCount = stats.costCurve.reduce((sum, b) => sum + b.count, 0);
    const expectedCurveCount =
      1 + 1 + 2 + (!isPermanentCard(multiIconCard) && multiIconCard.cost !== null ? 2 : 0);
    expect(totalCurveCount).toBe(expectedCurveCount);

    // 類型比例加總等於非調查員卡牌總數 9 張
    const totalTypeCount = stats.typeBreakdown.reduce((sum, item) => sum + item.count, 0);
    expect(totalTypeCount).toBe(9);

    // 技能圖示正則正確解析頓號連接的多圖示（如「意志×1、智力×1、萬能×1」× 2 張）
    const skillCounts = Object.fromEntries(stats.skillIcons.map((s) => [s.key, s.count]));
    expect(skillCounts.willpower).toBeGreaterThanOrEqual(2);
    expect(skillCounts.intellect).toBeGreaterThanOrEqual(2);
    expect(skillCounts.wild).toBeGreaterThanOrEqual(2);
    expect(stats.totalSkillIcons).toBe(
      stats.skillIcons.reduce((sum, item) => sum + item.count, 0),
    );
  });

  it('buildDrawLibrary / drawInitialOpeningHand / performMulligan：永久卡在場上、弱點置旁補滿 5 張、僅重調 1 次並洗回弱點', () => {
    const daniela = getCardById('daniela-reyes');
    const charisma = getCardById('player-175'); // 永久卡
    const inHarmsWay = getCardById('in-harms-way'); // 專屬弱點
    const basicWeakness = CARDS.find((c) => c.faction === '基礎弱點')!;
    const normalCards = CARDS.filter(
      (c) =>
        c.faction === '守衛者' &&
        c.xp === 0 &&
        !c.role.endsWith('專屬') &&
        !isPermanentCard(c),
    ).slice(0, 6);

    const cardsMap: Record<string, number> = {
      [charisma.id]: 1,
      [inHarmsWay.id]: 1,
      [basicWeakness.id]: 1,
    };
    for (const c of normalCards) {
      cardsMap[c.id] = 2; // 12 張一般牌 + 2 張弱點 = 14 張進牌庫
    }
    const deck: DeckItem = {
      ...createEmptyDeck('campaign'),
      investigatorId: daniela.id,
      cards: cardsMap,
    };

    const { library, permanentInPlay } = buildDrawLibrary(deck);
    expect(permanentInPlay.map((c) => c.id)).toEqual([charisma.id]);
    expect(library).toHaveLength(14);
    expect(library.some((c) => c.id === charisma.id)).toBe(false);

    // 構造確定性牌庫：前 2 張刻意放弱點（rng 回傳 0.999999 使 Fisher-Yates 不交換位置）
    const orderedLibrary: Card[] = [
      inHarmsWay,
      basicWeakness,
      ...normalCards.slice(0, 5),
      normalCards[5],
      normalCards[5],
    ];
    const identityRng = () => 0.999999;

    const opened = drawInitialOpeningHand(orderedLibrary, identityRng, permanentInPlay);
    expect(opened.permanentInPlay.map((c) => c.id)).toEqual([charisma.id]);
    expect(opened.hand).toHaveLength(5);
    expect(opened.hand.every((c) => c.faction !== '弱點' && c.faction !== '基礎弱點')).toBe(true);
    expect(opened.setAsideWeaknesses).toHaveLength(2);
    expect(opened.mulliganHistory).toHaveLength(2);
    expect(opened.hasMulliganed).toBe(false);
    expect(opened.drawPile).toHaveLength(2);

    // 執行 1 次重調：把第 0, 2 張換掉，且若補抽過程中再遇弱點一樣置旁
    const seededRng = createSeededRng(7);
    const keptId1 = opened.hand[1].id;
    const keptId3 = opened.hand[3].id;
    const keptId4 = opened.hand[4].id;

    const afterMulligan = performMulligan(opened, [0, 2], seededRng);
    expect(afterMulligan.hasMulliganed).toBe(true);
    expect(afterMulligan.hand).toHaveLength(5);
    expect(afterMulligan.hand.slice(0, 3).map((c) => c.id)).toEqual([keptId1, keptId3, keptId4]);
    // 重調後置旁弱點清空並全部洗回抽牌庫
    expect(afterMulligan.setAsideWeaknesses).toEqual([]);
    expect(afterMulligan.hand.length + afterMulligan.drawPile.length).toBe(orderedLibrary.length);
    expect(
      afterMulligan.drawPile.some((c) => c.id === inHarmsWay.id) &&
        afterMulligan.drawPile.some((c) => c.id === basicWeakness.id),
    ).toBe(true);

    // 禁止第 2 次重調：再次呼叫 performMulligan 狀態維持不變
    const secondAttempt = performMulligan(afterMulligan, [0, 1, 2], seededRng);
    expect(secondAttempt.hand.map((c) => c.id)).toEqual(afterMulligan.hand.map((c) => c.id));
    expect(secondAttempt.drawPile.map((c) => c.id)).toEqual(
      afterMulligan.drawPile.map((c) => c.id),
    );

    // 極端邊界：牌庫內非弱點不足 5 張時全部抽出而不死循環
    const tinyState = drawInitialOpeningHand([inHarmsWay, normalCards[0], normalCards[1]], identityRng);
    expect(tinyState.hand).toHaveLength(2);
    expect(tinyState.setAsideWeaknesses).toHaveLength(1);
    expect(tinyState.drawPile).toHaveLength(0);
  });

  it('getCardUpgradeFamily & diffCardCapabilities：排除 5 組全 Lv.0 遭遇/地點卡、精確涵蓋 40 組升級家族與同階多分支', () => {
    // 1. 排除遭遇/地點/調查員/弱點/規則速查（包含 5 組同名全 Lv.0 遭遇/地點卡）
    const excludedNames = ['火焰僕從', '市中心', '市郊', '米斯卡塔尼克大學', '下水道隧道'];
    for (const name of excludedNames) {
      const sample = CARDS.find((c) => c.name === name);
      expect(sample, `應存在遭遇/地點樣本 ${name}`).toBeDefined();
      expect(getCardUpgradeFamily(sample)).toEqual([]);
    }
    expect(getCardUpgradeFamily(getCardById('daniela-reyes'))).toEqual([]);
    expect(getCardUpgradeFamily(getCardById('reference-1'))).toEqual([]);
    expect(getCardUpgradeFamily(getCardById('in-harms-way'))).toEqual([]);

    // 2. 全量掃描應精確命中 40 組跨等級玩家升級家族
    const familyNames = new Set<string>();
    for (const card of CARDS) {
      const family = getCardUpgradeFamily(card);
      if (family.length > 0) {
        familyNames.add(card.name);
        const xps = new Set(family.map((f) => f.card.xp));
        expect(xps.size).toBeGreaterThanOrEqual(2);
      }
    }
    expect(familyNames.size).toBe(40);

    // 3. 《M1911手槍》家族（2 張 Lv.0 + 1 張 Lv.2）
    const m1911Lv0 = getCardById('m1911-pistol');
    const m1911Lv2 = getCardById('player-45');
    const m1911Family = getCardUpgradeFamily(m1911Lv0);
    expect(m1911Family).toHaveLength(3);
    expect(m1911Family.map((v) => v.card.xp)).toEqual([0, 0, 2]);
    expect(m1911Family[0].isCurrent).toBe(true);
    expect(m1911Family[2].xpDiffFromCurrent).toBe(2);

    const m1911Diff = diffCardCapabilities(m1911Lv0, m1911Lv2);
    expect(m1911Diff.xpDiff).toBe(2);
    expect(m1911Diff.effectiveXpDiff).toBe(2);
    expect(m1911Diff.iconsChanged).toBe(true);

    // 4. 《法老卷軸》家族（1 張 Lv.0 + 3 張同階 Lv.4 分支，依 number 升冪排序）
    const scrollLv0 = CARDS.find((c) => c.name === '法老卷軸' && c.xp === 0)!;
    const scrollFamily = getCardUpgradeFamily(scrollLv0);
    expect(scrollFamily).toHaveLength(4);
    expect(scrollFamily.map((v) => v.card.xp)).toEqual([0, 4, 4, 4]);
    expect(scrollFamily.slice(1).map((v) => v.card.subtitle)).toEqual([
      '芭絲特之真言',
      '拉之真言',
      '賽特之真言',
    ]);

    // 5. 同卡對照與卓越卡 effectiveXpDiff 驗證
    expect(diffCardCapabilities(m1911Lv0, m1911Lv0).summaryDiff).toBe('目前檢視版本');
    const blackFan = getCardById('player-106'); // Lv.3 卓越 (有效 6 XP)
    const costDiffCheck = diffCardCapabilities(m1911Lv0, blackFan);
    expect(costDiffCheck.xpDiff).toBe(3);
    expect(costDiffCheck.effectiveXpDiff).toBe(6);
    expect(costDiffCheck.costDiffLabel).toBe('費用不變');
  });
});

describe('R5 混亂袋預設、操作引擎、機率統計與首頁資料契約', () => {
  it('三劇本 × 四難度預設標記配置與總顆數完全符合官方規則', () => {
    expect(CHAOS_TOKEN_ORDER).toHaveLength(16);
    for (const key of CHAOS_TOKEN_ORDER) {
      expect(CHAOS_TOKEN_META[key]).toBeDefined();
    }
    expect(CHAOS_SCENARIO_LIST.map((s) => s.id)).toEqual([
      'spreading-flames',
      'smoke-and-mirrors',
      'queen-of-ash',
    ]);
    expect(ROUND_PHASES.map((p) => p.id)).toEqual([
      'mythos',
      'investigation',
      'enemy',
      'upkeep',
    ]);

    const expectedTotals: Record<ChaosScenarioId, Record<ChaosDifficulty, number>> = {
      'spreading-flames': { easy: 16, standard: 16, hard: 17, expert: 18 },
      'smoke-and-mirrors': { easy: 18, standard: 18, hard: 19, expert: 20 },
      'queen-of-ash': { easy: 19, standard: 20, hard: 22, expert: 24 },
    };

    const scenarios: ChaosScenarioId[] = ['spreading-flames', 'smoke-and-mirrors', 'queen-of-ash'];
    const diffs: ChaosDifficulty[] = ['easy', 'standard', 'hard', 'expert'];

    for (const scenario of scenarios) {
      for (const diff of diffs) {
        const bag = createChaosBagFromPreset(scenario, diff);
        const total = getTotalRemainingCount(bag);
        expect(total, `${scenario}/${diff} 總顆數`).toBe(expectedTotals[scenario][diff]);
      }
    }

    // 細部核對劇本一普通難度、劇本二 +2 elderThing、劇本三進階追加顆數
    const s1Std = CHAOS_SCENARIO_PRESETS['spreading-flames'].difficulties.standard;
    expect(s1Std).toMatchObject({
      plus1: 1,
      zero: 2,
      minus1: 3,
      minus2: 2,
      minus3: 1,
      minus4: 1,
      skull: 2,
      cultist: 1,
      tablet: 1,
      autofail: 1,
      elderSign: 1,
      elderThing: 0,
    });
    expect(CHAOS_SCENARIO_PRESETS['spreading-flames'].referenceCardId).toBe('scenario-177');
    expect(CHAOS_SCENARIO_PRESETS['smoke-and-mirrors'].referenceCardId).toBe('scenario-205');
    expect(CHAOS_SCENARIO_PRESETS['queen-of-ash'].referenceCardId).toBe('scenario-240');

    const s2Exp = CHAOS_SCENARIO_PRESETS['smoke-and-mirrors'].difficulties.expert;
    expect(s2Exp.elderThing).toBe(2);

    const s3Exp = CHAOS_SCENARIO_PRESETS['queen-of-ash'].difficulties.expert;
    expect(s3Exp.tablet).toBe(2);
    expect(s3Exp.cultist).toBe(2);
    expect(s3Exp.skull).toBe(3);
    expect(s3Exp.elderThing).toBe(3);
  });

  it('抽牌、再揭示一個、結束檢定（保留封印）、封印/解封、手動減張下限與袋空邊界', () => {
    let state = createChaosBagFromPreset('spreading-flames', 'standard'); // 16 顆
    expect(getTotalRemainingCount(state)).toBe(16);

    // 封印 1 枚骷髏與 1 枚自動失敗
    state = sealChaosToken(state, 'skull');
    state = sealChaosToken(state, 'autofail');
    expect(state.sealedCounts.skull).toBe(1);
    expect(state.sealedCounts.autofail).toBe(1);
    expect(getTotalRemainingCount(state)).toBe(14);

    // 自動失敗總數只有 1 枚，再次封印不應超過 1
    state = sealChaosToken(state, 'autofail');
    expect(state.sealedCounts.autofail).toBe(1);

    // 抽出第 1 枚（rng = 0 取剩餘排序首枚：plus1）與再揭示第 2 枚（rng = 0 取 zero）
    state = drawChaosToken(state, () => 0);
    expect(state.drawnTokens).toEqual(['plus1']);
    state = drawChaosToken(state, () => 0);
    expect(state.drawnTokens).toEqual(['plus1', 'zero']);
    expect(getTotalRemainingCount(state)).toBe(12);

    // 手動減張：skull 目前 pool=2, sealed=1, drawn=0 -> 最低僅能降到 1
    const reducedSkull = adjustPoolCount(state, 'skull', -5);
    expect(reducedSkull.poolCounts.skull).toBe(1);

    // 手動減張：zero 目前 pool=2, sealed=0, drawn=1 -> 最低僅能降到 1
    const reducedZero = setTokenPoolCount(state, 'zero', 0);
    expect(reducedZero.poolCounts.zero).toBe(1);

    // 手動增張上限為 20
    const maxedPlus1 = setTokenPoolCount(state, 'plus1', 99);
    expect(maxedPlus1.poolCounts.plus1).toBe(20);

    // 結束檢定：放回所有已抽標記，嚴格保留封印狀態
    state = finishChaosCheck(state);
    expect(state.drawnTokens).toEqual([]);
    expect(state.sealedCounts.skull).toBe(1);
    expect(state.sealedCounts.autofail).toBe(1);
    expect(getTotalRemainingCount(state)).toBe(14);

    // 解除封印：不可減成負數
    state = unsealChaosToken(state, 'autofail');
    state = unsealChaosToken(state, 'autofail');
    expect(state.sealedCounts.autofail).toBe(0);
    expect(getTotalRemainingCount(state)).toBe(15);

    // 剩餘為 0 顆時抽牌不新增
    const emptyBag = {
      scenarioId: 'spreading-flames' as const,
      difficulty: 'standard' as const,
      poolCounts: createEmptyTokenCounts(),
      sealedCounts: createEmptyTokenCounts(),
      drawnTokens: [] as ChaosTokenKey[],
    };
    const afterDrawEmpty = drawChaosToken(emptyBag, () => 0.5);
    expect(afterDrawEmpty.drawnTokens).toEqual([]);
  });

  it('calculateChaosOdds 機率統計總和為 100%，且剩餘 0 顆時全數為 0', () => {
    const standardBag = createChaosBagFromPreset('spreading-flames', 'standard'); // 16 顆
    const remaining = getRemainingTokenCounts(standardBag);
    const odds = calculateChaosOdds(remaining);

    expect(odds.totalRemaining).toBe(16);
    // positiveOrZero: plus1(1)+zero(2)=3 -> 3/16 = 18.8%
    expect(odds.buckets.positiveOrZero).toEqual({ count: 3, pct: 18.8 });
    // mildPenalty: minus1(3)+minus2(2)=5 -> 5/16 = 31.3%
    expect(odds.buckets.mildPenalty).toEqual({ count: 5, pct: 31.3 });
    // heavyPenalty: minus3(1)+minus4(1)=2 -> 2/16 = 12.5%
    expect(odds.buckets.heavyPenalty).toEqual({ count: 2, pct: 12.5 });
    expect(odds.buckets.extremePenalty).toEqual({ count: 0, pct: 0 });
    expect(odds.symbols.skull).toEqual({ count: 2, pct: 12.5 });

    // 使用能整除（10 顆）的剩餘配置驗證百分比總和精確等於 100%
    const tenTokenCounts = createEmptyTokenCounts();
    tenTokenCounts.plus1 = 1;
    tenTokenCounts.minus1 = 2;
    tenTokenCounts.minus3 = 2;
    tenTokenCounts.minus5 = 1;
    tenTokenCounts.elderSign = 1;
    tenTokenCounts.skull = 1;
    tenTokenCounts.cultist = 1;
    tenTokenCounts.autofail = 1;

    const tenOdds = calculateChaosOdds(tenTokenCounts);
    expect(tenOdds.totalRemaining).toBe(10);
    const pctSum =
      tenOdds.buckets.positiveOrZero.pct +
      tenOdds.buckets.mildPenalty.pct +
      tenOdds.buckets.heavyPenalty.pct +
      tenOdds.buckets.extremePenalty.pct +
      tenOdds.symbols.elderSign.pct +
      tenOdds.symbols.skull.pct +
      tenOdds.symbols.cultist.pct +
      tenOdds.symbols.tablet.pct +
      tenOdds.symbols.elderThing.pct +
      tenOdds.symbols.autofail.pct;
    expect(pctSum).toBe(100);

    // 剩餘為 0 時全為 0
    const zeroOdds = calculateChaosOdds(createEmptyTokenCounts());
    expect(zeroOdds.totalRemaining).toBe(0);
    expect(zeroOdds.buckets.positiveOrZero).toEqual({ count: 0, pct: 0 });
    expect(zeroOdds.symbols.autofail).toEqual({ count: 0, pct: 0 });
  });

  it('homeMeta.ts 四大工具路由與 AHC100–AHC105 擴充清單資料契約正確', () => {
    expect(HOME_FEATURES.map((f) => f.route)).toEqual([
      '/cards',
      '/deck',
      '/chaos-bag',
      '/tracker',
    ]);
    expect(HOME_EXPANSIONS.map((e) => e.productCode)).toEqual([
      'AHC100',
      'AHC101',
      'AHC102',
      'AHC103',
      'AHC104',
      'AHC105',
    ]);
  });
});

/** 建立記憶體模擬 LocalStorage 供 Node 單元測試使用 */
function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('R5 桌面實戰計數器狀態管理（useGameTracker.ts）', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('調查員生命／神智上限解析涵蓋全部 10 位調查員，切換調查員時重置自訂上限', async () => {
    const { useGameTracker } = await import('../src/composables/useGameTracker');
    const tracker = useGameTracker();

    expect(tracker.investigators).toHaveLength(10);
    // 預設未選調查員時預設 7 / 7
    expect(tracker.maxHealth.value).toBe(7);
    expect(tracker.maxSanity.value).toBe(7);

    // 驗證全部 10 位調查員的生命／神智上限
    for (const inv of tracker.investigators) {
      tracker.selectInvestigator(inv.id);
      const match = inv.healthSanity.match(/生命\s*(\d+)\s*\/\s*神智\s*(\d+)/);
      expect(match, `${inv.name} 應有標準生命／神智格式`).not.toBeNull();
      expect(tracker.maxHealth.value).toBe(Number(match![1]));
      expect(tracker.maxSanity.value).toBe(Number(match![2]));
    }

    // 自訂上限下限為 1，且切換其他調查員會重設為 null（改用新調查員預設上限）
    tracker.selectInvestigator('daniela-reyes');
    tracker.setCustomMaxHealth(0);
    tracker.setCustomMaxSanity(-3);
    expect(tracker.maxHealth.value).toBe(1);
    expect(tracker.maxSanity.value).toBe(1);

    tracker.setCustomMaxHealth(10);
    expect(tracker.maxHealth.value).toBe(10);

    tracker.selectInvestigator('starter_investigator-5'); // 卡洛琳·弗恩
    expect(tracker.state.value.customMaxHealth).toBeNull();
    expect(tracker.state.value.customMaxSanity).toBeNull();
    const carolineMatch = tracker.selectedInvestigator.value!.healthSanity.match(
      /生命\s*(\d+)\s*\/\s*神智\s*(\d+)/,
    );
    expect(tracker.maxHealth.value).toBe(Number(carolineMatch![1]));
    expect(tracker.maxSanity.value).toBe(Number(carolineMatch![2]));
  });

  it('行動 3 動一鍵重置保留額外行動、各數值下限 0、瀕危警示（<=2）與擊敗（<=0）', async () => {
    const { useGameTracker } = await import('../src/composables/useGameTracker');
    const tracker = useGameTracker();
    tracker.selectInvestigator('daniela-reyes'); // 生命 9 / 神智 5
    expect(tracker.maxHealth.value).toBe(9);
    expect(tracker.maxSanity.value).toBe(5);

    // 基礎行動與額外行動獨立運作，下限 0
    expect(tracker.state.value.actionsRemaining).toBe(3);
    tracker.adjustActions(-5);
    expect(tracker.state.value.actionsRemaining).toBe(0);
    tracker.adjustExtraActions(2);
    expect(tracker.state.value.extraActions).toBe(2);

    tracker.resetActions();
    expect(tracker.state.value.actionsRemaining).toBe(3);
    expect(tracker.state.value.extraActions).toBe(2);

    tracker.adjustExtraActions(-1);
    expect(tracker.state.value.extraActions).toBe(1);
    tracker.resetExtraActions();
    expect(tracker.state.value.extraActions).toBe(0);
    tracker.adjustExtraActions(-2);
    expect(tracker.state.value.extraActions).toBe(0);

    // 資源、線索、傷害、恐懼皆不可小於 0
    tracker.adjustResources(-99);
    tracker.adjustClues(-5);
    tracker.adjustDamage(-3);
    tracker.adjustHorror(-3);
    expect(tracker.state.value.resources).toBe(0);
    expect(tracker.state.value.clues).toBe(0);
    expect(tracker.state.value.damage).toBe(0);
    expect(tracker.state.value.horror).toBe(0);

    // 生命上限 9：扣 6 剩 3（安全）→ 扣 1 剩 2（瀕危）→ 再扣 2 剩 0（擊敗）
    tracker.adjustDamage(6);
    expect(tracker.remainingHealth.value).toBe(3);
    expect(tracker.isHealthCritical.value).toBe(false);
    expect(tracker.isDefeatedByDamage.value).toBe(false);

    tracker.adjustDamage(1);
    expect(tracker.remainingHealth.value).toBe(2);
    expect(tracker.isHealthCritical.value).toBe(true);
    expect(tracker.isDefeatedByDamage.value).toBe(false);

    tracker.adjustDamage(2);
    expect(tracker.remainingHealth.value).toBe(0);
    expect(tracker.isDefeatedByDamage.value).toBe(true);

    // 神智上限 5：扣 3 剩 2（瀕危）→ 再扣 2 剩 0（發瘋／擊敗）
    tracker.adjustHorror(3);
    expect(tracker.remainingSanity.value).toBe(2);
    expect(tracker.isSanityCritical.value).toBe(true);
    expect(tracker.isDefeatedByHorror.value).toBe(false);

    tracker.adjustHorror(2);
    expect(tracker.remainingSanity.value).toBe(0);
    expect(tracker.isDefeatedByHorror.value).toBe(true);
  });

  it('一輪四階段循環（補給進神話自動 round + 1 並重置 3 動）與 syncFromDeckBuilder 連動', async () => {
    vi.useFakeTimers();
    const { useGameTracker } = await import('../src/composables/useGameTracker');
    const { useDeckBuilder } = await import('../src/composables/useDeckBuilder');
    const tracker = useGameTracker();
    const deckStore = useDeckBuilder();

    // 未選調查員時 syncFromDeckBuilder 回傳 false
    expect(tracker.syncFromDeckBuilder()).toBe(false);

    deckStore.selectInvestigatorForDeck('joe-diamond');
    expect(tracker.syncFromDeckBuilder()).toBe(true);
    expect(tracker.state.value.investigatorId).toBe('joe-diamond');

    // 四階段推進與回退
    expect(tracker.state.value.round).toBe(1);
    expect(tracker.state.value.phase).toBe('mythos');
    tracker.adjustActions(-3);
    expect(tracker.state.value.actionsRemaining).toBe(0);

    tracker.nextPhase();
    expect(tracker.state.value.phase).toBe('investigation');
    tracker.nextPhase();
    expect(tracker.state.value.phase).toBe('enemy');
    tracker.nextPhase();
    expect(tracker.state.value.phase).toBe('upkeep');
    expect(tracker.state.value.round).toBe(1);

    // 補給進下一輪神話：自動 round + 1 且恢復 3 個基礎行動
    tracker.nextPhase();
    expect(tracker.state.value.phase).toBe('mythos');
    expect(tracker.state.value.round).toBe(2);
    expect(tracker.state.value.actionsRemaining).toBe(3);

    // 從神話退回上輪補給：round 減 1；在 round 1 神話退回則維持 round 1
    tracker.prevPhase();
    expect(tracker.state.value.phase).toBe('upkeep');
    expect(tracker.state.value.round).toBe(1);
    tracker.resetAllTracker();
    expect(tracker.state.value.phase).toBe('mythos');
    expect(tracker.state.value.investigatorId).toBe('joe-diamond');
    tracker.prevPhase();
    expect(tracker.state.value.round).toBe(1);
  });
});

describe('R1 & R2 & R4 調查員牌組建構器狀態管理（useDeckBuilder.ts 隔離實例）', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('選取調查員自動鎖定專屬卡與弱點，所有移除／減張／清空操作皆不得移除專屬卡', () => {
    const store = useDeckBuilder(CARDS, { isolated: true });
    const andre = getCardById('starter_investigator-8'); // 4 張專屬
    const andreSigs = getSignatureCardsForInvestigator(andre);
    const rogueLv0 = CARDS.find(
      (c) =>
        c.faction === '流浪者' &&
        c.xp === 0 &&
        !c.role.endsWith('專屬') &&
        !isPermanentCard(c),
    )!;

    store.selectInvestigatorForDeck(andre.id);
    for (const sc of andreSigs) {
      expect(store.activeDeck.value.cards[sc.id]).toBe(1);
    }

    // 加入一般卡 2 張
    store.toggleDeckCardSelection(rogueLv0.id);
    store.changeDeckCardQty(rogueLv0.id, 1);
    expect(store.activeDeck.value.cards[rogueLv0.id]).toBe(2);

    // 對專屬卡執行 removeDeckCard / toggleDeckCardSelection / changeDeckCardQty(-1 / +1) 皆維持 1 張
    const sigId = andreSigs[0].id;
    store.removeDeckCard(sigId);
    expect(store.activeDeck.value.cards[sigId]).toBe(1);

    store.toggleDeckCardSelection(sigId);
    expect(store.activeDeck.value.cards[sigId]).toBe(1);

    store.changeDeckCardQty(sigId, -1);
    expect(store.activeDeck.value.cards[sigId]).toBe(1);

    store.changeDeckCardQty(sigId, 1);
    expect(store.activeDeck.value.cards[sigId]).toBe(1);

    // clearActiveDeckCards 清空一般卡後仍完整保留 4 張專屬卡／弱點
    store.clearActiveDeckCards();
    expect(store.activeDeck.value.cards[rogueLv0.id]).toBeUndefined();
    for (const sc of andreSigs) {
      expect(store.activeDeck.value.cards[sc.id]).toBe(1);
    }

    // 切換調查員至丹妮拉時清除安德烈專屬卡並納入丹妮拉專屬卡
    const daniela = getCardById('daniela-reyes');
    const danielaSigs = getSignatureCardsForInvestigator(daniela);
    store.selectInvestigatorForDeck(daniela.id);
    for (const sc of andreSigs) {
      expect(store.activeDeck.value.cards[sc.id]).toBeUndefined();
    }
    for (const sc of danielaSigs) {
      expect(store.activeDeck.value.cards[sc.id]).toBe(1);
    }
  });

  it('起始／劇本模式切換、removeStarterViolations() 與基準快照 upgradeDeltaXp 精算', () => {
    const store = useDeckBuilder(CARDS, { isolated: true });
    const daniela = getCardById('daniela-reyes');
    const m1911Lv0 = getCardById('m1911-pistol');
    const m1911Lv2 = getCardById('player-45');
    const charisma = getCardById('player-175'); // 永久 Lv.3
    const danielaSigs = getSignatureCardsForInvestigator(daniela);

    store.selectInvestigatorForDeck(daniela.id);
    store.changeDeckCardQty(m1911Lv0.id, 1);
    store.changeDeckCardQty(m1911Lv2.id, 1);
    store.changeDeckCardQty(charisma.id, 1);

    // 劇本模式下允許 Lv.1+ 卡出現在 filteredLegalCards
    store.setActiveDeckMode('campaign');
    expect(store.filteredLegalCards.value.some((c) => c.id === m1911Lv2.id)).toBe(true);

    // 切為起始模式：過濾 Lv.1+、偵測違規高階卡、可一鍵移除且不誤刪 Lv.0 與專屬卡
    store.setActiveDeckMode('starter');
    expect(store.filteredLegalCards.value.some((c) => c.id === m1911Lv2.id)).toBe(false);
    expect(store.filteredLegalCards.value.some((c) => c.id === m1911Lv0.id)).toBe(true);
    expect(store.starterViolationCards.value.map((c) => c.id).sort()).toEqual(
      [m1911Lv2.id, charisma.id].sort(),
    );

    store.removeStarterViolations();
    expect(store.starterViolationCards.value).toHaveLength(0);
    expect(store.activeDeck.value.cards[m1911Lv2.id]).toBeUndefined();
    expect(store.activeDeck.value.cards[charisma.id]).toBeUndefined();
    expect(store.activeDeck.value.cards[m1911Lv0.id]).toBe(1);
    for (const sc of danielaSigs) {
      expect(store.activeDeck.value.cards[sc.id]).toBe(1);
    }

    // 劇本模式基準快照與升級 XP 差額計算
    store.setActiveDeckMode('campaign');
    store.snapshotBaseline();
    expect(store.hasBaselineSnapshot.value).toBe(true);
    expect(store.activeDeckStats.value.upgradeDeltaXp).toBe(0);

    // 將手頭的 Lv.0 M1911 升級為 Lv.2 M1911（差額應為 2 XP）
    store.removeDeckCard(m1911Lv0.id);
    store.changeDeckCardQty(m1911Lv2.id, 1);
    expect(store.activeDeckStats.value.upgradeDeltaXp).toBe(2);

    store.clearBaseline();
    expect(store.hasBaselineSnapshot.value).toBe(false);
    expect(store.activeDeckStats.value.upgradeDeltaXp).toBe(store.activeDeckStats.value.totalXp);
  });

  it('importSharedDeck() 與 importDecks()（merge / replace）自動補齊專屬卡並處理 ID 衝突', () => {
    const store = useDeckBuilder(CARDS, { isolated: true });
    const joe = getCardById('joe-diamond');
    const joeSigs = getSignatureCardsForInvestigator(joe);
    const trish = getCardById('trish-scarborough');
    const trishSigs = getSignatureCardsForInvestigator(trish);

    // 1. importSharedDeck：輸入故意缺少專屬卡
    const importedShare = store.importSharedDeck({
      id: 'shared-raw',
      name: '分享的喬戴蒙德',
      investigatorId: joe.id,
      cards: {},
      updatedAt: 1700000000000,
      mode: 'starter',
    });
    expect(store.activeDeckId.value).toBe(importedShare.id);
    for (const sc of joeSigs) {
      expect(importedShare.cards[sc.id]).toBe(1);
    }

    // 2. importDecks('merge')：保留現有牌組並在 ID 衝突時指派新 ID
    const countBeforeMerge = store.decks.value.length;
    store.importDecks(
      [
        {
          id: importedShare.id, // 故意與現有 ID 衝突
          name: '合併匯入特里希',
          investigatorId: trish.id,
          cards: {},
          updatedAt: 1700000000100,
          mode: 'campaign',
        },
      ],
      'merge',
    );
    expect(store.decks.value).toHaveLength(countBeforeMerge + 1);
    const mergedDeck = store.decks.value[0];
    expect(mergedDeck.id).not.toBe(importedShare.id);
    for (const sc of trishSigs) {
      expect(mergedDeck.cards[sc.id]).toBe(1);
    }

    // 3. importDecks('replace')：完整覆蓋空陣列時清空已存清單並重置為空白草稿
    store.importDecks([], 'replace');
    expect(store.decks.value).toHaveLength(0);
    expect(store.activeDeck.value.investigatorId).toBeNull();
    expect(store.activeDeckId.value).toBe(store.activeDeck.value.id);
  });

  it('未點擊儲存前不自動寫入已存牌組，並支援單副刪至 0 副與一鍵移除全部牌組', () => {
    const store = useDeckBuilder(CARDS, { isolated: true });
    // 初始無存檔時已存清單為空
    expect(store.decks.value).toHaveLength(0);
    expect(store.savedDeckCount.value).toBe(0);

    // 僅編輯草稿（未點擊儲存）不應寫入已存清單
    store.updateActiveDeckName('未儲存測試草稿');
    store.selectInvestigatorForDeck('AHC100_1');
    expect(store.decks.value).toHaveLength(0);
    expect(store.savedDeckCount.value).toBe(0);

    // 手動點擊儲存才正式入庫
    store.saveActiveDeck();
    expect(store.decks.value).toHaveLength(1);
    expect(store.savedDeckCount.value).toBe(1);
    const savedId = store.decks.value[0].id;

    // 單副刪除可移除最後一副至 0 副
    store.deleteDeck(savedId);
    expect(store.decks.value).toHaveLength(0);
    expect(store.savedDeckCount.value).toBe(0);

    // 建立並儲存兩副後，一鍵移除全部牌組可全數清空
    store.updateActiveDeckName('牌組 A');
    store.saveActiveDeck();
    store.createNewDeck();
    store.updateActiveDeckName('牌組 B');
    store.saveActiveDeck();
    expect(store.decks.value).toHaveLength(2);

    store.deleteAllDecks();
    expect(store.decks.value).toHaveLength(0);
    expect(store.savedDeckCount.value).toBe(0);
    expect(store.activeDeck.value.name).toBe('');
  });
});
