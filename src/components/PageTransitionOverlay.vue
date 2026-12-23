<script setup lang="ts">
/**
 * @file 全站詭鎮奇談主題滿版轉場覆蓋元件（PageTransitionOverlay）
 * 掛載於 App.vue 頂層，監聽 usePageTransition 狀態並於頁面初次載入、路由切換或
 * 漢堡選單開啟各功能畫面時呈現滿版「遠古印記秘法陣」深青墨轉場動態特效；
 * 所有視覺與動畫樣式集中管理於 src/styles/transition.css 公共樣式表。
 */
import { usePageTransition } from '../composables/usePageTransition';

/** 取得全站轉場狀態（目前階段、目標頁主標題、英文眉標與顯示旗標） */
const { phase, label, eyebrow, isVisible } = usePageTransition();
</script>

<template>
  <!-- 全站滿版詭鎮奇談遠古印記轉場帷幕（僅於轉場進行中掛載顯示） -->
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

    <!-- 中央遠古印記秘法陣與目標頁面標題舞台 -->
    <div class="eldritch-center">
      <!-- 多層純向量遠古印記秘法陣（外符文環、內星芒陣、中央遠古印記） -->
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

        <!-- 內圈五芒星芒秘法陣（逆時針旋轉） -->
        <svg class="eldritch-sigil-svg eldritch-ring-inner" viewBox="0 0 200 200" fill="none">
          <polygon
            points="100,24 123,164 28,74 172,74 77,164"
            stroke="#e5d8b8"
            stroke-opacity="0.52"
            stroke-width="1.35"
            stroke-linejoin="round"
          />
          <circle cx="100" cy="100" r="56" stroke="#1e7c77" stroke-opacity="0.65" stroke-width="1.2" stroke-dasharray="10 6" />
        </svg>

        <!-- 中央復古暖金「遠古印記（Elder Sign）」核心 -->
        <svg class="eldritch-sigil-svg eldritch-elder-core" viewBox="0 0 200 200" fill="none">
          <circle cx="100" cy="100" r="42" fill="rgba(10, 56, 55, 0.65)" stroke="#e5d8b8" stroke-opacity="0.65" stroke-width="1.5" />
          <!-- 遠古印記五芒與中央秘柱 -->
          <path
            d="M100 62 L111 91 L141 91 L117 109 L126 138 L100 120 L74 138 L83 109 L59 91 L89 91 Z"
            fill="rgba(229, 216, 184, 0.16)"
            stroke="#e5d8b8"
            stroke-width="2.2"
            stroke-linejoin="round"
          />
          <!-- 遠古印記中央垂直雙叉秘紋 -->
          <path
            d="M100 74 L100 124 M91 88 L100 78 L109 88 M92 104 L108 104"
            stroke="#e5d8b8"
            stroke-width="2.4"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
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
