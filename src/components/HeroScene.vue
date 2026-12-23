<script setup lang="ts">
/**
 * @file 首頁多層視差與動態特效主視覺舞台（HeroScene）
 * 以嚴格 16:9 舞台疊合背景、滿月光暈、三層角色去背群組、武器特效、三層詭譎雲霧與前景怪物，
 * 搭配桌面端滑鼠微幅視差（rAF 節流 ±8px）與完整的 prefers-reduced-motion 無障礙動態停用機制。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue';

// 相容 GitHub Pages 子路徑的 Hero 素材網址（全數壓縮為 WebP，附版本參數避免 CDN／瀏覽器載入舊版快取造成重疊）
/** 靜態資源基底路徑 */
const baseUrl = import.meta.env.BASE_URL || '/';
/** Hero 圖檔版本查詢參數（強制刷新快取用） */
const HERO_ASSET_VER = '20261222e';
/** 底層暗夜城鎮背景圖路徑 */
const heroBgSrc = `${baseUrl}img/hero/hero-bg.webp?v=${HERO_ASSET_VER}`;
/** 去背滿月與月光光暈圖路徑 */
const heroMoonSrc = `${baseUrl}img/hero/hero-moon.webp?v=${HERO_ASSET_VER}`;
/** 丹妮拉・雷耶絲＋垂直樓梯合併去背圖路徑 */
const heroDanielaLadderSrc = `${baseUrl}img/hero/hero-daniela-ladder.webp?v=${HERO_ASSET_VER}`;
/** 丹妮拉・雷耶絲扳手斧獨立去背圖路徑 */
const heroAxeSrc = `${baseUrl}img/hero/hero-axe.webp?v=${HERO_ASSET_VER}`;
/** 丹妮拉・雷耶絲斧刃刀光發光圖路徑 */
const heroAxeGlintSrc = `${baseUrl}img/hero/hero-axe-glint.webp?v=${HERO_ASSET_VER}`;
/** 伊莎貝拉・巴恩斯＋平台欄杆＋喬・戴蒙德合併去背圖路徑 */
const heroIsabellaJoeRailingSrc = `${baseUrl}img/hero/hero-isabella-joe-railing.webp?v=${HERO_ASSET_VER}`;
/** 伊莎貝拉手槍槍口開槍火光圖路徑 */
const heroMuzzleSrc = `${baseUrl}img/hero/hero-muzzle-flash.webp?v=${HERO_ASSET_VER}`;
/** 下方黑袍邪教徒與前景巨型觸手怪物去背圖路徑 */
const heroLowerCultistsSrc = `${baseUrl}img/hero/hero-lower-cultists.webp?v=${HERO_ASSET_VER}`;
/** 詭譎翻湧雲霧素材圖路徑 */
const heroFogSrc = `${baseUrl}img/hero/hero-fog.webp?v=${HERO_ASSET_VER}`;
/** 前景空中怪物去背圖路徑 */
const heroMonsterSrc = `${baseUrl}img/hero/hero-monster.webp?v=${HERO_ASSET_VER}`;

/** 系統動態減弱動作偏好狀態（prefers-reduced-motion） */
const prefersReducedMotion = ref(false);
/** 是否為桌面精細指標裝置（pointer: fine） */
const isFinePointer = ref(false);

/** 滑鼠視差水平座標（單位 px，限制在 ±8px 以內） */
const parallaxX = ref(0);
/** 滑鼠視差垂直座標（單位 px，限制在 ±8px 以內） */
const parallaxY = ref(0);

/** 動態減弱偏好媒體查詢物件參考 */
let motionMediaQuery: MediaQueryList | null = null;
/** 指標精細度媒體查詢物件參考 */
let pointerMediaQuery: MediaQueryList | null = null;
/** requestAnimationFrame 排程編號 */
let rafId: number | null = null;
/** 待套用之目標視差 X 座標 */
let targetX = 0;
/** 待套用之目標視差 Y 座標 */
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

