<script setup lang="ts">
import { computed } from 'vue';
import { useGameTracker } from '../composables/useGameTracker';
import { useTrackerUrlSync } from '../composables/useUrlSync';
import type { RoundPhase } from '../types/card';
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
  currentPhaseInfo,
  phases,
  selectInvestigator,
  syncFromDeckBuilder,
  adjustActions,
  resetActions,
  adjustExtraActions,
  resetExtraActions,
  adjustResources,
  adjustClues,
  adjustDamage,
  adjustHorror,
  setCustomMaxHealth,
  setCustomMaxSanity,
  nextPhase,
  prevPhase,
  resetAllTracker,
} = useGameTracker();

useTrackerUrlSync();

/** 下拉選單切換調查員 */
function handleInvestigatorChange(event: Event): void {
  const select = event.target as HTMLSelectElement;
  selectInvestigator(select.value ? select.value : null);
}

/** 點擊四階段步驟切換至目標階段（透過公開 prevPhase / nextPhase 維持持久化與回合進位規則） */
function jumpToPhase(targetPhaseId: RoundPhase): void {
  const currentIdx = phases.findIndex((p) => p.id === state.value.phase);
  const targetIdx = phases.findIndex((p) => p.id === targetPhaseId);
  if (currentIdx === -1 || targetIdx === -1 || currentIdx === targetIdx) return;

  if (targetIdx > currentIdx) {
    for (let i = 0; i < targetIdx - currentIdx; i += 1) {
      nextPhase();
    }
  } else {
    for (let i = 0; i < currentIdx - targetIdx; i += 1) {
      prevPhase();
    }
  }
}

/** 3 個視覺化基礎行動燈號 */
const actionSlots = computed(() => [1, 2, 3].map((idx) => idx <= state.value.actionsRemaining));

/** 生命／神智進度條百分比 */
const healthRemainPct = computed<number>(() => {
  if (maxHealth.value <= 0) return 0;
  return Math.max(0, Math.min(100, (remainingHealth.value / maxHealth.value) * 100));
});

const sanityRemainPct = computed<number>(() => {
  if (maxSanity.value <= 0) return 0;
  return Math.max(0, Math.min(100, (remainingSanity.value / maxSanity.value) * 100));
});

/** 調查員縮圖 */
const investigatorThumbUrl = computed<string>(() => {
  if (!selectedInvestigator.value?.image) return '';
  return resolveCardImageUrl(selectedInvestigator.value.image);
});
</script>

