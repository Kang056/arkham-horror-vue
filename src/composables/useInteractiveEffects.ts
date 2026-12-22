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

// 註冊 GSAP 捲動觸發外掛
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

/** 檢查系統／使用者是否偏好減少動態效果（無障礙降級依據） */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 檢查裝置是否具備精細游標與懸停能力（用以區分桌機滑鼠與觸控螢幕） */
function isFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

/** 建立掛載於 document.body 的純裝飾特效圖層元素（標記 aria-hidden） */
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
  /** 目前 Vue Router 路由物件（用於監聽換頁後刷新 ScrollTrigger） */
  const route = useRoute();
  /** 收集所有需於卸載時執行的事件解綁與 DOM 清理回呼 */
  const cleanups: Array<() => void> = [];
  /** 頁尾浮現專用之 ScrollTrigger 實例 */
  let footerTrigger: ScrollTrigger | null = null;

  /** 綁定頁尾各欄位的捲動浮現與回捲隱藏動畫 */
  function setupFooterReveal(): void {
    // 重建前先銷毀既有觸發器避免重複綁定
    footerTrigger?.kill();
    footerTrigger = null;
    const footer = document.querySelector<HTMLElement>('.site-footer');
    if (!footer) return;
    /** 頁尾內部直接子區塊清單 */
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

  /** 初始化全站共用與桌機專屬之各項互動特效 */
  function init(): void {
    /** 當前裝置是否為精細游標（桌機滑鼠） */
    const fine = isFinePointer();

    // 1. 頂部捲動進度條
    /** 頂部水平閱讀進度條圖層 */
    const progress = createLayer('motion-progress');
    /** 高效能 GSAP quickSetter，直接寫入 scaleX 避免每幀重建 Tween */
    const setProgress = gsap.quickSetter(progress, 'scaleX');
    /** 進度條 rAF 節流句柄 */
    let progressRaf: number | null = null;

    // 2. 導覽列隱藏／浮現
    /** 上一次捲動事件的垂直偏移量 */
    let lastY = window.scrollY;
    /** 導覽列目前是否處於向上收合隱藏狀態 */
    let navHidden = false;

    /** 捲動事件處理：同步閱讀進度條並控制頂部導覽列收合／浮現 */
    function onScroll(): void {
      // 以 requestAnimationFrame 合併同幀內的進度條更新
      if (progressRaf === null) {
        progressRaf = requestAnimationFrame(() => {
          progressRaf = null;
          const max = document.documentElement.scrollHeight - window.innerHeight;
          setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
        });
      }

      const y = window.scrollY;
      const nav = document.querySelector<HTMLElement>('.site-navbar');
      // 導覽抽屜開啟期間鎖定導覽列不隱藏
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

    // 綁定 passive 捲動監聽並立即同步初始進度
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    cleanups.push(() => {
      window.removeEventListener('scroll', onScroll);
      progress.remove();
    });

    // 7. 點擊／觸控古神印記擴散波紋
    /** 指標按下事件處理：於點擊座標生成一次性擴散旋轉印記波紋 */
    function onPointerDown(e: PointerEvent): void {
      const target = e.target as HTMLElement | null;
      // 點擊表單輸入元件時不干擾原生聚焦操作
      if (target?.closest('input, textarea, select')) return;
      /** 印記波紋 DOM 元素 */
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
      // 若為桌機光圈模式，點擊時給予光圈回彈縮放回饋
      if (cursorRing) {
        gsap.fromTo(cursorRing, { scale: 0.7 }, { scale: ringScale, duration: 0.4, ease: 'back.out(3)' });
      }
    }
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    cleanups.push(() => window.removeEventListener('pointerdown', onPointerDown));

    // 8. 滿版彈窗開啟動效：標題列下滑、內容區塊隨機自左／右／左下／右下／下方 5 方向進場（桌機與手機皆套用）
    /** 偵測全站各類彈窗與燈箱之 CSS 選擇器 */
    const MODAL_SELECTOR = '.ui-fullscreen-modal, .modal-backdrop.open, .symbol-zoom-overlay';
    /** 彈窗掃描 rAF 節流句柄 */
    let modalRaf: number | null = null;

    /** 隨機自 5 個進場方向（左、右、左下、右下、下）挑選一個起點偏移向量 */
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

    /** 對新開啟的彈窗執行標題列、內部區塊與頁尾的錯落進場時間軸動畫 */
    function animateModal(modal: HTMLElement): void {
      const mobile = window.innerWidth < 768;
      const header = modal.querySelector<HTMLElement>('.ui-fs-header, .modal-header, .symbol-zoom-topbar');
      const footer = modal.querySelector<HTMLElement>('.ui-fs-footer');
      /** 最多擷取前 24 個內容區塊套用錯落進場，兼顧流暢度 */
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

    /** 掃描 DOM 中新出現或重新開啟的彈窗並觸發進場動畫 */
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

    /** 監聽 document.body 子樹與 class 變動，自動捕捉各類彈窗開啟時機 */
    const modalObserver = new MutationObserver(() => {
      if (modalRaf === null) modalRaf = requestAnimationFrame(scanModals);
    });
    modalObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    cleanups.push(() => modalObserver.disconnect());

    // 以下為桌機精細指標專屬特效
    /** 游標光圈 DOM 參照（觸控裝置維持 null） */
    let cursorRing: HTMLDivElement | null = null;
    /** 游標光圈目前目標縮放倍率（懸停互動目標時放大為 1.85） */
    let ringScale = 1;
    // 非精細指標裝置（手機／平板）到此結束，不建立游標跟隨與 3D 傾斜特效
    if (!fine) return;

    // 3. 提燈光暈與游標光圈
    /** 柔和提燈光暈圖層 */
    const lantern = createLayer('motion-lantern');
    cursorRing = createLayer('motion-cursor-ring');
    /** 游標餘燼粒子容器圖層 */
    const emberLayer = createLayer('motion-ember-layer');
    gsap.set([lantern, cursorRing], { xPercent: -50, yPercent: -50, opacity: 0 });

    /** 提燈與光圈的高效能平滑插值更新器 */
    const lanternX = gsap.quickTo(lantern, 'x', { duration: 0.9, ease: 'power3.out' });
    const lanternY = gsap.quickTo(lantern, 'y', { duration: 0.9, ease: 'power3.out' });
    const ringX = gsap.quickTo(cursorRing, 'x', { duration: 0.22, ease: 'power3.out' });
    const ringY = gsap.quickTo(cursorRing, 'y', { duration: 0.22, ease: 'power3.out' });

    /** 游標特效是否已淡入顯示 */
    let cursorVisible = false;
    /** 游標目前是否正懸停於可互動元素上 */
    let hoveringInteractive = false;
    /** 目前正套用磁吸位移的按鈕元素 */
    let magnetEl: HTMLElement | null = null;
    /** 目前正套用 3D 傾斜的卡片元素 */
    let tiltEl: HTMLElement | null = null;
    /** 目前 3D 傾斜卡片內部的提燈反光層元素 */
    let tiltGlare: HTMLElement | null = null;
    /** 上一次生成餘燼粒子的時間戳記（ms） */
    let lastEmberAt = 0;
    /** 目前畫面上存活中的餘燼粒子數量（上限 54 顆防爆量） */
    let activeEmbers = 0;

    /** 將磁吸按鈕以彈性回彈恢復原位並清除 inline transform */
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

    /** 將 3D 傾斜卡片彈性歸正並淡出反光層 */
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

    /** 確保目標卡片內存在提燈反光層（懶建立，避免預先汙染大量卡片 DOM） */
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

    /** 於游標座標生成 1 顆向上飄散的餘燼火星粒子（首頁 Hero 可開啟 intense 強火力模式） */
    function spawnEmber(x: number, y: number, intense = false): void {
      // 限制同時存活粒子數，避免高速甩動滑鼠時造成大量 DOM 負擔
      if (activeEmbers >= 54) return;
      activeEmbers += 1;
      const ember = document.createElement('span');
      ember.className = intense ? 'motion-ember motion-ember-intense' : 'motion-ember';
      emberLayer.appendChild(ember);
      /** 隨機水平飄移距離 */
      const drift = (Math.random() - 0.5) * (intense ? 96 : 68);
      /** 隨機上升高度 */
      const rise = (intense ? 78 : 50) + Math.random() * (intense ? 115 : 80);
      /** 隨機初始縮放尺寸 */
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

    /** 全站事件委派之滑鼠移動處理：同步提燈、光圈、磁吸、3D 傾斜與餘燼粒子 */
    function onPointerMove(e: PointerEvent): void {
      // 僅處理滑鼠指標，排除觸控或觸控筆事件
      if (e.pointerType !== 'mouse') return;
      const { clientX: x, clientY: y } = e;

      // 首次偵測滑鼠移動時直接定位並淡入提燈與光圈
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

    /** 滑鼠移出瀏覽器視窗時隱藏提燈光圈並歸位磁吸／傾斜狀態 */
    function onPointerLeaveWindow(): void {
      cursorVisible = false;
      gsap.to([lantern, cursorRing], { opacity: 0, duration: 0.4 });
      resetMagnet();
      resetTilt();
    }

    // 註冊文件層級事件委派與清理回呼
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

  /** App 掛載完成後啟動互動特效引擎（若使用者啟用減少動態偏好則完全跳過） */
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

  /** App 卸載時銷毀所有觸發器與全域事件監聽 */
  onUnmounted(() => {
    footerTrigger?.kill();
    cleanups.forEach((fn) => fn());
  });
}
