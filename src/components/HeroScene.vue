<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

// 相容 GitHub Pages 子路徑的 Hero 素材網址
const baseUrl = import.meta.env.BASE_URL || '/';
const heroBgSrc = `${baseUrl}img/hero/hero-bg.jpg`;
const heroMonsterSrc = `${baseUrl}img/hero/hero-monster.png`;

// 系統動態減弱動作偏好狀態
const prefersReducedMotion = ref(false);
// 是否為桌面精細指標裝置
const isFinePointer = ref(false);

// 滑鼠視差座標（單位 px，限制在 ±8px 以內）
const parallaxX = ref(0);
const parallaxY = ref(0);

let motionMediaQuery: MediaQueryList | null = null;
let pointerMediaQuery: MediaQueryList | null = null;
let rafId: number | null = null;
let targetX = 0;
let targetY = 0;

/** 更新動態減弱偏好並於啟用時立即歸零視差 */
function syncReducedMotion(): void {
  prefersReducedMotion.value = Boolean(motionMediaQuery?.matches);
  if (prefersReducedMotion.value) {
    targetX = 0;
    targetY = 0;
    parallaxX.value = 0;
    parallaxY.value = 0;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }
}

/** 更新指標精細度狀態 */
function syncPointerCapability(): void {
  isFinePointer.value = Boolean(pointerMediaQuery?.matches);
  if (!isFinePointer.value) {
    targetX = 0;
    targetY = 0;
    parallaxX.value = 0;
    parallaxY.value = 0;
  }
}

/** 使用 rAF 平滑套用極微幅滑鼠視差（僅 transform） */
function applyParallaxFrame(): void {
  rafId = null;
  if (prefersReducedMotion.value || !isFinePointer.value) {
    parallaxX.value = 0;
    parallaxY.value = 0;
    return;
  }
  parallaxX.value = targetX;
  parallaxY.value = targetY;
}

/** 處理滑鼠移動：即時檢查 prefersReducedMotion 與精細指標，限制位移於 ±8px */
function handleMouseMove(e: MouseEvent): void {
  if (
    prefersReducedMotion.value ||
    (motionMediaQuery && motionMediaQuery.matches) ||
    !isFinePointer.value
  ) {
    if (parallaxX.value !== 0 || parallaxY.value !== 0) {
      parallaxX.value = 0;
      parallaxY.value = 0;
    }
    return;
  }

  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  const normX = (e.clientX / vw - 0.5) * 2;
  const normY = (e.clientY / vh - 0.5) * 2;
  const maxOffset = 8;

  targetX = Math.max(-maxOffset, Math.min(maxOffset, Number((normX * maxOffset).toFixed(2))));
  targetY = Math.max(-maxOffset, Math.min(maxOffset, Number((normY * maxOffset).toFixed(2))));

  if (rafId === null) {
    rafId = requestAnimationFrame(applyParallaxFrame);
  }
}

/** 滑鼠離開視窗時復歸中心 */
function handleMouseLeave(): void {
  targetX = 0;
  targetY = 0;
  if (rafId === null) {
    rafId = requestAnimationFrame(applyParallaxFrame);
  }
}

// 背景與怪物圖層共用相同微幅視差偏移，確保怪物始終精準重疊於原位
const midParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 0.55).toFixed(2)}px, ${(parallaxY.value * 0.4).toFixed(2)}px, 0)`,
  };
});

const fgParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 0.55).toFixed(2)}px, ${(parallaxY.value * 0.4).toFixed(2)}px, 0)`,
  };
});

// 餘燼微光粒子配置（僅動畫 transform / opacity）
const emberParticles = [
  { id: 1, left: '14%', top: '68%', delay: '0s', duration: '9s', scale: 1 },
  { id: 2, left: '26%', top: '54%', delay: '-2.2s', duration: '11s', scale: 0.75 },
  { id: 3, left: '38%', top: '76%', delay: '-4.5s', duration: '8.5s', scale: 1.1 },
  { id: 4, left: '53%', top: '62%', delay: '-1.4s', duration: '10.5s', scale: 0.85 },
  { id: 5, left: '66%', top: '72%', delay: '-6.1s', duration: '12s', scale: 1.2 },
  { id: 6, left: '78%', top: '52%', delay: '-3.3s', duration: '9.5s', scale: 0.8 },
  { id: 7, left: '86%', top: '67%', delay: '-5.2s', duration: '11.5s', scale: 0.95 },
  { id: 8, left: '20%', top: '34%', delay: '-7.0s', duration: '13s', scale: 0.7 },
] as const;

onMounted(() => {
  if (typeof window === 'undefined') return;

  if (typeof window.matchMedia === 'function') {
    motionMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    pointerMediaQuery = window.matchMedia('(pointer: fine)');
    syncReducedMotion();
    syncPointerCapability();

    motionMediaQuery.addEventListener('change', syncReducedMotion);
    pointerMediaQuery.addEventListener('change', syncPointerCapability);
  }

  window.addEventListener('mousemove', handleMouseMove, { passive: true });
  window.addEventListener('mouseleave', handleMouseLeave, { passive: true });
});

onUnmounted(() => {
  if (typeof window === 'undefined') return;

  motionMediaQuery?.removeEventListener('change', syncReducedMotion);
  pointerMediaQuery?.removeEventListener('change', syncPointerCapability);
  window.removeEventListener('mousemove', handleMouseMove);
  window.removeEventListener('mouseleave', handleMouseLeave);

  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
});
</script>

