<script setup lang="ts">
/**
 * @file 沉浸式首頁視圖（HomeView）
 * 結合滿版 100dvh HeroScene（多層角色與環境 CSS3 動效）、主標題光亮銘牌、
 * 洛夫克拉夫特經典引言與快速功能入口，往下捲動呈現四大核心工具與收錄擴充清單。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import HeroScene from '../components/HeroScene.vue';
import { useDeckBuilder } from '../composables/useDeckBuilder';
import { useFavorites } from '../composables/useFavorites';
import { useScrollMotion } from '../composables/useScrollMotion';
import { CARDS } from '../data/cards';
import { HOME_EXPANSIONS, HOME_FEATURES } from '../data/homeMeta';

// 捲動進場動效容器（套用於 HeroScene 之後的兩大延伸區塊）
const homeMotionRef = ref<HTMLElement | null>(null);
useScrollMotion(homeMotionRef);

// 取得即時全站狀態數據（與導覽抽屜、圖鑑及組牌器同步）
const { favCount } = useFavorites();
const { savedDeckCount } = useDeckBuilder();

const totalCardCount = CARDS.length;
const totalInvestigatorCount = CARDS.filter((c) => c.type === '調查員').length;

// 相容 GitHub Pages 子路徑的 FFG 仿舊銘牌底圖（WebP 壓縮版）
const baseUrl = import.meta.env.BASE_URL || '/';
const logoPlaqueSrc = `${baseUrl}img/hero/logo-plaque.webp`;

// 監聽系統動態減弱動作偏好，停用銘牌呼吸光暈、斜向流光與滑鼠左右視差
const prefersReducedMotion = ref(false);
const isFinePointer = ref(false);
const loreParallaxX = ref(0);
let motionQuery: MediaQueryList | null = null;
let pointerQuery: MediaQueryList | null = null;
let loreRafId: number | null = null;
let loreTargetX = 0;

function handleMotionChange(): void {
  prefersReducedMotion.value = Boolean(motionQuery?.matches);
  if (prefersReducedMotion.value) {
    loreTargetX = 0;
    loreParallaxX.value = 0;
  }
}

function handlePointerChange(): void {
  isFinePointer.value = Boolean(pointerQuery?.matches);
  if (!isFinePointer.value) {
    loreTargetX = 0;
    loreParallaxX.value = 0;
  }
}

function applyLoreParallax(): void {
  loreRafId = null;
  if (prefersReducedMotion.value || !isFinePointer.value) {
    loreParallaxX.value = 0;
    return;
  }
  loreParallaxX.value = loreTargetX;
}

/** 與背景圖同步的引言滑鼠左右視差移動（僅動畫 transform） */
function handleHeroMouseMove(e: MouseEvent): void {
  if (prefersReducedMotion.value || !isFinePointer.value) return;
  const vw = window.innerWidth || 1;
  const normX = (e.clientX / vw - 0.5) * 2;
  loreTargetX = Math.max(-10, Math.min(10, Number((normX * 10).toFixed(2))));
  if (loreRafId === null) {
    loreRafId = requestAnimationFrame(applyLoreParallax);
  }
}

function handleHeroMouseLeave(): void {
  loreTargetX = 0;
  if (loreRafId === null) {
    loreRafId = requestAnimationFrame(applyLoreParallax);
  }
}

// 不同元素採差異化左右視差倍率，營造豐富立體景深層次而不呆板（僅動畫 transform）
const plaqueParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(loreParallaxX.value * 1.15).toFixed(2)}px, 0, 0)`,
  };
});

const loreParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(loreParallaxX.value * 0.9).toFixed(2)}px, 0, 0)`,
  };
});

const badgesParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(loreParallaxX.value * 0.65).toFixed(2)}px, 0, 0)`,
  };
});

const ctaParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(loreParallaxX.value * 0.45).toFixed(2)}px, 0, 0)`,
  };
});

