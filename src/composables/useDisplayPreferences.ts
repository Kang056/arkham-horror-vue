/**
 * @file 卡牌圖示與內文文字顯示偏好管理（模組單例 Composable）
 * 控制「隱藏 Icon」與「隱藏文字」兩項互斥視覺開關，自動同步 document.body CSS class
 * 與 LocalStorage 持久化，讓玩家可依閱讀習慣切換純文字或純符號模式。
 */
import { getCurrentInstance, onMounted, ref, type Ref } from 'vue';
import { STORAGE_DISPLAY_KEY } from '../data/constants';
import type { DisplayPreferences } from '../types/card';

/**
 * 從 LocalStorage 安全讀取圖示與文字顯示偏好（含互斥矯正）
 */
function loadDisplayPreferences(): DisplayPreferences {
  try {
    /** 本地端儲存的原始偏好設定字串 */
    const raw = localStorage.getItem(STORAGE_DISPLAY_KEY);
    // 無既有設定時回傳預設值（兩者皆顯示）
    if (!raw) return { hideIcons: false, hideIconText: false };
    /** 反序列化後的部分偏好物件 */
    const parsed = JSON.parse(raw) as Partial<DisplayPreferences>;
    /** 是否隱藏圖示 */
    const hideIcons = Boolean(parsed?.hideIcons);
    // 互斥矯正：若已啟用 hideIcons，則強制關閉 hideIconText，避免圖文皆不可見
    return {
      hideIcons,
      hideIconText: !hideIcons && Boolean(parsed?.hideIconText),
    };
  } catch {
    // 讀取或解析失敗時回退預設顯示狀態
    return { hideIcons: false, hideIconText: false };
  }
}

/** 顯示偏好狀態儲存介面 */
export interface DisplayPreferencesStore {
  /** 是否隱藏卡牌內嵌 SVG 圖示（與 hideIconText 互斥） */
  hideIcons: Ref<boolean>;
  /** 是否隱藏圖示旁的中文名稱文字（與 hideIcons 互斥） */
  hideIconText: Ref<boolean>;
  /** 切換「隱藏 Icon」狀態並持久化 */
  toggleHideIcons: () => void;
  /** 切換「隱藏文字」狀態並持久化 */
  toggleHideIconText: () => void;
  /** 批次覆寫顯示偏好（供備份還原使用） */
  replaceDisplayPreferences: (prefs: DisplayPreferences) => void;
}

/** 建立顯示偏好管理實例 */
function createDisplayPreferencesStore(): DisplayPreferencesStore {
  /** 初始載入之偏好設定 */
  const initial = loadDisplayPreferences();
  /** 隱藏圖示響應式旗標 */
  const hideIcons = ref<boolean>(initial.hideIcons);
  /** 隱藏圖示說明文字響應式旗標 */
  const hideIconText = ref<boolean>(initial.hideIconText);

  /** 同步 body CSS class（hide-icons / hide-icon-text） */
  function applyBodyClasses(): void {
    // SSR 或無 DOM 環境直接略過
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('hide-icons', hideIcons.value);
    document.body.classList.toggle('hide-icon-text', hideIconText.value);
  }

  /** 持久化偏好至 LocalStorage */
  function savePreferences(): void {
    try {
      localStorage.setItem(
        STORAGE_DISPLAY_KEY,
        JSON.stringify({
          hideIcons: hideIcons.value,
          hideIconText: hideIconText.value,
        }),
      );
    } catch {
      // 受限環境忽略儲存錯誤
    }
  }

  /** 切換「隱藏 Icon」（開啟時自動關閉「隱藏文字」） */
  function toggleHideIcons(): void {
    hideIcons.value = !hideIcons.value;
    // 確保互斥規則，避免同時隱藏圖示與文字
    if (hideIcons.value) {
      hideIconText.value = false;
    }
    savePreferences();
    applyBodyClasses();
  }

  /** 切換「隱藏文字」（開啟時自動關閉「隱藏 Icon」） */
  function toggleHideIconText(): void {
    hideIconText.value = !hideIconText.value;
    // 確保互斥規則，避免同時隱藏文字與圖示
    if (hideIconText.value) {
      hideIcons.value = false;
    }
    savePreferences();
    applyBodyClasses();
  }

  /** 批次替換顯示偏好（含互斥矯正、持久化並同步套用至 document.body） */
  function replaceDisplayPreferences(prefs: DisplayPreferences): void {
    /** 矯正後的隱藏圖示狀態 */
    const nextHideIcons = Boolean(prefs?.hideIcons);
    /** 矯正後的隱藏文字狀態（受 hideIcons 互斥約束） */
    const nextHideIconText = !nextHideIcons && Boolean(prefs?.hideIconText);
    hideIcons.value = nextHideIcons;
    hideIconText.value = nextHideIconText;
    savePreferences();
    applyBodyClasses();
  }

  // 立即套用一次以確保首次渲染前即與偏好一致
  applyBodyClasses();

  return {
    hideIcons,
    hideIconText,
    toggleHideIcons,
    toggleHideIconText,
    replaceDisplayPreferences,
  };
}

/** 模組層級單例快取，確保全站共用同一組顯示偏好 */
let singletonStore: DisplayPreferencesStore | null = null;

/**
 * 管理「隱藏 Icon」與「隱藏文字」互斥顯示偏好，並同步至 document.body 與 LocalStorage（全站單例）
 */
export function useDisplayPreferences(): DisplayPreferencesStore {
  // 首次呼叫時懶初始化單例
  if (!singletonStore) {
    singletonStore = createDisplayPreferencesStore();
  }
  /** 取得單例參照供生命週期掛載閉包使用 */
  const store = singletonStore;
  // 若於 Vue 元件 setup 期間呼叫，於掛載完成後再次確認 body class 同步
  if (getCurrentInstance()) {
    onMounted(() => {
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('hide-icons', store.hideIcons.value);
        document.body.classList.toggle('hide-icon-text', store.hideIconText.value);
      }
    });
  }
  return store;
}
