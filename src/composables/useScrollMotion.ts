/**
 * @file 頁面捲動動態特效控制器（GSAP + ScrollTrigger）
 * 依據 HTML data-* 屬性（data-motion、data-parallax、data-scrub、data-countup）
 * 驅動隨機方向發牌進場、標題逐行淡入、數值滾動計數與視差動態；
 * 於手機或觸控裝置自動停用 scrub 與 parallax，徹底防止 HeroScene 閃爍黑畫面與發燙。
 */
import { nextTick, onMounted, onUnmounted, type Ref } from 'vue';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * 判斷目前使用者是否啟用「減少動態效果」無障礙偏好
 */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * 判斷是否為窄螢幕手機或觸控裝置（停用高耗能 scrub 滾輪視差以防閃爍黑畫面與發燙）
 */
function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return window.innerWidth < 768 || coarse;
}

/**
 * 將純文字標題拆分為逐字 span（僅執行一次，保留 aria-label 供螢幕閱讀器朗讀）
 */
function splitChars(el: HTMLElement): HTMLElement[] {
  if (el.dataset.splitDone === '1') {
    return Array.from(el.querySelectorAll<HTMLElement>('.motion-char'));
  }
  // 僅拆分純文字節點組成的標題，避免破壞內嵌圖示或子元件
  if (el.children.length > 0) return [];
  const text = el.textContent ?? '';
  if (!text.trim()) return [];

  el.setAttribute('aria-label', text.trim());
  el.textContent = '';
  const chars: HTMLElement[] = [];
  for (const ch of text.trim()) {
    const span = document.createElement('span');
    span.setAttribute('aria-hidden', 'true');
    if (ch === ' ') {
      span.className = 'motion-char-space';
    } else {
      span.className = 'motion-char';
      span.textContent = ch;
      chars.push(span);
    }
    el.appendChild(span);
  }
  el.dataset.splitDone = '1';
  return chars;
}

/** 數字跳動計數：直接寫入既有文字節點，確保 Vue 之後的響應式更新仍可正常覆寫 */
function countUp(el: HTMLElement): void {
  const node = el.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return;
  const raw = (node.nodeValue ?? '').trim();
  if (!/^\d+$/.test(raw)) return;
  const target = Number(raw);
  if (target <= 0) return;
  const proxy = { v: 0 };
  node.nodeValue = '0';
  gsap.to(proxy, {
    v: target,
    duration: Math.min(1.8, 0.6 + target / 400),
    ease: 'power2.out',
    onUpdate: () => {
      node.nodeValue = String(Math.round(proxy.v));
    },
    onComplete: () => {
      // 動畫期間若 Vue 已更新為新值，保留最新值不覆蓋
      if (node.nodeValue === String(Math.round(proxy.v))) node.nodeValue = String(target);
    },
  });
}

/**
 * 隨機自頁面 5 個方向抽取進場起點位移（左方、右方、左下方、右下方、下方）
 */
function pickRandomFiveWayOffset(mobile: boolean): { x: number; y: number; rot: number } {
  const h = mobile ? 46 : 110;
  const v = mobile ? 56 : 92;
  const dirs: Array<{ x: number; y: number; rot: number }> = [
    { x: -h, y: 0, rot: -6 },         // 左方
    { x: h, y: 0, rot: 6 },           // 右方
    { x: -h * 0.82, y: v, rot: -8 },  // 左下方
    { x: h * 0.82, y: v, rot: 8 },    // 右下方
    { x: 0, y: v, rot: 0 },           // 下方
  ];
  const picked = dirs[Math.floor(Math.random() * dirs.length)];
  return mobile ? { ...picked, rot: picked.rot * 0.35 } : picked;
}

