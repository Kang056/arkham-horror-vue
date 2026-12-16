import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { STORAGE_FAVS_KEY } from '../data/constants';

/**
 * 從 LocalStorage 安全讀取收藏卡牌 ID 集合
 */
function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_FAVS_KEY);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    return new Set<string>(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set<string>();
  }
}

export interface FavoritesStore {
  favorites: Ref<Set<string>>;
  favCount: ComputedRef<number>;
  isFav: (cardId: string) => boolean;
  toggleFav: (cardId: string) => void;
  replaceFavorites: (ids: string[]) => void;
}

/** 建立收藏狀態管理實例 */
function createFavoritesStore(): FavoritesStore {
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
    const next = new Set(favorites.value);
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

let singletonStore: FavoritesStore | null = null;

/**
 * 管理使用者收藏卡牌清單與 LocalStorage 持久化（全站單例）
 */
export function useFavorites(): FavoritesStore {
  if (!singletonStore) {
    singletonStore = createFavoritesStore();
  }
  return singletonStore;
}
