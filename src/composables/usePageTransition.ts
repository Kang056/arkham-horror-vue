/**
 * @file 全站詭鎮奇談主題滿版轉場狀態控制器（模組單例 Composable）
 * 管理頁面初次載入揭幕、跨路由切換與漢堡選單開啟畫面時的滿版遠古印記秘法陣轉場生命週期，
 * 並內建防連點序號鎖、防卡死逾時保護（failsafe）與 prefers-reduced-motion 無障礙降級。
 */
import { computed, ref } from 'vue';

/** 轉場帷幕狀態階段 */
export type TransitionPhase = 'idle' | 'entering' | 'holding' | 'leaving';

/** 各目標頁面之轉場主標題與克蘇魯神話眉標對照表 */
const ROUTE_TRANSITION_META: Record<string, { label: string; eyebrow: string }> = {
  home: {
    label: '詭鎮奇談：卡牌速查手冊',
    eyebrow: 'ARKHAM HORROR · ENTERING THE MYTHOS',
  },
  cards: {
    label: '卡牌速查手冊',
    eyebrow: 'THE ARKHAM ARCHIVES · 359 CARDS',
  },
  deck: {
    label: '調查員組牌器',
    eyebrow: 'INVESTIGATOR DECKBUILDER',
  },
  'chaos-bag': {
    label: '混亂袋模擬器',
    eyebrow: 'CHAOS BAG · DRAW YOUR FATE',
  },
  tracker: {
    label: '桌面實戰計數器',
    eyebrow: 'TABLETOP INVESTIGATOR TRACKER',
  },
};

/** 轉場預設文字（未命中對照表時使用） */
const DEFAULT_META = {
  label: '詭鎮奇談：卡牌速查手冊',
  eyebrow: 'ARKHAM HORROR · THE CARD GAME',
};

/** 目前轉場階段（單例響應式狀態） */
const phase = ref<TransitionPhase>('idle');
/** 轉場畫面顯示之目標主標題 */
const label = ref<string>(DEFAULT_META.label);
/** 轉場畫面顯示之英文眉標 */
const eyebrow = ref<string>(DEFAULT_META.eyebrow);

/** 轉場操作遞增序號（用於取消過期計時器，防止快速連點競態） */
let activeSeq = 0;
/** 階段延遲計時器清單 */
let stepTimer: ReturnType<typeof setTimeout> | null = null;
/** 最長保護逾時計時器（防止任何異常導致黑幕卡死） */
let failsafeTimer: ReturnType<typeof setTimeout> | null = null;

/** 判斷目前使用者是否啟用「減少動態效果」無障礙偏好 */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 清除所有進行中的轉場計時器 */
function clearAllTimers(): void {
  if (stepTimer !== null) {
    clearTimeout(stepTimer);
    stepTimer = null;
  }
  if (failsafeTimer !== null) {
    clearTimeout(failsafeTimer);
    failsafeTimer = null;
  }
}

/** 啟動最長 2.6 秒防卡死保險機制，確保任何異常下畫面終將恢復可操作 */
function armFailsafe(seq: number): void {
  if (failsafeTimer !== null) clearTimeout(failsafeTimer);
  failsafeTimer = setTimeout(() => {
    if (seq !== activeSeq) return;
    clearAllTimers();
    phase.value = 'idle';
  }, 2600);
}

/** 依路由名稱取得對應的轉場文字資訊 */
function resolveRouteMeta(routeName?: string | symbol | null): { label: string; eyebrow: string } {
  const key = typeof routeName === 'string' ? routeName : '';
  return ROUTE_TRANSITION_META[key] ?? DEFAULT_META;
}

/**
 * 初次載入頁面時播放詭鎮奇談開場揭幕特效（遠古印記短暫浮現後平滑掀開）
 */
