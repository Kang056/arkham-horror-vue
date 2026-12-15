/**
 * 解析卡圖靜態資產 URL，確保於 GitHub Pages 子路徑（BASE_URL）與本機開發伺服器皆可正確載入
 */
export function resolveCardImageUrl(relPath: string): string {
  if (!relPath) return '';
  if (/^(?:data:|https?:)/i.test(relPath)) return relPath;
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/?$/, '/')}${relPath.replace(/^\/+/, '')}`;
}
