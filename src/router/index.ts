/**
 * @file 全站 Vue Router 設定檔（採用 Hash 模式以相容 GitHub Pages 靜態託管）
 * 負責定義五大主頁面路由、舊版頂層 Query 參數相容轉址、捲動位置還原與動態網頁標題同步。
 */
import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';
import {
  beginRouteTransition,
  finishRouteTransition,
} from '../composables/usePageTransition';

/** 全站路由表定義（採用動態懶載入各 View 元件） */
export const routes: RouteRecordRaw[] = [
  // 首頁（Hero 主視覺與工具導覽）
  {
    path: '/',
    name: 'home',
    component: () => import('../views/HomeView.vue'),
    meta: { title: '詭鎮奇談：卡牌速查手冊' },
  },
  // 卡牌速查手冊頁（全收錄圖鑑與多維篩選）
  {
    path: '/cards',
    name: 'cards',
    component: () => import('../views/CardsView.vue'),
    meta: { title: '卡牌速查手冊｜詭鎮奇談' },
  },
  // 調查員組牌器頁（含統計曲線與起手模擬）
  {
    path: '/deck',
    name: 'deck',
    component: () => import('../views/DeckView.vue'),
    meta: { title: '調查員組牌器｜詭鎮奇談' },
  },
  // 混亂袋模擬器頁（劇本預設、封印與機率計算）
  {
    path: '/chaos-bag',
    name: 'chaos-bag',
    component: () => import('../views/ChaosBagView.vue'),
    meta: { title: '混亂袋模擬器｜詭鎮奇談' },
  },
  // 桌面實戰計數器頁（行動／資源／線索／傷恐與四階段提醒）
  {
    path: '/tracker',
    name: 'tracker',
    component: () => import('../views/TrackerView.vue'),
    meta: { title: '桌面實戰計數器｜詭鎮奇談' },
  },
  // 萬用容錯路由：未命中任何有效路徑時導回首頁
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    redirect: { name: 'home' },
  },
];

/** 舊版單頁架構曾使用的卡牌檢索查詢參數鍵名清單（用於判斷是否需轉址至 /cards） */
const CARD_LEGACY_QUERY_KEYS = [
  'q',
  'product',
  'role',
  'faction',
  'type',
  'slot',
  'func',
  'fav',
  'sort',
  'view',
  'card',
  'side',
] as const;

/**
 * 將舊版頂層 window.location.search 查詢參數轉寫為對應 Hash 路由目標
 */
export function resolveLegacySearchRedirect(
  search: string,
): { name: string; query: Record<string, string> } | null {
  // 無查詢字串或僅有問號時直接略過
  if (!search || search === '?') return null;
  // 解析查詢字串為 URLSearchParams 實例
  const params = new URLSearchParams(search);
  // 轉換為 Vue Router 可接受的純鍵值對物件
  const queryObj: Record<string, string> = {};
  params.forEach((value, key) => {
    queryObj[key] = value;
  });

  // 含分享或牌組參數時導向組牌器頁面
  if (params.has('share') || params.has('deck')) {
    return { name: 'deck', query: queryObj };
  }
  // 含劇本或難度參數時導向混亂袋模擬器
  if (params.has('scenario') || params.has('diff')) {
    return { name: 'chaos-bag', query: queryObj };
  }
  // 含調查員參數時導向桌面實戰計數器
  if (params.has('inv')) {
    return { name: 'tracker', query: queryObj };
  }
  // 命中任一舊版卡牌篩選／詳情參數時導向卡牌速查手冊
  if (CARD_LEGACY_QUERY_KEYS.some((key) => params.has(key))) {
    return { name: 'cards', query: queryObj };
  }
  // 未匹配任何已知舊版參數則不進行轉址
  return null;
}

/** 建立全站 Vue Router 單例（Hash 歷史模式＋智慧捲動行為控制） */
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    // 使用者點擊瀏覽器上一頁／下一頁時，優先還原先前紀錄的捲動位置
    if (savedPosition) {
      return savedPosition;
    }
    // 同一路由僅更新 query 參數（例如開關卡牌詳情彈窗、篩選條件同步）時，保留當前捲動位置
    if (to.path === from.path) {
      return false;
    }
    // 切換至不同頁面時捲動回頂部
    return { top: 0 };
  },
});

/** 標記是否已執行過初次進入時的舊版頂層 search 轉址檢查（避免重複執行） */
let legacyRedirectChecked = false;

/** 全域前置導航守衛：初次載入若網址含有舊版頂層 search 參數則自動轉址，跨頁切換時拉起詭鎮奇談滿版轉場帷幕 */
router.beforeEach(async (to, from) => {
  if (!legacyRedirectChecked && typeof window !== 'undefined') {
    legacyRedirectChecked = true;
    // 僅在落地頁為首頁且存在頂層 search 字串時嘗試解析轉址
    if (to.name === 'home' && window.location.search) {
      // 解析舊版查詢參數對應之新路由與 query
      const target = resolveLegacySearchRedirect(window.location.search);
      if (target) {
        // 清除頂層 search 參數並導向對應 Hash 路由，避免重複觸發
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        try {
          window.history.replaceState(null, '', cleanUrl);
        } catch {
          // 忽略受限環境之 history 異動失敗
        }
        return target;
      }
    }
  }

  // 僅於跨不同頁面路徑切換時觸發滿版轉場特效（同頁 Query 篩選／開關詳情不觸發轉場）
  if (from.matched.length > 0 && to.path !== from.path) {
    await beginRouteTransition(to.name);
  }

  // 其餘情況正常放行導航
  return true;
});

/** 全域後置鉤子：依路由 meta.title 即時同步瀏覽器分頁標題，並平滑掀開轉場帷幕 */
router.afterEach((to) => {
  if (typeof document !== 'undefined' && typeof to.meta?.title === 'string') {
    document.title = to.meta.title;
  }
  finishRouteTransition();
});

/** 路由異常保護：若懶載入發生錯誤亦立即掀開轉場帷幕避免畫面卡死 */
router.onError(() => {
  finishRouteTransition();
});

export default router;
