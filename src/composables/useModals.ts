import { computed, onMounted, onUnmounted, ref, type Ref } from 'vue';
import { CARDS } from '../data/cards';
import type { Card, CardSide } from '../types/card';

export interface UseModalsOptions {
  filteredIds: Ref<string[]>;
  cards?: Card[];
}

/**
 * 統一管理四大彈窗（CardDetail、SymbolGuide、DeckBuilder、Lightbox）開關狀態、
 * body 捲動鎖定不變量，以及全域鍵盤（Escape / ArrowLeft / ArrowRight）互動導覽
 */
export function useModals(options: UseModalsOptions) {
  const allCards = options.cards ?? CARDS;
  const { filteredIds } = options;

  const cardModalOpen = ref<boolean>(false);
  const activeCardId = ref<string | null>(null);
  const activeSide = ref<CardSide>('front');

  const symbolModalOpen = ref<boolean>(false);
  const deckModalOpen = ref<boolean>(false);

  const lightboxOpen = ref<boolean>(false);
  const lightboxImage = ref<string>('');
  const lightboxOrientClass = ref<string>('');

  /** 目前開啟詳情之卡牌資料 */
  const activeCard = computed<Card | null>(() => {
    if (!activeCardId.value) return null;
    return allCards.find((c) => c.id === activeCardId.value) || null;
  });

  /** 目前卡牌於篩選列表中的索引位置 */
  const activeCardIndex = computed<number>(() => {
    if (!activeCardId.value) return -1;
    return filteredIds.value.indexOf(activeCardId.value);
  });

  /** 是否禁用「上一張」按鈕 */
  const isPrevDisabled = computed<boolean>(() => activeCardIndex.value <= 0);

  /** 是否禁用「下一張」按鈕 */
  const isNextDisabled = computed<boolean>(() => {
    const idx = activeCardIndex.value;
    return idx === -1 || idx >= filteredIds.value.length - 1;
  });

  /** 依據三大主彈窗開啟狀態同步 body overflow（三者皆關閉時才恢復捲動） */
  function syncBodyOverflow(): void {
    if (typeof document === 'undefined') return;
    if (cardModalOpen.value || symbolModalOpen.value || deckModalOpen.value) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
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

  /** 僅關閉卡牌詳情彈窗（若牌組或符號彈窗仍開啟，保持背景捲動鎖定） */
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
    const prevId = filteredIds.value[activeCardIndex.value - 1];
    if (prevId) openCardModal(prevId);
  }

  /** 切換至篩選結果中的下一張卡牌 */
  function goToNextCard(): void {
    if (isNextDisabled.value) return;
    const nextId = filteredIds.value[activeCardIndex.value + 1];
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

  /** 開啟全螢幕大圖燈箱 */
  function openLightbox(src: string, orientClass = ''): void {
    lightboxImage.value = src;
    lightboxOrientClass.value = orientClass;
    lightboxOpen.value = true;
  }

  /** 關閉全螢幕大圖燈箱 */
  function closeLightbox(): void {
    lightboxOpen.value = false;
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
      } else if (deckModalOpen.value) {
        closeDeckModal();
      }
    } else if (cardModalOpen.value && !lightboxOpen.value) {
      if (e.key === 'ArrowLeft' && !isPrevDisabled.value) {
        goToPrevCard();
      } else if (e.key === 'ArrowRight' && !isNextDisabled.value) {
        goToNextCard();
      }
    }
  }

  onMounted(() => {
    document.addEventListener('keydown', handleKeydown);
  });

  onUnmounted(() => {
    document.removeEventListener('keydown', handleKeydown);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  });

  return {
    cardModalOpen,
    activeCardId,
    activeSide,
    activeCard,
    isPrevDisabled,
    isNextDisabled,
    symbolModalOpen,
    deckModalOpen,
    lightboxOpen,
    lightboxImage,
    lightboxOrientClass,
    openCardModal,
    closeCardModalOnly,
    setActiveSide,
    goToPrevCard,
    goToNextCard,
    openSymbolModal,
    closeSymbolModal,
    openDeckModal,
    closeDeckModal,
    openLightbox,
    closeLightbox,
  };
}
