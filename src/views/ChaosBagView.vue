<script setup lang="ts">
/**
 * @file 混亂袋模擬器頁面視圖（ChaosBagView）
 * 提供技能檢定單抽／連續抽（每次皆觸發即時抽牌動效）、以及三個滿版彈窗：
 * 「劇本與參考卡設定」、「即時抽出機率統計」與「16 種標記庫存管理與封印」。
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useChaosBag } from '../composables/useChaosBag';
import { motionFx, useScrollMotion } from '../composables/useScrollMotion';
import { useChaosBagUrlSync } from '../composables/useUrlSync';
import { CARDS } from '../data/cards';
import {
  CHAOS_DIFFICULTY_LABELS,
  CHAOS_SCENARIO_LIST,
  CHAOS_TOKEN_META,
  CHAOS_TOKEN_ORDER,
} from '../data/chaosBagPresets';
import { AH_ICONS } from '../data/icons';
import type { ChaosDifficulty, ChaosScenarioId, ChaosTokenKey } from '../types/card';
import { renderGameIcons, uniquifySvgIds } from '../utils/iconRenderer';
import { setScrollLock } from '../utils/scrollLock';

// 1. 混亂袋狀態與 URL 同步
const {
  state,
  remainingCounts,
  totalRemaining,
  odds,
  activeScenarioPreset,
  applyPreset,
  drawToken,
  finishCheck,
  sealToken,
  unsealToken,
  adjustTokenCount,
  setTokenCount,
} = useChaosBag();

// 啟用 /chaos-bag 路由與劇本／難度設定之 URL 雙向同步
useChaosBagUrlSync();

/** 供 GSAP 捲動進場動效掃描的混亂袋根容器參考 */
const chaosMotionRef = ref<HTMLElement | null>(null);
useScrollMotion(chaosMotionRef);

// 抽出混亂標記即時動效：以遞增序號確保「每次抽取標記」與「再揭示一個」皆 100% 觸發對應動效
/** 已抽出標記舞台 DOM 參考（用於定位最新抽出的標記卡片與觸發震動動效） */
const drawnStageRef = ref<HTMLElement | null>(null);
/** 抽牌動畫觸發序號（每次成功抽牌遞增 1） */
const drawAnimSeq = ref<number>(0);

/** 監聽抽牌序號：等待 DOM 更新後，對最新抽出的標記播放揭示動畫，若抽到自動失敗或舊印則追加震動／發光特效 */
watch(drawAnimSeq, async (seq) => {
  if (seq <= 0 || state.value.drawnTokens.length === 0) return;
  await nextTick();
  const stage = drawnStageRef.value;
  if (!stage) return;
  const cards = stage.querySelectorAll<HTMLElement>('.drawn-token-card');
  const latest = cards[cards.length - 1];
  motionFx.tokenReveal(latest);
  const key = state.value.drawnTokens[state.value.drawnTokens.length - 1];
  if (key === 'autofail') {
    window.setTimeout(() => motionFx.shake(stage, 10), 420);
  } else if (key === 'elderSign') {
    window.setTimeout(() => motionFx.glowPulse(latest), 650);
  }
});

// 本地劇本與難度選擇器（與混亂袋狀態保持同步）
/** 目前選取的劇本 ID */
const selectedScenario = ref<ChaosScenarioId>(state.value.scenarioId);
/** 目前選取的難度等級 */
const selectedDifficulty = ref<ChaosDifficulty>(state.value.difficulty);
/** 是否展開顯示官方參考卡的另一組難度對照文字 */
const showAllReference = ref(false);

// 滿版彈窗狀態（劇本與參考卡／即時抽出機率／標記管理與封印）
/** 混亂袋三大滿版彈窗型別聯合 */
type ChaosModalType = 'scenario' | 'odds' | 'pool' | null;
/** 目前開啟中的滿版彈窗（null 表示皆關閉） */
const activeModal = ref<ChaosModalType>(null);

/** 開啟指定的混亂袋滿版彈窗 */
function openModal(type: Exclude<ChaosModalType, null>): void {
  activeModal.value = type;
}

/** 關閉目前開啟的混亂袋滿版彈窗 */
function closeModal(): void {
  activeModal.value = null;
}

/** 監聽滿版彈窗開關狀態，自動鎖定或解除背景頁面捲動 */
watch(activeModal, (modal) => {
  setScrollLock('chaos-bag-modal', Boolean(modal));
});

/** 全域鍵盤事件處理：按下 Escape 鍵時關閉目前開啟的滿版彈窗 */
function handleKeydown(e: KeyboardEvent): void {
  if (activeModal.value && e.key === 'Escape') {
    closeModal();
  }
}

/** 元件掛載時綁定鍵盤快捷鍵監聽 */
onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown);
  }
});

/** 元件卸載時移除鍵盤監聽並確保解除背景捲動鎖定 */
onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
  setScrollLock('chaos-bag-modal', false);
});

/** 監聽外部（例如 URL 還原或預設切換）所造成的劇本與難度變更，同步至本地選擇器 */
watch(
  () => [state.value.scenarioId, state.value.difficulty] as const,
  ([sid, diff]) => {
    selectedScenario.value = sid;
    selectedDifficulty.value = diff;
  },
);

/** 四種官方難度選項順序清單 */
const difficultyOptions: ChaosDifficulty[] = ['easy', 'standard', 'hard', 'expert'];

/** 切換劇本並立即套用該劇本與難度預設 */
function handleSelectScenario(scenarioId: ChaosScenarioId): void {
  selectedScenario.value = scenarioId;
  applyPreset(scenarioId, selectedDifficulty.value);
}

/** 切換難度並立即套用該劇本與難度預設 */
function handleSelectDifficulty(difficulty: ChaosDifficulty): void {
  selectedDifficulty.value = difficulty;
  applyPreset(selectedScenario.value, difficulty);
}

/** 單次抽取標記：若已有已抽標記則先自動放回袋中（保留封印），再抽新的一枚並觸發即時動效 */
function handleSingleDraw(): void {
  if (state.value.drawnTokens.length > 0) {
    finishCheck();
  }
  const drawn = drawToken();
  if (drawn) {
    drawAnimSeq.value += 1;
  }
}

