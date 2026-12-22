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

export interface ModalsStore {
  cardModalOpen: Ref<boolean>;
  activeCardId: Ref<string | null>;
  activeSide: Ref<CardSide>;
  activeCard: ComputedRef<Card | null>;
  isPrevDisabled: ComputedRef<boolean>;
  isNextDisabled: ComputedRef<boolean>;
  symbolModalOpen: Ref<boolean>;
  deckModalOpen: Ref<boolean>;
  backupModalOpen: Ref<boolean>;
  drawerOpen: Ref<boolean>;
  lightboxOpen: Ref<boolean>;
  lightboxImage: Ref<string>;
  lightboxOrientClass: Ref<string>;
  setFilteredIdsSource: (idsRef: Ref<string[]>) => void;
  openCardModal: (cardId: string) => void;
  closeCardModalOnly: () => void;
  setActiveSide: (side: CardSide) => void;
  goToPrevCard: () => void;
  goToNextCard: () => void;
  openSymbolModal: () => void;
  closeSymbolModal: () => void;
  openDeckModal: () => void;
  closeDeckModal: () => void;
  openBackupModal: () => void;
  closeBackupModal: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  openLightbox: (src: string, orientClass?: string) => void;
  closeLightbox: () => void;
}

/** 建立彈窗與抽屜管理實例 */
function createModalsStore(initialIdsRef: Ref<string[]>, allCards: Card[]) {
  const filteredIdsSource = shallowRef<{ current: Ref<string[]> }>({ current: initialIdsRef });

  const cardModalOpen = ref<boolean>(false);
  const activeCardId = ref<string | null>(null);
  const activeSide = ref<CardSide>('front');

  const symbolModalOpen = ref<boolean>(false);
  const deckModalOpen = ref<boolean>(false);
  const backupModalOpen = ref<boolean>(false);
  const drawerOpen = ref<boolean>(false);

  const lightboxOpen = ref<boolean>(false);
  const lightboxImage = ref<string>('');
  const lightboxOrientClass = ref<string>('');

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
    const prevId = activeIds.value[activeCardIndex.value - 1];
    if (prevId) openCardModal(prevId);
  }

  /** 切換至篩選結果中的下一張卡牌 */
  function goToNextCard(): void {
    if (isNextDisabled.value) return;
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

let singletonBundle: ReturnType<typeof createModalsStore> | null = null;
let singletonListenerCount = 0;

/**
 * 統一管理全站彈窗（CardDetail、SymbolGuide、BackupModal、DeckBuilder、Lightbox）與導覽抽屜（NavDrawer）
 * 開關狀態、body 捲動鎖定不變量，以及單一全域鍵盤監聽（含元件卸載計數保護）
 */
export function useModals(options?: Partial<UseModalsOptions>): ModalsStore {
  // 若明確傳入客製卡牌陣列，回傳隔離測試實例
  if (options?.cards) {
    const isolated = createModalsStore(options.filteredIds ?? ref<string[]>([]), options.cards);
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

  if (!singletonBundle) {
    const defaultIdsRef = options?.filteredIds ?? useCardCatalog().filteredIds;
    singletonBundle = createModalsStore(defaultIdsRef, CARDS);
  } else if (options?.filteredIds) {
    singletonBundle.store.setFilteredIdsSource(options.filteredIds);
  }

  const bundle = singletonBundle;

  // 在 Vue 元件內使用計數器管理全域 keydown 監聽，避免單一元件卸載時移除全站監聽
  if (getCurrentInstance()) {
    onMounted(() => {
      if (typeof document !== 'undefined') {
        if (singletonListenerCount === 0) {
          document.addEventListener('keydown', bundle.handleKeydown);
        }
        singletonListenerCount += 1;
      }
    });

    onUnmounted(() => {
      if (typeof document !== 'undefined') {
        singletonListenerCount = Math.max(0, singletonListenerCount - 1);
        if (singletonListenerCount === 0) {
          document.removeEventListener('keydown', bundle.handleKeydown);
          document.body.style.overflow = '';
        }
      }
    });
  }

  return bundle.store;
}