// 中景與前景採用差異化視差倍率（中景 0.35 / 0.25、前景 0.85 / 0.6），營造立體景深層次
/** 中景圖層滑鼠視差行內 transform 樣式 */
const midParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 0.35).toFixed(2)}px, ${(parallaxY.value * 0.25).toFixed(2)}px, 0)`,
  };
});

/** 前景圖層（空中怪物與低空霧幕）滑鼠視差行內 transform 樣式 */
const fgParallaxStyle = computed(() => {
  if (prefersReducedMotion.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 0.85).toFixed(2)}px, ${(parallaxY.value * 0.6).toFixed(2)}px, 0)`,
  };
});

// 合併角色群組滑鼠左右微移動視差（丹妮拉＋樓梯群組 < 伊莎貝拉＋欄杆＋喬·戴蒙德群組 < 下方邪教徒與前景觸手；手機端自動歸零確保零跑版）
/** 角色群組 1（丹妮拉＋樓梯）水平視差樣式 */
const danielaLadderParallaxStyle = computed(() => {
  if (prefersReducedMotion.value || !isFinePointer.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 0.38).toFixed(2)}px, 0, 0)`,
  };
});

/** 角色群組 2（伊莎貝拉＋欄杆＋喬・戴蒙德）水平視差樣式 */
const isabellaJoeRailingParallaxStyle = computed(() => {
  if (prefersReducedMotion.value || !isFinePointer.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 0.48).toFixed(2)}px, 0, 0)`,
  };
});

/** 角色群組 3（下方黑袍邪教徒＋前景巨型觸手）雙軸視差樣式 */
const lowerCultistsParallaxStyle = computed(() => {
  if (prefersReducedMotion.value || !isFinePointer.value) return {};
  return {
    transform: `translate3d(${(parallaxX.value * 0.82).toFixed(2)}px, ${(parallaxY.value * 0.42).toFixed(2)}px, 0)`,
  };
});

/** 元件掛載時註冊媒體查詢監聽與全域滑鼠視差事件 */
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

