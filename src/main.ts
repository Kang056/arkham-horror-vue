import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import './styles/main.css';
import './styles/hero.css';
import './styles/tools.css';

// 建立並掛載「詭鎮奇談：卡牌速查手冊」Vue 3 應用程式（啟用全站路由與樣式系統）
createApp(App).use(router).mount('#app');