/**
 * 全站共用 GSAP + ScrollTrigger 捲動動效 Composable（各頁依區塊特性套用不同效果）
 *
 * 宣告式標記（僅動畫 GPU 加速的 transform / opacity）：
 * - `text-group` / `text-line`：逐行上浮淡入
 * - `split-chars`：標題逐字 3D 翻起浮現
 * - `card-fly-group` / `card-fly`：卡片自畫面外左／下／右錯落飛入
 * - `deal-group` / `deal-card`：自牌堆中央「發牌」般旋轉散開至定位
 * - `flip-group` / `flip-card`：卡片沿上緣 3D 翻轉落下
 * - `panel-rise`：面板立體浮現，內部子元素再依序上浮
 * - `card-batch`：長列表分批交錯浮入（含微幅旋轉）
 * - `fade-up` / `slide-left` / `slide-right` / `zoom-in`：單一區塊進場
 * - `data-parallax="N"`：隨捲動速度差位移（scrub）
 * - `data-scrub="hero-rise|hero-sink|hero-zoom|scale-in"`：與捲動進度綁定的連續動畫
 * - `data-countup`：數字自 0 跳動計數
 */
export function useScrollMotion(containerRef: Ref<HTMLElement | null>) {
  let ctx: gsap.Context | null = null;

  function setupAnimations(): void {
    const root = containerRef.value;
    if (!root || prefersReducedMotion()) return;

    if (ctx) {
      ctx.revert();
      ctx = null;
    }

    const mobile = isMobileViewport();
    const q = <T extends HTMLElement = HTMLElement>(sel: string): T[] =>
      Array.from(root.querySelectorAll<T>(sel));

    ctx = gsap.context(() => {
      // 1. 文字逐行淡入
      for (const group of q('[data-motion="text-group"]')) {
        const lines = Array.from(group.querySelectorAll<HTMLElement>('[data-motion="text-line"]'));
        if (lines.length === 0) continue;
        gsap.fromTo(
          lines,
          { y: 28, opacity: 0, skewY: 2 },
          {
            y: 0,
            opacity: 1,
            skewY: 0,
            duration: 0.75,
            stagger: 0.11,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: { trigger: group, start: 'top 88%', once: true },
          },
        );
      }

      // 2. 標題逐字 3D 翻起
      for (const title of q('[data-motion="split-chars"]')) {
        const chars = splitChars(title);
        if (chars.length === 0) continue;
        gsap.fromTo(
          chars,
          { yPercent: 80, rotationX: -80, opacity: 0, transformOrigin: '50% 100%', transformPerspective: 600 },
          {
            yPercent: 0,
            rotationX: 0,
            opacity: 1,
            duration: 0.7,
            stagger: { each: 0.035, from: 'start' },
            ease: 'back.out(1.6)',
            clearProps: 'transform,opacity',
            scrollTrigger: { trigger: title, start: 'top 90%', once: true },
          },
        );
      }

      // 3. 卡片自頁面 5 方向（左／右／左下／右下／下）隨機錯落飛入
      for (const group of q('[data-motion="card-fly-group"]')) {
        const cards = Array.from(group.querySelectorAll<HTMLElement>('[data-motion="card-fly"]'));
        cards.forEach((card, idx) => {
          const dir = pickRandomFiveWayOffset(mobile);
          gsap.fromTo(
            card,
            {
              x: dir.x,
              y: dir.y,
              rotation: dir.rot,
              scale: 0.9,
              opacity: 0,
            },
            {
              x: 0,
              y: 0,
              rotation: 0,
              scale: 1,
              opacity: 1,
              duration: 0.82,
              delay: mobile ? 0 : (idx % 3) * 0.08,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
              scrollTrigger: { trigger: card, start: 'top 92%', once: true },
            },
          );
        });
      }

      // 4. 發牌散開（隨機自頁面左／右／左下／右下／下方 5 方向旋轉飛入各自定位）
      for (const group of q('[data-motion="deal-group"]')) {
        const cards = Array.from(group.querySelectorAll<HTMLElement>('[data-motion="deal-card"]'));
        if (cards.length === 0) continue;
        const tl = gsap.timeline({
          scrollTrigger: { trigger: group, start: 'top 84%', once: true },
        });
        cards.forEach((card, idx) => {
          const dir = pickRandomFiveWayOffset(mobile);
          tl.fromTo(
            card,
            {
              x: dir.x * 1.15,
              y: dir.y * 1.1,
              rotation: dir.rot * 1.5,
              scale: 0.78,
              opacity: 0,
            },
            {
              x: 0,
              y: 0,
              rotation: 0,
              scale: 1,
              opacity: 1,
              duration: 0.82,
              ease: 'back.out(1.28)',
              clearProps: 'transform,opacity',
            },
            idx * 0.08,
          );
        });
      }

      // 5. 3D 翻轉落下
      for (const group of q('[data-motion="flip-group"]')) {
        const cards = Array.from(group.querySelectorAll<HTMLElement>('[data-motion="flip-card"]'));
        if (cards.length === 0) continue;
        gsap.fromTo(
          cards,
          { rotationX: -72, y: 30, opacity: 0, transformOrigin: '50% 0%', transformPerspective: 1000 },
          {
            rotationX: 0,
            y: 0,
            opacity: 1,
            duration: 0.9,
            stagger: 0.14,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: { trigger: group, start: 'top 86%', once: true },
          },
        );
      }

      // 6. 面板立體浮現 ＋ 內部子元素依序上浮
      for (const panel of q('[data-motion="panel-rise"]')) {
        const children = Array.from(panel.children).filter(
          (c): c is HTMLElement => c instanceof HTMLElement && !c.dataset.motion,
        );
        const tl = gsap.timeline({
          scrollTrigger: { trigger: panel, start: 'top 90%', once: true },
        });
        tl.fromTo(
          panel,
          { y: 44, scale: 0.97, opacity: 0, transformPerspective: 1200, rotationX: 6 },
          { y: 0, scale: 1, rotationX: 0, opacity: 1, duration: 0.75, ease: 'power3.out', clearProps: 'transform,opacity' },
        );
        if (children.length > 0) {
          tl.fromTo(
            children,
            { y: 16, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.5, stagger: 0.07, ease: 'power2.out', clearProps: 'transform,opacity' },
            0.2,
          );
        }
      }

      // 7. 單一區塊進場（fade-up / slide-left / slide-right / zoom-in）
      const singlePresets: Record<string, gsap.TweenVars> = {
        'fade-up': { y: 30 },
        'slide-left': { x: mobile ? 0 : -60, y: mobile ? 24 : 0 },
        'slide-right': { x: mobile ? 0 : 60, y: mobile ? 24 : 0 },
        'zoom-in': { scale: 0.88 },
      };
      for (const [type, fromVars] of Object.entries(singlePresets)) {
        for (const el of q(`[data-motion="${type}"]`)) {
          gsap.fromTo(
            el,
            { ...fromVars, opacity: 0 },
            {
              x: 0,
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.75,
              ease: type === 'zoom-in' ? 'back.out(1.5)' : 'power3.out',
              clearProps: 'transform,opacity',
              scrollTrigger: { trigger: el, start: 'top 92%', once: true },
            },
          );
        }
      }

      // 8. 長列表分批浮入（首屏立即交錯、視窗外隨捲動分批，隨機自 5 方向飛入）
      const batchCards = q('[data-motion="card-batch"]');
      if (batchCards.length > 0) {
        const foldY = window.innerHeight * 0.96;
        const inView: HTMLElement[] = [];
        const below: HTMLElement[] = [];
        for (const card of batchCards) {
          (card.getBoundingClientRect().top < foldY ? inView : below).push(card);
        }
        const fromVars = (): gsap.TweenVars => {
          const dir = pickRandomFiveWayOffset(mobile);
          return {
            x: dir.x * 0.65,
            y: dir.y * 0.65,
            rotation: dir.rot * 0.6,
            scale: 0.93,
            opacity: 0,
          };
        };
        const toVars: gsap.TweenVars = {
          x: 0,
          y: 0,
          rotation: 0,
          scale: 1,
          opacity: 1,
          duration: 0.56,
          ease: 'back.out(1.25)',
          clearProps: 'transform,opacity',
        };

        if (inView.length > 0) {
          inView.forEach((card) => gsap.set(card, fromVars()));
          gsap.to(inView, { ...toVars, stagger: 0.04 });
        }
        if (below.length > 0) {
          below.forEach((card) => gsap.set(card, fromVars()));
          ScrollTrigger.batch(below, {
            start: 'top 96%',
            once: true,
            onEnter: (batch) => {
              gsap.to(batch, { ...toVars, stagger: 0.05, overwrite: true });
            },
          });
        }
      }

      // 9. 速度差視差（隨捲動連續位移；手機／觸控裝置停用以避免掉幀與發燙）
      if (!mobile) {
        for (const el of q('[data-parallax]')) {
          const speed = Number(el.dataset.parallax || 40);
          gsap.fromTo(
            el,
            { y: speed },
            {
              y: -speed,
              ease: 'none',
              scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
            },
          );
        }
      }

      // 10. 與捲動進度綁定的連續動畫（手機／觸控裝置停用 HeroScene 的 GSAP scrub，僅保留 CSS3 開槍／斧頭／濃霧／月光特效，徹底避免閃爍跳動與黑畫面）
      if (!mobile) {
        for (const el of q('[data-scrub]')) {
          const preset = el.dataset.scrub;
          const section = el.closest('section') ?? el;
          const heroTrigger: ScrollTrigger.Vars = {
            trigger: section,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          };
          if (preset === 'hero-rise') {
            gsap.to(el, { y: -140, scale: 0.9, opacity: 0, ease: 'none', scrollTrigger: heroTrigger });
          } else if (preset === 'hero-sink') {
            gsap.to(el, { y: 90, opacity: 0, ease: 'none', scrollTrigger: heroTrigger });
          } else if (preset === 'hero-zoom') {
            gsap.to(el, { scale: 1.14, yPercent: 8, opacity: 0.55, ease: 'none', scrollTrigger: heroTrigger });
          } else if (preset === 'scale-in') {
            gsap.fromTo(
              el,
              { scale: 0.9, opacity: 0.35 },
              {
                scale: 1,
                opacity: 1,
                ease: 'none',
                scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 60%', scrub: 0.5 },
              },
            );
          }
        }
      }

      // 11. 數字跳動計數
      for (const el of q('[data-countup]')) {
        ScrollTrigger.create({
          trigger: el,
          start: 'top 95%',
          once: true,
          onEnter: () => countUp(el),
        });
      }
    }, root);

    ScrollTrigger.refresh();
  }

  /** 動態列表（篩選／排序／分頁切換）後重新綁定捲動觸發器 */
  async function refreshMotion(): Promise<void> {
    await nextTick();
    setupAnimations();
  }

  onMounted(() => {
    void nextTick().then(() => {
      setupAnimations();
    });
  });

  onUnmounted(() => {
    if (ctx) {
      ctx.revert();
      ctx = null;
    }
  });

  return {
    refreshMotion,
  };
}

