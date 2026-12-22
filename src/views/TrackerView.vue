<script setup lang="ts">
/**
 * @file 桌面實戰計數器頁面視圖（TrackerView）
 * 提供輕量化個人實戰面板，追蹤當前調查員的生命／神智（自動連動上限與瀕危警示）
 * 以及資源與線索計數，支援快速加減與一鍵重設。
 */
import { computed, ref, watch } from 'vue';
import { useGameTracker } from '../composables/useGameTracker';
import { motionFx, useScrollMotion } from '../composables/useScrollMotion';
import { useTrackerUrlSync } from '../composables/useUrlSync';
import { resolveCardImageUrl } from '../utils/assets';

// 1. 桌面實戰計數器狀態與 URL 同步
const {
  state,
  investigators,
  selectedInvestigator,
  maxHealth,
  maxSanity,
  remainingHealth,
  remainingSanity,
  isHealthCritical,
  isSanityCritical,
  isDefeatedByDamage,
  isDefeatedByHorror,
  selectInvestigator,
  syncFromDeckBuilder,
  adjustResources,
  adjustClues,
  adjustDamage,
  adjustHorror,
  setCustomMaxHealth,
  setCustomMaxSanity,
  resetAllTracker,
} = useGameTracker();

// 啟用 /tracker 路由與目前調查員之 URL 同步
useTrackerUrlSync();

/** 供 GSAP 捲動進場動效掃描的計數器頁根容器參考 */
const trackerMotionRef = ref<HTMLElement | null>(null);
useScrollMotion(trackerMotionRef);

// 數值變動即時回饋：資源／線索彈跳；受傷／受恐震動卡片、治療彈跳
/** 依元素 ID 安全取得 DOM 節點（相容非瀏覽器環境） */
const byId = (id: string): HTMLElement | null =>
  typeof document === 'undefined' ? null : document.getElementById(id);

/** 監聽資源數值變動，觸發數值彈跳回饋動畫 */
watch(() => state.value.resources, () => motionFx.bump(byId('trackerResourcesVal')));
/** 監聽線索數值變動，觸發數值彈跳回饋動畫 */
watch(() => state.value.clues, () => motionFx.bump(byId('trackerCluesVal')));
/** 監聽傷害數值變動：受傷時震動生命卡片，治療時輕微彈跳 */
watch(
  () => state.value.damage,
  (v, prev) => (v > prev ? motionFx.shake(byId('trackerHealthCard')) : motionFx.bump(byId('trackerHealthCard'), 1.04)),
);
/** 監聽恐懼數值變動：受恐時震動神智卡片，鎮定時輕微彈跳 */
watch(
  () => state.value.horror,
  (v, prev) => (v > prev ? motionFx.shake(byId('trackerSanityCard')) : motionFx.bump(byId('trackerSanityCard'), 1.04)),
);

/** 下拉選單切換追蹤調查員（空字串代表切換回通用調查員） */
function handleInvestigatorChange(event: Event): void {
  const select = event.target as HTMLSelectElement;
  selectInvestigator(select.value ? select.value : null);
}

/** 剩餘生命值進度條百分比（0% 至 100%） */
const healthRemainPct = computed<number>(() => {
  if (maxHealth.value <= 0) return 0;
  return Math.max(0, Math.min(100, (remainingHealth.value / maxHealth.value) * 100));
});

/** 剩餘神智值進度條百分比（0% 至 100%） */
const sanityRemainPct = computed<number>(() => {
  if (maxSanity.value <= 0) return 0;
  return Math.max(0, Math.min(100, (remainingSanity.value / maxSanity.value) * 100));
});

/** 目前選取調查員之卡圖縮圖完整 URL */
const investigatorThumbUrl = computed<string>(() => {
  if (!selectedInvestigator.value?.image) return '';
  return resolveCardImageUrl(selectedInvestigator.value.image);
});
</script>