/** 元件卸載時清理所有媒體查詢、滑鼠事件監聽與待執行之 rAF */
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
  <!-- 首頁動態背景主視覺最外層舞台容器（純裝飾用途，對螢幕閱讀器隱藏） -->
  <div
    class="hero-scene"
    :class="{ 'reduced-motion': prefersReducedMotion }"
    aria-hidden="true"
  >
    <!-- 1. 底層背景：嚴格 16:9 舞台確保任何螢幕比例（含直立手機）下所有特效座標與軸心 100% 像素級對齊 -->
    <div class="hero-layer hero-layer-mid" :style="midParallaxStyle">
      <!-- 16:9 等比例對齊舞台容器 -->
      <div class="hero-stage-16x9">
        <!-- 主背景底圖（暗夜城鎮與建築群） -->
        <img
          :src="heroBgSrc"
          alt=""
          class="hero-art-img hero-art-bg"
          decoding="async"
          fetchpriority="high"
        />
        <!-- 去背滿月本體與外擴月光光暈緩慢微光閃爍層（雙層疊加增強暗夜對比） -->
        <img
          :src="heroMoonSrc"
          alt=""
          class="hero-art-img hero-moon-halo"
          decoding="async"
        />
        <img
          :src="heroMoonSrc"
          alt=""
          class="hero-art-img hero-moon-glow"
          decoding="async"
        />
        <!-- 群組層 1（中後）：丹妮拉・雷耶絲＋垂直樓梯合併去背圖（與扳手斧微晃、斧刃刀光同步套用滑鼠左右微移動） -->
        <div class="hero-char-group hero-char-daniela" :style="danielaLadderParallaxStyle">
          <img
            :src="heroDanielaLadderSrc"
            alt=""
            class="hero-art-img hero-char-sprite"
            decoding="async"
          />
          <!-- 丹妮拉扳手斧與斧刃閃光連動微晃子群組 -->
          <div class="hero-axe-group">
            <img
              :src="heroAxeSrc"
              alt=""
              class="hero-art-img hero-axe-sprite"
              decoding="async"
            />
            <img
              :src="heroAxeGlintSrc"
              alt=""
              class="hero-art-img hero-axe-glint"
              decoding="async"
            />
          </div>
        </div>
        <!-- 群組層 2（中前）：伊莎貝拉・巴恩斯＋平台與斜向欄杆＋喬·戴蒙德合併去背圖（與槍口開槍火光同步套用滑鼠左右微移動） -->
        <div class="hero-char-group hero-char-isabella" :style="isabellaJoeRailingParallaxStyle">
          <img
            :src="heroIsabellaJoeRailingSrc"
            alt=""
            class="hero-art-img hero-char-sprite"
            decoding="async"
          />
          <img
            :src="heroMuzzleSrc"
            alt=""
            class="hero-art-img hero-muzzle-flash"
            decoding="async"
          />
        </div>
        <!-- 群組層 3（最前）：畫面下方黑袍邪教徒與前景巨型觸手怪物獨立去背層 -->
        <div class="hero-char-group hero-char-lower" :style="lowerCultistsParallaxStyle">
          <img
            :src="heroLowerCultistsSrc"
            alt=""
            class="hero-art-img hero-char-sprite"
            decoding="async"
          />
        </div>
      </div>
      <!-- 遠景高空捲曲霧氣軌道：緩慢左右來回翻湧，徹底消除中縫線（僅動畫 transform / opacity） -->
      <div class="fog-track fog-track-back">
        <img :src="heroFogSrc" alt="" class="fog-tile" decoding="async" />
      </div>
      <!-- 中景反向捲曲濃霧軌道：上下翻轉素材與遠景交錯蔓延 -->
      <div class="fog-track fog-track-mid">
        <img :src="heroFogSrc" alt="" class="fog-tile fog-tile-flipped" decoding="async" />
      </div>
    </div>

    <!-- 2. 前景動態層：透明去背怪物素材（共用 16:9 舞台對齊）＋前景低空詭譎蔓延霧幕 -->
    <div class="hero-layer hero-layer-fg" :style="fgParallaxStyle">
      <!-- 前景 16:9 對齊舞台（承載空中懸浮怪物圖層） -->
      <div class="hero-stage-16x9">
        <img
          :src="heroMonsterSrc"
          alt=""
          class="hero-art-img hero-monster-sprite winged-horror winged-horror-left"
          decoding="async"
        />
      </div>
      <!-- 前景低空逼近霧幕軌道 -->
      <div class="fog-track fog-track-fore">
        <img :src="heroFogSrc" alt="" class="fog-tile" decoding="async" />
      </div>
    </div>

    <!-- 3. 四週暗角漸層遮罩，確保與頁面文字對比清晰 -->
    <div class="hero-vignette"></div>
  </div>
</template>

<style scoped>
/* Hero 主視覺最外層裁切舞台容器 */
.hero-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #080a10;
  user-select: none;
  /* 隔離版面與重繪邊界，避免手機滾動時整塊合成層閃爍或黑畫面 */
  contain: layout paint;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}

/* 中景與前景視差圖層外框（向外預留 14px 緩衝避免視差位移露邊） */
.hero-layer {
  position: absolute;
  inset: -14px;
  will-change: transform;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

/* 嚴格 16:9 等比例覆蓋舞台（數學等價於 object-fit: cover; object-position: center 18%，
   確保桌機、平板與直立手機上所有百分比 transform-origin 100% 像素級鎖定不偏移） */
.hero-stage-16x9 {
  position: absolute;
  left: 50%;
  top: 18%;
  width: max(100%, calc((100dvh + 32px) * 16 / 9));
  aspect-ratio: 16 / 9;
  min-height: 100%;
  transform: translate3d(-50%, -18%, 0);
  pointer-events: none;
  contain: layout paint;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}

/* 舞台內所有 1920x1080 圖層皆 100% 滿版貼合，零裁切偏移 */
.hero-art-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  display: block;
}

/* 底層暗夜背景微幅增強飽和度與對比度 */
.hero-art-bg {
  filter: saturate(1.04) contrast(1.04);
}