<template>
  <main id="trackerPage" class="tracker-page">
    <div class="tracker-container">
      <!-- 1. 頁首與調查員選擇／連動列 -->
      <section class="tracker-panel tracker-hero-panel" aria-labelledby="trackerHeading">
        <div class="tracker-head">
          <div>
            <span class="tracker-eyebrow">GAMEPLAY TRACKER · DESKTOP COMPANION</span>
            <h1 id="trackerHeading" class="tracker-title">桌面實戰計數器</h1>
            <p class="tool-page-subtitle">
              一輪四階段導引・行動／資源／線索／血腦連動調查員上限與瀕危提示
            </p>
          </div>

          <div class="tracker-top-actions">
            <button
              id="trackerSyncDeckBtn"
              type="button"
              class="trk-btn trk-btn-gold"
              @click="syncFromDeckBuilder"
            >
              帶入組牌器調查員
            </button>
            <button
              id="trackerResetAllBtn"
              type="button"
              class="trk-btn trk-btn-danger-ghost"
              @click="resetAllTracker"
            >
              ↺ 一鍵重置全部
            </button>
          </div>
        </div>

        <div class="inv-selector-row">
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

        <!-- 目前調查員狀態卡片 -->
        <div v-if="selectedInvestigator" class="inv-profile-card">
          <img
            v-if="investigatorThumbUrl"
            :src="investigatorThumbUrl"
            :alt="selectedInvestigator.name"
            class="inv-profile-thumb"
          />
          <div class="inv-profile-body">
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

      <!-- 2. 一輪四階段控制列 -->
      <section class="tracker-panel tracker-phase-panel" aria-labelledby="phaseHeading">
        <div class="phase-topbar">
          <div class="round-badge-group">
            <span id="phaseHeading" class="round-badge">Round {{ state.round }}</span>
            <span class="phase-current-name">{{ currentPhaseInfo.name }}</span>
          </div>

          <div class="phase-nav-btns">
            <button
              id="trackerPrevPhaseBtn"
              type="button"
              class="trk-btn trk-btn-ghost"
              @click="prevPhase"
            >
              ← 上一階段
            </button>
            <button
              id="trackerNextPhaseBtn"
              type="button"
              class="trk-btn trk-btn-primary"
              @click="nextPhase"
            >
              下一階段 →
            </button>
          </div>
        </div>

        <div class="phase-stepper" role="tablist" aria-label="遊戲四階段切換">
          <button
            v-for="phase in phases"
            :key="phase.id"
            type="button"
            role="tab"
            :aria-selected="state.phase === phase.id"
            class="phase-step-btn"
            :class="{ active: state.phase === phase.id }"
            @click="jumpToPhase(phase.id)"
          >
            <span class="phase-step-order">{{ phase.order }}</span>
            <span class="phase-step-name">{{ phase.shortName.replace(/^\d+\.\s*/, '') }}</span>
          </button>
        </div>

        <div class="phase-guide-box">
          <p class="phase-guide-summary">{{ currentPhaseInfo.summary }}</p>
          <ul class="phase-guide-steps">
            <li v-for="(step, idx) in currentPhaseInfo.steps" :key="idx">{{ step }}</li>
          </ul>
        </div>
      </section>

      <!-- 3. 行動區（基礎 3 動燈號 + 獨立額外行動）與資源／線索 -->
      <div class="tracker-grid-2col">
        <!-- 行動管理卡 -->
        <section class="tracker-panel tracker-actions-panel" aria-labelledby="actionsHeading">
          <div class="card-head-row">
            <h2 id="actionsHeading" class="panel-heading">行動管理</h2>
            <button
              id="trackerResetActionsBtn"
              type="button"
              class="trk-btn trk-btn-gold"
              @click="resetActions"
            >
              ⟳ 3 動一鍵重置
            </button>
          </div>

          <!-- 基礎行動燈號 -->
          <div class="action-lamps-box">
            <div class="action-lamps-row" aria-label="基礎剩餘行動燈號">
              <span
                v-for="(lit, i) in actionSlots"
                :key="i"
                class="action-lamp"
                :class="{ lit }"
                :aria-label="`第 ${i + 1} 動：${lit ? '可用' : '已消耗'}`"
              >
                {{ i + 1 }}
              </span>
              <span v-if="state.actionsRemaining > 3" class="action-overflow-pill">
                +{{ state.actionsRemaining - 3 }}
              </span>
            </div>

            <div class="counter-value-row">
              <span class="counter-label">基礎剩餘行動</span>
              <strong id="trackerActionsVal" class="counter-big-val">
                {{ state.actionsRemaining }}
              </strong>
            </div>

            <div class="counter-btn-row">
              <button
                type="button"
                class="trk-step-btn"
                aria-label="減少 1 個基礎行動"
                :disabled="state.actionsRemaining <= 0"
                @click="adjustActions(-1)"
              >
                −1 消耗
              </button>
              <button
                type="button"
                class="trk-step-btn"
                aria-label="增加 1 個基礎行動"
                @click="adjustActions(1)"
              >
                +1 行動
              </button>
            </div>
          </div>

          <!-- 獨立額外行動標記 -->
          <div class="extra-actions-box">
            <div class="extra-actions-head">
              <div>
                <span class="counter-label">額外行動標記</span>
                <p class="extra-hint">獨立於基礎 3 動（如特里希躲避、李奧盟友、急速等）</p>
              </div>
              <strong id="trackerExtraActionsVal" class="extra-val">{{ state.extraActions }}</strong>
            </div>

            <div class="extra-btn-row">
              <button
                type="button"
                class="trk-step-btn"
                :disabled="state.extraActions <= 0"
                @click="adjustExtraActions(-1)"
              >
                −1
              </button>
              <button
                type="button"
                class="trk-step-btn"
                @click="adjustExtraActions(1)"
              >
                +1
              </button>
              <button
                type="button"
                class="trk-step-btn trk-step-muted"
                :disabled="state.extraActions === 0"
                @click="resetExtraActions"
              >
                歸零
              </button>
            </div>
          </div>
        </section>

        <!-- 資源與線索計數器 -->
        <section class="tracker-panel tracker-economy-panel" aria-labelledby="economyHeading">
          <h2 id="economyHeading" class="panel-heading">資源與線索</h2>

          <div class="economy-cards">
            <!-- 資源 -->
            <div class="economy-box economy-resource">
              <div class="economy-head">
                <span class="economy-title">🪙 資源（Resources）</span>
                <strong id="trackerResourcesVal" class="economy-val">{{ state.resources }}</strong>
              </div>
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

            <!-- 線索 -->
            <div class="economy-box economy-clue">
              <div class="economy-head">
                <span class="economy-title">🔎 線索（Clues）</span>
                <strong id="trackerCluesVal" class="economy-val">{{ state.clues }}</strong>
              </div>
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
      </div>

      <!-- 4. 生命與神智追蹤面板 -->
      <section class="tracker-panel tracker-vitals-panel" aria-labelledby="vitalsHeading">
        <h2 id="vitalsHeading" class="panel-heading">生命與神智追蹤</h2>

        <div class="vitals-grid">
          <!-- 生命值卡片 -->
          <article
            id="trackerHealthCard"
            class="vital-card vital-health"
            :class="{
              'is-critical': isHealthCritical && !isDefeatedByDamage,
              'is-defeated': isDefeatedByDamage,
            }"
          >
            <div class="vital-head">
              <div>
                <h3 class="vital-name">❤️ 生命值（Health）</h3>
                <p class="vital-readout">
                  已承受傷害 <strong>{{ state.damage }}</strong> / 上限 <strong>{{ maxHealth }}</strong>
                  （剩餘 <strong id="trackerRemainingHealth">{{ remainingHealth }}</strong>）
                </p>
              </div>

              <span v-if="isDefeatedByDamage" class="vital-alert-badge defeated">
                💀 肉體受創退場
              </span>
              <span v-else-if="isHealthCritical" class="vital-alert-badge critical">
                ⚠️ 生命瀕危（剩餘 ≤ 2）
              </span>
            </div>

            <div class="vital-bar-track" aria-hidden="true">
              <div class="vital-bar-fill health-fill" :style="{ width: `${healthRemainPct}%` }"></div>
            </div>

            <div class="vital-ctrl-row">
              <span class="vital-ctrl-label">承受傷害調整</span>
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

            <div class="vital-max-row">
              <span class="vital-ctrl-label">自訂生命上限</span>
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

          <!-- 神智值卡片 -->
          <article
            id="trackerSanityCard"
            class="vital-card vital-sanity"
            :class="{
              'is-critical': isSanityCritical && !isDefeatedByHorror,
              'is-defeated': isDefeatedByHorror,
            }"
          >
            <div class="vital-head">
              <div>
                <h3 class="vital-name">🧠 神智值（Sanity）</h3>
                <p class="vital-readout">
                  已承受恐懼 <strong>{{ state.horror }}</strong> / 上限 <strong>{{ maxSanity }}</strong>
                  （剩餘 <strong id="trackerRemainingSanity">{{ remainingSanity }}</strong>）
                </p>
              </div>

              <span v-if="isDefeatedByHorror" class="vital-alert-badge defeated">
                🌀 心智崩潰退場
              </span>
              <span v-else-if="isSanityCritical" class="vital-alert-badge critical">
                ⚠️ 神智瀕危（剩餘 ≤ 2）
              </span>
            </div>

            <div class="vital-bar-track" aria-hidden="true">
              <div class="vital-bar-fill sanity-fill" :style="{ width: `${sanityRemainPct}%` }"></div>
            </div>

            <div class="vital-ctrl-row">
              <span class="vital-ctrl-label">承受恐懼調整</span>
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

            <div class="vital-max-row">
              <span class="vital-ctrl-label">自訂神智上限</span>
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
.tracker-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: calc(70px + env(safe-area-inset-top, 0px));
  padding-bottom: calc(52px + env(safe-area-inset-bottom, 0px));
  padding-left: max(14px, env(safe-area-inset-left, 0px));
  padding-right: max(14px, env(safe-area-inset-right, 0px));
  background: radial-gradient(circle at 50% 0%, rgba(20, 94, 91, 0.22) 0%, var(--bg) 42%);
}

