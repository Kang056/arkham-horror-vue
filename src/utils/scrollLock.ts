/**
 * @file 全站統一彈窗背景滾動鎖定管理器（Scroll Lock Manager）
 * 使用來源鍵 Set 避免多層彈窗互相誤解鎖，同時鎖定 <html> 與 <body> 的 overflow 與 overscroll-behavior，
 * 防止桌機滾輪與手機觸控穿透滾動外層頁面。
 */

/** 目前處於鎖定狀態的彈窗識別鍵集合（只要集合非空即維持頁面滾動鎖定） */
const activeLockIds = new Set<string>();

/** 依 activeLockIds 狀態同步更新 <html> 與 <body> 的鎖定樣式與 class */
function applyLockState(): void {
  // 非瀏覽器環境（如 Vitest / SSR）直接略過 DOM 操作
  if (typeof document === 'undefined') return;
  // 判斷目前是否仍有任一彈窗要求鎖定背景滾動
  const locked = activeLockIds.size > 0;
  // 取得根元素 <html> 與主體 <body> 參考
  const html = document.documentElement;
  const body = document.body;

  if (locked) {
    // 加上鎖定標記 class 並封鎖捲動與橡皮筋回彈穿透
    html.classList.add('modal-scroll-locked');
    body.classList.add('modal-scroll-locked');
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';
  } else {
    // 所有彈窗皆關閉時移除鎖定 class 並還原內聯樣式
    html.classList.remove('modal-scroll-locked');
    body.classList.remove('modal-scroll-locked');
    html.style.overflow = '';
    body.style.overflow = '';
    html.style.overscrollBehavior = '';
    body.style.overscrollBehavior = '';
  }
}

/** 設定指定彈窗來源的滾動鎖定狀態 */
export function setScrollLock(lockId: string, locked: boolean): void {
  // 依開關將來源鍵加入或移出鎖定集合
  if (locked) {
    activeLockIds.add(lockId);
  } else {
    activeLockIds.delete(lockId);
  }
  // 立即同步套用最新滾動鎖定狀態至 DOM
  applyLockState();
}
