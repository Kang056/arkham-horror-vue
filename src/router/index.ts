import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';

/** 全站路由表定義（採用動態懶載入各 View 元件） */
export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('../views/HomeView.vue'),
    meta: { title: '詭鎮奇談：卡牌速查手冊' },
  },
  {
    path: '/cards',
    name: 'cards',
    component: () => import('../views/CardsView.vue'),
    meta: { title: '卡牌速查手冊｜詭鎮奇談' },
  },
  {
    path: '/deck',
    name: 'deck',
    component: () => import('../views/DeckView.vue'),
    meta: { title: '調查員組牌器｜詭鎮奇談' },
  },
  {
    path: '/chaos-bag',
    name: 'chaos-bag',
    component: () => import('../views/ChaosBagView.vue'),
    meta: { title: '混亂袋模擬器｜詭鎮奇談' },
  },
  {
    path: '/tracker',
    name: 'tracker',
    component: () => import('../views/TrackerView.vue'),
    meta: { title: '桌面實戰計數器｜詭鎮奇談' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    redirect: { name: 'home' },
  },
];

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
  if (!search || search === '?') return null;
  const params = new URLSearchParams(search);
  const queryObj: Record<string, string> = {};
  params.forEach((value, key) => {
    queryObj[key] = value;
  });

  if (params.has('share') || params.has('deck')) {
    return { name: 'deck', query: queryObj };
  }
  if (params.has('scenario') || params.has('diff')) {
    return { name: 'chaos-bag', query: queryObj };
  }
  if (params.has('inv')) {
    return { name: 'tracker', query: queryObj };
  }
  if (CARD_LEGACY_QUERY_KEYS.some((key) => params.has(key))) {
    return { name: 'cards', query: queryObj };
  }
  return null;
}

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    // 同一路由僅更新 query 參數（例如開關卡牌詳情彈窗、篩選條件同步）時，保留當前捲動位置
    if (to.path === from.path) {
      return false;
    }
    return { top: 0 };
  },
});

let legacyRedirectChecked = false;

router.beforeEach((to) => {
  if (!legacyRedirectChecked && typeof window !== 'undefined') {
    legacyRedirectChecked = true;
    if (to.name === 'home' && window.location.search) {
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
  return true;
});

router.afterEach((to) => {
  if (typeof document !== 'undefined' && typeof to.meta?.title === 'string') {
    document.title = to.meta.title;
  }
});

export default router;
