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

useChaosBagUrlSync();

const chaosMotionRef = ref<HTMLElement | null>(null);
useScrollMotion(chaosMotionRef);

// 抽出混亂標記即時動效：以遞增序號確保「每次抽取標記」與「再揭示一個」皆 100% 觸發對應動效
const drawnStageRef = ref<HTMLElement | null>(null);
const drawAnimSeq = ref<number>(0);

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
const selectedScenario = ref<ChaosScenarioId>(state.value.scenarioId);
const selectedDifficulty = ref<ChaosDifficulty>(state.value.difficulty);
const showAllReference = ref(false);

// 滿版彈窗狀態（劇本與參考卡／即時抽出機率／標記管理與封印）
type ChaosModalType = 'scenario' | 'odds' | 'pool' | null;
const activeModal = ref<ChaosModalType>(null);

function openModal(type: Exclude<ChaosModalType, null>): void {
  activeModal.value = type;
}

function closeModal(): void {
  activeModal.value = null;
}

watch(activeModal, (modal) => {
  setScrollLock('chaos-bag-modal', Boolean(modal));
});

function handleKeydown(e: KeyboardEvent): void {
  if (activeModal.value && e.key === 'Escape') {
    closeModal();
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
  setScrollLock('chaos-bag-modal', false);
});

watch(
  () => [state.value.scenarioId, state.value.difficulty] as const,
  ([sid, diff]) => {
    selectedScenario.value = sid;
    selectedDifficulty.value = diff;
  },
);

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

const referenceSecondaryHtml = computed<string>(() => {
  const card = activeReferenceCard.value;
  if (!card) return '';
  const stepIndex = isHardOrExpert.value ? 0 : 1;
  const raw = card.steps[stepIndex] || '';
  return raw ? renderGameIcons(raw) : '';
});

const referenceTipHtml = computed<string>(() => {
  const card = activeReferenceCard.value;
  if (!card?.tip) return '';
  return renderGameIcons(card.tip);
});

/** 數值區間機率顯示項目 */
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

