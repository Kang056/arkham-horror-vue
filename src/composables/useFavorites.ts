import { computed, ref } from 'vue';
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

/**
 * 管理使用者收藏卡牌清單與 LocalStorage 持久化
 */
export function useFavorites() {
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

  return {
    favorites,
    favCount,
    isFav,
    toggleFav,
  };
}