/** 連續抽取（再揭示一個）：不放回前次已抽標記並觸發即時動效 */
function handleRevealAnother(): void {
  const drawn = drawToken();
  if (drawn) {
    drawAnimSeq.value += 1;
  }
}

/** 預先渲染 16 種圓形實體混亂標記 SVG（確保內嵌漸層 ID 唯一） */
const tokenSvgMap = computed<Record<ChaosTokenKey, string>>(() => {
  const map = {} as Record<ChaosTokenKey, string>;
  for (const key of CHAOS_TOKEN_ORDER) {
    const iconKey = CHAOS_TOKEN_META[key].iconKey;
    const def = AH_ICONS[iconKey];
    map[key] = def ? uniquifySvgIds(def.svg) : '';
  }
  return map;
});

/** 計算各標記於本次檢定已抽出數量 */
const drawnCountsMap = computed<Record<ChaosTokenKey, number>>(() => {
  const counts = {} as Record<ChaosTokenKey, number>;
  for (const key of CHAOS_TOKEN_ORDER) {
    counts[key] = 0;
  }
  for (const key of state.value.drawnTokens) {
    if (key in counts) {
      counts[key] += 1;
    }
  }
  return counts;
});

/** 已封印標記總數 */
const totalSealed = computed<number>(() => {
  return CHAOS_TOKEN_ORDER.reduce(
    (sum, key) => sum + Number(state.value.sealedCounts[key] || 0),
    0,
  );
});

/** 袋內設定總顆數（含已封印與本次已抽出） */
const totalPoolCount = computed<number>(() => {
  return CHAOS_TOKEN_ORDER.reduce(
    (sum, key) => sum + Number(state.value.poolCounts[key] || 0),
    0,
  );
});

/** 是否可開始新一次單抽（放回已抽標記後至少有 1 枚未封印標記） */
const canStartNewDraw = computed<boolean>(() => totalPoolCount.value - totalSealed.value > 0);

/** 查詢當前劇本之官方參考卡資料 */
const activeReferenceCard = computed(() => {
  const refId = activeScenarioPreset.value?.referenceCardId;
  if (!refId) return null;
  return CARDS.find((c) => c.id === refId) || null;
});

/** 判斷目前是否為困難或專家難度 */
const isHardOrExpert = computed<boolean>(
  () => state.value.difficulty === 'hard' || state.value.difficulty === 'expert',
);

/** 依當前難度渲染官方劇本參考卡的特殊符號懲罰效果 */
const referenceActiveHtml = computed<string>(() => {
  const card = activeReferenceCard.value;
  if (!card) return '';
  const stepIndex = isHardOrExpert.value ? 1 : 0;
  const raw = card.steps[stepIndex] || card.originalText || card.summary;
  return renderGameIcons(raw);
});

/** 渲染另一組難度（簡單／普通 ↔ 困難／專家）的官方參考卡對照效果 HTML */
const referenceSecondaryHtml = computed<string>(() => {
  const card = activeReferenceCard.value;
  if (!card) return '';
  const stepIndex = isHardOrExpert.value ? 0 : 1;
  const raw = card.steps[stepIndex] || '';
  return raw ? renderGameIcons(raw) : '';
});

/** 渲染官方參考卡附帶之實戰提示 HTML（內嵌遊戲符號 SVG） */
const referenceTipHtml = computed<string>(() => {
  const card = activeReferenceCard.value;
  if (!card?.tip) return '';
  return renderGameIcons(card.tip);
});

/** 數值區間機率顯示項目（正零／輕度負／重度負／極端負四組統計） */
const bucketStats = computed(() => [
  {
    key: 'positiveOrZero',
    label: '+1 / 0',
    hint: '正面與零修正',
    tone: 'tone-positive',
    ...odds.value.buckets.positiveOrZero,
  },
  {
    key: 'mildPenalty',
    label: '-1 ~ -2',
    hint: '輕度負修正',
    tone: 'tone-mild',
    ...odds.value.buckets.mildPenalty,
  },
  {
    key: 'heavyPenalty',
    label: '-3 ~ -4',
    hint: '重度負修正',
    tone: 'tone-heavy',
    ...odds.value.buckets.heavyPenalty,
  },
  {
    key: 'extremePenalty',
    label: '-5 ~ -8',
    hint: '極端負修正',
    tone: 'tone-extreme',
    ...odds.value.buckets.extremePenalty,
  },
]);

/** 6 個特殊符號機率顯示項目（舊印、骷髏、異教徒、石碑、古神、自動失敗） */
const symbolStats = computed(() => {
  const keys: Array<keyof typeof odds.value.symbols> = [
    'elderSign',
    'skull',
    'cultist',
    'tablet',
    'elderThing',
    'autofail',
  ];
  return keys.map((key) => ({
    key,
    meta: CHAOS_TOKEN_META[key],
    svg: tokenSvgMap.value[key],
    ...odds.value.symbols[key],
  }));
});

/** 判定該標記的 -1 按鈕是否須禁用（不可低於 sealed + drawn） */
function isDecreaseDisabled(key: ChaosTokenKey): boolean {
  const pool = Number(state.value.poolCounts[key] || 0);
  const locked =
    Number(state.value.sealedCounts[key] || 0) + Number(drawnCountsMap.value[key] || 0);
  return pool <= locked;
}

/** 處理數字輸入框直接變更標記數量 */
function handleTokenInputChange(key: ChaosTokenKey, event: Event): void {
  const input = event.target as HTMLInputElement;
  const val = Number(input.value);
  if (!Number.isNaN(val)) {
    setTokenCount(key, val);
  }
}
</script>