.tracker-container {
  max-width: 1240px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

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

.tracker-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.tracker-eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: var(--gold);
  margin-bottom: 4px;
}

.tracker-title {
  margin: 0;
  font-size: clamp(22px, 3vw, 28px);
  font-weight: 800;
  color: var(--text);
}

.tracker-top-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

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

.trk-btn-gold,
.trk-btn-primary {
  border-color: var(--accent-light);
  background-image: var(--btn-primary-bg);
  color: #093b39;
  font-weight: 800;
  text-shadow: 0 1px 0 rgba(255, 250, 236, 0.62);
}

.trk-btn-gold:hover,
.trk-btn-primary:hover {
  filter: brightness(1.06);
}

.trk-btn-ghost:hover {
  border-color: var(--gold);
  color: var(--text);
}

.trk-btn-danger-ghost:hover {
  border-color: #f87171;
  color: #fca5a5;
  background: rgba(214, 69, 80, 0.14);
}

.inv-selector-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.inv-select-label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-muted);
}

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

.inv-select:focus {
  border-color: var(--primary);
}

.inv-select:focus {
  border-color: var(--gold);
}

.inv-profile-card {
  display: flex;
  gap: 12px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(217, 174, 95, 0.3);
  background: linear-gradient(135deg, rgba(217, 174, 95, 0.08), var(--bg-card));
}

