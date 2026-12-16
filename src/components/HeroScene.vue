<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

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
  // 即時檢查媒體查詢與狀態，確保無障礙模式與測試模擬立即生效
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
  const normX = (e.clientX / vw - 0.5) * 2; // -1 ~ 1
  const normY = (e.clientY / vh - 0.5) * 2; // -1 ~ 1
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

// 各分層視差 style（僅使用 GPU 加速之 transform）
const skyParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * -0.45).toFixed(2)}px, ${(parallaxY.value * -0.45).toFixed(2)}px, 0)`,
  };
});

const midParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 0.7).toFixed(2)}px, ${(parallaxY.value * 0.5).toFixed(2)}px, 0)`,
  };
});

const fgParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 1).toFixed(2)}px, ${(parallaxY.value * 0.85).toFixed(2)}px, 0)`,
  };
});

// 靜態餘燼微光粒子配置（僅動畫 transform / opacity）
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
    <!-- 1. 底層：深淵夜空、血月滿月與薄霧微光粒子 -->
    <div class="hero-layer hero-layer-sky" :style="skyParallaxStyle">
      <div class="sky-backdrop"></div>

      <!-- 血色滿月光暈 -->
      <div class="blood-moon-wrap">
        <div class="moon-aura"></div>
        <svg class="moon-svg" viewBox="0 0 240 240" fill="none">
          <defs>
            <radialGradient id="heroMoonGrad" cx="42%" cy="38%" r="62%">
              <stop offset="0%" stop-color="#f7e8c6" />
              <stop offset="48%" stop-color="#d79b65" />
              <stop offset="82%" stop-color="#8b3b34" />
              <stop offset="100%" stop-color="#45191d" />
            </radialGradient>
          </defs>
          <circle cx="120" cy="120" r="88" fill="url(#heroMoonGrad)" opacity="0.92" />
          <circle cx="94" cy="96" r="18" fill="#632626" opacity="0.22" />
          <circle cx="144" cy="132" r="24" fill="#521d20" opacity="0.24" />
          <circle cx="132" cy="84" r="11" fill="#702b2a" opacity="0.18" />
          <circle
            cx="120"
            cy="120"
            r="96"
            stroke="#d9ae5f"
            stroke-opacity="0.22"
            stroke-width="1"
            stroke-dasharray="4 7"
          />
        </svg>
      </div>

      <!-- 流動薄霧層（僅動畫 transform 與 opacity） -->
      <div class="mist-band mist-band-a"></div>
      <div class="mist-band mist-band-b"></div>

      <!-- 餘燼與微光粒子 -->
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

    <!-- 2. 中層：阿卡姆古典建築剪影、鐵製逃生梯與調查員立姿 -->
    <div class="hero-layer hero-layer-mid" :style="midParallaxStyle">
      <svg
        class="arkham-skyline"
        viewBox="0 0 1440 760"
        preserveAspectRatio="xMidYMax slice"
        fill="none"
      >
        <defs>
          <linearGradient id="buildingSil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#131924" />
            <stop offset="100%" stop-color="#090b10" />
          </linearGradient>
          <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#f5c96e" stop-opacity="0.58" />
            <stop offset="55%" stop-color="#d97736" stop-opacity="0.16" />
            <stop offset="100%" stop-color="#d97736" stop-opacity="0" />
          </radialGradient>
        </defs>

        <!-- 遠景阿卡姆尖頂與古典山牆 -->
        <path
          d="M0 760V420L76 382L134 404V286L172 224L210 286V432L292 396V334L344 302L398 334V470H1038V340L1094 294L1150 340V426L1228 386V270L1272 204L1318 270V394L1386 364L1440 398V760H0Z"
          fill="#0c1018"
          opacity="0.9"
        />

        <!-- 左側磚造樓房與逃生梯結構 -->
        <rect x="34" y="346" width="236" height="414" fill="url(#buildingSil)" />
        <path d="M24 346L152 292L280 346H24Z" fill="#151b26" />
        <!-- 透出微光的閣樓窗 -->
        <rect x="82" y="392" width="28" height="42" rx="2" fill="#d99a4e" opacity="0.22" />
        <rect x="148" y="392" width="28" height="42" rx="2" fill="#1c2331" />
        <rect x="82" y="484" width="28" height="42" rx="2" fill="#1c2331" />
        <rect x="148" y="484" width="28" height="42" rx="2" fill="#d99a4e" opacity="0.18" />

        <!-- 鐵製逃生梯平台與斜梯 -->
        <g stroke="#2a3346" stroke-width="3.2" stroke-linecap="round" opacity="0.92">
          <line x1="252" y1="418" x2="342" y2="418" />
          <line x1="252" y1="396" x2="342" y2="396" />
          <line x1="342" y1="396" x2="342" y2="418" />
          <line x1="252" y1="534" x2="342" y2="534" />
          <line x1="252" y1="512" x2="342" y2="512" />
          <line x1="342" y1="512" x2="342" y2="534" />
          <line x1="334" y1="418" x2="262" y2="534" />
          <line x1="322" y1="418" x2="250" y2="534" />
          <line x1="334" y1="534" x2="274" y2="646" />
        </g>

        <!-- 右側鐘樓與廢棄倉庫剪影 -->
        <rect x="1156" y="314" width="250" height="446" fill="url(#buildingSil)" />
        <path d="M1142 314L1281 248L1420 314H1142Z" fill="#151b26" />
        <rect x="1220" y="378" width="32" height="50" rx="16" fill="#d97736" opacity="0.2" />
        <rect x="1296" y="378" width="32" height="50" rx="16" fill="#1b2230" />

        <!-- 街道霧中路燈光暈 -->
        <circle cx="430" cy="542" r="88" fill="url(#lanternGlow)" />
        <circle cx="1014" cy="554" r="78" fill="url(#lanternGlow)" />
        <rect x="427" y="544" width="6" height="216" fill="#111621" />
        <rect x="1011" y="556" width="6" height="204" fill="#111621" />

        <!-- 中央石階與調查員穩定立姿輪廓（重心平穩） -->
        <path d="M520 694H920L964 760H476L520 694Z" fill="#090c12" />
        <g class="investigator-silhouette">
          <!-- 調查員提燈微光 -->
          <circle cx="772" cy="546" r="56" fill="url(#lanternGlow)" />
          <!-- 寬沿帽、風衣與穩健站姿 -->
          <path
            d="M720 456C726 456 732 459 735 464L748 466C750 468 748 471 741 472L737 473C738 481 735 489 730 494L752 508L770 538L762 544L746 526L754 624L736 626L732 694H718L716 622L708 622L704 694H690L694 618L678 614L691 516L680 546L670 542L683 502C689 492 698 487 704 485C700 480 699 475 700 471L691 469C688 468 688 465 693 464L704 462C707 458 713 456 720 456Z"
            fill="#07090e"
            stroke="#2a3548"
            stroke-opacity="0.55"
            stroke-width="1.4"
          />
          <!-- 手持提燈外框 -->
          <rect x="765" y="538" width="12" height="16" rx="2" fill="#f3c669" opacity="0.85" />
          <line x1="766" y1="538" x2="770" y2="532" stroke="#cbd5e1" stroke-width="1.4" />
        </g>
      </svg>
    </div>

    <!-- 3. 前景：空中異界翼影與深淵觸手非同步漂浮 -->
    <div class="hero-layer hero-layer-fg" :style="fgParallaxStyle">
      <!-- 空中異界翼影 A -->
      <svg class="winged-horror winged-horror-left" viewBox="0 0 220 120" fill="none">
        <path
          d="M112 68C94 42 52 16 10 24C34 40 46 56 42 74C64 68 86 72 104 86L112 96L120 86C138 72 160 68 182 74C178 56 190 40 214 24C172 16 130 42 112 68Z"
          fill="#080a0f"
          stroke="#46324d"
          stroke-opacity="0.45"
          stroke-width="1.2"
        />
      </svg>

      <!-- 空中異界翼影 B -->
      <svg class="winged-horror winged-horror-right" viewBox="0 0 180 100" fill="none">
        <path
          d="M90 54C74 34 40 16 8 24C26 36 36 48 34 62C52 57 70 60 84 72L90 80L96 72C110 60 128 57 146 62C144 48 154 36 172 24C140 16 106 34 90 54Z"
          fill="#090b11"
          stroke="#6b2e35"
          stroke-opacity="0.38"
          stroke-width="1.1"
        />
      </svg>

      <!-- 兩側前景深淵觸手 -->
      <svg class="tentacle-cluster tentacle-left" viewBox="0 0 320 340" fill="none">
        <path
          d="M-12 340C18 274 38 222 86 196C116 180 128 152 112 126C136 144 152 184 124 216C98 246 72 282 54 340H-12Z"
          fill="#06080c"
          stroke="#2d4a46"
          stroke-opacity="0.4"
          stroke-width="1.5"
        />
        <path
          d="M36 340C78 292 128 268 188 262C222 258 248 242 254 216C262 248 242 284 198 294C146 306 112 318 92 340H36Z"
          fill="#07090d"
          stroke="#263d3a"
          stroke-opacity="0.36"
          stroke-width="1.4"
        />
      </svg>

      <svg class="tentacle-cluster tentacle-right" viewBox="0 0 320 340" fill="none">
        <path
          d="M332 340C302 274 282 222 234 196C204 180 192 152 208 126C184 144 168 184 196 216C222 246 248 282 266 340H332Z"
          fill="#06080c"
          stroke="#2d4a46"
          stroke-opacity="0.4"
          stroke-width="1.5"
        />
        <path
          d="M284 340C242 292 192 268 132 262C98 258 72 242 66 216C58 248 78 284 122 294C174 306 208 318 228 340H284Z"
          fill="#07090d"
          stroke="#263d3a"
          stroke-opacity="0.36"
          stroke-width="1.4"
        />
      </svg>
    </div>

    <!-- 4. 四週暗角漸層遮罩，確保與頁面文字對比清晰 -->
    <div class="hero-vignette"></div>
  </div>
</template>

<style scoped>
.hero-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: radial-gradient(circle at 50% 24%, #1e1c2b 0%, #0d1018 52%, #06080c 100%);
  user-select: none;
}

.hero-layer {
  position: absolute;
  inset: -14px;
  will-change: transform;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.sky-backdrop {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 68% 46% at 50% 22%, rgba(168, 52, 48, 0.22) 0%, rgba(28, 42, 54, 0.16) 45%, transparent 78%),
    radial-gradient(ellipse 90% 58% at 50% 100%, rgba(15, 42, 40, 0.45) 0%, transparent 72%);
}

/* 血月滿月容器 */
.blood-moon-wrap {
  position: absolute;
  top: clamp(56px, 9vh, 110px);
  left: 50%;
  transform: translate3d(-50%, 0, 0);
  width: clamp(160px, 24vw, 240px);
  height: clamp(160px, 24vw, 240px);
  display: grid;
  place-items: center;
}

.moon-aura {
  position: absolute;
  inset: -34%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(217, 116, 74, 0.32) 0%, rgba(168, 56, 52, 0.12) 48%, transparent 72%);
  animation: moonPulse 7s ease-in-out infinite;
}

.moon-svg {
  width: 100%;
  height: 100%;
  position: relative;
  z-index: 1;
}

/* 流動薄霧層（僅 transform / opacity） */
.mist-band {
  position: absolute;
  left: -12%;
  right: -12%;
  height: 36%;
  pointer-events: none;
  border-radius: 50%;
}

.mist-band-a {
  bottom: 18%;
  background: radial-gradient(ellipse at 50% 50%, rgba(61, 102, 98, 0.18) 0%, rgba(20, 29, 38, 0.08) 54%, transparent 76%);
  animation: mistDriftA 18s ease-in-out infinite;
}

.mist-band-b {
  bottom: 4%;
  background: radial-gradient(ellipse at 50% 50%, rgba(154, 174, 188, 0.12) 0%, rgba(16, 22, 30, 0.06) 56%, transparent 78%);
  animation: mistDriftB 24s ease-in-out infinite;
}

/* 微光餘燼粒子 */
.ember-particle {
  position: absolute;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #f5cd79;
  opacity: 0;
  animation: emberFloat 10s linear infinite;
}

/* 中層阿卡姆建築與調查員 */
.arkham-skyline {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 100%;
}

/* 前景空中異界翼影 */
.winged-horror {
  position: absolute;
  opacity: 0.72;
}

.winged-horror-left {
  top: clamp(92px, 16vh, 180px);
  left: clamp(6%, 12vw, 18%);
  width: clamp(92px, 14vw, 176px);
  animation: wingGlideA 11s ease-in-out infinite;
}

.winged-horror-right {
  top: clamp(128px, 22vh, 230px);
  right: clamp(7%, 13vw, 19%);
  width: clamp(78px, 11vw, 146px);
  animation: wingGlideB 13.5s ease-in-out infinite;
}

/* 前景深淵觸手 */
.tentacle-cluster {
  position: absolute;
  bottom: -6px;
  width: clamp(140px, 24vw, 290px);
  height: auto;
  opacity: 0.9;
}

.tentacle-left {
  left: -8px;
  transform-origin: bottom left;
  animation: tentacleSwayA 9.5s ease-in-out infinite;
}

.tentacle-right {
  right: -8px;
  transform-origin: bottom right;
  animation: tentacleSwayB 11.2s ease-in-out infinite;
}

/* 四週暗角漸層遮罩 */
.hero-vignette {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 74% 68% at 50% 42%, transparent 32%, rgba(7, 9, 14, 0.56) 76%, rgba(6, 8, 12, 0.94) 100%),
    linear-gradient(180deg, rgba(8, 10, 16, 0.65) 0%, transparent 24%, transparent 62%, rgba(15, 17, 23, 0.98) 100%);
}

/* 僅使用 transform 與 opacity 之關鍵影格 */
@keyframes moonPulse {
  0%, 100% {
    opacity: 0.72;
    transform: scale(0.97);
  }
  50% {
    opacity: 1;
    transform: scale(1.06);
  }
}

@keyframes mistDriftA {
  0%, 100% {
    opacity: 0.65;
    transform: translate3d(-2.5%, 0, 0) scale(1);
  }
  50% {
    opacity: 0.92;
    transform: translate3d(2.5%, -8px, 0) scale(1.04);
  }
}

@keyframes mistDriftB {
  0%, 100% {
    opacity: 0.52;
    transform: translate3d(2.8%, 0, 0) scale(1.02);
  }
  50% {
    opacity: 0.85;
    transform: translate3d(-2.8%, -6px, 0) scale(0.98);
  }
}

@keyframes emberFloat {
  0% {
    opacity: 0;
    transform: translate3d(0, 14px, 0) scale(var(--ember-scale, 1));
  }
  20% {
    opacity: 0.78;
  }
  80% {
    opacity: 0.45;
  }
  100% {
    opacity: 0;
    transform: translate3d(18px, -110px, 0) scale(calc(var(--ember-scale, 1) * 0.7));
  }
}

@keyframes wingGlideA {
  0%, 100% {
    opacity: 0.56;
    transform: translate3d(0, 0, 0) rotate(-3deg) scale(1);
  }
  50% {
    opacity: 0.86;
    transform: translate3d(16px, -12px, 0) rotate(3deg) scale(1.05);
  }
}

@keyframes wingGlideB {
  0%, 100% {
    opacity: 0.5;
    transform: translate3d(0, 0, 0) rotate(4deg) scale(1);
  }
  50% {
    opacity: 0.82;
    transform: translate3d(-18px, -10px, 0) rotate(-3deg) scale(0.96);
  }
}

@keyframes tentacleSwayA {
  0%, 100% {
    transform: translate3d(0, 0, 0) rotate(0deg);
  }
  50% {
    transform: translate3d(6px, -4px, 0) rotate(1.6deg);
  }
}

@keyframes tentacleSwayB {
  0%, 100% {
    transform: translate3d(0, 0, 0) rotate(0deg);
  }
  50% {
    transform: translate3d(-6px, -4px, 0) rotate(-1.6deg);
  }
}

/* 無障礙動態減弱：立即停用所有飛行動畫、流光與滑鼠視差 */
.hero-scene.reduced-motion .hero-layer,
.hero-scene.reduced-motion .moon-aura,
.hero-scene.reduced-motion .mist-band,
.hero-scene.reduced-motion .ember-particle,
.hero-scene.reduced-motion .winged-horror,
.hero-scene.reduced-motion .tentacle-cluster {
  animation: none !important;
  transition: none !important;
}

.hero-scene.reduced-motion .hero-layer {
  transform: none !important;
}

.hero-scene.reduced-motion .ember-particle {
  opacity: 0.35;
}

@media (prefers-reduced-motion: reduce) {
  .hero-layer,
  .moon-aura,
  .mist-band,
  .ember-particle,
  .winged-horror,
  .tentacle-cluster {
    animation: none !important;
    transition: none !important;
  }

  .hero-layer {
    transform: none !important;
  }

  .ember-particle {
    opacity: 0.35;
  }
}
</style>