<template>
  <!-- 混亂袋模擬器主視圖容器 -->
  <main id="chaosBagPage" ref="chaosMotionRef" class="chaos-page">
    <!-- 統一 1240px 最大寬度內容容器 -->
    <div class="chaos-container">
      <!-- 1. 頁首與劇本難度預設列 -->
      <section class="chaos-panel chaos-setup-panel" aria-labelledby="chaosHeading">
        <!-- 頁首標題與三大功能滿版彈窗觸發按鈕列 -->
        <div class="chaos-page-head">
          <!-- 標題、劇本狀態與袋內顆數摘要區 -->
          <div data-motion="text-group">
            <span class="chaos-eyebrow" data-motion="text-line">CHAOS BAG SIMULATOR · 《灰燼兄弟會》</span>
            <h1 id="chaosHeading" class="chaos-title" data-motion="split-chars">混亂袋模擬器</h1>
            <p class="chaos-subtitle" data-motion="text-line">
              {{ activeScenarioPreset.name }}（{{ CHAOS_DIFFICULTY_LABELS[state.difficulty] }}難度）·
              袋內可抽 <strong>{{ totalRemaining }}</strong> / 設定總數 <strong>{{ totalPoolCount }}</strong> 枚
              <span v-if="totalSealed > 0" class="sealed-summary-tag">（已封印 {{ totalSealed }} 枚）</span>
            </p>
          </div>

          <!-- 三大設定與輔助滿版彈窗開啟按鈕群組 -->
          <div class="setup-actions" data-motion="slide-right" role="group" aria-label="混亂袋設定與輔助滿版彈窗">
            <!-- 開啟「劇本與參考卡」滿版彈窗按鈕 -->
            <button
              id="chaosToggleScenarioBtn"
              type="button"
              class="ui-modal-trigger-btn"
              aria-haspopup="dialog"
              @click="openModal('scenario')"
            >
              <span>劇本與參考卡</span>
            </button>
            <!-- 開啟「即時抽出機率」滿版彈窗按鈕 -->
            <button
              id="chaosToggleOddsBtn"
              type="button"
              class="ui-modal-trigger-btn"
              aria-haspopup="dialog"
              @click="openModal('odds')"
            >
              <span>即時抽出機率</span>
            </button>
            <!-- 開啟「標記管理與封印」滿版彈窗按鈕（含已封印數徽章） -->
            <button
              id="chaosTogglePoolBtn"
              type="button"
              class="ui-modal-trigger-btn"
              :class="{ 'has-badge': totalSealed > 0 }"
              aria-haspopup="dialog"
              @click="openModal('pool')"
            >
              <span>標記管理與封印</span>
              <span v-if="totalSealed > 0" class="ui-trigger-badge">{{ totalSealed }}</span>
            </button>
          </div>
        </div>
      </section>

      <!-- 2. 抽取操作舞台與已抽標記序列 -->
      <section class="chaos-panel chaos-draw-panel" data-motion="panel-rise" aria-labelledby="chaosDrawHeading">
        <!-- 抽取區標題與剩餘可抽顆數列 -->
        <div class="panel-head-row">
          <h2 id="chaosDrawHeading" class="panel-title">技能檢定抽取區</h2>
          <span class="remaining-counter">
            剩餘可抽：<strong>{{ totalRemaining }}</strong> 枚
          </span>
        </div>

        <!-- 單抽與連續抽主要操作按鈕列 -->
        <div class="draw-action-bar">
          <!-- 單次抽取標記按鈕（自動放回前次已抽標記） -->
          <button
            id="chaosDrawBtn"
            type="button"
            class="ui-btn ui-btn-primary chaos-draw-primary"
            :disabled="!canStartNewDraw"
            @click="handleSingleDraw"
          >
            抽取標記
          </button>

          <!-- 連續抽取按鈕（保留前次已抽標記，再揭示一枚） -->
          <button
            id="chaosRevealAnotherBtn"
            type="button"
            class="ui-btn ui-btn-accent chaos-draw-secondary"
            :disabled="state.drawnTokens.length === 0 || totalRemaining === 0"
            @click="handleRevealAnother"
          >
            + 再揭示一個（連續抽）
          </button>
        </div>

        <!-- 本次檢定已抽出之標記序列顯示舞台 -->
        <div ref="drawnStageRef" class="drawn-stage" aria-live="polite">
          <!-- 尚未抽取標記時的空白引導提示 -->
          <div v-if="state.drawnTokens.length === 0" class="drawn-empty">
            <p class="drawn-empty-title">尚未抽取標記</p>
            <p class="drawn-empty-sub">
              點擊「抽取標記」將自動放回前次已抽標記（保留封印）並抽出一枚新標記；若遇符號要求「再揭示一個」，請點擊右側按鈕連續抽取。
            </p>
          </div>

          <!-- 已抽出標記橫向序列 -->
          <div v-else class="drawn-sequence">
            <!-- 單一已抽出混亂標記卡片（最新抽出的附金色光環強調） -->
            <div
              v-for="(tokenKey, idx) in state.drawnTokens"
              :key="`${tokenKey}-${idx}`"
              class="drawn-token-card"
              :class="{ 'is-latest': idx === state.drawnTokens.length - 1 }"
            >
              <span class="drawn-order">#{{ idx + 1 }}</span>
              <!-- eslint-disable-next-line vue/no-v-html -->
              <span class="drawn-token-svg" v-html="tokenSvgMap[tokenKey]"></span>
              <span class="drawn-token-name">{{ CHAOS_TOKEN_META[tokenKey].label }}</span>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- 滿版彈窗 A：劇本預設、難度等級與官方劇本參考卡 -->
    <Teleport to="body">
      <!-- 劇本與參考卡滿版對話框容器 -->
      <div
        v-if="activeModal === 'scenario'"
        id="chaosScenarioModal"
        class="ui-fullscreen-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chaosScenarioModalTitle"
      >
        <!-- 滿版彈窗頂部標頭列 -->
        <header class="ui-fs-header">
          <!-- 彈窗主／副標題區塊 -->
          <div class="ui-fs-title-wrap">
            <span class="ui-fs-eyebrow">CHAOS BAG · SCENARIO &amp; REFERENCE</span>
            <h2 id="chaosScenarioModalTitle" class="ui-fs-title">劇本預設與官方參考卡</h2>
            <p class="ui-fs-subtitle">
              目前：{{ activeScenarioPreset.name }}（{{ CHAOS_DIFFICULTY_LABELS[state.difficulty] }}難度）
            </p>
          </div>
          <!-- 關閉彈窗按鈕 -->
          <button
            type="button"
            class="ui-fs-close"
            aria-label="關閉劇本與參考卡彈窗"
            @click="closeModal"
          >
            ✕
          </button>
        </header>

        <!-- 滿版彈窗可捲動內容主體 -->
        <div class="ui-fs-body">
          <!-- 內容置中容器 -->
          <div class="ui-fs-body-inner">
            <!-- 劇本預設切換與官方參考卡面板 -->
            <section class="chaos-panel">
              <!-- 劇本與難度膠囊按鈕控制區 -->
              <div class="preset-controls">
                <!-- 劇本選擇群組 -->
                <div class="preset-group">
                  <span class="preset-label">劇本預設</span>
                  <!-- 劇本切換膠囊按鈕列 -->
                  <div class="pill-group" role="group" aria-label="劇本選擇">
                    <button
                      v-for="sc in CHAOS_SCENARIO_LIST"
                      :key="sc.id"
                      type="button"
                      class="chaos-pill"
                      :class="{ active: state.scenarioId === sc.id }"
                      @click="handleSelectScenario(sc.id)"
                    >
                      {{ sc.name }}
                    </button>
                  </div>
                </div>

                <!-- 難度等級選擇群組 -->
                <div class="preset-group">
                  <span class="preset-label">難度等級</span>
                  <!-- 難度切換膠囊按鈕列 -->
                  <div class="pill-group" role="group" aria-label="難度切換">
                    <button
                      v-for="diff in difficultyOptions"
                      :key="diff"
                      type="button"
                      class="chaos-pill"
                      :class="{ active: state.difficulty === diff }"
                      @click="handleSelectDifficulty(diff)"
                    >
                      {{ CHAOS_DIFFICULTY_LABELS[diff] }}
                    </button>
                  </div>
                </div>
              </div>

              <!-- 官方劇本參考卡效果說明區 -->
              <div v-if="activeReferenceCard" class="reference-card-box">
                <!-- 參考卡標題與對照難度展開按鈕列 -->
                <div class="reference-head">
                  <!-- 徽章與參考卡名稱群組 -->
                  <div class="reference-title-wrap">
                    <span class="reference-badge">官方劇本參考卡</span>
                    <strong class="reference-card-name">
                      《{{ activeReferenceCard.name }}》· {{ isHardOrExpert ? '困難／專家' : '簡單／普通' }}效果
                    </strong>
                  </div>
                  <!-- 切換顯示另一組難度對照按鈕 -->
                  <button
                    v-if="referenceSecondaryHtml"
                    type="button"
                    class="ui-btn ui-btn-accent reference-toggle-btn"
                    @click="showAllReference = !showAllReference"
                  >
                    {{ showAllReference ? '收合另一難度' : '對照另一難度' }}
                  </button>
                </div>

                <!-- 當前難度之特殊符號懲罰效果內文 -->
                <!-- eslint-disable-next-line vue/no-v-html -->
                <div class="reference-effect-body" v-html="referenceActiveHtml"></div>

                <!-- 展開對照之另一組難度效果內文 -->
                <div v-if="showAllReference && referenceSecondaryHtml" class="reference-secondary">
                  <span class="reference-secondary-label">
                    {{ isHardOrExpert ? '簡單／普通對照：' : '困難／專家對照：' }}
                  </span>
                  <!-- eslint-disable-next-line vue/no-v-html -->
                  <span v-html="referenceSecondaryHtml"></span>
                </div>

                <!-- 參考卡實戰提示段落 -->
                <p v-if="referenceTipHtml" class="reference-tip">
                  <strong>實戰提示：</strong>
                  <!-- eslint-disable-next-line vue/no-v-html -->
                  <span v-html="referenceTipHtml"></span>
                </p>
              </div>
            </section>
          </div>
        </div>

        <!-- 滿版彈窗底部狀態與完成按鈕列 -->
        <footer class="ui-fs-footer">
          <span class="ui-fs-footer-meta">
            袋內可抽 <strong>{{ totalRemaining }}</strong> / 設定總數 <strong>{{ totalPoolCount }}</strong> 枚
          </span>
          <!-- 底部操作按鈕群組 -->
          <div class="ui-fs-footer-actions">
            <button type="button" class="ui-btn ui-btn-primary" @click="closeModal">
              完成返回抽取區
            </button>
          </div>
        </footer>
      </div>
    </Teleport>

    <!-- 滿版彈窗 B：即時抽出機率統計 -->
    <Teleport to="body">
      <!-- 即時抽出機率滿版對話框容器 -->
      <div
        v-if="activeModal === 'odds'"
        id="chaosOddsModal"
        class="ui-fullscreen-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chaosOddsHeading"
      >
        <!-- 滿版彈窗頂部標頭列 -->
        <header class="ui-fs-header">
          <!-- 彈窗主／副標題區塊 -->
          <div class="ui-fs-title-wrap">
            <span class="ui-fs-eyebrow">CHAOS BAG · LIVE PROBABILITY</span>
            <h2 id="chaosOddsHeading" class="ui-fs-title">即時抽出機率統計</h2>
            <p class="ui-fs-subtitle">
              依目前袋內剩餘 {{ odds.totalRemaining }} 枚未封印／未抽出標記即時計算
            </p>
          </div>
          <!-- 關閉彈窗按鈕 -->
          <button
            type="button"
            class="ui-fs-close"
            aria-label="關閉即時抽出機率彈窗"
            @click="closeModal"
          >
            ✕
          </button>
        </header>

        <!-- 滿版彈窗可捲動內容主體 -->
        <div class="ui-fs-body">
          <!-- 內容置中容器 -->
          <div class="ui-fs-body-inner">
            <!-- 機率統計主面板 -->
            <section class="chaos-panel chaos-odds-panel">
              <!-- 數值區間與特殊符號雙欄統計網格 -->
              <div class="odds-grid">
                <!-- 數值區間機率子面板 -->
                <div class="odds-subpanel">
                  <h3 class="odds-subtitle">數值修正區間</h3>
                  <!-- 四大數值修正區間卡片列表 -->
                  <div class="bucket-list">
                    <!-- 單一數值區間機率卡片 -->
                    <div
                      v-for="b in bucketStats"
                      :key="b.key"
                      class="bucket-card"
                      :class="b.tone"
                    >
                      <!-- 區間標籤與百分比列 -->
                      <div class="bucket-top">
                        <span class="bucket-label">{{ b.label }}</span>
                        <span class="bucket-pct">{{ b.pct.toFixed(1) }}%</span>
                      </div>
                      <!-- 區間機率水平進度條 -->
                      <div class="bucket-bar-track" aria-hidden="true">
                        <div class="bucket-bar-fill" :style="{ width: `${Math.min(100, b.pct)}%` }"></div>
                      </div>
                      <!-- 區間說明與剩餘枚數底部列 -->
                      <div class="bucket-foot">
                        <span>{{ b.hint }}</span>
                        <span>{{ b.count }} 枚</span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- 6 個特殊符號機率子面板 -->
                <div class="odds-subpanel">
                  <h3 class="odds-subtitle">特殊符號機率</h3>
                  <!-- 特殊符號機率卡片網格 -->
                  <div class="symbol-odds-grid">
                    <!-- 單一特殊符號機率卡片 -->
                    <div
                      v-for="sym in symbolStats"
                      :key="sym.key"
                      class="symbol-odds-card"
                      :class="{ 'is-zero': sym.count === 0 }"
                    >
                      <!-- eslint-disable-next-line vue/no-v-html -->
                      <span class="symbol-odds-svg" v-html="sym.svg"></span>
                      <!-- 符號名稱、機率進度條與剩餘枚數區 -->
                      <div class="symbol-odds-info">
                        <!-- 符號名稱與機率數值列 -->
                        <div class="symbol-odds-head">
                          <span class="symbol-odds-name">{{ sym.meta.label }}</span>
                          <strong class="symbol-odds-pct">{{ sym.pct.toFixed(1) }}%</strong>
                        </div>
                        <!-- 符號機率水平進度條 -->
                        <div class="symbol-odds-bar-track" aria-hidden="true">
                          <div
                            class="symbol-odds-bar-fill"
                            :style="{ width: `${Math.min(100, sym.pct)}%` }"
                          ></div>
                        </div>
                        <span class="symbol-odds-count">剩餘 {{ sym.count }} 枚</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        <!-- 滿版彈窗底部狀態與完成按鈕列 -->
        <footer class="ui-fs-footer">
          <span class="ui-fs-footer-meta">
            袋內剩餘 <strong>{{ odds.totalRemaining }}</strong> 枚可抽標記
          </span>
          <!-- 底部操作按鈕群組 -->
          <div class="ui-fs-footer-actions">
            <button type="button" class="ui-btn ui-btn-primary" @click="closeModal">
              完成返回抽取區
            </button>
          </div>
        </footer>
      </div>
    </Teleport>

    <!-- 滿版彈窗 C：全部 16 種標記管理與封印 -->
    <Teleport to="body">
      <!-- 標記管理與封印滿版對話框容器 -->
      <div
        v-if="activeModal === 'pool'"
        id="chaosPoolModal"
        class="ui-fullscreen-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chaosPoolHeading"
      >
        <!-- 滿版彈窗頂部標頭列 -->
        <header class="ui-fs-header">
          <!-- 彈窗主／副標題區塊 -->
          <div class="ui-fs-title-wrap">
            <span class="ui-fs-eyebrow">CHAOS BAG · TOKEN POOL &amp; SEAL</span>
            <h2 id="chaosPoolHeading" class="ui-fs-title">全部 16 種標記管理與封印</h2>
            <p class="ui-fs-subtitle">
              「封印」可將標記暫時移出混亂袋（重新抽取時仍保留封印）；「−1」不可低於已封印與已抽出總數。
            </p>
          </div>
          <!-- 關閉彈窗按鈕 -->
          <button
            type="button"
            class="ui-fs-close"
            aria-label="關閉標記管理與封印彈窗"
            @click="closeModal"
          >
            ✕
          </button>
        </header>

        <!-- 滿版彈窗可捲動內容主體 -->
        <div class="ui-fs-body">
          <!-- 內容置中容器 -->
          <div class="ui-fs-body-inner">
            <!-- 16 種標記庫存與封印管理面板 -->
            <section class="chaos-panel chaos-pool-panel">
              <!-- 16 種標記卡片網格 -->
              <div class="token-manager-grid">
                <!-- 單一混亂標記管理卡片（含庫存調整與封印／解封按鈕） -->
                <article
                  v-for="key in CHAOS_TOKEN_ORDER"
                  :key="key"
                  class="token-manage-card"
                  :class="{
                    'has-sealed': state.sealedCounts[key] > 0,
                    'is-empty': state.poolCounts[key] === 0,
                  }"
                  :data-token-key="key"
                >
                  <!-- 標記圖示與剩餘／總數標題列 -->
                  <div class="token-manage-head">
                    <!-- eslint-disable-next-line vue/no-v-html -->
                    <span class="token-manage-svg" v-html="tokenSvgMap[key]"></span>
                    <!-- 標記名稱與剩餘比例文字區 -->
                    <div class="token-manage-meta">
                      <h3 class="token-manage-name">{{ CHAOS_TOKEN_META[key].label }}</h3>
                      <p class="token-manage-ratio">
                        剩餘 <strong>{{ remainingCounts[key] }}</strong> / 總數
                        <strong>{{ state.poolCounts[key] }}</strong>
                      </p>
                    </div>
                  </div>

                  <!-- 狀態標籤列（已封印／已抽出） -->
                  <div class="token-status-row">
                    <span
                      class="token-status-badge"
                      :class="{ active: state.sealedCounts[key] > 0 }"
                    >
                      封印：{{ state.sealedCounts[key] }}
                    </span>
                    <span
                      v-if="drawnCountsMap[key] > 0"
                      class="token-status-badge drawn"
                    >
                      已抽出：{{ drawnCountsMap[key] }}
                    </span>
                  </div>

                  <!-- 總池顆數手動調整列 -->
                  <div class="token-ctrl-row">
                    <span class="ctrl-label">袋中總數</span>
                    <!-- 數量加減與數字輸入步進器 -->
                    <div class="qty-stepper">
                      <button
                        type="button"
                        class="stepper-btn"
                        :aria-label="`減少 ${CHAOS_TOKEN_META[key].label} 數量`"
                        :disabled="isDecreaseDisabled(key)"
                        @click="adjustTokenCount(key, -1)"
                      >
                        −1
                      </button>
                      <input
                        type="number"
                        class="stepper-input"
                        :aria-label="`${CHAOS_TOKEN_META[key].label} 總數`"
                        :min="state.sealedCounts[key] + drawnCountsMap[key]"
                        :max="20"
                        :value="state.poolCounts[key]"
                        @change="handleTokenInputChange(key, $event)"
                      />
                      <button
                        type="button"
                        class="stepper-btn"
                        :aria-label="`增加 ${CHAOS_TOKEN_META[key].label} 數量`"
                        :disabled="state.poolCounts[key] >= 20"
                        @click="adjustTokenCount(key, 1)"
                      >
                        +1
                      </button>
                    </div>
                  </div>

                  <!-- 封印／解封雙操作按鈕列 -->
                  <div class="token-seal-row">
                    <button
                      type="button"
                      class="seal-btn seal-btn-lock"
                      :disabled="remainingCounts[key] <= 0"
                      @click="sealToken(key)"
                    >
                      封印
                    </button>
                    <button
                      type="button"
                      class="seal-btn seal-btn-unlock"
                      :disabled="state.sealedCounts[key] <= 0"
                      @click="unsealToken(key)"
                    >
                      解封
                    </button>
                  </div>
                </article>
              </div>
            </section>
          </div>
        </div>

        <!-- 滿版彈窗底部狀態與完成按鈕列 -->
        <footer class="ui-fs-footer">
          <span class="ui-fs-footer-meta">
            袋內可抽 <strong>{{ totalRemaining }}</strong> / 總數 <strong>{{ totalPoolCount }}</strong> 枚
            <span v-if="totalSealed > 0">（已封印 {{ totalSealed }} 枚）</span>
          </span>
          <!-- 底部操作按鈕群組 -->
          <div class="ui-fs-footer-actions">
            <button type="button" class="ui-btn ui-btn-primary" @click="closeModal">
              完成返回抽取區
            </button>
          </div>
        </footer>
      </div>
    </Teleport>
  </main>
