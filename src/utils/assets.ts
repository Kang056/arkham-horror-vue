/**
 * @file 靜態資產路徑解析工具（Assets Helper）
 * 統一處理卡圖與靜態檔案之 BASE_URL 拼接，確保本機開發與 GitHub Pages 子路徑部署皆正確載入。
 */

/**
 * 解析卡圖靜態資產 URL，確保於 GitHub Pages 子路徑（BASE_URL）與本機開發伺服器皆可正確載入
 */
export function resolveCardImageUrl(relPath: string): string {
  // 空字串直接回傳，避免產生無效圖片網址
  if (!relPath) return '';
  // 若已為 data: URI 或完整 http(s) 網址，直接原樣回傳不重複拼接
  if (/^(?:data:|https?:)/i.test(relPath)) return relPath;
  // 讀取 Vite 注入的公開子路徑前綴（預設為 '/'）
  const base = import.meta.env.BASE_URL || '/';
  // 正規化尾端與開頭斜線後拼接完整路徑回傳
  return `${base.replace(/\/?$/, '/')}${relPath.replace(/^\/+/, '')}`;
}