/* 外擴月光光暈層：明顯照映至暗夜天空並緩慢微光閃爍（僅使用 transform / opacity） */
.hero-moon-halo {
  mix-blend-mode: screen;
  transform-origin: 38.2% 21.1%;
  filter: blur(26px) brightness(1.8) saturate(1.25);
  will-change: transform, opacity;
  animation: moonHaloShimmer 5.6s ease-in-out infinite;
}

/* 去背滿月本體微光閃爍層（以滿月圓心為軸心） */
.hero-moon-glow {
  mix-blend-mode: screen;
  transform-origin: 38.2% 21.1%;
  filter: brightness(1.55) drop-shadow(0 0 38px rgba(255, 236, 178, 0.95));
  will-change: transform, opacity;
  animation: moonBreath 4.4s ease-in-out infinite;
}

/* 伊莎貝拉・巴恩斯手槍槍口開槍強光動態層（每 7.6 秒爆發強光模擬開槍） */
.hero-muzzle-flash {
  mix-blend-mode: screen;
  transform-origin: 49.7% 55.2%;
  filter: brightness(1.35) drop-shadow(0 0 24px rgba(255, 196, 88, 0.92));
  will-change: transform, opacity;
  animation: muzzleFlash 7.6s linear infinite;
}

/* 獨立角色去背圖層群組（內含角色本體＋專屬武器特效，共用 16:9 舞台座標確保零偏移） */
.hero-char-group {
  position: absolute;
  inset: 0;
  pointer-events: none;
  will-change: transform;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

/* 角色本體去背圖層層級 */
.hero-char-sprite {
  z-index: 2;
}

/* 丹妮拉・雷耶絲扳手斧＋斧刃閃光同步微晃群組（以手握處 58.23% 19.54% 為軸心） */
.hero-axe-group {
  position: absolute;
  inset: 0;
  transform-origin: 58.23% 19.54%;
  will-change: transform;
  animation: axeSway 3.8s ease-in-out infinite;
  pointer-events: none;
}

/* 丹妮拉扳手斧本體去背圖（停用指標事件） */
.hero-axe-sprite {
  pointer-events: none;
}

/* 丹妮拉・雷耶絲斧刃刀光劍影發光動態層（固定於斧刃 60.0% 16.7% 並跟隨父層同步微晃，每 5.9 秒發光一次） */
.hero-axe-glint {
  mix-blend-mode: screen;
  transform-origin: 60.0% 16.7%;
  filter: brightness(1.35) drop-shadow(0 0 18px rgba(155, 238, 255, 0.92));
  will-change: transform, opacity;
  animation: axeBladeGlint 5.9s linear infinite;
}

/* 去背怪物上下晃動 CSS3 動畫（僅使用 GPU 加速之 transform） */
.hero-monster-sprite {
  will-change: transform;
  transform-origin: 38% 12%;
  animation: monsterBob 4.8s ease-in-out infinite;
}

/* 三層立體詭譎雲霧緩慢左右來回蔓延系統（單張超寬幅無接縫＋上下遮罩羽化，僅使用 transform / opacity） */
.fog-track {
  position: absolute;
  left: -24%;
  width: 148%;
  pointer-events: none;
  mix-blend-mode: screen;
  will-change: transform, opacity;
  /* 強制上下邊緣平滑羽化至完全透明，杜絕任何螢幕比例下出現水平橫線 */
  -webkit-mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    rgba(0, 0, 0, 0.45) 16%,
    #000 32%,
    #000 68%,
    rgba(0, 0, 0, 0.45) 84%,
    transparent 100%
  );
  mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    rgba(0, 0, 0, 0.45) 16%,
    #000 32%,
    #000 68%,
    rgba(0, 0, 0, 0.45) 84%,
    transparent 100%
  );
}

/* 單張雲霧貼圖本體（使用 fill 完整保留上下透明羽化區） */
.fog-tile {
  width: 100%;
  height: 100%;
  /* 改用 fill 完整保留圖片上下透明羽化區，避免 cover 裁切產生水平硬邊 */
  object-fit: fill;
  display: block;
}

/* 雲霧貼圖垂直翻轉變體（供中景霧層打破重複視覺） */
.fog-tile-flipped {
  transform: scaleY(-1);
}