</template>

<style scoped>
/* 混亂袋頁面外層容器（含安全區內距與頂部青墨放射漸層） */
.chaos-page {
  min-height: 100vh;
  min-height: 100dvh;
  overflow-x: clip;
  padding-top: calc(70px + env(safe-area-inset-top, 0px));
  padding-bottom: calc(52px + env(safe-area-inset-bottom, 0px));
  padding-left: max(14px, env(safe-area-inset-left, 0px));
  padding-right: max(14px, env(safe-area-inset-right, 0px));
  background: radial-gradient(circle at 50% 0%, rgba(20, 94, 91, 0.22) 0%, var(--bg) 42%);
}

/* 混亂袋內容置中容器（最大寬度 1240px） */
.chaos-container {
  max-width: 1240px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 通用深青墨羊皮紙面板卡片 */
.chaos-panel {
  background-color: var(--bg-elevated);
  background-image: var(--card-parchment-bg);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 18px 20px;
  box-shadow:
    inset 0 1px 0 rgba(235, 224, 198, 0.11),
    inset 0 0 22px rgba(4, 14, 14, 0.52),
    0 8px 20px rgba(0, 0, 0, 0.34);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* 頁首區扁平化（移除外盒邊框與陰影，與其他三頁一致減少層數） */
.chaos-setup-panel {
  background: transparent;
  background-image: none;
  border: none;
  border-bottom: 1px solid var(--border);
  border-radius: 0;
  padding: 0 0 18px;
  box-shadow: none;
}

/* 頁首標題與彈窗操作按鈕水平對齊列 */
.chaos-page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

/* 頁首英文眉標 */
.chaos-eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: var(--gold);
  margin-bottom: 4px;
}

/* 頁首主標題 */
.chaos-title {
  margin: 0;
  font-size: clamp(22px, 3vw, 28px);
  font-weight: 800;
  color: var(--text);
}

/* 頁首劇本與剩餘顆數副標題 */
.chaos-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: var(--text-soft);
}

