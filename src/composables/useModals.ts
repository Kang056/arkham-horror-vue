/**
 * @file 全站彈窗、側邊抽屜與大圖燈箱堆疊狀態管理（模組單例 Composable）
 * 統一控管卡牌詳情、符號速查、資料備份、大圖燈箱與導覽抽屜的開關狀態，
 * 連動 scrollLock 防止背景頁面滾動，並維護一致的 Escape 鍵盤關閉優先順序。
 */
import {
  computed,
  getCurrentInstance,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  type ComputedRef,
  type Ref,
} from 'vue';
import { CARDS } from '../data/cards';
import type { Card, CardSide } from '../types/card';
import { setScrollLock } from '../utils/scrollLock';
import { useCardCatalog } from './useCardCatalog';

/** useModals 選填初始化設定（可供特定頁面自訂可切換的卡牌清單） */
export interface UseModalsOptions {
  /** 目前篩選後的卡牌 ID 清單，用於上一張／下一張切換 */
  filteredIds?: Ref<string[]>;
  /** 卡牌主資料庫來源（預設使用全站 CARDS） */
  cards?: Card[];
}

/** 全站彈窗、抽屜與燈箱狀態儲存介面 */
export interface ModalsStore {
  /** 卡牌詳情彈窗是否開啟 */
  cardModalOpen: Ref<boolean>;
  /** 目前檢視中的卡牌 ID（未開啟時為 null） */
  activeCardId: Ref<string | null>;
  /** 卡牌詳情目前顯示正背面（'front' | 'back'） */
  activeSide: Ref<CardSide>;
  /** 目前開啟詳情之完整卡牌物件 */
  activeCard: ComputedRef<Card | null>;
  /** 「上一張」導覽按鈕是否應禁用 */
  isPrevDisabled: ComputedRef<boolean>;
  /** 「下一張」導覽按鈕是否應禁用 */
  isNextDisabled: ComputedRef<boolean>;
  /** 常用符號速查彈窗是否開啟 */
  symbolModalOpen: Ref<boolean>;
  /** 調查員牌組建構器彈窗是否開啟 */
  deckModalOpen: Ref<boolean>;
  /** 資料備份與匯出入彈窗是否開啟 */
  backupModalOpen: Ref<boolean>;
  /** 全站側邊導覽抽屜是否開啟 */
  drawerOpen: Ref<boolean>;
  /** 全螢幕大圖燈箱是否開啟 */
  lightboxOpen: Ref<boolean>;
  /** 大圖燈箱目前顯示的圖片 URL */
  lightboxImage: Ref<string>;
  /** 大圖燈箱圖片方向樣式 class（例如橫向卡牌專用 class） */
  lightboxOrientClass: Ref<string>;
  /** 動態替換上一張／下一張導覽用的卡牌 ID 清單來源 */
  setFilteredIdsSource: (idsRef: Ref<string[]>) => void;
  /** 開啟指定卡牌之詳情彈窗 */
  openCardModal: (cardId: string) => void;
  /** 僅關閉卡牌詳情彈窗（保留其他已開啟彈窗與捲動鎖定） */
  closeCardModalOnly: () => void;
  /** 切換卡牌詳情正背面 */
  setActiveSide: (side: CardSide) => void;
  /** 切換至導覽清單中的上一張卡牌 */
  goToPrevCard: () => void;
  /** 切換至導覽清單中的下一張卡牌 */
  goToNextCard: () => void;
  /** 開啟常用符號速查彈窗 */
  openSymbolModal: () => void;
  /** 關閉常用符號速查彈窗 */
  closeSymbolModal: () => void;
  /** 開啟調查員組牌器彈窗 */
  openDeckModal: () => void;
  /** 關閉調查員組牌器彈窗 */
  closeDeckModal: () => void;
  /** 開啟資料備份／匯出入彈窗 */
  openBackupModal: () => void;
  /** 關閉資料備份／匯出入彈窗 */
  closeBackupModal: () => void;
  /** 開啟全站導覽抽屜 */
  openDrawer: () => void;
  /** 關閉全站導覽抽屜 */
  closeDrawer: () => void;
  /** 切換全站導覽抽屜開關 */
  toggleDrawer: () => void;
  /** 開啟全螢幕大圖燈箱 */
  openLightbox: (src: string, orientClass?: string) => void;
  /** 關閉全螢幕大圖燈箱 */
  closeLightbox: () => void;
}

