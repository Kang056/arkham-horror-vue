import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Vite 設定檔：支援 GitHub Pages 子路徑託管（預設 /arkham-horror-vue/）與靜態資料分包優化
export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/arkham-horror-vue/',
  plugins: [vue()],
  build: {
    // 靜態卡牌資料與 SVG 圖示庫獨立拆分 chunk，降低主入口體積並提升瀏覽器快取命中率
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('/node_modules/vue') || normalized.includes('/node_modules/@vue')) {
            return 'vendor-vue';
          }
          if (normalized.includes('/node_modules/gsap')) {
            return 'vendor-gsap';
          }
          if (normalized.includes('/src/data/cards.ts')) {
            return 'data-cards';
          }
          if (normalized.includes('/src/data/icons.ts')) {
            return 'data-icons';
          }
          return undefined;
        },
      },
    },
  },
});