/** 捲動至四大核心工具區 */
function scrollToFeatures(): void {
  const el = document.getElementById('homeFeatures');
  if (el) {
    el.scrollIntoView({
      behavior: prefersReducedMotion.value ? 'auto' : 'smooth',
      block: 'start',
    });
  }
}

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    pointerQuery = window.matchMedia('(pointer: fine)');
    handleMotionChange();
    handlePointerChange();
    motionQuery.addEventListener('change', handleMotionChange);
    pointerQuery.addEventListener('change', handlePointerChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('mousemove', handleHeroMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleHeroMouseLeave, { passive: true });
  }
});

onUnmounted(() => {
  motionQuery?.removeEventListener('change', handleMotionChange);
  pointerQuery?.removeEventListener('change', handlePointerChange);
  if (typeof window !== 'undefined') {
    window.removeEventListener('mousemove', handleHeroMouseMove);
    window.removeEventListener('mouseleave', handleHeroMouseLeave);
  }
  if (loreRafId !== null) {
    cancelAnimationFrame(loreRafId);
    loreRafId = null;
  }
});
</script>

<template>
  <div ref="homeMotionRef" class="home-page" :class="{ 'reduced-motion': prefersReducedMotion }">
    <!-- 1. 100dvh 沉浸式神話 Hero 舞台 -->
    <section class="hero-section" aria-label="首頁主視覺" data-cursor-embers>
      <HeroScene data-scrub="hero-zoom" />

      <div class="hero-content">
        <!-- 上半部：FFG_AHC100_Logo 風格仿舊木紋羊皮紙銘牌主標題（全頁唯一 h1，附差異化左右視差） -->
        <header class="hero-header" :style="plaqueParallaxStyle">
          <div class="hero-edition-kicker" data-scrub="hero-rise">ARKHAM HORROR · THE CARD GAME · AHC100–AHC105</div>
          <div
            class="plaque-frame"
            data-scrub="hero-rise"
            :style="{ '--plaque-mask': `url('${logoPlaqueSrc}')` }"
          >
            <img :src="logoPlaqueSrc" alt="" class="plaque-bg-img" aria-hidden="true" />
            <!-- 靜止的銘牌輪廓遮罩容器：確保斜向金屬流光僅於銘牌內流動，絕不穿透背景圖 -->
            <div class="plaque-shimmer-clip" aria-hidden="true">
              <div class="plaque-shimmer-bar"></div>
            </div>
            <div class="plaque-text-overlay">
              <h1 class="plaque-title">詭鎮奇談：卡牌速查手冊</h1>
              <p class="plaque-subtitle">2026 新版主遊戲與調查員牌組擴充</p>
            </div>
          </div>
        </header>

        <!-- 中央透空留白區：避免遮擋 HeroScene 中央調查員與血月立姿 -->
        <div class="hero-spacer" aria-hidden="true"></div>

        <!-- 下半部：世界觀短引言（透明無框＋滑鼠左右視差）、即時狀態徽章、雙主 CTA 與向下導引 -->
        <div class="hero-lower">
          <p class="hero-lore" :style="loreParallaxStyle">
            「人類最古老而強烈的情感是恐懼，而最古老最強烈的恐懼是對未知的恐懼。」
          </p>

          <!-- 即時狀態徽章列（獨立視差倍率） -->
          <ul class="status-badges" :style="badgesParallaxStyle" aria-label="收錄與本地進度統計">
            <li class="status-badge">
              <span class="status-val" data-countup>{{ totalCardCount }}</span>
              <span class="status-label">收錄卡牌</span>
            </li>
            <li class="status-badge">
              <span class="status-val">AHC100–AHC105</span>
              <span class="status-label">收錄編號</span>
            </li>
            <li class="status-badge">
              <span class="status-val" data-countup>{{ totalInvestigatorCount }}</span>
              <span class="status-label">位調查員</span>
            </li>
            <li class="status-badge status-badge-accent">
              <span class="status-val" data-countup>{{ savedDeckCount }}</span>
              <span class="status-label">已存牌組</span>
            </li>
            <li class="status-badge status-badge-accent">
              <span class="status-val" data-countup>{{ favCount }}</span>
              <span class="status-label">已收藏卡牌</span>
            </li>
          </ul>

          <!-- 2 顆主要 CTA 按鈕（獨立視差倍率，柔和移動兼顧點擊體驗） -->
          <div class="hero-cta-row" :style="ctaParallaxStyle">
            <RouterLink to="/cards" class="cta-btn cta-primary">
              <span>進入卡牌速查手冊</span>
            </RouterLink>
            <RouterLink to="/deck" class="cta-btn cta-secondary">
              <span>開啟調查員組牌器</span>
            </RouterLink>
          </div>

          <button
            type="button"
            class="scroll-cue"
            data-scrub="hero-sink"
            aria-label="向下瀏覽四大工具與收錄擴充"
            @click="scrollToFeatures"
          >
            <span>探索核心工具與擴充清單</span>
            <span class="scroll-cue-arrow" aria-hidden="true">↓</span>
          </button>
        </div>
      </div>
    </section>

    <!-- 2. 向下捲動延伸區：四大核心工具簡介 -->
    <section id="homeFeatures" class="home-section" aria-labelledby="homeFeaturesHeading">
      <div class="home-container">
        <div class="section-intro" data-motion="text-group" data-parallax="26">
          <span class="section-eyebrow" data-motion="text-line">CORE INVESTIGATOR TOOLS</span>
          <h2 id="homeFeaturesHeading" class="section-title" data-motion="split-chars">四大實戰核心工具</h2>
          <p class="section-desc" data-motion="text-line">
            從桌面前的組牌校驗、開局起手測試，到跑團當下的混亂袋機率檢定與回合行動追蹤，一站整合所有調查員工具。
          </p>
        </div>

        <div class="features-grid" data-motion="card-fly-group">
          <RouterLink
            v-for="feat in HOME_FEATURES"
            :key="feat.id"
            :to="feat.route"
            class="feature-card"
            data-motion="card-fly"
          >
            <div class="feature-top">
              <span class="feature-badge">{{ feat.badge }}</span>
              <span class="feature-arrow" aria-hidden="true">→</span>
            </div>
            <h3 class="feature-title">{{ feat.title }}</h3>
            <p class="feature-subtitle">{{ feat.subtitle }}</p>
            <p class="feature-desc">{{ feat.description }}</p>
            <span class="feature-cta">{{ feat.ctaLabel }}</span>
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- 3. 向下捲動延伸區：目前收錄擴充清單（點擊直達對應篩選） -->
    <section id="homeExpansions" class="home-section home-section-alt" aria-labelledby="homeExpansionsHeading">
      <div class="home-container">
        <div class="section-intro" data-motion="text-group" data-parallax="26">
          <span class="section-eyebrow" data-motion="text-line">ARCHIVE CATALOG · AHC100–AHC105</span>
          <h2 id="homeExpansionsHeading" class="section-title" data-motion="split-chars">目前收錄產品與調查員擴充</h2>
          <p class="section-desc" data-motion="text-line">
            點擊任一產品系列，立即開啟卡牌速查手冊並自動篩選該擴充完整收錄卡牌。
          </p>
        </div>

        <div class="expansions-grid" data-motion="deal-group">
          <RouterLink
            v-for="item in HOME_EXPANSIONS"
            :key="item.productCode"
            :to="{ path: '/cards', query: { product: item.productCode } }"
            class="expansion-card"
            :class="item.accentClass"
            data-motion="deal-card"
          >
            <div class="expansion-head">
              <span class="expansion-code">{{ item.productCode }}</span>
              <span class="expansion-count">{{ item.cardCount }} 張卡牌</span>
            </div>
            <h3 class="expansion-title">{{ item.title }}</h3>
            <p class="expansion-subtitle">{{ item.subtitle }}</p>
            <div class="expansion-foot">
              <span class="expansion-faction">{{ item.factionHint }}</span>
              <span class="expansion-link">查看收錄 →</span>
            </div>
          </RouterLink>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.home-page {
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  overflow-x: clip;
}