<template>
  <!-- 桌面實戰計數器主視圖容器 -->
  <main id="trackerPage" ref="trackerMotionRef" class="tracker-page">
    <!-- 統一 1240px 最大寬度內容容器 -->
    <div class="tracker-container">
      <!-- 1. 頁首與調查員選擇／連動列 -->
      <section class="tracker-panel tracker-hero-panel" aria-labelledby="trackerHeading">
        <!-- 頁首標題與快捷操作列 -->
        <div class="tracker-head">
          <!-- 標題群組文字進場區塊 -->
          <div data-motion="text-group">
            <span class="tracker-eyebrow" data-motion="text-line">GAMEPLAY TRACKER · DESKTOP COMPANION</span>
            <h1 id="trackerHeading" class="tracker-title" data-motion="split-chars">桌面實戰計數器</h1>
            <p class="tool-page-subtitle" data-motion="text-line">
              資源／線索／生命與神智追蹤・連動調查員上限與瀕危提示
            </p>
          </div>

          <!-- 頂部快捷操作按鈕列（帶入組牌器調查員、一鍵重置全部） -->
          <div class="tracker-top-actions" data-motion="slide-right">
            <button
              id="trackerSyncDeckBtn"
              type="button"
              class="ui-btn ui-btn-accent"
              @click="syncFromDeckBuilder"
            >
              帶入組牌器調查員
            </button>
            <button
              id="trackerResetAllBtn"
              type="button"
              class="ui-btn ui-btn-danger"
              @click="resetAllTracker"
            >
              一鍵重置全部
            </button>
          </div>
        </div>

        <!-- 調查員下拉選單選擇列 -->
        <div class="inv-selector-row" data-motion="slide-left">
          <label for="trackerInvestigatorSelect" class="inv-select-label">追蹤調查員</label>
          <select
            id="trackerInvestigatorSelect"
            class="inv-select"
            :value="state.investigatorId || ''"
            @change="handleInvestigatorChange"
          >
            <option value="">通用調查員（預設生命 7 / 神智 7）</option>
            <option v-for="inv in investigators" :key="inv.id" :value="inv.id">
              {{ inv.name }}（{{ inv.faction }} · {{ inv.healthSanity }}）
            </option>
          </select>
        </div>

        <!-- 目前選取調查員之基本資料與能力摘要卡片 -->
        <div v-if="selectedInvestigator" class="inv-profile-card" data-motion="zoom-in">
          <!-- 調查員卡圖縮圖 -->
          <img
            v-if="investigatorThumbUrl"
            :src="investigatorThumbUrl"
            :alt="selectedInvestigator.name"
            class="inv-profile-thumb"
          />
          <!-- 調查員姓名、職階、屬性與能力說明區 -->
          <div class="inv-profile-body">
            <!-- 姓名、稱號與職階標籤列 -->
            <div class="inv-profile-title-row">
              <strong class="inv-profile-name">{{ selectedInvestigator.name }}</strong>
              <span class="inv-profile-sub">{{ selectedInvestigator.subtitle }}</span>
              <span class="inv-profile-faction">{{ selectedInvestigator.faction }}</span>
            </div>
            <p v-if="selectedInvestigator.stats" class="inv-profile-stats">
              {{ selectedInvestigator.stats }} ｜ 預設 {{ selectedInvestigator.healthSanity }}
            </p>
            <p class="inv-profile-summary">{{ selectedInvestigator.summary }}</p>
          </div>
        </div>
      </section>

      <!-- 2. 資源與線索計數器面板 -->
      <section class="tracker-panel tracker-economy-panel" data-motion="panel-rise" aria-labelledby="economyHeading">
        <h2 id="economyHeading" class="panel-heading">資源與線索</h2>

        <!-- 資源與線索雙卡片網格 -->
        <div class="economy-cards" data-motion="card-fly-group">
          <!-- 資源計數卡片 -->
          <div class="economy-box economy-resource" data-motion="card-fly">
            <!-- 資源標題與即時數值列 -->
            <div class="economy-head">
              <span class="economy-title">資源（Resources）</span>
              <strong id="trackerResourcesVal" class="economy-val">{{ state.resources }}</strong>
            </div>
            <!-- 資源快速加減按鈕列（-1 / +1 / +5） -->
            <div class="economy-btns">
              <button
                type="button"
                class="trk-step-btn"
                aria-label="減少 1 點資源"
                :disabled="state.resources <= 0"
                @click="adjustResources(-1)"
              >
                −1
              </button>
              <button
                type="button"
                class="trk-step-btn"
                aria-label="增加 1 點資源"
                @click="adjustResources(1)"
              >
                +1
              </button>
              <button
                type="button"
                class="trk-step-btn"
                aria-label="增加 5 點資源"
                @click="adjustResources(5)"
              >
                +5
              </button>
            </div>
          </div>

          <!-- 線索計數卡片 -->
          <div class="economy-box economy-clue" data-motion="card-fly">
            <!-- 線索標題與即時數值列 -->
            <div class="economy-head">
              <span class="economy-title">線索（Clues）</span>
              <strong id="trackerCluesVal" class="economy-val">{{ state.clues }}</strong>
            </div>
            <!-- 線索快速加減按鈕列（-1 / +1 / +5） -->
            <div class="economy-btns">
              <button
                type="button"
                class="trk-step-btn"
                aria-label="減少 1 枚線索"
                :disabled="state.clues <= 0"
                @click="adjustClues(-1)"
              >
                −1
              </button>
              <button
                type="button"
                class="trk-step-btn"
                aria-label="增加 1 枚線索"
                @click="adjustClues(1)"
              >
                +1
              </button>
              <button
                type="button"
                class="trk-step-btn"
                aria-label="增加 5 枚線索"
                @click="adjustClues(5)"
              >
                +5
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. 生命與神智追蹤面板 -->
      <section class="tracker-panel tracker-vitals-panel" data-motion="panel-rise" aria-labelledby="vitalsHeading">
        <h2 id="vitalsHeading" class="panel-heading">生命與神智追蹤</h2>

        <!-- 生命與神智雙卡片網格 -->
        <div class="vitals-grid" data-motion="flip-group">
          <!-- 生命值卡片（依剩餘生命切換瀕危或退場樣式） -->
          <article
            id="trackerHealthCard"
            class="vital-card vital-health"
            data-motion="flip-card"
            :class="{
              'is-critical': isHealthCritical && !isDefeatedByDamage,
              'is-defeated': isDefeatedByDamage,
            }"
          >
            <!-- 生命值標題、數值讀數與瀕危／退場警示徽章列 -->
            <div class="vital-head">
              <!-- 生命名稱與傷害／上限讀數 -->
              <div>
                <h3 class="vital-name">❤️ 生命值（Health）</h3>
                <p class="vital-readout">
                  已承受傷害 <strong>{{ state.damage }}</strong> / 上限 <strong>{{ maxHealth }}</strong>
                  （剩餘 <strong id="trackerRemainingHealth">{{ remainingHealth }}</strong>）
                </p>
              </div>

              <!-- 肉體退場或生命瀕危警示徽章 -->
              <span v-if="isDefeatedByDamage" class="vital-alert-badge defeated">
                💀 肉體受創退場
              </span>
              <span v-else-if="isHealthCritical" class="vital-alert-badge critical">
                ⚠️ 生命瀕危（剩餘 ≤ 2）
              </span>
            </div>

            <!-- 剩餘生命比例進度條 -->
            <div class="vital-bar-track" aria-hidden="true">
              <div class="vital-bar-fill health-fill" :style="{ width: `${healthRemainPct}%` }"></div>
            </div>

            <!-- 承受傷害加減操作列（治療／受傷） -->
            <div class="vital-ctrl-row">
              <span class="vital-ctrl-label">承受傷害調整</span>
              <!-- 治療與受傷按鈕群組 -->
              <div class="vital-btns">
                <button
                  type="button"
                  class="trk-step-btn"
                  aria-label="減少 1 點傷害（治療）"
                  :disabled="state.damage <= 0"
                  @click="adjustDamage(-1)"
                >
                  −1 治療
                </button>
                <button
                  type="button"
                  class="trk-step-btn trk-step-danger"
                  aria-label="增加 1 點傷害"
                  @click="adjustDamage(1)"
                >
                  +1 受傷
                </button>
              </div>
            </div>

            <!-- 自訂生命上限微調與恢復預設列 -->
            <div class="vital-max-row">
              <span class="vital-ctrl-label">自訂生命上限</span>
              <!-- 上限數值加減與重置控制群組 -->
              <div class="vital-max-ctrls">
                <button
                  type="button"
                  class="mini-step-btn"
                  aria-label="減少生命上限"
                  :disabled="maxHealth <= 1"
                  @click="setCustomMaxHealth(Math.max(1, maxHealth - 1))"
                >
                  −
                </button>
                <span class="max-val-pill">{{ maxHealth }}</span>
                <button
                  type="button"
                  class="mini-step-btn"
                  aria-label="增加生命上限"
                  @click="setCustomMaxHealth(maxHealth + 1)"
                >
                  +
                </button>
                <button
                  v-if="state.customMaxHealth !== null"
                  type="button"
                  class="mini-reset-btn"
                  @click="setCustomMaxHealth(null)"
                >
                  恢復預設
                </button>
              </div>
            </div>
          </article>

          <!-- 神智值卡片（依剩餘神智切換瀕危或退場樣式） -->
          <article
            id="trackerSanityCard"
            class="vital-card vital-sanity"
            data-motion="flip-card"
            :class="{
              'is-critical': isSanityCritical && !isDefeatedByHorror,
              'is-defeated': isDefeatedByHorror,
            }"
          >
            <!-- 神智值標題、數值讀數與瀕危／退場警示徽章列 -->
            <div class="vital-head">
              <!-- 神智名稱與恐懼／上限讀數 -->
              <div>
                <h3 class="vital-name">🧠 神智值（Sanity）</h3>
                <p class="vital-readout">
                  已承受恐懼 <strong>{{ state.horror }}</strong> / 上限 <strong>{{ maxSanity }}</strong>
                  （剩餘 <strong id="trackerRemainingSanity">{{ remainingSanity }}</strong>）
                </p>
              </div>

              <!-- 心智退場或神智瀕危警示徽章 -->
              <span v-if="isDefeatedByHorror" class="vital-alert-badge defeated">
                🌀 心智崩潰退場
              </span>
              <span v-else-if="isSanityCritical" class="vital-alert-badge critical">
                ⚠️ 神智瀕危（剩餘 ≤ 2）
              </span>
            </div>

            <!-- 剩餘神智比例進度條 -->
            <div class="vital-bar-track" aria-hidden="true">
              <div class="vital-bar-fill sanity-fill" :style="{ width: `${sanityRemainPct}%` }"></div>
            </div>

            <!-- 承受恐懼加減操作列（鎮定／恐懼） -->
            <div class="vital-ctrl-row">
              <span class="vital-ctrl-label">承受恐懼調整</span>
              <!-- 鎮定與恐懼按鈕群組 -->
              <div class="vital-btns">
                <button
                  type="button"
                  class="trk-step-btn"
                  aria-label="減少 1 點恐懼（鎮定）"
                  :disabled="state.horror <= 0"
                  @click="adjustHorror(-1)"
                >
                  −1 鎮定
                </button>
                <button
                  type="button"
                  class="trk-step-btn trk-step-sanity"
                  aria-label="增加 1 點恐懼"
                  @click="adjustHorror(1)"
                >
                  +1 恐懼
                </button>
              </div>
            </div>

            <!-- 自訂神智上限微調與恢復預設列 -->
            <div class="vital-max-row">
              <span class="vital-ctrl-label">自訂神智上限</span>
              <!-- 上限數值加減與重置控制群組 -->
              <div class="vital-max-ctrls">
                <button
                  type="button"
                  class="mini-step-btn"
                  aria-label="減少神智上限"
                  :disabled="maxSanity <= 1"
                  @click="setCustomMaxSanity(Math.max(1, maxSanity - 1))"
                >
                  −
                </button>
                <span class="max-val-pill">{{ maxSanity }}</span>
                <button
                  type="button"
                  class="mini-step-btn"
                  aria-label="增加神智上限"
                  @click="setCustomMaxSanity(maxSanity + 1)"
                >
                  +
                </button>
                <button
                  v-if="state.customMaxSanity !== null"
                  type="button"
                  class="mini-reset-btn"
                  @click="setCustomMaxSanity(null)"
                >
                  恢復預設
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* 桌面實戰計數器頁面外層容器（含安全區內距與頂部青墨放射漸層） */
.tracker-page {
  min-height: 100vh;
  min-height: 100dvh;
  overflow-x: clip;
  padding-top: calc(70px + env(safe-area-inset-top, 0px));
  padding-bottom: calc(52px + env(safe-area-inset-bottom, 0px));
  padding-left: max(14px, env(safe-area-inset-left, 0px));
  padding-right: max(14px, env(safe-area-inset-right, 0px));
  background: radial-gradient(circle at 50% 0%, rgba(20, 94, 91, 0.22) 0%, var(--bg) 42%);
}