export function startInitialReveal(routeName?: string | symbol | null): void {
  if (typeof window === 'undefined') return;
  const meta = resolveRouteMeta(routeName);
  const reduced = prefersReducedMotion();
  const seq = ++activeSeq;
  clearAllTimers();

  label.value = meta.label;
  eyebrow.value = meta.eyebrow;
  phase.value = 'holding';
  armFailsafe(seq);

  /** 開場停留時間（動態減弱時極速完成） */
  const holdMs = reduced ? 80 : 380;
  /** 掀開淡出時間 */
  const leaveMs = reduced ? 100 : 360;

  stepTimer = setTimeout(() => {
    if (seq !== activeSeq) return;
    phase.value = 'leaving';
    stepTimer = setTimeout(() => {
      if (seq !== activeSeq) return;
      clearAllTimers();
      phase.value = 'idle';
    }, leaveMs);
  }, holdMs);
}

/**
 * 路由切換前置拉幕：將滿版遠古印記帷幕平滑蓋上畫面，待遮蔽完成後放行路由切換
 */
export function beginRouteTransition(routeName?: string | symbol | null): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const meta = resolveRouteMeta(routeName);
  const reduced = prefersReducedMotion();
  const seq = ++activeSeq;
  clearAllTimers();

  label.value = meta.label;
  eyebrow.value = meta.eyebrow;
  phase.value = 'entering';
  armFailsafe(seq);

  /** 帷幕遮蔽進場時間（毫秒） */
  const enterMs = reduced ? 60 : 210;

  return new Promise((resolve) => {
    stepTimer = setTimeout(() => {
      if (seq !== activeSeq) {
        resolve();
        return;
      }
      phase.value = 'holding';
      resolve();
    }, enterMs);
  });
}

/**
 * 路由切換後置掀幕：短暫停留確保新頁面 DOM 就緒後平滑掀開帷幕揭示新畫面
 */
export function finishRouteTransition(): void {
  if (typeof window === 'undefined') return;
  if (phase.value === 'idle') return;
  const reduced = prefersReducedMotion();
  const seq = activeSeq;
  if (stepTimer !== null) {
    clearTimeout(stepTimer);
    stepTimer = null;
  }

  /** 新頁就緒後極短停留節奏（毫秒） */
  const settleMs = reduced ? 40 : 140;
  /** 掀開淡出時間（毫秒） */
  const leaveMs = reduced ? 80 : 340;

  stepTimer = setTimeout(() => {
    if (seq !== activeSeq) return;
    phase.value = 'leaving';
    stepTimer = setTimeout(() => {
      if (seq !== activeSeq) return;
      clearAllTimers();
      phase.value = 'idle';
    }, leaveMs);
  }, settleMs);
}

/**
 * 供漢堡選單點擊開啟全域功能畫面（如常用符號速查、資料備份）時執行一致的滿版轉場特效
 */
export function runActionTransition(
  targetLabel: string,
  targetEyebrow: string,
  action: () => void,
): void {
  if (typeof window === 'undefined') {
    action();
    return;
  }
  const reduced = prefersReducedMotion();
  const seq = ++activeSeq;
  clearAllTimers();

  label.value = targetLabel;
  eyebrow.value = targetEyebrow;
  phase.value = 'entering';
  armFailsafe(seq);

  /** 拉幕遮蔽時間 */
  const enterMs = reduced ? 50 : 180;
  /** 開啟目標畫面後短暫停留時間 */
  const holdMs = reduced ? 40 : 110;
  /** 掀幕淡出時間 */
  const leaveMs = reduced ? 80 : 300;

  stepTimer = setTimeout(() => {
    if (seq !== activeSeq) return;
    phase.value = 'holding';
    action();
    stepTimer = setTimeout(() => {
      if (seq !== activeSeq) return;
      phase.value = 'leaving';
      stepTimer = setTimeout(() => {
        if (seq !== activeSeq) return;
        clearAllTimers();
        phase.value = 'idle';
      }, leaveMs);
    }, holdMs);
  }, enterMs);
}

/** 取得轉場狀態的唯讀響應式介面（供 PageTransitionOverlay.vue 渲染） */
export function usePageTransition() {
  /** 轉場遮罩目前是否應掛載顯示 */
  const isVisible = computed<boolean>(() => phase.value !== 'idle');

  return {
    phase,
    label,
    eyebrow,
    isVisible,
  };
}
