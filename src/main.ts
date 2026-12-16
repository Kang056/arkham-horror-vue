import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import './styles/main.css';
import './styles/hero.css';
import './styles/tools.css';

// 依 Vite BASE_URL 動態注入官方真實仿舊木紋羊皮紙材質路徑（相容本機與 GitHub Pages 子路徑）
if (typeof document !== 'undefined') {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--parchment-wood-img', `url("${baseUrl}img/hero/parchment-wood-tex.jpg")`);
  rootStyle.setProperty('--teal-wood-img', `url("${baseUrl}img/hero/teal-wood-tex.jpg")`);
}

// 建立並掛載「詭鎮奇談：卡牌速查手冊」Vue 3 應用程式（啟用全站路由與樣式系統）
createApp(App).use(router).mount('#app');