/* 副標題內之強調數字 */
.chaos-subtitle strong {
  color: var(--gold);
}

/* 副標題內已封印枚數藍色標籤 */
.sealed-summary-tag {
  color: #93c5fd;
  font-weight: 700;
}

/* 三大滿版彈窗觸發按鈕列 */
.setup-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 抽取標記與連續抽主要按鈕高度與水平內距 */
.chaos-draw-primary,
.chaos-draw-secondary {
  min-height: 44px;
  padding: 0 20px;
}

/* 混亂袋通用按鈕基底樣式（保留樣式定義） */
.chaos-btn {
  height: 38px;
  padding: 0 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid transparent;
  transition: transform 0.14s ease, filter 0.14s ease, background-color 0.14s ease, border-color 0.14s ease;
}

/* 混亂袋按鈕停用狀態 */
.chaos-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

/* 混亂袋主要按鈕（暖金羊皮紙底） */
.chaos-btn-primary {
  height: 44px;
  padding: 0 20px;
  background-image: var(--btn-primary-bg);
  color: #093b39;
  border-color: var(--accent-light);
  font-size: 14.5px;
  font-weight: 800;
  text-shadow: 0 1px 0 rgba(255, 250, 236, 0.62);
}

/* 混亂袋主要按鈕懸停微浮提亮 */
.chaos-btn-primary:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

