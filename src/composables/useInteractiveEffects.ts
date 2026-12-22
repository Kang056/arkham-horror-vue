/**
 * @file 全站游標互動與畫面觸發特效控制器（GSAP + 事件委派）
 * 負責桌面精細指標裝置的提燈游標餘燼追蹤（首頁 HeroScene 觸發深色強火力模式）、
 * 磁吸按鈕、卡片 3D 傾斜光澤、點擊波紋與頂部捲動閱讀進度條；
 * 在行動裝置或 prefers-reduced-motion 模式下自動停用高耗能互動。
 */
import { nextTick, onMounted, onUnmounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/** 磁吸按鈕：滑鼠靠近時按鈕被游標輕微吸引 */
const MAGNETIC_SELECTOR = [
  '.ui-btn',
  '.ui-modal-trigger-btn',
  '.cta-btn',
  '.share-btn-primary',
  '.share-btn-secondary',
  '.ui-fs-close',
  '[data-magnetic]',
].join(', ');

/** 3D 傾斜＋光澤卡片：依滑鼠位置立體翻轉並映出提燈反光 */
const TILT_SELECTOR = [
  '[data-tilt]',
  '.card-item',
  '.feature-card',
  '.expansion-card',
  '.deck-inv-card',
  '.token-manage-card',
  '.symbol-odds-card',
  '.bucket-card',
  '.vital-card',
  '.economy-box',
  '.symbol-card',
  '.drawn-token-card',
].join(', ');

/** 游標光圈放大的互動目標 */
const HOVER_TARGET_SELECTOR = 'a, button, [role="button"], select, label, input[type="checkbox"]';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function createLayer(className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  return el;
}

/**
 * 全站滑鼠互動與畫面觸發特效引擎（於 App.vue 單次掛載）
 *
 * 1. 頂部捲動進度條（滾輪／手指滑動即時同步）
 * 2. 導覽列「往下捲隱藏、往上捲浮現」
 * 3. 克蘇魯提燈光暈（桌機游標跟隨柔光）＋游標光圈（懸停互動元素放大）
 * 4. 磁吸按鈕（Magnetic Button）
 * 5. 卡片 3D 傾斜＋提燈反光（事件委派，359 張卡牌零額外監聽）
 * 6. 首頁 Hero 游標餘燼拖尾
 * 7. 點擊／觸控「古神印記」擴散波紋（桌機與手機皆有）
 * 8. 頁尾區塊捲動浮現
 *
 * 全程僅動畫 transform 與 opacity，並於 prefers-reduced-motion 時完全停用。
 */
export function useInteractiveEffects(): void {
  const route = useRoute();
  const cleanups: Array<() => void> = [];
  let footerTrigger: ScrollTrigger | null = null;

  function setupFooterReveal(): void {
    footerTrigger?.kill();
    footerTrigger = null;
    const footer = document.querySelector<HTMLElement>('.site-footer');
    if (!footer) return;
    const parts = Array.from(footer.querySelectorAll<HTMLElement>('.site-footer-inner > *'));
    if (parts.length === 0) return;
    gsap.set(parts, { y: 22, opacity: 0 });
    footerTrigger = ScrollTrigger.create({
      trigger: footer,
      start: 'top 96%',
      onEnter: () => {
        gsap.to(parts, { y: 0, opacity: 1, duration: 0.7, stagger: 0.1, ease: 'power3.out', overwrite: true });
      },
      onLeaveBack: () => {
        gsap.to(parts, { y: 22, opacity: 0, duration: 0.3, overwrite: true });
      },
    });
  }

  function init(): void {
    const fine = isFinePointer();

    // 1. 頂部捲動進度條
    const progress = createLayer('motion-progress');
    const setProgress = gsap.quickSetter(progress, 'scaleX');
    let progressRaf: number | null = null;

    // 2. 導覽列隱藏／浮現
    let lastY = window.scrollY;
    let navHidden = false;

    function onScroll(): void {
      if (progressRaf === null) {
        progressRaf = requestAnimationFrame(() => {
          progressRaf = null;
          const max = document.documentElement.scrollHeight - window.innerHeight;
          setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
        });
      }

      const y = window.scrollY;
      const nav = document.querySelector<HTMLElement>('.site-navbar');
      if (nav && !document.body.classList.contains('nav-drawer-open')) {
        const goingDown = y > lastY + 4;
        const goingUp = y < lastY - 4;
        if (goingDown && y > 140 && !navHidden) {
          navHidden = true;
          gsap.to(nav, { yPercent: -120, duration: 0.42, ease: 'power3.out' });
        } else if ((goingUp || y < 80) && navHidden) {
          navHidden = false;
          gsap.to(nav, { yPercent: 0, duration: 0.45, ease: 'power3.out' });
        }
      }
      lastY = y;
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    cleanups.push(() => {
      window.removeEventListener('scroll', onScroll);
      progress.remove();
    });

    // 7. 點擊／觸控古神印記擴散波紋
    function onPointerDown(e: PointerEvent): void {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;
      const ring = createLayer('motion-sigil-ring');
      gsap.set(ring, { x: e.clientX, y: e.clientY, xPercent: -50, yPercent: -50, scale: 0.2, opacity: 0.75 });
      gsap.to(ring, {
        scale: 2.6,
        opacity: 0,
        rotation: 50,
        duration: 0.7,
        ease: 'power2.out',
        onComplete: () => ring.remove(),
      });
      if (cursorRing) {
        gsap.fromTo(cursorRing, { scale: 0.7 }, { scale: ringScale, duration: 0.4, ease: 'back.out(3)' });
      }
    }
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    cleanups.push(() => window.removeEventListener('pointerdown', onPointerDown));

    // 8. 滿版彈窗開啟動效：標題列下滑、內容區塊隨機自左／右／左下／右下／下方 5 方向進場（桌機與手機皆套用）
    const MODAL_SELECTOR = '.ui-fullscreen-modal, .modal-backdrop.open, .symbol-zoom-overlay';
    let modalRaf: number | null = null;

    function pickModalEntryOffset(mobile: boolean): { x: number; y: number } {
      const h = mobile ? 44 : 88;
      const v = mobile ? 52 : 76;
      const dirs: Array<{ x: number; y: number }> = [
        { x: -h, y: 0 },      // 左方
        { x: h, y: 0 },       // 右方
        { x: -h * 0.8, y: v }, // 左下方
        { x: h * 0.8, y: v },  // 右下方
        { x: 0, y: v },        // 下方
      ];
      return dirs[Math.floor(Math.random() * dirs.length)];
    }

    function animateModal(modal: HTMLElement): void {
      const mobile = window.innerWidth < 768;
      const header = modal.querySelector<HTMLElement>('.ui-fs-header, .modal-header, .symbol-zoom-topbar');
      const footer = modal.querySelector<HTMLElement>('.ui-fs-footer');
      const blocks = Array.from(
        modal.querySelectorAll<HTMLElement>(
          '.ui-fs-body-inner > section > *, .ui-fs-body-inner > *:not(section), .modal-body > *, .backup-body > *, .symbol-zoom-stage, .symbol-zoom-nav',
        ),
      ).slice(0, 24);
      const tl = gsap.timeline();
      if (header) {
        tl.fromTo(header, { y: -26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out', clearProps: 'transform,opacity' }, 0);
      }
      blocks.forEach((block, idx) => {
        const offset = pickModalEntryOffset(mobile);
        tl.fromTo(
          block,
          { x: offset.x, y: offset.y, opacity: 0, scale: 0.96 },
          { x: 0, y: 0, opacity: 1, scale: 1, duration: 0.56, ease: 'power3.out', clearProps: 'transform,opacity' },
          0.08 + idx * 0.055,
        );
      });
      if (footer) {
        tl.fromTo(footer, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out', clearProps: 'transform,opacity' }, 0.15);
      }
    }

    function scanModals(): void {
      modalRaf = null;
      // 已關閉的常駐彈窗清除旗標，下次開啟可再次播放
      document.querySelectorAll<HTMLElement>('.modal-backdrop[data-motion-shown]:not(.open)').forEach((el) => {
        delete el.dataset.motionShown;
      });
      document.querySelectorAll<HTMLElement>(MODAL_SELECTOR).forEach((modal) => {
        if (modal.dataset.motionShown === '1') return;
        modal.dataset.motionShown = '1';
        animateModal(modal);
      });
    }

    const modalObserver = new MutationObserver(() => {
      if (modalRaf === null) modalRaf = requestAnimationFrame(scanModals);
    });
    modalObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    cleanups.push(() => modalObserver.disconnect());

    // 以下為桌機精細指標專屬特效
    let cursorRing: HTMLDivElement | null = null;
    let ringScale = 1;
    if (!fine) return;

    // 3. 提燈光暈與游標光圈
    const lantern = createLayer('motion-lantern');
    cursorRing = createLayer('motion-cursor-ring');
    const emberLayer = createLayer('motion-ember-layer');
    gsap.set([lantern, cursorRing], { xPercent: -50, yPercent: -50, opacity: 0 });

    const lanternX = gsap.quickTo(lantern, 'x', { duration: 0.9, ease: 'power3.out' });
    const lanternY = gsap.quickTo(lantern, 'y', { duration: 0.9, ease: 'power3.out' });
    const ringX = gsap.quickTo(cursorRing, 'x', { duration: 0.22, ease: 'power3.out' });
    const ringY = gsap.quickTo(cursorRing, 'y', { duration: 0.22, ease: 'power3.out' });

    let cursorVisible = false;
    let hoveringInteractive = false;
    let magnetEl: HTMLElement | null = null;
    let tiltEl: HTMLElement | null = null;
    let tiltGlare: HTMLElement | null = null;
    let lastEmberAt = 0;
    let activeEmbers = 0;

    function resetMagnet(): void {
      if (!magnetEl) return;
      const el = magnetEl;
      magnetEl = null;
      gsap.to(el, {
        x: 0,
        y: 0,
        duration: 0.7,
        ease: 'elastic.out(1, 0.45)',
        onComplete: () => {
          el.classList.remove('magnet-active');
          gsap.set(el, { clearProps: 'transform' });
        },
      });
    }

    function resetTilt(): void {
      if (!tiltEl) return;
      const el = tiltEl;
      const glare = tiltGlare;
      tiltEl = null;
      tiltGlare = null;
      gsap.to(el, {
        rotationX: 0,
        rotationY: 0,
        scale: 1,
        duration: 0.8,
        ease: 'elastic.out(1, 0.6)',
        onComplete: () => {
          el.classList.remove('tilt-active');
          gsap.set(el, { clearProps: 'transform' });
        },
      });
      if (glare) gsap.to(glare, { opacity: 0, duration: 0.35 });
    }

    function ensureGlare(el: HTMLElement): HTMLElement {
      let glare = el.querySelector<HTMLElement>(':scope > .motion-tilt-glare');
      if (!glare) {
        glare = document.createElement('span');
        glare.className = 'motion-tilt-glare';
        glare.setAttribute('aria-hidden', 'true');
        el.appendChild(glare);
      }
      return glare;
    }

    function spawnEmber(x: number, y: number, intense = false): void {
      if (activeEmbers >= 54) return;
      activeEmbers += 1;
      const ember = document.createElement('span');
      ember.className = intense ? 'motion-ember motion-ember-intense' : 'motion-ember';
      emberLayer.appendChild(ember);
      const drift = (Math.random() - 0.5) * (intense ? 96 : 68);
      const rise = (intense ? 78 : 50) + Math.random() * (intense ? 115 : 80);
      const size = (intense ? 0.85 : 0.52) + Math.random() * (intense ? 1.15 : 0.88);
      gsap.fromTo(
        ember,
        { x, y, xPercent: -50, yPercent: -50, scale: size, opacity: intense ? 1 : 0.92 },
        {
          x: x + drift,
          y: y - rise,
          scale: size * 0.18,
          opacity: 0,
          duration: (intense ? 0.9 : 1.0) + Math.random() * 0.75,
          ease: 'power1.out',
          onComplete: () => {
            ember.remove();
            activeEmbers -= 1;
          },
        },
      );
    }

    function onPointerMove(e: PointerEvent): void {
      if (e.pointerType !== 'mouse') return;
      const { clientX: x, clientY: y } = e;

      if (!cursorVisible) {
        cursorVisible = true;
        gsap.set([lantern, cursorRing], { x, y });
        gsap.to(lantern, { opacity: 1, duration: 0.6 });
        gsap.to(cursorRing, { opacity: 1, duration: 0.3 });
      }
      lanternX(x);
      lanternY(y);
      ringX(x);
      ringY(y);

      const target = e.target as HTMLElement | null;

      // 游標光圈：懸停互動元素時放大
      const interactive = Boolean(target?.closest(HOVER_TARGET_SELECTOR));
      if (interactive !== hoveringInteractive) {
        hoveringInteractive = interactive;
        ringScale = interactive ? 1.85 : 1;
        cursorRing?.classList.toggle('is-hovering', interactive);
        gsap.to(cursorRing, { scale: ringScale, duration: 0.35, ease: 'power3.out' });
      }

      // 4. 磁吸按鈕
      const magnetic = target?.closest<HTMLElement>(MAGNETIC_SELECTOR) ?? null;
      if (magnetic !== magnetEl) {
        resetMagnet();
        if (magnetic && !magnetic.matches(':disabled')) {
          magnetEl = magnetic;
          magnetic.classList.add('magnet-active');
        }
      }
      if (magnetEl) {
        const r = magnetEl.getBoundingClientRect();
        const dx = x - (r.left + r.width / 2);
        const dy = y - (r.top + r.height / 2);
        gsap.to(magnetEl, {
          x: gsap.utils.clamp(-12, 12, dx * 0.3),
          y: gsap.utils.clamp(-8, 8, dy * 0.35),
          duration: 0.35,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }

      // 5. 卡片 3D 傾斜＋提燈反光（磁吸按鈕內不重複觸發）
      const tilt = magnetic ? null : target?.closest<HTMLElement>(TILT_SELECTOR) ?? null;
      if (tilt !== tiltEl) {
        resetTilt();
        if (tilt) {
          tiltEl = tilt;
          tiltGlare = ensureGlare(tilt);
          tilt.classList.add('tilt-active');
          gsap.to(tiltGlare, { opacity: 1, duration: 0.3 });
        }
      }
      if (tiltEl && tiltGlare) {
        const r = tiltEl.getBoundingClientRect();
        const px = gsap.utils.clamp(0, 1, (x - r.left) / r.width);
        const py = gsap.utils.clamp(0, 1, (y - r.top) / r.height);
        // 大面積卡片降低傾角，避免文字晃動難以閱讀
        const maxDeg = r.width > 420 ? 3 : r.width > 260 ? 6 : 9;
        gsap.to(tiltEl, {
          rotationY: (px - 0.5) * maxDeg * 2,
          rotationX: -(py - 0.5) * maxDeg * 2,
          scale: 1.015,
          transformPerspective: 900,
          duration: 0.45,
          ease: 'power2.out',
          overwrite: 'auto',
        });
        tiltGlare.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
        tiltGlare.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
      }

      // 6. 全站預設鼠標餘燼拖尾；滑鼠位於首頁 HeroScene 時額外疊加一層更深色、火力更強的熾焰餘燼
      const now = performance.now();
      const inHero = Boolean(target?.closest('[data-cursor-embers]'));
      if (now - lastEmberAt > (inHero ? 28 : 48)) {
        lastEmberAt = now;
        spawnEmber(x, y, false);
        if (inHero) {
          spawnEmber(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 14, true);
        }
      }
    }

    function onPointerLeaveWindow(): void {
      cursorVisible = false;
      gsap.to([lantern, cursorRing], { opacity: 0, duration: 0.4 });
      resetMagnet();
      resetTilt();
    }

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeaveWindow);
    cleanups.push(() => {
      document.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerLeaveWindow);
      lantern.remove();
      cursorRing?.remove();
      emberLayer.remove();
    });
  }

  onMounted(() => {
    if (typeof window === 'undefined' || prefersReducedMotion()) return;
    init();
    void nextTick().then(setupFooterReveal);
  });

  // 路由切換後頁面高度改變：重新綁定頁尾浮現並刷新捲動觸發器
  watch(
    () => route.fullPath,
    () => {
      if (typeof window === 'undefined' || prefersReducedMotion()) return;
      const nav = document.querySelector<HTMLElement>('.site-navbar');
      if (nav) gsap.to(nav, { yPercent: 0, duration: 0.3 });
      window.setTimeout(() => {
        setupFooterReveal();
        ScrollTrigger.refresh();
      }, 350);
    },
  );

  onUnmounted(() => {
    footerTrigger?.kill();
    cleanups.forEach((fn) => fn());
  });
}