/** 建立彈窗與抽屜管理實例 */
function createModalsStore(initialIdsRef: Ref<string[]>, allCards: Card[]) {
  /** 包裝目前導覽 ID 清單來源的淺層響應式容器（避免 Vue 自動解包內層 Ref） */
  const filteredIdsSource = shallowRef<{ current: Ref<string[]> }>({ current: initialIdsRef });

  /** 卡牌詳情彈窗開關狀態 */
  const cardModalOpen = ref<boolean>(false);
  /** 當前檢視卡牌 ID */
  const activeCardId = ref<string | null>(null);
  /** 當前檢視卡牌正背面 */
  const activeSide = ref<CardSide>('front');

  /** 常用符號速查彈窗開關狀態 */
  const symbolModalOpen = ref<boolean>(false);
  /** 組牌器彈窗開關狀態 */
  const deckModalOpen = ref<boolean>(false);
  /** 備份／匯出入彈窗開關狀態 */
  const backupModalOpen = ref<boolean>(false);
  /** 全站導覽抽屜開關狀態 */
  const drawerOpen = ref<boolean>(false);

  /** 全螢幕大圖燈箱開關狀態 */
  const lightboxOpen = ref<boolean>(false);
  /** 大圖燈箱圖片來源路徑 */
  const lightboxImage = ref<string>('');
  /** 大圖燈箱方向樣式 class */
  const lightboxOrientClass = ref<string>('');

  /** 目前生效的導覽卡牌 ID 陣列 */
  const activeIds = computed<string[]>(() => filteredIdsSource.value.current.value || []);

  /** 目前開啟詳情之卡牌資料 */
  const activeCard = computed<Card | null>(() => {
    if (!activeCardId.value) return null;
    return allCards.find((c) => c.id === activeCardId.value) || null;
  });

  /** 目前卡牌於篩選列表中的索引位置 */
  const activeCardIndex = computed<number>(() => {
    if (!activeCardId.value) return -1;
    return activeIds.value.indexOf(activeCardId.value);
  });

  /** 是否禁用「上一張」按鈕 */
  const isPrevDisabled = computed<boolean>(() => activeCardIndex.value <= 0);

  /** 是否禁用「下一張」按鈕 */
  const isNextDisabled = computed<boolean>(() => {
    const idx = activeCardIndex.value;
    return idx === -1 || idx >= activeIds.value.length - 1;
  });

  /** 動態切換上一張／下一張導覽來源 ID 陣列（供不同頁面視圖對齊） */
  function setFilteredIdsSource(idsRef: Ref<string[]>): void {
    filteredIdsSource.value = { current: idsRef };
  }

  /** 依據彈窗、燈箱與抽屜開啟狀態同步全站背景捲動鎖定 */
  function syncBodyOverflow(): void {
    /** 任一全站彈窗／抽屜／燈箱開啟時即鎖定背景捲動 */
    const locked =
      cardModalOpen.value ||
      symbolModalOpen.value ||
      deckModalOpen.value ||
      backupModalOpen.value ||
      drawerOpen.value ||
      lightboxOpen.value;
    setScrollLock('global-modals', locked);
  }

  /** 開啟卡牌詳情彈窗（預設顯示正面） */
  function openCardModal(cardId: string): void {
    /** 驗證目標卡牌存在於資料庫中 */
    const card = allCards.find((c) => c.id === cardId);
    if (!card) return;
    activeCardId.value = cardId;
    activeSide.value = 'front';
    cardModalOpen.value = true;
    syncBodyOverflow();
  }

  /** 僅關閉卡牌詳情彈窗（若其他彈窗或抽屜仍開啟，保持背景捲動鎖定） */
  function closeCardModalOnly(): void {
    cardModalOpen.value = false;
    syncBodyOverflow();
  }

  /** 切換詳情正背面 */
  function setActiveSide(side: CardSide): void {
    activeSide.value = side;
  }

  /** 切換至篩選結果中的上一張卡牌 */
  function goToPrevCard(): void {
    if (isPrevDisabled.value) return;
    /** 上一張卡牌的 ID */
    const prevId = activeIds.value[activeCardIndex.value - 1];
    if (prevId) openCardModal(prevId);
  }

  /** 切換至篩選結果中的下一張卡牌 */
  function goToNextCard(): void {
    if (isNextDisabled.value) return;
    /** 下一張卡牌的 ID */
    const nextId = activeIds.value[activeCardIndex.value + 1];
    if (nextId) openCardModal(nextId);
  }

  /** 開啟常用符號速查彈窗 */
  function openSymbolModal(): void {
    symbolModalOpen.value = true;
    syncBodyOverflow();
  }

  /** 關閉常用符號速查彈窗 */
  function closeSymbolModal(): void {
    symbolModalOpen.value = false;
    syncBodyOverflow();
  }

  /** 開啟調查員牌組建構器彈窗 */
  function openDeckModal(): void {
    deckModalOpen.value = true;
    syncBodyOverflow();
  }

  /** 關閉調查員牌組建構器彈窗 */
  function closeDeckModal(): void {
    deckModalOpen.value = false;
    syncBodyOverflow();
  }

  /** 開啟備份／匯出入彈窗 */
  function openBackupModal(): void {
    backupModalOpen.value = true;
    syncBodyOverflow();
  }

  /** 關閉備份／匯出入彈窗 */
  function closeBackupModal(): void {
    backupModalOpen.value = false;
    syncBodyOverflow();
  }

  /** 開啟全站導覽抽屜 */
  function openDrawer(): void {
    drawerOpen.value = true;
    syncBodyOverflow();
  }

  /** 關閉全站導覽抽屜 */
  function closeDrawer(): void {
    drawerOpen.value = false;
    syncBodyOverflow();
  }

  /** 切換全站導覽抽屜開關 */
  function toggleDrawer(): void {
    if (drawerOpen.value) {
      closeDrawer();
    } else {
      openDrawer();
    }
  }

  /** 開啟全螢幕大圖燈箱 */
  function openLightbox(src: string, orientClass = ''): void {
    lightboxImage.value = src;
    lightboxOrientClass.value = orientClass;
    lightboxOpen.value = true;
    syncBodyOverflow();
  }

  /** 關閉全螢幕大圖燈箱 */
  function closeLightbox(): void {
    lightboxOpen.value = false;
    syncBodyOverflow();
  }

  /** 全域鍵盤導覽：嚴格維護 Escape 關閉優先序與左右鍵切換卡牌 */
  function handleKeydown(e: KeyboardEvent): void {
    // 按下 Escape 時依最上層優先順序逐層關閉（燈箱 → 卡牌詳情 → 符號 → 備份 → 組牌 → 抽屜）
    if (e.key === 'Escape') {
      if (lightboxOpen.value) {
        closeLightbox();
      } else if (cardModalOpen.value) {
        closeCardModalOnly();
      } else if (symbolModalOpen.value) {
        closeSymbolModal();
      } else if (backupModalOpen.value) {
        closeBackupModal();
      } else if (deckModalOpen.value) {
        closeDeckModal();
      } else if (drawerOpen.value) {
        closeDrawer();
      }
    } else if (cardModalOpen.value && !lightboxOpen.value) {
      // 僅在卡牌詳情開啟且未開啟大圖燈箱時，支援方向鍵切換前後張卡牌
      if (e.key === 'ArrowLeft' && !isPrevDisabled.value) {
        goToPrevCard();
      } else if (e.key === 'ArrowRight' && !isNextDisabled.value) {
        goToNextCard();
      }
    }
  }

  return {
    store: {
      cardModalOpen,
      activeCardId,
      activeSide,
      activeCard,
      isPrevDisabled,
      isNextDisabled,
      symbolModalOpen,
      deckModalOpen,
      backupModalOpen,
      drawerOpen,
      lightboxOpen,
      lightboxImage,
      lightboxOrientClass,
      setFilteredIdsSource,
      openCardModal,
      closeCardModalOnly,
      setActiveSide,
      goToPrevCard,
      goToNextCard,
      openSymbolModal,
      closeSymbolModal,
      openDeckModal,
      closeDeckModal,
      openBackupModal,
      closeBackupModal,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      openLightbox,
      closeLightbox,
    } satisfies ModalsStore,
    handleKeydown,
  };
}