/* 計數器內容置中容器（最大寬度 1240px） */
.tracker-container {
  max-width: 1240px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 通用深青墨羊皮紙面板卡片 */
.tracker-panel {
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
  gap: 12px;
}

/* 頁首區扁平化（移除外盒邊框與陰影，與其他三頁一致減少層數） */
.tracker-hero-panel {
  background: transparent;
  background-image: none;
  border: none;
  border-bottom: 1px solid var(--border);
  border-radius: 0;
  padding: 0 0 18px;
  box-shadow: none;
}

/* 頁首標題與頂部按鈕列水平排列容器 */
.tracker-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

/* 頁首英文眉標 */
.tracker-eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: var(--gold);
  margin-bottom: 4px;
}

/* 頁首主標題 */
.tracker-title {
  margin: 0;
  font-size: clamp(22px, 3vw, 28px);
  font-weight: 800;
  color: var(--text);
}

/* 頂部快捷操作按鈕列 */
.tracker-top-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 計數器通用按鈕基底樣式 */
.trk-btn {
  height: 38px;
  padding: 0 13px;
  border-radius: 10px;
  border: 1px solid var(--accent-border);
  background-image: var(--btn-accent-bg);
  color: var(--primary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: all 0.14s ease;
}

/* 金色／主要風格計數器按鈕 */
.trk-btn-gold,
.trk-btn-primary {
  border-color: var(--accent-light);
  background-image: var(--btn-primary-bg);
  color: #093b39;
  font-weight: 800;
  text-shadow: 0 1px 0 rgba(255, 250, 236, 0.62);
}

/* 主要風格按鈕懸停提亮 */
.trk-btn-gold:hover,
.trk-btn-primary:hover {
  filter: brightness(1.06);
}

/* 幽靈按鈕懸停強調邊框與文字 */
.trk-btn-ghost:hover {
  border-color: var(--gold);
  color: var(--text);
}

/* 危險操作幽靈按鈕懸停紅光警示 */
.trk-btn-danger-ghost:hover {
  border-color: #f87171;
  color: #fca5a5;
  background: rgba(214, 69, 80, 0.14);
}

/* 調查員下拉選單列容器 */
.inv-selector-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

/* 調查員選單標籤 */
.inv-select-label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-muted);
}