/* 金色按鈕樣式 */
.chaos-btn-gold {
  background-image: var(--btn-primary-bg);
  border-color: var(--accent-light);
  color: #093b39;
  font-weight: 800;
}

/* 金色按鈕懸停提亮 */
.chaos-btn-gold:hover:not(:disabled) {
  filter: brightness(1.06);
}

/* 金邊深青綠按鈕樣式 */
.chaos-btn-gold-outline {
  height: 44px;
  background-image: var(--btn-accent-bg);
  border-color: var(--primary-border);
  color: var(--primary);
}

/* 金邊深青綠按鈕懸停提亮 */
.chaos-btn-gold-outline:hover:not(:disabled) {
  filter: brightness(1.12);
}

/* 幽靈次要按鈕樣式 */
.chaos-btn-ghost {
  height: 44px;
  background-image: var(--btn-accent-bg);
  border-color: var(--accent-border);
  color: var(--primary);
}

/* 頁首工具列內幽靈按鈕高度微調 */
.setup-actions .chaos-btn-ghost {
  height: 38px;
}

/* 幽靈按鈕懸停強調金色邊框 */
.chaos-btn-ghost:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--text);
}

/* 劇本與難度預設控制群組外容器 */
.preset-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 14px 24px;
  padding-top: 4px;
}

