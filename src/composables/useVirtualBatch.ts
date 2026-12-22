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
  let observer: IntersectionObserver | null = null;

  /** 實際渲染於 DOM 中的切片陣列 */
  const visibleItems = computed<T[]>(() => sourceList.value.slice(0, visibleLimit.value));

  /** 是否仍有尚未載入之剩餘項目 */
  const hasMore = computed<boolean>(() => visibleLimit.value < sourceList.value.length);

  /** 手動或自動載入下一批項目 */
  function loadMore(): void {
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

  function bindObserver(): void {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      visibleLimit.value = sourceList.value.length;
      return;
    }
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (!sentinelRef.value) return;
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

  watch(sentinelRef, () => {
    bindObserver();
  });

  onMounted(() => {
    bindObserver();
  });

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