/* 100dvh 滿版 Hero 舞台 */
.hero-section {
  position: relative;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-bottom: 1px solid rgba(217, 174, 95, 0.22);
}

.hero-content {
  position: relative;
  z-index: 2;
  flex: 1;
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: calc(74px + env(safe-area-inset-top, 0px)) 18px calc(24px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.hero-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  text-align: center;
  width: 100%;
  will-change: transform;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.hero-edition-kicker {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.22em;
  color: rgba(235, 206, 148, 0.85);
  text-transform: uppercase;
}

/* FFG_AHC100_Logo 風格仿舊木紋羊皮紙銘牌主標題 */
.plaque-frame {
  position: relative;
  max-width: 620px;
  width: 100%;
  aspect-ratio: 1294 / 320;
  display: grid;
  place-items: center;
  isolation: isolate;
  filter: drop-shadow(0 16px 32px rgba(0, 0, 0, 0.72));
}

.plaque-bg-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  z-index: 0;
}

/* 呼吸光暈偽元素（僅動畫 opacity 與 transform） */
.plaque-frame::before {
  content: '';
  position: absolute;
  inset: -10px -16px;
  border-radius: 28px;
  background: radial-gradient(
    ellipse at 50% 48%,
    rgba(24, 140, 134, 0.36) 0%,
    rgba(217, 174, 95, 0.28) 44%,
    transparent 74%
  );
  opacity: 0.6;
  pointer-events: none;
  z-index: -1;
  animation: plaqueBreath 4.6s ease-in-out infinite;
}

/* 銘牌內部柔和光澤偽元素（固定於銘牌輪廓內不溢出，僅動畫 opacity） */
.plaque-frame::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse 70% 55% at 50% 42%,
    rgba(255, 250, 232, 0.24) 0%,
    transparent 75%
  );
  -webkit-mask-image: var(--plaque-mask);
  mask-image: var(--plaque-mask);
  -webkit-mask-size: 100% 100%;
  mask-size: 100% 100%;
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  pointer-events: none;
  z-index: 1;
  animation: plaqueInnerGlow 4.6s ease-in-out infinite;
}

