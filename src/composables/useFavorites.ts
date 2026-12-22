/**
 * @file 卡牌收藏清單狀態管理與 LocalStorage 持久化（模組單例 Composable）
 * 以 Set<string> 維護使用者收藏的卡牌 ID 集合，提供即時切換、查詢、計數與備份還原覆寫功能。
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { STORAGE_FAVS_KEY } from '../data/constants';

/**
 * 從 LocalStorage 安全讀取收藏卡牌 ID 集合
 */
function loadFavorites(): Set<string> {
  try {
    /** 由本地端讀取的原始 JSON 字串 */
    const raw = localStorage.getItem(STORAGE_FAVS_KEY);
    // 尚無收藏紀錄時回傳空集合
    if (!raw) return new Set<string>();
    /** 解析後的資料結構 */
    const parsed = JSON.parse(raw);
    // 僅接受陣列格式，將元素轉為字串後建立 Set
    return new Set<string>(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    // 讀取或反序列化失敗時回退為空集合
    return new Set<string>();
  }
}

/** 收藏狀態儲存介面 */
export interface FavoritesStore {
  /** 已收藏卡牌 ID 集合的響應式參照 */
  favorites: Ref<Set<string>>;
  /** 目前收藏卡牌總張數 */
  favCount: ComputedRef<number>;
  /** 判斷指定卡牌 ID 是否在收藏清單中 */
  isFav: (cardId: string) => boolean;
  /** 切換指定卡牌的收藏狀態並即時持久化 */
  toggleFav: (cardId: string) => void;
  /** 以備份還原的卡牌 ID 清單批次覆寫收藏集合 */
  replaceFavorites: (ids: string[]) => void;
}

/** 建立收藏狀態管理實例 */
function createFavoritesStore(): FavoritesStore {
  /** 收藏卡牌 ID 集合（初始化時自 LocalStorage 還原） */
  const favorites = ref<Set<string>>(loadFavorites());

  /** 收藏總數 */
  const favCount = computed(() => favorites.value.size);

  /** 儲存收藏集合至 LocalStorage */
  function saveFavorites(): void {
    try {
      localStorage.setItem(STORAGE_FAVS_KEY, JSON.stringify(Array.from(favorites.value)));
    } catch {
      // 受限環境忽略儲存錯誤
    }
  }

  /** 檢查指定卡牌是否已收藏 */
  function isFav(cardId: string): boolean {
    return favorites.value.has(cardId);
  }

  /** 切換指定卡牌之收藏狀態並即時持久化 */
  function toggleFav(cardId: string): void {
    /** 建立新的 Set 實例以觸發 Vue 響應式追蹤 */
    const next = new Set(favorites.value);
    // 若已收藏則移除，否則加入收藏
    if (next.has(cardId)) {
      next.delete(cardId);
    } else {
      next.add(cardId);
    }
    favorites.value = next;
    saveFavorites();
  }

  /** 以備份還原的卡牌 ID 清單批次覆寫收藏集合並即時持久化 */
  function replaceFavorites(ids: string[]): void {
    /** 過濾非字串與空白字元的有效卡牌 ID 清單 */
    const cleaned = Array.isArray(ids)
      ? ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    favorites.value = new Set<string>(cleaned);
    saveFavorites();
  }

  return {
    favorites,
    favCount,
    isFav,
    toggleFav,
    replaceFavorites,
  };
}

/** 模組層級單例快取，確保全站（圖鑑、首頁徽章、詳情彈窗）即時同步收藏數 */
let singletonStore: FavoritesStore | null = null;

/**
 * 管理使用者收藏卡牌清單與 LocalStorage 持久化（全站單例）
 */
export function useFavorites(): FavoritesStore {
  // 首次呼叫時懶初始化單例
  if (!singletonStore) {
    singletonStore = createFavoritesStore();
  }
  return singletonStore;
}
