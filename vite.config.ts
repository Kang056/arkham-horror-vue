import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Vite 設定檔：支援 GitHub Pages 子路徑託管（預設 /arkham-horror-vue/）
export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/arkham-horror-vue/',
  plugins: [vue()],
});