/**
 * 互動回饋小工具：數值變動彈跳、受傷震動、抽出混亂標記翻轉等即時事件動畫
 */
export const motionFx = {
  /** 數值變動時彈跳放大 */
  bump(el: Element | null | undefined, strength = 1.32): void {
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(
      el,
      { scale: strength },
      { scale: 1, duration: 0.55, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' },
    );
  },
  /** 受傷／失敗時左右震動 */
  shake(el: Element | null | undefined, intensity = 8): void {
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(
      el,
      { x: 0 },
      {
        keyframes: [
          { x: -intensity },
          { x: intensity },
          { x: -intensity * 0.6 },
          { x: intensity * 0.6 },
          { x: 0 },
        ],
        duration: 0.42,
        ease: 'power1.inOut',
        clearProps: 'transform',
      },
    );
  },
  /** 混亂標記自袋中翻轉彈出 */
  tokenReveal(el: Element | null | undefined): void {
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(
      el,
      { y: -60, rotationY: 540, scale: 0.3, opacity: 0, transformPerspective: 800 },
      {
        y: 0,
        rotationY: 0,
        scale: 1,
        opacity: 1,
        duration: 0.85,
        ease: 'back.out(1.8)',
        clearProps: 'transform,opacity',
      },
    );
  },
  /** 光暈脈衝（如抽到舊印標記） */
  glowPulse(el: Element | null | undefined): void {
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(
      el,
      { scale: 1 },
      { keyframes: [{ scale: 1.12 }, { scale: 0.98 }, { scale: 1 }], duration: 0.6, ease: 'power2.out', clearProps: 'transform' },
    );
  },
};