/* 調查員下拉選單控件 */
.inv-select {
  flex: 1 1 280px;
  height: 40px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: #0c1213;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 600;
  outline: none;
}

/* 調查員下拉選單聚焦邊框（主色） */
.inv-select:focus {
  border-color: var(--primary);
}

/* 調查員下拉選單聚焦邊框（金色覆寫） */
.inv-select:focus {
  border-color: var(--gold);
}

/* 目前選取調查員狀態摘要卡片 */
.inv-profile-card {
  display: flex;
  gap: 12px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(217, 174, 95, 0.3);
  background: linear-gradient(135deg, rgba(217, 174, 95, 0.08), var(--bg-card));
}

/* 調查員縮圖樣式 */
.inv-profile-thumb {
  width: 84px;
  height: 60px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  flex-shrink: 0;
  background: #0a0c10;
}

/* 調查員文字資料區容器 */
.inv-profile-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* 調查員姓名、稱號與職階橫向排列列 */
.inv-profile-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

/* 調查員姓名文字 */
.inv-profile-name {
  font-size: 15px;
  color: var(--text);
}

/* 調查員副標題（稱號） */
.inv-profile-sub {
  font-size: 12px;
  color: var(--text-muted);
}

/* 調查員職階膠囊徽章 */
.inv-profile-faction {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  font-size: 11px;
  font-weight: 700;
  color: var(--gold);
}