/** 6 個特殊符號機率顯示項目 */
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
  <main id="chaosBagPage" ref="chaosMotionRef" class="chaos-page">
    <div class="chaos-container">
      <!-- 1. 頁首與劇本難度預設列 -->
      <section class="chaos-panel chaos-setup-panel" aria-labelledby="chaosHeading">
        <div class="chaos-page-head">
          <div data-motion="text-group">
            <span class="chaos-eyebrow" data-motion="text-line">CHAOS BAG SIMULATOR · 《灰燼兄弟會》</span>
            <h1 id="chaosHeading" class="chaos-title" data-motion="split-chars">混亂袋模擬器</h1>
            <p class="chaos-subtitle" data-motion="text-line">
              {{ activeScenarioPreset.name }}（{{ CHAOS_DIFFICULTY_LABELS[state.difficulty] }}難度）·
              袋內可抽 <strong>{{ totalRemaining }}</strong> / 設定總數 <strong>{{ totalPoolCount }}</strong> 枚
              <span v-if="totalSealed > 0" class="sealed-summary-tag">（已封印 {{ totalSealed }} 枚）</span>
            </p>
          </div>

          <div class="setup-actions" data-motion="slide-right" role="group" aria-label="混亂袋設定與輔助滿版彈窗">
            <button
              id="chaosToggleScenarioBtn"
              type="button"
              class="ui-modal-trigger-btn"
              aria-haspopup="dialog"
              @click="openModal('scenario')"
            >
              <span>劇本與參考卡</span>
            </button>
            <button
              id="chaosToggleOddsBtn"
              type="button"
              class="ui-modal-trigger-btn"
              aria-haspopup="dialog"
              @click="openModal('odds')"
            >
              <span>即時抽出機率</span>
            </button>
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
        <div class="panel-head-row">
          <h2 id="chaosDrawHeading" class="panel-title">技能檢定抽取區</h2>
          <span class="remaining-counter">
            剩餘可抽：<strong>{{ totalRemaining }}</strong> 枚
          </span>
        </div>

        <div class="draw-action-bar">
          <button
            id="chaosDrawBtn"
            type="button"
            class="ui-btn ui-btn-primary chaos-draw-primary"
            :disabled="!canStartNewDraw"
            @click="handleSingleDraw"
          >
            抽取標記
          </button>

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

        <!-- 本次檢定已抽出之標記序列 -->
        <div ref="drawnStageRef" class="drawn-stage" aria-live="polite">
          <div v-if="state.drawnTokens.length === 0" class="drawn-empty">
            <p class="drawn-empty-title">尚未抽取標記</p>
            <p class="drawn-empty-sub">
              點擊「抽取標記」將自動放回前次已抽標記（保留封印）並抽出一枚新標記；若遇符號要求「再揭示一個」，請點擊右側按鈕連續抽取。
            </p>
          </div>

          <div v-else class="drawn-sequence">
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
      <div
        v-if="activeModal === 'scenario'"
        id="chaosScenarioModal"
        class="ui-fullscreen-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chaosScenarioModalTitle"
      >
        <header class="ui-fs-header">
          <div class="ui-fs-title-wrap">
            <span class="ui-fs-eyebrow">CHAOS BAG · SCENARIO &amp; REFERENCE</span>
            <h2 id="chaosScenarioModalTitle" class="ui-fs-title">劇本預設與官方參考卡</h2>
            <p class="ui-fs-subtitle">
              目前：{{ activeScenarioPreset.name }}（{{ CHAOS_DIFFICULTY_LABELS[state.difficulty] }}難度）
            </p>
          </div>
          <button
            type="button"
            class="ui-fs-close"
            aria-label="關閉劇本與參考卡彈窗"
            @click="closeModal"
          >
            ✕
          </button>
        </header>

        <div class="ui-fs-body">
          <div class="ui-fs-body-inner">
            <section class="chaos-panel">
              <div class="preset-controls">
                <div class="preset-group">
                  <span class="preset-label">劇本預設</span>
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

                <div class="preset-group">
                  <span class="preset-label">難度等級</span>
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

              <div v-if="activeReferenceCard" class="reference-card-box">
                <div class="reference-head">
                  <div class="reference-title-wrap">
                    <span class="reference-badge">官方劇本參考卡</span>
                    <strong class="reference-card-name">
                      《{{ activeReferenceCard.name }}》· {{ isHardOrExpert ? '困難／專家' : '簡單／普通' }}效果
                    </strong>
                  </div>
                  <button
                    v-if="referenceSecondaryHtml"
                    type="button"
                    class="ui-btn ui-btn-accent reference-toggle-btn"
                    @click="showAllReference = !showAllReference"
                  >
                    {{ showAllReference ? '收合另一難度' : '對照另一難度' }}
                  </button>
                </div>

                <!-- eslint-disable-next-line vue/no-v-html -->
                <div class="reference-effect-body" v-html="referenceActiveHtml"></div>

                <div v-if="showAllReference && referenceSecondaryHtml" class="reference-secondary">
                  <span class="reference-secondary-label">
                    {{ isHardOrExpert ? '簡單／普通對照：' : '困難／專家對照：' }}
                  </span>
                  <!-- eslint-disable-next-line vue/no-v-html -->
                  <span v-html="referenceSecondaryHtml"></span>
                </div>

                <p v-if="referenceTipHtml" class="reference-tip">
                  <strong>實戰提示：</strong>
                  <!-- eslint-disable-next-line vue/no-v-html -->
                  <span v-html="referenceTipHtml"></span>
                </p>
              </div>
            </section>
          </div>
        </div>

        <footer class="ui-fs-footer">
          <span class="ui-fs-footer-meta">
            袋內可抽 <strong>{{ totalRemaining }}</strong> / 設定總數 <strong>{{ totalPoolCount }}</strong> 枚
          </span>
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
      <div
        v-if="activeModal === 'odds'"
        id="chaosOddsModal"
        class="ui-fullscreen-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chaosOddsHeading"
      >
        <header class="ui-fs-header">
          <div class="ui-fs-title-wrap">
            <span class="ui-fs-eyebrow">CHAOS BAG · LIVE PROBABILITY</span>
            <h2 id="chaosOddsHeading" class="ui-fs-title">即時抽出機率統計</h2>
            <p class="ui-fs-subtitle">
              依目前袋內剩餘 {{ odds.totalRemaining }} 枚未封印／未抽出標記即時計算
            </p>
          </div>
          <button
            type="button"
            class="ui-fs-close"
            aria-label="關閉即時抽出機率彈窗"
            @click="closeModal"
          >
            ✕
          </button>
        </header>

        <div class="ui-fs-body">
          <div class="ui-fs-body-inner">
            <section class="chaos-panel chaos-odds-panel">
              <div class="odds-grid">
                <!-- 數值區間機率 -->
                <div class="odds-subpanel">
                  <h3 class="odds-subtitle">數值修正區間</h3>
                  <div class="bucket-list">
                    <div
                      v-for="b in bucketStats"
                      :key="b.key"
                      class="bucket-card"
                      :class="b.tone"
                    >
                      <div class="bucket-top">
                        <span class="bucket-label">{{ b.label }}</span>
                        <span class="bucket-pct">{{ b.pct.toFixed(1) }}%</span>
                      </div>
                      <div class="bucket-bar-track" aria-hidden="true">
                        <div class="bucket-bar-fill" :style="{ width: `${Math.min(100, b.pct)}%` }"></div>
                      </div>
                      <div class="bucket-foot">
                        <span>{{ b.hint }}</span>
                        <span>{{ b.count }} 枚</span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- 6 個特殊符號機率 -->
                <div class="odds-subpanel">
                  <h3 class="odds-subtitle">特殊符號機率</h3>
                  <div class="symbol-odds-grid">
                    <div
                      v-for="sym in symbolStats"
                      :key="sym.key"
                      class="symbol-odds-card"
                      :class="{ 'is-zero': sym.count === 0 }"
                    >
                      <!-- eslint-disable-next-line vue/no-v-html -->
                      <span class="symbol-odds-svg" v-html="sym.svg"></span>
                      <div class="symbol-odds-info">
                        <div class="symbol-odds-head">
                          <span class="symbol-odds-name">{{ sym.meta.label }}</span>
                          <strong class="symbol-odds-pct">{{ sym.pct.toFixed(1) }}%</strong>
                        </div>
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

        <footer class="ui-fs-footer">
          <span class="ui-fs-footer-meta">
            袋內剩餘 <strong>{{ odds.totalRemaining }}</strong> 枚可抽標記
          </span>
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
      <div
        v-if="activeModal === 'pool'"
        id="chaosPoolModal"
        class="ui-fullscreen-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chaosPoolHeading"
      >
        <header class="ui-fs-header">
          <div class="ui-fs-title-wrap">
            <span class="ui-fs-eyebrow">CHAOS BAG · TOKEN POOL &amp; SEAL</span>
            <h2 id="chaosPoolHeading" class="ui-fs-title">全部 16 種標記管理與封印</h2>
            <p class="ui-fs-subtitle">
              「封印」可將標記暫時移出混亂袋（重新抽取時仍保留封印）；「−1」不可低於已封印與已抽出總數。
            </p>
          </div>
          <button
            type="button"
            class="ui-fs-close"
            aria-label="關閉標記管理與封印彈窗"
            @click="closeModal"
          >
            ✕
          </button>
        </header>

        <div class="ui-fs-body">
          <div class="ui-fs-body-inner">
            <section class="chaos-panel chaos-pool-panel">
              <div class="token-manager-grid">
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
                  <div class="token-manage-head">
                    <!-- eslint-disable-next-line vue/no-v-html -->
                    <span class="token-manage-svg" v-html="tokenSvgMap[key]"></span>
                    <div class="token-manage-meta">
                      <h3 class="token-manage-name">{{ CHAOS_TOKEN_META[key].label }}</h3>
                      <p class="token-manage-ratio">
                        剩餘 <strong>{{ remainingCounts[key] }}</strong> / 總數
                        <strong>{{ state.poolCounts[key] }}</strong>
                      </p>
                    </div>
                  </div>

                  <!-- 狀態標籤（已封印／已抽出） -->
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

                  <!-- 總池顆數手動調整 -->
                  <div class="token-ctrl-row">
                    <span class="ctrl-label">袋中總數</span>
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

                  <!-- 封印／解封操作 -->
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

        <footer class="ui-fs-footer">
          <span class="ui-fs-footer-meta">
            袋內可抽 <strong>{{ totalRemaining }}</strong> / 總數 <strong>{{ totalPoolCount }}</strong> 枚
            <span v-if="totalSealed > 0">（已封印 {{ totalSealed }} 枚）</span>
          </span>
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