/* 單一預設選項群組（標題＋膠囊列） */
.preset-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* 預設選項群組標籤 */
.preset-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
  letter-spacing: 0.06em;
}

/* 膠囊切換按鈕橫向群組 */
.pill-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 官方劇本參考卡外盒（羊皮紙主題底色） */
.reference-card-box {
  background: var(--parchment-bg);
  border: 1px solid var(--parchment-border);
  border-radius: 12px;
  padding: 13px 15px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 參考卡標題與切換按鈕列 */
.reference-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* 參考卡徽章與名稱包裝容器 */
.reference-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* 官方劇本參考卡金色小標籤 */
.reference-badge {
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(217, 174, 95, 0.2);
  border: 1px solid rgba(217, 174, 95, 0.45);
  color: var(--gold);
  font-size: 11px;
  font-weight: 800;
}

/* 參考卡名稱文字 */
.reference-card-name {
  font-size: 14px;
  color: #f4e6c8;
}

/* 對照另一難度切換按鈕 */
.reference-toggle-btn {
  border: 1px solid rgba(217, 174, 95, 0.4);
  background: rgba(15, 17, 23, 0.4);
  color: #e6d1a4;
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

/* 當前難度之特殊符號效果內文 */
.reference-effect-body {
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--parchment-text);
}

/* 展開顯示的另一難度對照區塊 */
.reference-secondary {
  padding-top: 8px;
  border-top: 1px dashed rgba(217, 174, 95, 0.25);
  font-size: 12.5px;
  line-height: 1.6;
  color: #d6c5a3;
}

/* 另一難度對照前綴標籤 */
.reference-secondary-label {
  font-weight: 700;
  color: var(--gold);
}

/* 參考卡實戰提示段落 */
.reference-tip {
  margin: 0;
  font-size: 12.5px;
  color: #cbd5e1;
  line-height: 1.55;
}

/* 實戰提示前綴強調文字 */
.reference-tip strong {
  color: #93c5fd;
}

/* 抽取操作區頂部標題與計數列 */
.panel-head-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

/* 面板區塊主標題 */
.panel-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 800;
  color: var(--gold);
}

/* 剩餘可抽顆數、機率與管理提示次要文字 */
.remaining-counter,
.odds-meta,
.pool-hint {
  font-size: 12.5px;
  color: var(--text-muted);
}

/* 剩餘可抽顆數強調數字 */
.remaining-counter strong {
  color: var(--text);
  font-size: 14px;
}

/* 抽取標記與連續抽操作按鈕列 */
.draw-action-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

/* 已抽出標記展示舞台（虛線框與深色背景） */
.drawn-stage {
  min-height: 138px;
  border-radius: 14px;
  border: 1px dashed var(--border-strong);
  background: rgba(11, 13, 19, 0.72);
  padding: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 尚未抽牌時的置中引導提示區 */
.drawn-empty {
  text-align: center;
  max-width: 480px;
}

/* 空白引導主標題 */
.drawn-empty-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-soft);
}

/* 空白引導操作說明文字 */
.drawn-empty-sub {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

/* 已抽出標記橫向置中排列列 */
.drawn-sequence {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
}

/* 單一已抽出混亂標記卡片（附彈出進場動畫） */
.drawn-token-card {
  position: relative;
  min-width: 108px;
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  animation: tokenPop 0.22s ease-out;
}

/* 最新抽出的標記卡片（金色外框與立體光暈強調） */
.drawn-token-card.is-latest {
  border-color: var(--gold);
  box-shadow: 0 0 0 2px rgba(217, 174, 95, 0.24), 0 10px 24px rgba(0, 0, 0, 0.45);
}

/* 標記抽出順序編號（#1, #2...） */
.drawn-order {
  position: absolute;
  top: 6px;
  left: 8px;
  font-size: 11px;
  font-weight: 800;
  color: var(--text-muted);
}

/* 已抽出標記 SVG 外容器 */
.drawn-token-svg {
  width: 64px;
  height: 64px;
  display: block;
}

/* 已抽出標記內嵌 SVG 滿版縮放 */
.drawn-token-svg :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

/* 已抽出標記名稱文字 */
.drawn-token-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}

/* 即時機率統計主網格（行動版單欄） */
.odds-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

/* 機率統計子面板（數值區間／特殊符號） */
.odds-subpanel {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 機率統計子面板標題 */
.odds-subtitle {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-soft);
}

/* 數值修正區間 2x2 卡片網格 */
.bucket-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

/* 單一數值區間機率卡片 */
.bucket-card {
  padding: 10px 11px;
  border-radius: 10px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* 數值區間頂部標籤與百分比列 */
.bucket-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

/* 數值區間範圍標籤 */
.bucket-label {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--text);
}

/* 數值區間機率百分比數字 */
.bucket-pct {
  font-size: 15px;
  font-weight: 800;
  color: var(--gold);
}

/* 數值區間與特殊符號機率進度條軌道 */
.bucket-bar-track,
.symbol-odds-bar-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

/* 機率進度條填色基底 */
.bucket-bar-fill,
.symbol-odds-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--gold);
  transition: width 0.2s ease;
}