/* 調查員四維屬性與預設生命神智文字 */
.inv-profile-stats {
  margin: 0;
  font-size: 12px;
  color: var(--text-soft);
  font-weight: 600;
}

/* 調查員能力摘要段落 */
.inv-profile-summary {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
  line-height: 1.5;
}

/* 一輪四階段頂部資訊列（保留樣式） */
.phase-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

/* 回合數與階段名稱群組 */
.round-badge-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 回合數金色膠囊徽章 */
.round-badge {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--gold);
  color: #141109;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.04em;
}

/* 目前階段名稱 */
.phase-current-name {
  font-size: 17px;
  font-weight: 800;
  color: var(--text);
}

/* 上／下一階段導覽按鈕列 */
.phase-nav-btns {
  display: flex;
  gap: 8px;
}

/* 四階段步驟切換網格 */
.phase-stepper {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

/* 單一階段步驟按鈕 */
.phase-step-btn {
  padding: 10px 8px;
  border-radius: 10px;
  border: 1px solid var(--accent-border);
  background: #0c1213;
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: all 0.14s ease;
}

/* 未啟用階段按鈕懸停效果 */
.phase-step-btn:hover:not(.active) {
  background: #131c1e;
  color: var(--text);
}

/* 目前啟用階段按鈕高亮樣式 */
.phase-step-btn.active {
  border-color: var(--accent-light);
  background-image: var(--btn-accent-bg);
  color: var(--primary);
  box-shadow: inset 0 1px 0 rgba(235, 224, 198, 0.22);
}

/* 階段步驟圓形序號徽章 */
.phase-step-order {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  display: grid;
  place-items: center;
  font-size: 11.5px;
}

/* 啟用中階段之圓形序號反白強調 */
.phase-step-btn.active .phase-step-order {
  background: var(--primary);
  color: #093b39;
}

/* 階段規則速查說明盒 */
.phase-guide-box {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 11px;
  padding: 11px 14px;
}

/* 階段規則速查摘要標題 */
.phase-guide-summary {
  margin: 0 0 6px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text);
}