/* 靜止的銘牌輪廓遮罩容器：將斜向金屬流光嚴格裁切在銘牌本體內 */
.plaque-shimmer-clip {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 3;
  -webkit-mask-image: var(--plaque-mask);
  mask-image: var(--plaque-mask);
  -webkit-mask-size: 100% 100%;
  mask-size: 100% 100%;
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
}

.plaque-shimmer-bar {
  position: absolute;
  top: -20%;
  left: -35%;
  width: 44%;
  height: 140%;
  background: linear-gradient(
    108deg,
    transparent 0%,
    rgba(255, 250, 232, 0.1) 30%,
    rgba(255, 252, 238, 0.62) 50%,
    rgba(255, 250, 232, 0.1) 70%,
    transparent 100%
  );
  transform: translate3d(-130%, 0, 0) skewX(-18deg);
  opacity: 0;
  will-change: transform, opacity;
  animation: plaqueSheen 6.5s ease-in-out infinite;
}

.plaque-text-overlay {
  position: relative;
  z-index: 2;
  width: 100%;
  padding: 0 7% 6%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.plaque-title {
  margin: 0;
  font-family: "Noto Serif TC", "Source Han Serif TC", "PMingLiU", "MingLiU", Georgia, "Times New Roman", serif;
  font-size: clamp(19px, 3.2vw, 35px);
  font-weight: 900;
  letter-spacing: 0.07em;
  line-height: 1.15;
  background: linear-gradient(180deg, #1b7f7c 0%, #0d5a58 48%, #073837 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-stroke: 0.8px #052222;
  filter: drop-shadow(0 1px 0 rgba(255, 250, 234, 0.78)) drop-shadow(0 2px 3px rgba(5, 24, 24, 0.42));
}

.plaque-subtitle {
  margin: 3px 0 0;
  font-family: "Noto Serif TC", "PMingLiU", Georgia, serif;
  font-size: clamp(9px, 1.2vw, 12.5px);
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #0b4a48;
  text-shadow: 0 1px 0 rgba(255, 250, 236, 0.72);
}

/* 中央空間保留，讓背後圓月、上下晃動怪物與逃生梯調查員清晰露出 */
.hero-spacer {
  flex: 1 1 40px;
  min-height: clamp(24px, 6vh, 72px);
}

/* Hero 下半部敘事與互動區（移除背景色與邊框，完整透出主視覺美術圖與開槍動效） */
.hero-lower {
  width: 100%;
  max-width: 820px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 15px;
  padding: 10px 14px 8px;
  background: transparent;
  border: none;
  box-shadow: none;
  text-align: center;
}

.hero-lore {
  margin: 0;
  max-width: 680px;
  font-size: clamp(14px, 1.85vw, 16px);
  font-weight: 600;
  line-height: 1.72;
  color: #f3ead4;
  text-shadow:
    0 2px 10px rgba(4, 10, 12, 0.95),
    0 1px 3px rgba(0, 0, 0, 0.92);
  will-change: transform;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.status-badges {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  will-change: transform;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.status-badge {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(22, 26, 36, 0.82);
  font-size: 12px;
}

.status-badge-accent {
  border-color: rgba(217, 174, 95, 0.45);
  background: rgba(217, 174, 95, 0.12);
}

.status-val {
  font-weight: 800;
  color: var(--gold);
}

.status-label {
  color: var(--text-soft);
  font-weight: 600;
}

/* 雙主 CTA */
.hero-cta-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  width: 100%;
  will-change: transform;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.cta-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 210px;
  padding: 12px 22px;
  border-radius: 12px;
  font-size: 14.5px;
  font-weight: 800;
  text-decoration: none;
  letter-spacing: 0.02em;
  transition: transform 0.16s ease, filter 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
}

.cta-btn:hover {
  transform: translateY(-2px);
}

.cta-primary {
  background-image: var(--btn-primary-bg);
  color: #093b39;
  border: 1.5px solid var(--accent-light, #1f7d78);
  text-shadow: 0 1px 0 rgba(255, 250, 236, 0.68);
  box-shadow:
    inset 0 0 0 1.5px rgba(15, 76, 74, 0.36),
    inset 0 1px 0 rgba(255, 252, 240, 0.74),
    0 8px 22px rgba(0, 0, 0, 0.44);
}

.cta-primary:hover {
  filter: brightness(1.05);
}

.cta-secondary {
  background-image: var(--btn-accent-bg);
  color: var(--primary, #e5d8b8);
  border: 1.5px solid var(--primary-border, rgba(203, 184, 142, 0.62));
  box-shadow:
    inset 0 1px 0 rgba(235, 224, 198, 0.18),
    inset 0 -1px 0 rgba(4, 18, 18, 0.56),
    0 8px 20px rgba(0, 0, 0, 0.44);
}

.cta-secondary:hover {
  filter: brightness(1.12);
  border-color: var(--primary, #e5d8b8);
}

.scroll-cue {
  margin-top: 2px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 4px 10px;
  border-radius: 999px;
  transition: color 0.16s ease;
}

.scroll-cue:hover {
  color: var(--gold);
}

.scroll-cue-arrow {
  display: inline-block;
  animation: cueBounce 2.2s ease-in-out infinite;
}

/* 向下捲動延伸區 */
.home-section {
  padding: 58px 18px;
  background: var(--bg);
}

.home-section-alt {
  background: linear-gradient(180deg, #131722 0%, #0f1117 100%);
  border-top: 1px solid var(--border);
}

.home-container {
  max-width: 1180px;
  margin: 0 auto;
}

.section-intro {
  max-width: 680px;
  margin-bottom: 28px;
}

.section-eyebrow {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: var(--gold);
  margin-bottom: 6px;
}

.section-title {
  margin: 0 0 8px;
  font-size: clamp(22px, 3vw, 28px);
  font-weight: 800;
  color: var(--text);
}

.section-desc {
  margin: 0;
  font-size: 14px;
  color: var(--text-muted);
  line-height: 1.65;
}

/* 四大核心工具卡片 */
.features-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

.feature-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background-image: var(--card-parchment-bg);
  box-shadow:
    inset 0 1px 0 rgba(235, 224, 198, 0.12),
    inset 0 0 22px rgba(4, 14, 14, 0.55),
    0 8px 20px rgba(0, 0, 0, 0.36);
  text-decoration: none;
  color: inherit;
  transition: transform 0.16s ease, border-color 0.16s ease, filter 0.16s ease;
}

.feature-card:hover {
  transform: translateY(-2px);
  border-color: var(--primary-border);
  background-image: var(--card-parchment-hover);
}

.feature-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.feature-badge {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--gold-dim);
  border: 1px solid rgba(217, 174, 95, 0.42);
  color: var(--gold);
  font-size: 11.5px;
  font-weight: 700;
}

.feature-arrow {
  color: var(--text-muted);
  font-weight: 800;
  transition: transform 0.16s ease, color 0.16s ease;
}

.feature-card:hover .feature-arrow {
  color: var(--gold);
  transform: translate3d(3px, 0, 0);
}

.feature-title {
  margin: 4px 0 0;
  font-size: 18px;
  font-weight: 800;
  color: var(--text);
}

.feature-subtitle {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: #dfc184;
}

.feature-desc {
  margin: 2px 0 6px;
  font-size: 13.5px;
  color: var(--text-soft);
  line-height: 1.6;
  flex: 1;
}

.feature-cta {
  font-size: 13px;
  font-weight: 800;
  color: var(--gold);
}

/* 擴充清單 */
.expansions-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.expansion-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 18px 18px 16px 28px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background-image: var(--card-parchment-bg);
  box-shadow:
    inset 0 1px 0 rgba(235, 224, 198, 0.12),
    inset 0 0 22px rgba(4, 14, 14, 0.55),
    0 8px 20px rgba(0, 0, 0, 0.36);
  text-decoration: none;
  color: inherit;
  overflow: hidden;
  transition: transform 0.16s ease, border-color 0.16s ease, filter 0.16s ease;
}

.expansion-card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 12px;
  background-color: var(--neutral);
  background-image:
    linear-gradient(
      180deg,
      rgba(0, 0, 0, 0.42) 0%,
      rgba(0, 0, 0, 0.08) 16%,
      rgba(0, 0, 0, 0.04) 50%,
      rgba(0, 0, 0, 0.1) 84%,
      rgba(0, 0, 0, 0.46) 100%
    ),
    var(--wood-bar-tex-img);
  background-size: 100% 100%, 34px auto;
  background-repeat: no-repeat, repeat-y;
  background-position: center, center top;
  box-shadow:
    inset 1.5px 0 0 rgba(0, 0, 0, 0.78),
    inset -2px 0 2px rgba(0, 0, 0, 0.82),
    inset 2.5px 0 0 rgba(255, 248, 226, 0.28);
}

.expansion-card.faction-guardian::before { background-color: var(--guardian); }
.expansion-card.faction-seeker::before { background-color: var(--seeker); }
.expansion-card.faction-rogue::before { background-color: var(--rogue); }
.expansion-card.faction-mystic::before { background-color: var(--mystic); }
.expansion-card.faction-survivor::before { background-color: var(--survivor); }
.expansion-card.faction-neutral::before { background-color: var(--primary-mid); }

.expansion-card:hover {
  transform: translateY(-2px);
  border-color: var(--primary-border);
  background-image: var(--card-parchment-hover);
}

.expansion-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.expansion-code {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--gold);
}

.expansion-count {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-soft);
}

.expansion-title {
  margin: 2px 0 0;
  font-size: 16.5px;
  font-weight: 800;
  color: var(--text);
}

.expansion-subtitle {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.55;
  flex: 1;
}

.expansion-foot {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px dashed rgba(255, 255, 255, 0.09);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}

.expansion-faction {
  color: var(--text-soft);
  font-weight: 600;
}

.expansion-link {
  color: var(--gold);
  font-weight: 800;
}

.home-footer {
  border-top: 1px solid var(--border);
  background: #0b0d12;
  padding: 22px 18px calc(22px + env(safe-area-inset-bottom, 0px));
}

.home-footer-inner p {
  margin: 0;
  text-align: center;
  font-size: 12.5px;
  color: var(--text-muted);
}

.cta-btn:focus-visible,
.scroll-cue:focus-visible,
.feature-card:focus-visible,
.expansion-card:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

/* Keyframes：嚴格限定 transform 與 opacity */
@keyframes plaqueBreath {
  0%, 100% {
    opacity: 0.45;
    transform: scale(0.99);
  }
  50% {
    opacity: 0.9;
    transform: scale(1.015);
  }
}

@keyframes plaqueInnerGlow {
  0%, 100% {
    opacity: 0.25;
  }
  50% {
    opacity: 0.7;
  }
}

@keyframes plaqueSheen {
  0%, 58% {
    opacity: 0;
    transform: translate3d(-130%, 0, 0) skewX(-18deg);
  }
  68% {
    opacity: 0.92;
  }
  88% {
    opacity: 0.78;
    transform: translate3d(380%, 0, 0) skewX(-18deg);
  }
  100% {
    opacity: 0;
    transform: translate3d(380%, 0, 0) skewX(-18deg);
  }
}

@keyframes cueBounce {
  0%, 100% {
    transform: translate3d(0, 0, 0);
  }
  50% {
    transform: translate3d(0, 4px, 0);
  }
}

/* 響應式斷點 */
@media (min-width: 640px) {
  .features-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .expansions-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 980px) {
  /* 桌面版參照 FFG 官網構圖：銘牌精巧靠左中景，完全避開上方晃動怪物與右側全部三位調查員 */
  .hero-header {
    align-items: flex-start;
    text-align: left;
    margin-top: clamp(165px, 27vh, 235px);
    padding-left: 0;
  }

  .plaque-frame {
    max-width: 470px;
  }

  .plaque-title {
    font-size: clamp(24px, 2.35vw, 30px);
  }

  .plaque-subtitle {
    font-size: 11px;
  }

  .expansions-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

/* 手機尺寸時隱藏首頁銘牌與英文副標，改由頂部導覽列顯示「詭鎮奇談．卡牌速查手冊」 */
@media (max-width: 767px) {
  .hero-header {
    display: none;
  }

  .hero-spacer {
    flex: 1 1 200px;
    min-height: 36vh;
  }
}

@media (max-width: 480px) {
  .hero-lower {
    padding: 14px;
  }

  .cta-btn {
    width: 100%;
  }
}

/* 無障礙動態減弱 */
.home-page.reduced-motion .plaque-frame::before,
.home-page.reduced-motion .plaque-frame::after,
.home-page.reduced-motion .plaque-shimmer-bar,
.home-page.reduced-motion .scroll-cue-arrow,
.home-page.reduced-motion .cta-btn,
.home-page.reduced-motion .feature-card,
.home-page.reduced-motion .expansion-card {
  animation: none !important;
  transition: none !important;
}

.home-page.reduced-motion .plaque-frame::after,
.home-page.reduced-motion .plaque-shimmer-bar {
  opacity: 0 !important;
}

@media (prefers-reduced-motion: reduce) {
  .plaque-frame::before,
  .plaque-frame::after,
  .plaque-shimmer-bar,
  .scroll-cue-arrow,
  .cta-btn,
  .feature-card,
  .expansion-card {
    animation: none !important;
    transition: none !important;
  }

  .plaque-frame::after {
    opacity: 0 !important;
  }
}
</style>
