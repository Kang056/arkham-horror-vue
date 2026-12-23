<script setup lang="ts">
/**
 * @file 全站詭鎮奇談主題滿版轉場覆蓋元件（PageTransitionOverlay）
 * 掛載於 App.vue 頂層，監聽 usePageTransition 狀態並於頁面初次載入、路由切換或
 * 漢堡選單開啟各功能畫面時呈現滿版轉場動態特效；
 * 中央以 6 種特殊實體混亂標記（遠古印記、大失敗、骷髏、異教徒、碑匾、古老者）
 * 沿垂直軸 3D 自轉，每轉滿半圈（側面 90° 瞬間）即無縫切換為下一種標記。
 * 所有視覺與動畫樣式集中管理於 src/styles/transition.css 公共樣式表。
 */
import { computed, ref, watch } from 'vue';
import { usePageTransition } from '../composables/usePageTransition';
import { AH_ICONS } from '../data/icons';
import { uniquifySvgIds } from '../utils/iconRenderer';

/** 轉場中央輪播之 6 種特殊實體混亂標記定義（依指定順序：遠古印記、大失敗、骷髏、異教徒、碑匾、古老者） */
const TRANSITION_CHAOS_TOKENS = [
  { key: 'chaosTokenElderSign', label: '遠古印記' },
  { key: 'chaosTokenAutofail', label: '大失敗' },
  { key: 'chaosTokenSkull', label: '骷髏' },
  { key: 'chaosTokenCultist', label: '異教徒' },
  { key: 'chaosTokenTablet', label: '碑匾' },
  { key: 'chaosTokenElderThing', label: '古老者' },
] as const;

/** 預先經 uniquifySvgIds 處理之 6 種實體混亂標記獨立 SVG 陣列（避免與其他頁面同名漸層 ID 衝突） */
const TOKEN_SVG_LIST: readonly string[] = TRANSITION_CHAOS_TOKENS.map((item) => {
  const rawSvg = AH_ICONS[item.key]?.svg || '';
  return rawSvg ? uniquifySvgIds(rawSvg) : '';
});

/** 取得全站轉場狀態（目前階段、目標頁主標題、英文眉標與顯示旗標） */
const { phase, label, eyebrow, isVisible } = usePageTransition();

/** 目前顯示中的混亂標記索引（0–5 循環輪播） */
const currentTokenIndex = ref<number>(0);

/** 目前顯示中的混亂標記 SVG 字串 */
const currentTokenSvg = computed<string>(() => TOKEN_SVG_LIST[currentTokenIndex.value] || '');

/** 每次開始新轉場時推進初始標記索引，確保連續切換不同頁面亦呈現多元輪播 */
watch(isVisible, (visible, prevVisible) => {
  if (visible && !prevVisible) {
    currentTokenIndex.value = (currentTokenIndex.value + 1) % TRANSITION_CHAOS_TOKENS.length;
  }
});

/**
 * 監聽混亂標記每轉滿半圈（eldritchTokenHalfTurn 單次週期結束、恰於 90° 側面瞬間）
 * 即刻無縫切換為下一種實體混亂標記
 */
function handleHalfTurnComplete(): void {
  currentTokenIndex.value = (currentTokenIndex.value + 1) % TRANSITION_CHAOS_TOKENS.length;
}
</script>

<template>
  <!-- 全站滿版詭鎮奇談混亂標記轉場帷幕（僅於轉場進行中掛載顯示） -->
  <div
    v-if="isVisible"
    id="eldritchPageTransition"
    class="eldritch-transition"
    :class="`phase-${phase}`"
    role="status"
    aria-live="polite"
    :aria-label="`正在前往 ${label}`"
  >
    <!-- 雙層克蘇魯深青墨霧氣光暈層 -->
    <div class="eldritch-mist" aria-hidden="true"></div>
    <div class="eldritch-mist eldritch-mist-alt" aria-hidden="true"></div>

    <!-- 中央秘法陣外環、垂直自轉實體混亂標記與目標頁面標題舞台 -->
    <div class="eldritch-center">
      <!-- 外圈秘法陣＋中央 6 種混亂標記垂直自轉舞台 -->
      <div class="eldritch-sigil-wrap" aria-hidden="true">
        <!-- 外圈幾何符文環（順時針旋轉） -->
        <svg class="eldritch-sigil-svg eldritch-ring-outer" viewBox="0 0 200 200" fill="none">
          <circle cx="100" cy="100" r="92" stroke="#cbb88e" stroke-opacity="0.48" stroke-width="1.4" stroke-dasharray="6 4" />
          <circle cx="100" cy="100" r="82" stroke="#1e7c77" stroke-opacity="0.72" stroke-width="1.6" />
          <circle cx="100" cy="100" r="76" stroke="#e5d8b8" stroke-opacity="0.28" stroke-width="0.9" stroke-dasharray="2 8" />
          <!-- 八方位秘法刻度點 -->
          <g fill="#e5d8b8" fill-opacity="0.78">
            <circle cx="100" cy="8" r="2.6" />
            <circle cx="100" cy="192" r="2.6" />
            <circle cx="8" cy="100" r="2.6" />
            <circle cx="192" cy="100" r="2.6" />
            <circle cx="35" cy="35" r="2" />
            <circle cx="165" cy="35" r="2" />
            <circle cx="35" cy="165" r="2" />
            <circle cx="165" cy="165" r="2" />
          </g>
        </svg>

        <!-- 內圈星芒秘法虛線環（逆時針旋轉） -->
        <svg class="eldritch-sigil-svg eldritch-ring-inner" viewBox="0 0 200 200" fill="none">
          <circle cx="100" cy="100" r="64" stroke="#1e7c77" stroke-opacity="0.68" stroke-width="1.3" stroke-dasharray="10 6" />
          <circle cx="100" cy="100" r="58" stroke="#e5d8b8" stroke-opacity="0.32" stroke-width="0.9" stroke-dasharray="3 5" />
        </svg>

        <!-- 中央垂直自轉實體混亂標記（每轉半圈觸發 animationiteration 無縫切換下一個標記） -->
        <div
          class="eldritch-token-spinner"
          @animationiteration="handleHalfTurnComplete"
        >
          <!-- eslint-disable-next-line vue/no-v-html -->
          <span class="eldritch-token-svg" v-html="currentTokenSvg"></span>
        </div>
      </div>

      <!-- 目標頁面英文眉標 -->
      <span class="eldritch-eyebrow">{{ eyebrow }}</span>
      <!-- 目標頁面繁體中文主標題 -->
      <h2 class="eldritch-title">{{ label }}</h2>
      <!-- 標題下方秘紋微光展開進度條 -->
      <div class="eldritch-bar-track" aria-hidden="true">
        <div class="eldritch-bar-fill"></div>
      </div>
    </div>
  </div>
</template>