.inv-profile-thumb {
  width: 84px;
  height: 60px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  flex-shrink: 0;
  background: #0a0c10;
}

.inv-profile-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.inv-profile-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.inv-profile-name {
  font-size: 15px;
  color: var(--text);
}

.inv-profile-sub {
  font-size: 12px;
  color: var(--text-muted);
}

.inv-profile-faction {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  font-size: 11px;
  font-weight: 700;
  color: var(--gold);
}

.inv-profile-stats {
  margin: 0;
  font-size: 12px;
  color: var(--text-soft);
  font-weight: 600;
}

.inv-profile-summary {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
  line-height: 1.5;
}

/* 一輪四階段 */
.phase-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.round-badge-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.round-badge {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--gold);
  color: #141109;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.04em;
}

.phase-current-name {
  font-size: 17px;
  font-weight: 800;
  color: var(--text);
}

.phase-nav-btns {
  display: flex;
  gap: 8px;
}

.phase-stepper {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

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

.phase-step-btn:hover:not(.active) {
  background: #131c1e;
  color: var(--text);
}

.phase-step-btn.active {
  border-color: var(--accent-light);
  background-image: var(--btn-accent-bg);
  color: var(--primary);
  box-shadow: inset 0 1px 0 rgba(235, 224, 198, 0.22);
}

.phase-step-order {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  display: grid;
  place-items: center;
  font-size: 11.5px;
}

.phase-step-btn.active .phase-step-order {
  background: var(--primary);
  color: #093b39;
}

.phase-guide-box {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 11px;
  padding: 11px 14px;
}

.phase-guide-summary {
  margin: 0 0 6px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text);
}