/* 階段規則步驟清單 */
.phase-guide-steps {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  color: var(--text-muted);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* 行動與資源線索雙欄排版容器（行動版單欄） */
.tracker-grid-2col {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

/* 卡片頂部標題列 */
.card-head-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* 面板區塊主標題 */
.panel-heading {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: var(--gold);
}

/* 行動燈號外盒 */
.action-lamps-box {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 13px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

/* 行動燈號橫向排列列 */
.action-lamps-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 單一行動圓形指示燈 */
.action-lamp {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 2px solid var(--border-strong);
  background: #10131b;
  color: var(--text-muted);
  font-size: 14px;
  font-weight: 800;
  display: grid;
  place-items: center;
  transition: transform 0.14s ease, border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

/* 點亮狀態之金色行動燈 */
.action-lamp.lit {
  border-color: #f3cf87;
  background: radial-gradient(circle at 35% 35%, #f7df9d 0%, #c8963e 100%);
  color: #161209;
  box-shadow: 0 0 14px rgba(217, 174, 95, 0.45);
}

/* 超出基礎行動數之溢出徽章 */
.action-overflow-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--gold-dim);
  border: 1px solid var(--gold);
  color: var(--gold);
  font-size: 12px;
  font-weight: 800;
}

/* 計數器標籤與大數值橫向列 */
.counter-value-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

/* 計數器項目名稱標籤 */
.counter-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-soft);
}

/* 計數器大型數值字體 */
.counter-big-val {
  font-size: 26px;
  font-weight: 900;
  color: var(--gold);
}

/* 計數器、額外行動、經濟與生命神智之操作按鈕群組列 */
.counter-btn-row,
.extra-btn-row,
.economy-btns,
.vital-btns {
  display: flex;
  gap: 8px;
}

/* 步進加減按鈕基底樣式 */
.trk-step-btn {
  flex: 1;
  height: 36px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

/* 步進加減按鈕懸停金色高亮 */
.trk-step-btn:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
}

/* 步進加減按鈕停用狀態 */
.trk-step-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* 次要柔和文字步進按鈕 */
.trk-step-muted {
  color: var(--text-muted);
}

/* 受傷按鈕懸停紅色警示回饋 */
.trk-step-danger:hover:not(:disabled) {
  border-color: #f87171;
  color: #fca5a5;
  background: rgba(214, 69, 80, 0.14);
}

/* 恐懼按鈕懸停藍色神智警示回饋 */
.trk-step-sanity:hover:not(:disabled) {
  border-color: #60a5fa;
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.14);
}

/* 額外行動追蹤外盒 */
.extra-actions-box {
  background: rgba(16, 185, 129, 0.06);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 12px;
  padding: 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 額外行動標題列 */
.extra-actions-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

/* 額外行動說明提示文字 */
.extra-hint {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--text-muted);
}

/* 額外行動數值強調字體 */
.extra-val {
  font-size: 24px;
  font-weight: 900;
  color: #34d399;
}