.chaos-container {
  max-width: 1240px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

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

.chaos-page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.chaos-eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: var(--gold);
  margin-bottom: 4px;
}

.chaos-title {
  margin: 0;
  font-size: clamp(22px, 3vw, 28px);
  font-weight: 800;
  color: var(--text);
}

.chaos-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: var(--text-soft);
}

.chaos-subtitle strong {
  color: var(--gold);
}

.sealed-summary-tag {
  color: #93c5fd;
  font-weight: 700;
}

.setup-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chaos-draw-primary,
.chaos-draw-secondary {
  min-height: 44px;
  padding: 0 20px;
}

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

.chaos-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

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

.chaos-btn-primary:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

.chaos-btn-gold {
  background-image: var(--btn-primary-bg);
  border-color: var(--accent-light);
  color: #093b39;
  font-weight: 800;
}

.chaos-btn-gold:hover:not(:disabled) {
  filter: brightness(1.06);
}

.chaos-btn-gold-outline {
  height: 44px;
  background-image: var(--btn-accent-bg);
  border-color: var(--primary-border);
  color: var(--primary);
}

.chaos-btn-gold-outline:hover:not(:disabled) {
  filter: brightness(1.12);
}

.chaos-btn-ghost {
  height: 44px;
  background-image: var(--btn-accent-bg);
  border-color: var(--accent-border);
  color: var(--primary);
}