/** 模組層級單例封裝（含 store 與共用鍵盤事件處理器） */
let singletonBundle: ReturnType<typeof createModalsStore> | null = null;
/** 目前掛載並使用全站鍵盤監聽的活躍元件引用計數 */
let singletonListenerCount = 0;

/**
 * 統一管理全站彈窗（CardDetail、SymbolGuide、BackupModal、DeckBuilder、Lightbox）與導覽抽屜（NavDrawer）
 * 開關狀態、body 捲動鎖定不變量，以及單一全域鍵盤監聽（含元件卸載計數保護）
 */
export function useModals(options?: Partial<UseModalsOptions>): ModalsStore {
  // 若明確傳入客製卡牌陣列，回傳隔離測試實例
  if (options?.cards) {
    const isolated = createModalsStore(options.filteredIds ?? ref<string[]>([]), options.cards);
    // 於 Vue 元件內掛載時獨立綁定與清理 keydown 監聽
    if (getCurrentInstance()) {
      onMounted(() => {
        if (typeof document !== 'undefined') {
          document.addEventListener('keydown', isolated.handleKeydown);
        }
      });
      onUnmounted(() => {
        if (typeof document !== 'undefined') {
          document.removeEventListener('keydown', isolated.handleKeydown);
          document.body.style.overflow = '';
        }
      });
    }
    return isolated.store;
  }

  // 首次呼叫時懶初始化全站單例；若後續頁面傳入新的 filteredIds 則即時切換導覽清單來源
  if (!singletonBundle) {
    const defaultIdsRef = options?.filteredIds ?? useCardCatalog().filteredIds;
    singletonBundle = createModalsStore(defaultIdsRef, CARDS);
  } else if (options?.filteredIds) {
    singletonBundle.store.setFilteredIdsSource(options.filteredIds);
  }

  /** 取得單例封裝參照 */
  const bundle = singletonBundle;

  // 在 Vue 元件內使用計數器管理全域 keydown 監聽，避免單一元件卸載時移除全站監聽
  if (getCurrentInstance()) {
    onMounted(() => {
      if (typeof document !== 'undefined') {
        // 僅在第一個使用元件掛載時註冊全域鍵盤監聽
        if (singletonListenerCount === 0) {
          document.addEventListener('keydown', bundle.handleKeydown);
        }
        singletonListenerCount += 1;
      }
    });

    onUnmounted(() => {
      if (typeof document !== 'undefined') {
        singletonListenerCount = Math.max(0, singletonListenerCount - 1);
        // 僅在所有使用元件皆卸載後才移除監聽並還原捲動樣式
        if (singletonListenerCount === 0) {
          document.removeEventListener('keydown', bundle.handleKeydown);
          document.body.style.overflow = '';
        }
      }
    });
  }

  return bundle.store;
}