<template>
  <div
    class="hero-scene"
    :class="{ 'reduced-motion': prefersReducedMotion }"
    aria-hidden="true"
  >
    <!-- 1. 底層背景：已消除圓月前怪物的 FFG_AHC100_Hero-Slider 原畫 -->
    <div class="hero-layer hero-layer-mid" :style="midParallaxStyle">
      <img
        :src="heroBgSrc"
        alt=""
        class="hero-art-img hero-art-bg"
        decoding="async"
        fetchpriority="high"
      />
      <!-- 輕柔流動薄霧與餘燼微光（僅動畫 transform / opacity） -->
      <div class="mist-band mist-band-a"></div>
      <div class="mist-band mist-band-b"></div>
      <span
        v-for="p in emberParticles"
        :key="p.id"
        class="ember-particle"
        :style="{
          left: p.left,
          top: p.top,
          animationDelay: p.delay,
          animationDuration: p.duration,
          '--ember-scale': p.scale,
        }"
      ></span>
    </div>

    <!-- 2. 前景動態層：透明去背怪物素材精準重疊於相同位置並上下晃動 -->
    <div class="hero-layer hero-layer-fg" :style="fgParallaxStyle">
      <img
        :src="heroMonsterSrc"
        alt=""
        class="hero-art-img hero-monster-sprite winged-horror winged-horror-left"
        decoding="async"
      />
    </div>

    <!-- 3. 四週暗角漸層遮罩，確保與頁面文字對比清晰 -->
    <div class="hero-vignette"></div>
  </div>
</template>

<style scoped>
.hero-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #080a10;
  user-select: none;
}

.hero-layer {
  position: absolute;
  inset: -14px;
  will-change: transform;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

/* 背景圖與透明怪物圖共用完全一致的滿版定位，確保任何螢幕比例下像素級重疊 */
.hero-art-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 18%;
  display: block;
}

.hero-art-bg {
  filter: saturate(1.04) contrast(1.04);
}

/* 去背怪物上下晃動 CSS3 動畫（僅使用 GPU 加速之 transform） */
.hero-monster-sprite {
  will-change: transform;
  transform-origin: 38% 12%;
  animation: monsterBob 4.8s ease-in-out infinite;
}

/* 流動薄霧層（僅 transform / opacity） */
.mist-band {
  position: absolute;
  left: -12%;
  right: -12%;
  height: 34%;
  pointer-events: none;
  border-radius: 50%;
}

.mist-band-a {
  bottom: 16%;
  background: radial-gradient(ellipse at 50% 50%, rgba(61, 102, 98, 0.16) 0%, rgba(20, 29, 38, 0.06) 54%, transparent 76%);
  animation: mistDriftA 18s ease-in-out infinite;
}

.mist-band-b {
  bottom: 2%;
  background: radial-gradient(ellipse at 50% 50%, rgba(154, 174, 188, 0.1) 0%, rgba(16, 22, 30, 0.04) 56%, transparent 78%);
  animation: mistDriftB 24s ease-in-out infinite;
}

/* 微光餘燼粒子 */
.ember-particle {
  position: absolute;
  width: 3.5px;
  height: 3.5px;
  border-radius: 50%;
  background: #f5cd79;
  opacity: 0;
  animation: emberFloat 10s linear infinite;
}

/* 四週暗角漸層遮罩（保持中央主視覺與圓月清晰可見） */
.hero-vignette {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 78% 72% at 50% 40%, transparent 36%, rgba(7, 9, 14, 0.5) 78%, rgba(6, 8, 12, 0.9) 100%),
    linear-gradient(180deg, rgba(8, 10, 16, 0.55) 0%, transparent 22%, transparent 62%, rgba(15, 17, 23, 0.96) 100%);
}

/* 怪物上下晃動與微幅懸浮傾斜（嚴格限定 transform） */
@keyframes monsterBob {
  0%, 100% {
    transform: translate3d(0, -10px, 0) rotate(-1.1deg);
  }
  50% {
    transform: translate3d(0, 12px, 0) rotate(1.1deg);
  }
}

@keyframes mistDriftA {
  0%, 100% {
    opacity: 0.55;
    transform: translate3d(-2.5%, 0, 0) scale(1);
  }
  50% {
    opacity: 0.85;
    transform: translate3d(2.5%, -8px, 0) scale(1.04);
  }
}

@keyframes mistDriftB {
  0%, 100% {
    opacity: 0.45;
    transform: translate3d(2.8%, 0, 0) scale(1.02);
  }
  50% {
    opacity: 0.75;
    transform: translate3d(-2.8%, -6px, 0) scale(0.98);
  }
}

@keyframes emberFloat {
  0% {
    opacity: 0;
    transform: translate3d(0, 14px, 0) scale(var(--ember-scale, 1));
  }
  20% {
    opacity: 0.72;
  }
  80% {
    opacity: 0.4;
  }
  100% {
    opacity: 0;
    transform: translate3d(18px, -110px, 0) scale(calc(var(--ember-scale, 1) * 0.7));
  }
}

/* 無障礙動態減弱：立即停用所有晃動、霧氣與滑鼠視差 */
.hero-scene.reduced-motion .hero-layer,
.hero-scene.reduced-motion .hero-monster-sprite,
.hero-scene.reduced-motion .mist-band,
.hero-scene.reduced-motion .ember-particle {
  animation: none !important;
  transition: none !important;
}

.hero-scene.reduced-motion .hero-layer,
.hero-scene.reduced-motion .hero-monster-sprite {
  transform: none !important;
}

.hero-scene.reduced-motion .ember-particle {
  opacity: 0.35;
}

@media (prefers-reduced-motion: reduce) {
  .hero-layer,
  .hero-monster-sprite,
  .mist-band,
  .ember-particle {
    animation: none !important;
    transition: none !important;
  }

  .hero-layer,
  .hero-monster-sprite {
    transform: none !important;
  }

  .ember-particle {
    opacity: 0.35;
  }
}
</style>
