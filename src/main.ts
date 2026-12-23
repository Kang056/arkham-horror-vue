/**
 * @file 應用程式唯一進入點（Entry Point）
 * 負責依序載入本地離線字型（Noto Serif TC）、全站設計規範 Tokens 與樣式層、
 * 注入相容 GitHub Pages 子路徑的 CSS 貼圖變數，並掛載 Vue 3 根元件與 Router。
 */
import '@fontsource/noto-serif-tc/700.css';
import '@fontsource/noto-serif-tc/900.css';
import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import './styles/design-tokens.css';
import './styles/main.css';
import './styles/hero.css';
import './styles/tools.css';
import './styles/motion.css';
import './styles/transition.css';

// 依 Vite BASE_URL 動態注入卡片左側職業邊條之仿舊木紋羊皮紙疊加貼圖路徑（WebP 壓縮版）
if (typeof document !== 'undefined') {
  // 取得建置設定的公開子路徑前綴（預設為根目錄 '/'）
  const baseUrl = import.meta.env.BASE_URL || '/';
  // 寫入根元素 CSS 自訂屬性，供全站樣式透過 var(--wood-bar-tex-img) 引用
  document.documentElement.style.setProperty(
    '--wood-bar-tex-img',
    `url("${baseUrl}img/hero/wood-bar-tex.webp")`,
  );
}

// 建立並掛載「詭鎮奇談：卡牌速查手冊」Vue 3 應用程式（啟用全站路由與樣式系統）
createApp(App).use(router).mount('#app');
