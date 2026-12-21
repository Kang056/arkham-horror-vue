/**
 * 全站統一彈窗背景滾動鎖定管理器（使用來源鍵 Set 避免多層彈窗互相誤解鎖）
 * 同時鎖定 <html> 與 <body> 的 overflow 與 overscroll-behavior，防止桌機滾輪與手機觸控穿透滾動外層頁面。
 */
const activeLockIds = new Set<string>();

function applyLockState(): void {
  if (typeof document === 'undefined') return;
  const locked = activeLockIds.size > 0;
  const html = document.documentElement;
  const body = document.body;

  if (locked) {
    html.classList.add('modal-scroll-locked');
    body.classList.add('modal-scroll-locked');
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';
  } else {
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
  if (locked) {
    activeLockIds.add(lockId);
  } else {
    activeLockIds.delete(lockId);
  }
  applyLockState();
}