.phase-guide-steps {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  color: var(--text-muted);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* 行動 + 資源線索雙欄 */
.tracker-grid-2col {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.card-head-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.panel-heading {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: var(--gold);
}

.action-lamps-box {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 13px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.action-lamps-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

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

.action-lamp.lit {
  border-color: #f3cf87;
  background: radial-gradient(circle at 35% 35%, #f7df9d 0%, #c8963e 100%);
  color: #161209;
  box-shadow: 0 0 14px rgba(217, 174, 95, 0.45);
}

.action-overflow-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--gold-dim);
  border: 1px solid var(--gold);
  color: var(--gold);
  font-size: 12px;
  font-weight: 800;
}

.counter-value-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.counter-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-soft);
}

.counter-big-val {
  font-size: 26px;
  font-weight: 900;
  color: var(--gold);
}

.counter-btn-row,
.extra-btn-row,
.economy-btns,
.vital-btns {
  display: flex;
  gap: 8px;
}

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

.trk-step-btn:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
}

.trk-step-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.trk-step-muted {
  color: var(--text-muted);
}

.trk-step-danger:hover:not(:disabled) {
  border-color: #f87171;
  color: #fca5a5;
  background: rgba(214, 69, 80, 0.14);
}

.trk-step-sanity:hover:not(:disabled) {
  border-color: #60a5fa;
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.14);
}

.extra-actions-box {
  background: rgba(16, 185, 129, 0.06);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 12px;
  padding: 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.extra-actions-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.extra-hint {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--text-muted);
}

.extra-val {
  font-size: 24px;
  font-weight: 900;
  color: #34d399;
}

.economy-cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  justify-content: space-between;
}

.economy-box {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.economy-resource {
  border-left: 4px solid #eab308;
}

.economy-clue {
  border-left: 4px solid #34d399;
}

.economy-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.economy-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
}

.economy-val {
  font-size: 28px;
  font-weight: 900;
  color: var(--text);
}

/* 生命與神智追蹤 */
.vitals-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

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

.vital-card.is-critical {
  border-color: #f59e0b;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.12), var(--bg-card));
  box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.22);
}

.vital-card.is-defeated {
  border-color: #ef4444;
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.18), var(--bg-card));
  box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.34);
}

.vital-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.vital-name {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  color: var(--text);
}

.vital-readout {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-soft);
}

.vital-readout strong {
  color: var(--gold);
  font-size: 14.5px;
}

.vital-alert-badge {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 800;
}

.vital-alert-badge.critical {
  background: rgba(245, 158, 11, 0.22);
  border: 1px solid #f59e0b;
  color: #fde68a;
}

.vital-alert-badge.defeated {
  background: rgba(239, 68, 68, 0.24);
  border: 1px solid #ef4444;
  color: #fecaca;
}

.vital-bar-track {
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.vital-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.2s ease;
}

.health-fill {
  background: linear-gradient(90deg, #ef4444 0%, #f87171 100%);
}

.sanity-fill {
  background: linear-gradient(90deg, #3b82f6 0%, #60a5fa 100%);
}

.vital-ctrl-row,
.vital-max-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.vital-ctrl-label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-muted);
}

.vital-btns {
  flex: 1 1 180px;
}

.vital-max-ctrls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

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

.mini-step-btn:hover:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
}

.mini-step-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.max-val-pill {
  min-width: 28px;
  text-align: center;
  font-size: 13.5px;
  font-weight: 800;
  color: var(--text);
}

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

.trk-btn:focus-visible,
.phase-step-btn:focus-visible,
.trk-step-btn:focus-visible,
.mini-step-btn:focus-visible,
.mini-reset-btn:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

@media (min-width: 760px) {
  .tracker-grid-2col {
    grid-template-columns: 1fr 1fr;
  }

  .vitals-grid {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 520px) {
  .phase-stepper {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .trk-btn,
  .phase-step-btn,
  .action-lamp,
  .vital-card,
  .vital-bar-fill {
    transition: none !important;
  }
}
</style>
