<script setup lang="ts">
/**
 * @file 全站共用漂浮餘燼微光粒子層元件（GlobalEmbers）
 * 源自 HeroScene 的漂浮餘燼擴充至 24 顆並套用於全系統所有頁面。
 * 僅使用 GPU 加速的 transform / opacity，並於 prefers-reduced-motion 自動停用。
 */

/** 24 顆固定分佈之餘燼粒子設定陣列（座標百分比、負值動畫延遲以錯開初始進度、飄升週期與縮放倍率） */
const globalEmberParticles = [
  { id: 1, left: '6%', top: '78%', delay: '0s', duration: '9.2s', scale: 0.95 },
  { id: 2, left: '12%', top: '52%', delay: '-2.1s', duration: '11.4s', scale: 0.8 },
  { id: 3, left: '18%', top: '86%', delay: '-4.3s', duration: '8.6s', scale: 1.15 },
  { id: 4, left: '23%', top: '34%', delay: '-6.8s', duration: '12.6s', scale: 0.72 },
  { id: 5, left: '28%', top: '66%', delay: '-1.5s', duration: '10.2s', scale: 1.05 },
  { id: 6, left: '34%', top: '90%', delay: '-5.4s', duration: '9.8s', scale: 0.88 },
  { id: 7, left: '39%', top: '44%', delay: '-3.2s', duration: '11.8s', scale: 0.76 },
  { id: 8, left: '44%', top: '74%', delay: '-7.5s', duration: '8.9s', scale: 1.2 },
  { id: 9, left: '49%', top: '58%', delay: '-0.8s', duration: '10.8s', scale: 0.85 },
  { id: 10, left: '54%', top: '88%', delay: '-4.9s', duration: '9.4s', scale: 1.0 },
  { id: 11, left: '59%', top: '38%', delay: '-2.7s', duration: '12.2s', scale: 0.7 },
  { id: 12, left: '64%', top: '70%', delay: '-6.1s', duration: '10.6s', scale: 1.18 },
  { id: 13, left: '69%', top: '48%', delay: '-1.9s', duration: '11.2s', scale: 0.82 },
  { id: 14, left: '74%', top: '84%', delay: '-5.8s', duration: '9.1s', scale: 1.08 },
  { id: 15, left: '79%', top: '56%', delay: '-3.6s', duration: '10.4s', scale: 0.78 },
  { id: 16, left: '84%', top: '76%', delay: '-8.2s', duration: '9.6s', scale: 1.12 },
  { id: 17, left: '89%', top: '42%', delay: '-2.4s', duration: '12.8s', scale: 0.74 },
  { id: 18, left: '94%', top: '68%', delay: '-5.1s', duration: '8.8s', scale: 0.96 },
  { id: 19, left: '15%', top: '62%', delay: '-9.1s', duration: '11.0s', scale: 0.9 },
  { id: 20, left: '31%', top: '50%', delay: '-4.0s', duration: '10.0s', scale: 1.04 },
  { id: 21, left: '47%', top: '82%', delay: '-6.5s', duration: '9.5s', scale: 0.86 },
  { id: 22, left: '62%', top: '60%', delay: '-1.2s', duration: '11.6s', scale: 0.92 },
  { id: 23, left: '76%', top: '36%', delay: '-7.2s', duration: '12.4s', scale: 0.75 },
  { id: 24, left: '91%', top: '88%', delay: '-3.0s', duration: '9.0s', scale: 1.1 },
] as const;
</script>

<template>
  <!-- 全站固定餘燼粒子裝飾層（完全穿透點擊且對螢幕閱讀器隱藏） -->
  <div class="global-embers-layer" aria-hidden="true">
    <!-- 單顆漂浮餘燼光點：透過內聯樣式注入各自起始位置、延遲、週期與縮放變數 -->
    <span
      v-for="p in globalEmberParticles"
      :key="p.id"
      class="global-ember-particle"
      :style="{
        left: p.left,
        top: p.top,
        animationDelay: p.delay,
        animationDuration: p.duration,
        '--ember-scale': p.scale,
      }"
    />
  </div>
</template>

<style scoped>
/* 全螢幕固定裝飾層容器：不攔截任何滑鼠或觸控事件 */
.global-embers-layer {
  position: fixed;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  overflow: hidden;
}

/* 單顆餘燼粒子光點樣式（徑向暖金微光 + GPU 合成加速） */
.global-ember-particle {
  position: absolute;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 240, 194, 0.95) 0%, rgba(235, 160, 74, 0.55) 55%, transparent 100%);
  opacity: 0;
  will-change: transform, opacity;
  animation-name: globalEmberRise;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}

/* 餘燼斜向右上方緩慢飄升並淡出之關鍵影格（僅使用 transform 與 opacity） */
@keyframes globalEmberRise {
  0% {
    transform: translate3d(0, 14px, 0) scale(calc(var(--ember-scale, 1) * 0.65));
    opacity: 0;
  }
  20% {
    opacity: 0.72;
  }
  70% {
    opacity: 0.42;
  }
  100% {
    transform: translate3d(26px, -110px, 0) scale(calc(var(--ember-scale, 1) * 1.15));
    opacity: 0;
  }
}

/* 手機或粗指標觸控裝置斷點：隱藏後半部 12 顆粒子以節省 GPU 合成層與耗電 */
@media (max-width: 767px), (pointer: coarse) {
  /* 手機／觸控裝置減半 GPU 合成層數量以降低發熱與耗電，仍保留漂浮餘燼氛圍 */
  .global-ember-particle:nth-child(n + 13) {
    display: none;
  }
}

/* 無障礙減少動態偏好：完全隱藏餘燼層並停用動畫 */
@media (prefers-reduced-motion: reduce) {
  /* 隱藏外層粒子容器 */
  .global-embers-layer {
    display: none;
  }
  /* 停用單顆粒子關鍵影格動畫 */
  .global-ember-particle {
    animation: none;
  }
}
</style>
