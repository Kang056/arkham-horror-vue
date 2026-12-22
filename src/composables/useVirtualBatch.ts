/**
 * @file 視窗分批漸進渲染控制器（輕量虛擬滾動 Composable）
 * 透過 IntersectionObserver 僅先渲染首屏指定筆數，於捲動接近列表底部哨兵元素時自動追加下一批，
 * 搭配 CSS content-visibility: auto 有效降低行動端 DOM 負擔。
 */
import { computed, onMounted, onUnmounted, ref, watch, type ComputedRef, type Ref } from 'vue';

/**
 * 視窗分批漸進渲染 Composable（輕量虛擬滾動機制）
 * 透過 IntersectionObserver 僅先渲染首屏 batchSize 筆項目，捲動接近底部前自動無縫追加下一批，
 * 搭配 CSS `content-visibility: auto` 大幅降低行動端 DOM 節點數與繪製耗電。
 */
export function useVirtualBatch<T>(
  sourceList: Ref<T[]> | ComputedRef<T[]>,
  batchSize = 24,
) {
  /** 目前已展開渲染的項目上限數 */
  const visibleLimit = ref<number>(batchSize);
  /** 底部捲動觸發哨兵元素參照 */
  const sentinelRef = ref<HTMLElement | null>(null);
  /** 監測哨兵元素進入可視區域的 IntersectionObserver 實例 */
  let observer: IntersectionObserver | null = null;

  /** 實際渲染於 DOM 中的切片陣列 */
  const visibleItems = computed<T[]>(() => sourceList.value.slice(0, visibleLimit.value));

  /** 是否仍有尚未載入之剩餘項目 */
  const hasMore = computed<boolean>(() => visibleLimit.value < sourceList.value.length);

  /** 手動或自動載入下一批項目 */
  function loadMore(): void {
    // 已全部渲染完成時直接結束
    if (!hasMore.value) return;
    visibleLimit.value = Math.min(sourceList.value.length, visibleLimit.value + batchSize);
  }

  /** 當來源列表因篩選／排序變動時，重置為首批數量以維持首屏流暢度 */
  watch(
    () => sourceList.value,
    () => {
      visibleLimit.value = batchSize;
    },
  );

  /** 綁定或重新綁定 IntersectionObserver 監聽底部哨兵元素 */
  function bindObserver(): void {
    // 若處於 SSR 或不支援 IntersectionObserver 的舊環境，直接展開全部項目
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      visibleLimit.value = sourceList.value.length;
      return;
    }
    // 重新綁定前先釋放舊的觀察器實例
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    // 哨兵元素尚未掛載或已隱藏（例如無更多資料）時略過
    if (!sentinelRef.value) return;
    // 提前 480px 預載下一批，確保使用者滑動時無明顯卡頓
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { rootMargin: '480px 0px' },
    );
    observer.observe(sentinelRef.value);
  }

  /** 監聽哨兵元素 DOM 參照變化（如條件渲染切換）並重新綁定觀察器 */
  watch(sentinelRef, () => {
    bindObserver();
  });

  /** 元件掛載完成後初始化捲動哨兵監聽 */
  onMounted(() => {
    bindObserver();
  });

  /** 元件卸載時釋放觀察器避免記憶體洩漏 */
  onUnmounted(() => {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  });

  return {
    visibleItems,
    hasMore,
    sentinelRef,
    loadMore,
  };
}