.setup-actions .chaos-btn-ghost {
  height: 38px;
}

.chaos-btn-ghost:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--text);
}

.preset-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 14px 24px;
  padding-top: 4px;
}

.preset-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.preset-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
  letter-spacing: 0.06em;
}

.pill-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 劇本參考卡 */
.reference-card-box {
  background: var(--parchment-bg);
  border: 1px solid var(--parchment-border);
  border-radius: 12px;
  padding: 13px 15px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reference-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.reference-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.reference-badge {
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(217, 174, 95, 0.2);
  border: 1px solid rgba(217, 174, 95, 0.45);
  color: var(--gold);
  font-size: 11px;
  font-weight: 800;
}

.reference-card-name {
  font-size: 14px;
  color: #f4e6c8;
}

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

.reference-effect-body {
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--parchment-text);
}

.reference-secondary {
  padding-top: 8px;
  border-top: 1px dashed rgba(217, 174, 95, 0.25);
  font-size: 12.5px;
  line-height: 1.6;
  color: #d6c5a3;
}

.reference-secondary-label {
  font-weight: 700;
  color: var(--gold);
}

.reference-tip {
  margin: 0;
  font-size: 12.5px;
  color: #cbd5e1;
  line-height: 1.55;
}

.reference-tip strong {
  color: #93c5fd;
}

/* 抽取操作區 */
.panel-head-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.panel-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 800;
  color: var(--gold);
}

.remaining-counter,
.odds-meta,
.pool-hint {
  font-size: 12.5px;
  color: var(--text-muted);
}