/* 遠景高空幽青冷霧：極緩慢左右來回翻湧（約 45% 濃淡度） */
.fog-track-back {
  top: 0%;
  height: 62%;
  opacity: 0.36;
  filter: saturate(1.14) brightness(0.95);
  animation: fogSwayBack 42s ease-in-out infinite;
}

/* 中景城鎮翻湧濃霧：反向緩慢左右交錯纏繞蔓延 */
.fog-track-mid {
  top: 22%;
  height: 64%;
  opacity: 0.42;
  filter: saturate(1.18) brightness(0.98);
  animation: fogSwayMid 34s ease-in-out infinite;
}

/* 前景低空逼近霧幕：掠過怪物與建築前方，緩慢來回蔓延聚散 */
.fog-track-fore {
  bottom: -8%;
  height: 62%;
  opacity: 0.34;
  filter: saturate(1.2) brightness(1);
  animation: fogSwayFore 28s ease-in-out infinite;
}

/* 手機版專屬雲霧比例、防閃爍與 GPU 降溫優化：
   100% 保留開槍、斧頭晃動、斧刃閃光、濃霧蔓延、月光閃爍五大 CSS3 特效，
   僅降低高耗能高斯模糊與 drop-shadow 濾鏡負載，避免手機滾動閃爍黑屏與發燙 */