/* 資源與線索卡片網格（行動版單欄） */
.economy-cards {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

/* 中大螢幕斷點（>= 760px）：資源與線索卡片改為並排雙欄 */
@media (min-width: 760px) {
  /* 資源與線索雙欄網格 */
  .economy-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* 單一資源／線索計數卡片外盒 */
.economy-box {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 資源卡片左側琥珀金強調邊條 */
.economy-resource {
  border-left: 4px solid #eab308;
}

/* 線索卡片左側翠綠強調邊條 */
.economy-clue {
  border-left: 4px solid #34d399;
}

/* 資源／線索標題與大數值橫向列 */
.economy-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

/* 資源／線索名稱標題 */
.economy-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
}

/* 資源／線索大型數值顯示 */
.economy-val {
  font-size: 28px;
  font-weight: 900;
  color: var(--text);
}

/* 生命與神智追蹤卡片網格（行動版單欄） */
.vitals-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

/* 單一生命／神智追蹤卡片 */
.vital-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

/* 瀕危狀態（剩餘 <= 2）琥珀橘邊框與微光警告 */
.vital-card.is-critical {
  border-color: #f59e0b;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.12), var(--bg-card));
  box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.22);
}

/* 退場狀態（剩餘 <= 0）紅色邊框與強烈警示 */
.vital-card.is-defeated {
  border-color: #ef4444;
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.18), var(--bg-card));
  box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.34);
}

/* 生命／神智卡片頂部資訊與警示徽章列 */
.vital-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

/* 生命／神智標題 */
.vital-name {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  color: var(--text);
}

/* 承受傷害／恐懼與剩餘上限讀數文字 */
.vital-readout {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-soft);
}

/* 讀數中的強調數值 */
.vital-readout strong {
  color: var(--gold);
  font-size: 14.5px;
}

/* 瀕危與退場狀態膠囊徽章基底 */
.vital-alert-badge {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 800;
}

/* 瀕危狀態警示徽章 */
.vital-alert-badge.critical {
  background: rgba(245, 158, 11, 0.22);
  border: 1px solid #f59e0b;
  color: #fde68a;
}

/* 退場狀態警示徽章 */
.vital-alert-badge.defeated {
  background: rgba(239, 68, 68, 0.24);
  border: 1px solid #ef4444;
  color: #fecaca;
}

/* 生命／神智進度條背景軌道 */
.vital-bar-track {
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

/* 生命／神智進度條填色條基底 */
.vital-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.2s ease;
}

/* 生命值進度條（赤紅漸層） */
.health-fill {
  background: linear-gradient(90deg, #ef4444 0%, #f87171 100%);
}

/* 神智值進度條（湛藍漸層） */
.sanity-fill {
  background: linear-gradient(90deg, #3b82f6 0%, #60a5fa 100%);
}

/* 承受調整列與自訂上限列共用排版 */
.vital-ctrl-row,
.vital-max-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* 控制列左側說明標籤 */
.vital-ctrl-label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-muted);
}

/* 治療／受傷與鎮定／恐懼按鈕群組彈性寬度 */
.vital-btns {
  flex: 1 1 180px;
}

/* 自訂上限微調控制群組 */
.vital-max-ctrls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

/* 上限加減迷你按鈕 */
.mini-step-btn {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text);
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
}

/* 上限加減迷你按鈕懸停金色高亮 */
.mini-step-btn:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
}

/* 上限加減迷你按鈕停用狀態 */
.mini-step-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* 目前上限數值顯示標籤 */
.max-val-pill {
  min-width: 28px;
  text-align: center;
  font-size: 13.5px;
  font-weight: 800;
  color: var(--text);
}

/* 恢復預設上限按鈕 */
.mini-reset-btn {
  height: 28px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--gold);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

/* 各類互動按鈕鍵盤焦點可視外框（無障礙規範） */
.trk-btn:focus-visible,
.phase-step-btn:focus-visible,
.trk-step-btn:focus-visible,
.mini-step-btn:focus-visible,
.mini-reset-btn:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

/* 中大螢幕斷點（>= 760px）：雙欄區域與生命神智卡片改為並排 */
@media (min-width: 760px) {
  /* 雙欄面板並排 */
  .tracker-grid-2col {
    grid-template-columns: 1fr 1fr;
  }

  /* 生命與神智卡片並排 */
  .vitals-grid {
    grid-template-columns: 1fr 1fr;
  }
}

/* 小螢幕手機斷點（<= 520px）：四階段步驟改為 2x2 網格 */
@media (max-width: 520px) {
  /* 階段切換器雙欄排列 */
  .phase-stepper {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* 無障礙動態減弱：停用按鈕、燈號、卡片與進度條過渡動畫 */
@media (prefers-reduced-motion: reduce) {
  /* 停用過渡效果 */
  .trk-btn,
  .phase-step-btn,
  .action-lamp,
  .vital-card,
  .vital-bar-fill {
    transition: none !important;
  }
}
</style>
