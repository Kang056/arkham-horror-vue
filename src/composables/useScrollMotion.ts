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
 * 判斷是否為窄螢幕手機裝置（縮小橫向飛入位移以避免畫面晃動）
 */
function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768;
}

/**
 * 全站共用 GSAP + ScrollTrigger 捲動進場動效 Composable
 *
 * 支援宣告式標記（僅動畫 GPU 加速的 transform / opacity）：
 * - `data-motion="text-group"`：群組內 `[data-motion="text-line"]` 隨捲動逐行淡入浮現
 * - `data-motion="card-fly-group"`：群組內 `[data-motion="card-fly"]` 卡片自畫面外錯落飛入排版位置
 * - `data-motion="panel-rise"`：獨立區塊面板隨捲動由下方立體浮現
 * - `data-motion="card-batch"`：長列表卡片使用 ScrollTrigger.batch 隨捲動分批交錯浮入
 */
export function useScrollMotion(containerRef: Ref<HTMLElement | null>) {
  let ctx: gsap.Context | null = null;

  function setupAnimations(): void {
    const root = containerRef.value;
    if (!root || prefersReducedMotion()) return;

    // 清除舊有實例，避免篩選／路由切換後重複綁定
    if (ctx) {
      ctx.revert();
      ctx = null;
    }

    const mobile = isMobileViewport();

    ctx = gsap.context(() => {
      // 1. 文字逐行淡入（Apple 風格：眉標 → 主標 → 副標依序上浮浮現）
      const textGroups = Array.from(root.querySelectorAll<HTMLElement>('[data-motion="text-group"]'));
      for (const group of textGroups) {
        const lines = Array.from(group.querySelectorAll<HTMLElement>('[data-motion="text-line"]'));
        if (lines.length === 0) continue;

        gsap.fromTo(
          lines,
          { y: 26, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.72,
            stagger: 0.1,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: group,
              start: 'top 88%',
              once: true,
            },
          },
        );
      }

      // 2. 卡片自頁面之外錯落飛入定位（桌機採左／下／右交錯飛入，手機採流暢由下上浮）
      const flyGroups = Array.from(root.querySelectorAll<HTMLElement>('[data-motion="card-fly-group"]'));
      for (const group of flyGroups) {
        const cards = Array.from(group.querySelectorAll<HTMLElement>('[data-motion="card-fly"]'));
        if (cards.length === 0) continue;

        cards.forEach((card, idx) => {
          const mod = idx % 3;
          const fromX = mobile ? 0 : mod === 0 ? -56 : mod === 2 ? 56 : 0;
          const fromY = mobile ? 40 : mod === 1 ? 52 : 28;

          gsap.fromTo(
            card,
            {
              x: fromX,
              y: fromY,
              scale: 0.94,
              opacity: 0,
            },
            {
              x: 0,
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.75,
              delay: mobile ? 0 : (idx % 3) * 0.08,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: card,
                start: 'top 90%',
                once: true,
              },
            },
          );
        });
      }

      // 3. 大型功能面板立體上浮進場
      const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-motion="panel-rise"]'));
      for (const panel of panels) {
        gsap.fromTo(
          panel,
          { y: 36, scale: 0.985, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.7,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: panel,
              start: 'top 90%',
              once: true,
            },
          },
        );
      }

      // 4. 長列表卡片（如 359 張卡牌圖鑑）採首屏立即交錯浮入 + 視窗外 ScrollTrigger.batch 隨捲動分批插入
      const batchCards = Array.from(root.querySelectorAll<HTMLElement>('[data-motion="card-batch"]'));
      if (batchCards.length > 0) {
        const foldY = (typeof window !== 'undefined' ? window.innerHeight : 900) * 0.96;
        const inViewCards: HTMLElement[] = [];
        const belowFoldCards: HTMLElement[] = [];

        for (const card of batchCards) {
          const rect = card.getBoundingClientRect();
          if (rect.top < foldY) {
            inViewCards.push(card);
          } else {
            belowFoldCards.push(card);
          }
        }

        if (inViewCards.length > 0) {
          gsap.fromTo(
            inViewCards,
            { y: 28, scale: 0.96, opacity: 0 },
            {
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.52,
              stagger: 0.04,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
            },
          );
        }

        if (belowFoldCards.length > 0) {
          gsap.set(belowFoldCards, { y: 36, scale: 0.96, opacity: 0 });
          ScrollTrigger.batch(belowFoldCards, {
            start: 'top 95%',
            once: true,
            onEnter: (batch) => {
              gsap.to(batch, {
                y: 0,
                scale: 1,
                opacity: 1,
                duration: 0.55,
                stagger: 0.045,
                ease: 'power3.out',
                overwrite: true,
                clearProps: 'transform,opacity',
              });
            },
          });
        }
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
