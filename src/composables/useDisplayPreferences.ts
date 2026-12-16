import { getCurrentInstance, onMounted, ref, type Ref } from 'vue';
import { STORAGE_DISPLAY_KEY } from '../data/constants';
import type { DisplayPreferences } from '../types/card';

/**
 * 從 LocalStorage 安全讀取圖示與文字顯示偏好（含互斥矯正）
 */
function loadDisplayPreferences(): DisplayPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_DISPLAY_KEY);
    if (!raw) return { hideIcons: false, hideIconText: false };
    const parsed = JSON.parse(raw) as Partial<DisplayPreferences>;
    const hideIcons = Boolean(parsed?.hideIcons);
    return {
      hideIcons,
      hideIconText: !hideIcons && Boolean(parsed?.hideIconText),
    };
  } catch {
    return { hideIcons: false, hideIconText: false };
  }
}

export interface DisplayPreferencesStore {
  hideIcons: Ref<boolean>;
  hideIconText: Ref<boolean>;
  toggleHideIcons: () => void;
  toggleHideIconText: () => void;
  replaceDisplayPreferences: (prefs: DisplayPreferences) => void;
}

/** 建立顯示偏好管理實例 */
function createDisplayPreferencesStore(): DisplayPreferencesStore {
  const initial = loadDisplayPreferences();
  const hideIcons = ref<boolean>(initial.hideIcons);
  const hideIconText = ref<boolean>(initial.hideIconText);

  /** 同步 body CSS class（hide-icons / hide-icon-text） */
  function applyBodyClasses(): void {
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
    if (hideIcons.value) {
      hideIconText.value = false;
    }
    savePreferences();
    applyBodyClasses();
  }

  /** 切換「隱藏文字」（開啟時自動關閉「隱藏 Icon」） */
  function toggleHideIconText(): void {
    hideIconText.value = !hideIconText.value;
    if (hideIconText.value) {
      hideIcons.value = false;
    }
    savePreferences();
    applyBodyClasses();
  }

  /** 批次替換顯示偏好（含互斥矯正、持久化並同步套用至 document.body） */
  function replaceDisplayPreferences(prefs: DisplayPreferences): void {
    const nextHideIcons = Boolean(prefs?.hideIcons);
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

let singletonStore: DisplayPreferencesStore | null = null;

/**
 * 管理「隱藏 Icon」與「隱藏文字」互斥顯示偏好，並同步至 document.body 與 LocalStorage（全站單例）
 */
export function useDisplayPreferences(): DisplayPreferencesStore {
  if (!singletonStore) {
    singletonStore = createDisplayPreferencesStore();
  }
  const store = singletonStore;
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