@media (max-width: 767px), (pointer: coarse) {
  /* 手機端關閉 will-change 與過渡以降低合成層記憶體與滾動閃爍 */
  .hero-layer,
  .hero-char-group {
    will-change: auto;
    transition: none;
  }

  /* 手機與觸控裝置改採固定 svh 計算舞台尺寸，徹底避免下滑收合網址列造成背景圖突然放大跳動 */
  .hero-stage-16x9 {
    width: max(100%, calc((100svh + 32px) * 16 / 9));
  }

  /* 手機端降低滿月外擴光暈模糊半徑以節省 GPU */
  .hero-moon-halo {
    filter: blur(10px) brightness(1.5);
  }

  /* 手機端移除滿月 drop-shadow 僅保留亮度提升 */
  .hero-moon-glow {
    filter: brightness(1.42);
  }

  /* 手機端移除槍口火光與斧刃刀光 drop-shadow 僅保留亮度 */
  .hero-muzzle-flash,
  .hero-axe-glint {
    filter: brightness(1.3);
  }

  /* 手機直立視窗加寬霧氣軌道寬度並停用額外濾鏡 */
  .fog-track {
    left: -60%;
    width: 220%;
    filter: none;
  }

  /* 手機端遠景霧層垂直位置與高度微調 */
  .fog-track-back {
    top: 4%;
    height: 46%;
  }

  /* 手機端中景霧層垂直位置與高度微調 */
  .fog-track-mid {
    top: 20%;
    height: 50%;
  }

  /* 手機端前景霧層垂直位置與高度微調 */
  .fog-track-fore {
    top: 34%;
    bottom: auto;
    height: 48%;
  }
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

/* 四週暗角漸層遮罩（左右與上方維持原本深暗氛圍，僅調淡正下方使下方邪教徒與觸手怪物清晰可辨） */
.hero-vignette {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(
      90deg,
      rgba(6, 8, 12, 0.86) 0%,
      rgba(7, 9, 14, 0.38) 16%,
      transparent 32%,
      transparent 68%,
      rgba(7, 9, 14, 0.38) 84%,
      rgba(6, 8, 12, 0.86) 100%
    ),
    linear-gradient(
      180deg,
      rgba(8, 10, 16, 0.64) 0%,
      rgba(7, 9, 14, 0.24) 14%,
      transparent 26%,
      transparent 84%,
      rgba(11, 17, 18, 0.46) 100%
    );
}

/* 外擴月光光暈緩慢微光閃爍（嚴格限定 transform 與 opacity） */
@keyframes moonHaloShimmer {
  0%, 100% {
    opacity: 0.22;
    transform: scale(0.95);
  }
  28% {
    opacity: 0.96;
    transform: scale(1.16);
  }
  44% {
    opacity: 0.52;
    transform: scale(1.04);
  }
  66% {
    opacity: 1;
    transform: scale(1.2);
  }
  84% {
    opacity: 0.42;
    transform: scale(1.01);
  }
}

/* 滿月本體微光閃爍（嚴格限定 transform 與 opacity） */
@keyframes moonBreath {
  0%, 100% {
    opacity: 0.12;
    transform: scale(0.985);
  }
  35% {
    opacity: 0.88;
    transform: scale(1.03);
  }
  58% {
    opacity: 0.42;
    transform: scale(1);
  }
  78% {
    opacity: 0.96;
    transform: scale(1.04);
  }
}

/* 槍口開槍強光模擬（每 7.6 秒瞬間爆發強光與快速餘光閃爍，嚴格限定 transform 與 opacity） */
@keyframes muzzleFlash {
  0%, 62%, 71%, 100% {
    opacity: 0;
    transform: scale(0.75);
  }
  63.5% {
    opacity: 1;
    transform: scale(1.16);
  }
  65.2% {
    opacity: 0.28;
    transform: scale(0.92);
  }
  66.8% {
    opacity: 0.92;
    transform: scale(1.1);
  }
  69% {
    opacity: 0.18;
    transform: scale(0.88);
  }
}

/* 丹妮拉斧頭微晃動效（嚴格限定 transform） */
@keyframes axeSway {
  0%, 100% {
    transform: rotate(-2.2deg) translate3d(0, 0, 0);
  }
  50% {
    transform: rotate(2.8deg) translate3d(1px, -1.5px, 0);
  }
}

/* 丹妮拉斧刃刀光劍影週期發光（5.9s 週期，與 7.6s 開槍自然錯開或同步攻擊，嚴格限定 transform 與 opacity） */
@keyframes axeBladeGlint {
  0%, 44%, 56%, 100% {
    opacity: 0;
    transform: scale(0.72) rotate(-10deg);
  }
  47% {
    opacity: 0.98;
    transform: scale(1.16) rotate(2deg);
  }
  49.5% {
    opacity: 0.42;
    transform: scale(0.94) rotate(7deg);
  }
  51.5% {
    opacity: 0.88;
    transform: scale(1.1) rotate(11deg);
  }
  54% {
    opacity: 0.16;
    transform: scale(0.86) rotate(14deg);
  }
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

/* 三層詭譎雲霧緩慢左右來回蔓延動畫（單張超寬幅＋約 45% 中濃霧氣，邊界永不進入畫面，嚴格限定 transform 與 opacity） */
@keyframes fogSwayBack {
  0%, 100% {
    opacity: 0.24;
    transform: translate3d(-10%, 0, 0) scale(1);
  }
  25% {
    opacity: 0.45;
    transform: translate3d(0%, -10px, 0) scale(1.04);
  }
  50% {
    opacity: 0.3;
    transform: translate3d(10%, 6px, 0) scale(1.01);
  }
  75% {
    opacity: 0.48;
    transform: translate3d(0%, -8px, 0) scale(1.05);
  }
}

/* 中景城鎮濃霧反向左右蔓延關鍵影格（嚴格限定 transform 與 opacity） */
@keyframes fogSwayMid {
  0%, 100% {
    opacity: 0.3;
    transform: translate3d(11%, 4px, 0) scale(1.02);
  }
  25% {
    opacity: 0.54;
    transform: translate3d(0%, -12px, 0) scale(1.05);
  }
  50% {
    opacity: 0.36;
    transform: translate3d(-11%, 8px, 0) scale(1.01);
  }
  75% {
    opacity: 0.56;
    transform: translate3d(0%, -8px, 0) scale(1.04);
  }
}

/* 前景低空霧幕左右聚散蔓延關鍵影格（嚴格限定 transform 與 opacity） */
@keyframes fogSwayFore {
  0%, 100% {
    opacity: 0.22;
    transform: translate3d(-11%, 8px, 0) scale(1);
  }
  25% {
    opacity: 0.42;
    transform: translate3d(0%, -10px, 0) scale(1.05);
  }
  50% {
    opacity: 0.28;
    transform: translate3d(11%, 6px, 0) scale(1.02);
  }
  75% {
    opacity: 0.4;
    transform: translate3d(0%, -8px, 0) scale(1.06);
  }
}

/* 微光餘燼粒子上飄淡出關鍵影格（嚴格限定 transform 與 opacity） */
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

/* 無障礙動態減弱（JS 偵測 class）：立即停用所有晃動、月光閃爍、槍口火光、霧氣與滑鼠視差 */
.hero-scene.reduced-motion .hero-layer,
.hero-scene.reduced-motion .hero-moon-halo,
.hero-scene.reduced-motion .hero-moon-glow,
.hero-scene.reduced-motion .hero-muzzle-flash,
.hero-scene.reduced-motion .hero-axe-group,
.hero-scene.reduced-motion .hero-axe-sprite,
.hero-scene.reduced-motion .hero-axe-glint,
.hero-scene.reduced-motion .hero-monster-sprite,
.hero-scene.reduced-motion .fog-track,
.hero-scene.reduced-motion .ember-particle {
  animation: none !important;
  transition: none !important;
}

/* 無障礙動態減弱（class）：歸零所有圖層與角色位移變形 */
.hero-scene.reduced-motion .hero-layer,
.hero-scene.reduced-motion .hero-moon-halo,
.hero-scene.reduced-motion .hero-moon-glow,
.hero-scene.reduced-motion .hero-muzzle-flash,
.hero-scene.reduced-motion .hero-axe-group,
.hero-scene.reduced-motion .hero-axe-sprite,
.hero-scene.reduced-motion .hero-axe-glint,
.hero-scene.reduced-motion .hero-monster-sprite,
.hero-scene.reduced-motion .fog-track {
  transform: none !important;
}

/* 無障礙動態減弱（class）：隱藏瞬間強光特效（槍口火光與斧刃閃光） */
.hero-scene.reduced-motion .hero-muzzle-flash,
.hero-scene.reduced-motion .hero-axe-glint {
  opacity: 0 !important;
}

/* 無障礙動態減弱（class）：固定滿月光暈靜態柔和透明度 */
.hero-scene.reduced-motion .hero-moon-halo,
.hero-scene.reduced-motion .hero-moon-glow {
  opacity: 0.25;
}

/* 無障礙動態減弱（class）：固定雲霧靜態透明度 */
.hero-scene.reduced-motion .fog-track {
  opacity: 0.3;
}

/* 無障礙動態減弱（class）：固定餘燼靜態透明度 */
.hero-scene.reduced-motion .ember-particle {
  opacity: 0.35;
}

/* 無障礙動態減弱（系統媒體查詢降級備援）：與 .reduced-motion 維持完全一致之靜態呈現 */
@media (prefers-reduced-motion: reduce) {
  /* 停用所有裝飾圖層的 CSS 動畫與過渡 */
  .hero-layer,
  .hero-moon-halo,
  .hero-moon-glow,
  .hero-muzzle-flash,
  .hero-axe-group,
  .hero-axe-sprite,
  .hero-axe-glint,
  .hero-monster-sprite,
  .fog-track,
  .ember-particle {
    animation: none !important;
    transition: none !important;
  }

  /* 歸零所有裝飾圖層的 transform 位移與縮放 */
  .hero-layer,
  .hero-moon-halo,
  .hero-moon-glow,
  .hero-muzzle-flash,
  .hero-axe-group,
  .hero-axe-sprite,
  .hero-axe-glint,
  .hero-monster-sprite,
  .fog-track {
    transform: none !important;
  }

  /* 隱藏槍口開槍強光與斧刃刀光 */
  .hero-muzzle-flash,
  .hero-axe-glint {
    opacity: 0 !important;
  }

  /* 固定滿月靜態微光透明度 */
  .hero-moon-halo,
  .hero-moon-glow {
    opacity: 0.25;
  }

  /* 固定雲霧靜態透明度 */
  .fog-track {
    opacity: 0.3;
  }

  /* 固定餘燼粒子靜態透明度 */
  .ember-particle {
    opacity: 0.35;
  }
}
</style>