.remaining-counter strong {
  color: var(--text);
  font-size: 14px;
}

.draw-action-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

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

.drawn-empty {
  text-align: center;
  max-width: 480px;
}

.drawn-empty-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-soft);
}

.drawn-empty-sub {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.drawn-sequence {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
}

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

.drawn-token-card.is-latest {
  border-color: var(--gold);
  box-shadow: 0 0 0 2px rgba(217, 174, 95, 0.24), 0 10px 24px rgba(0, 0, 0, 0.45);
}

.drawn-order {
  position: absolute;
  top: 6px;
  left: 8px;
  font-size: 11px;
  font-weight: 800;
  color: var(--text-muted);
}

.drawn-token-svg {
  width: 64px;
  height: 64px;
  display: block;
}

.drawn-token-svg :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

.drawn-token-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}

/* 即時機率統計 */
.odds-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

.odds-subpanel {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.odds-subtitle {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-soft);
}

.bucket-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.bucket-card {
  padding: 10px 11px;
  border-radius: 10px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.bucket-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.bucket-label {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--text);
}

.bucket-pct {
  font-size: 15px;
  font-weight: 800;
  color: var(--gold);
}

.bucket-bar-track,
.symbol-odds-bar-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.bucket-bar-fill,
.symbol-odds-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--gold);
  transition: width 0.2s ease;
}

.tone-positive .bucket-bar-fill { background: #34d399; }
.tone-mild .bucket-bar-fill { background: #fbbf24; }
.tone-heavy .bucket-bar-fill { background: #fb923c; }
.tone-extreme .bucket-bar-fill { background: #f87171; }

.bucket-foot {
  display: flex;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--text-muted);
}

.symbol-odds-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

.symbol-odds-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
}

.symbol-odds-card.is-zero {
  opacity: 0.56;
}

.symbol-odds-svg {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
}

.symbol-odds-svg :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

.symbol-odds-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.symbol-odds-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 12.5px;
}

.symbol-odds-name {
  font-weight: 700;
  color: var(--text);
}

.symbol-odds-pct {
  color: var(--gold);
}

.symbol-odds-count {
  font-size: 11px;
  color: var(--text-muted);
}

/* 16 種標記管理面板 */
.token-manager-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

.token-manage-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.token-manage-card.is-empty {
  opacity: 0.72;
}

.token-manage-card.has-sealed {
  border-color: rgba(96, 165, 250, 0.55);
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.08), var(--bg-card));
}

.token-manage-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.token-manage-svg {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
}

.token-manage-svg :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

.token-manage-meta {
  min-width: 0;
}

.token-manage-name {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
  color: var(--text);
}

.token-manage-ratio {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

.token-manage-ratio strong {
  color: var(--gold);
}

.token-status-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.token-status-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-muted);
}

.token-status-badge.active {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
  border: 1px solid rgba(96, 165, 250, 0.4);
}

.token-status-badge.drawn {
  background: rgba(217, 174, 95, 0.18);
  color: #f6d58e;
}

.token-ctrl-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ctrl-label {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 600;
}

.qty-stepper {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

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

.stepper-btn:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
}

.stepper-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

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

.stepper-input::-webkit-inner-spin-button,
.stepper-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.token-seal-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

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

.seal-btn-lock:hover:not(:disabled) {
  border-color: #60a5fa;
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.14);
}

.seal-btn-unlock:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
  background: var(--gold-dim);
}

.seal-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.chaos-btn:focus-visible,
.chaos-pill:focus-visible,
.stepper-btn:focus-visible,
.seal-btn:focus-visible,
.reference-toggle-btn:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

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

@media (min-width: 640px) {
  .symbol-odds-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .token-manager-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 960px) {
  .odds-grid {
    grid-template-columns: 1fr 1.2fr;
  }

  .token-manager-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .drawn-token-card,
  .chaos-btn,
  .chaos-pill {
    animation: none !important;
    transition: none !important;
  }
}
</style>