/* 正面與零修正進度條色（翠綠） */
.tone-positive .bucket-bar-fill { background: #34d399; }
/* 輕度負修正進度條色（琥珀黃） */
.tone-mild .bucket-bar-fill { background: #fbbf24; }
/* 重度負修正進度條色（橘紅） */
.tone-heavy .bucket-bar-fill { background: #fb923c; }
/* 極端負修正進度條色（警示紅） */
.tone-extreme .bucket-bar-fill { background: #f87171; }

/* 數值區間底部說明與剩餘枚數列 */
.bucket-foot {
  display: flex;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--text-muted);
}

/* 6 個特殊符號機率卡片網格（行動版單欄） */
.symbol-odds-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

/* 單一特殊符號機率卡片 */
.symbol-odds-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
}

/* 剩餘 0 枚之特殊符號卡片淡化處理 */
.symbol-odds-card.is-zero {
  opacity: 0.56;
}

/* 特殊符號機率卡片內 SVG 外容器 */
.symbol-odds-svg {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
}

/* 特殊符號內嵌 SVG 滿版縮放 */
.symbol-odds-svg :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

/* 特殊符號右側資訊與進度條容器 */
.symbol-odds-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* 特殊符號名稱與機率數值橫向列 */
.symbol-odds-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 12.5px;
}

/* 特殊符號名稱 */
.symbol-odds-name {
  font-weight: 700;
  color: var(--text);
}

/* 特殊符號機率數值 */
.symbol-odds-pct {
  color: var(--gold);
}

/* 特殊符號剩餘枚數文字 */
.symbol-odds-count {
  font-size: 11px;
  color: var(--text-muted);
}

/* 16 種標記管理卡片網格（行動版單欄） */
.token-manager-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

/* 單一混亂標記管理卡片 */
.token-manage-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

/* 總數為 0 之標記卡片淡化處理 */
.token-manage-card.is-empty {
  opacity: 0.72;
}

/* 含有已封印標記之卡片（藍色邊框與淡藍漸層強調） */
.token-manage-card.has-sealed {
  border-color: rgba(96, 165, 250, 0.55);
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.08), var(--bg-card));
}

/* 標記管理卡片頂部（圖示與名稱比例） */
.token-manage-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 標記管理卡片 SVG 外容器 */
.token-manage-svg {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
}

/* 標記管理內嵌 SVG 滿版縮放 */
.token-manage-svg :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

/* 標記名稱與比例文字包裝容器 */
.token-manage-meta {
  min-width: 0;
}

/* 標記管理卡片名稱標題 */
.token-manage-name {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
  color: var(--text);
}

/* 標記剩餘／總數比例文字 */
.token-manage-ratio {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

/* 剩餘／總數比例中的強調數字 */
.token-manage-ratio strong {
  color: var(--gold);
}

/* 封印與已抽出狀態徽章列 */
.token-status-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* 狀態膠囊徽章基底 */
.token-status-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-muted);
}

/* 已封印數量大於 0 之藍色高亮狀態徽章 */
.token-status-badge.active {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
  border: 1px solid rgba(96, 165, 250, 0.4);
}

/* 本次已抽出數量金色狀態徽章 */
.token-status-badge.drawn {
  background: rgba(217, 174, 95, 0.18);
  color: #f6d58e;
}

/* 袋中總數調整控制列 */
.token-ctrl-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* 數量調整標籤 */
.ctrl-label {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 600;
}

/* 數量步進器群組（-1 / 輸入框 / +1） */
.qty-stepper {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

/* 數量步進加減按鈕 */
.stepper-btn {
  height: 30px;
  min-width: 34px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text);
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

/* 數量步進按鈕懸停金色高亮 */
.stepper-btn:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
}

/* 數量步進按鈕停用狀態 */
.stepper-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* 標記總數數字輸入框（隱藏瀏覽器預設上下微調箭頭） */
.stepper-input {
  width: 48px;
  height: 30px;
  text-align: center;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #0e1118;
  color: var(--text);
  font-size: 13px;
  font-weight: 700;
  -moz-appearance: textfield;
}

/* 隱藏 WebKit 核心瀏覽器之數字輸入框微調箭頭 */
.stepper-input::-webkit-inner-spin-button,
.stepper-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

/* 封印與解封雙按鈕等寬排列列 */
.token-seal-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

/* 封印／解封操作按鈕基底 */
.seal-btn {
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-soft);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

/* 封印按鈕懸停藍色鎖定回饋 */
.seal-btn-lock:hover:not(:disabled) {
  border-color: #60a5fa;
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.14);
}

/* 解封按鈕懸停金色釋放回饋 */
.seal-btn-unlock:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
  background: var(--gold-dim);
}

/* 封印／解封按鈕停用狀態 */
.seal-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* 各類互動按鈕鍵盤焦點可視外框（無障礙規範） */
.chaos-btn:focus-visible,
.chaos-pill:focus-visible,
.stepper-btn:focus-visible,
.seal-btn:focus-visible,
.reference-toggle-btn:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

/* 抽出標記卡片進場微彈出關鍵影格（嚴格限定 transform 與 opacity） */
@keyframes tokenPop {
  from {
    opacity: 0;
    transform: translate3d(0, 8px, 0) scale(0.92);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

/* 平板尺寸斷點（>= 640px）：特殊符號機率與標記管理網格改為雙欄 */
@media (min-width: 640px) {
  /* 特殊符號機率雙欄 */
  .symbol-odds-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  /* 16 種標記管理雙欄 */
  .token-manager-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* 桌面尺寸斷點（>= 960px）：機率雙區並排、標記管理改為四欄 */
@media (min-width: 960px) {
  /* 數值區間與特殊符號雙欄並排 */
  .odds-grid {
    grid-template-columns: 1fr 1.2fr;
  }

  /* 16 種標記管理四欄網格 */
  .token-manager-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* 無障礙動態減弱：停用標記彈出動畫與按鈕過渡效果 */
@media (prefers-reduced-motion: reduce) {
  /* 停用動效與過渡 */
  .drawn-token-card,
  .chaos-btn,
  .chaos-pill {
    animation: none !important;
    transition: none !important;
  }
}
</style>
