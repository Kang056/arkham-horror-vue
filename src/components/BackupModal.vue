<script setup lang="ts">
/**
 * @file 全站資料備份與牌組分享滿版彈窗（BackupModal）
 * 支援 AES-256-GCM 加密備份字串匯出與自動解密匯入（密碼 AHC100-AHC105）、
 * 合併／覆蓋還原策略、單副牌組純文字牌表與 v2 壓縮分享連結產生。
 */
import { computed, ref, watch } from 'vue';
import { useDeckBuilder } from '../composables/useDeckBuilder';
import { useDisplayPreferences } from '../composables/useDisplayPreferences';
import { useFavorites } from '../composables/useFavorites';
import { useModals } from '../composables/useModals';
import type { BackupValidationResult } from '../types/card';
import {
  decryptAndValidateBackup,
  exportEncryptedBackup,
  formatDeckAsText,
  generateDeckShareUrl,
} from '../utils/backupCodec';

const { backupModalOpen, closeBackupModal } = useModals();
const { favorites, favCount, replaceFavorites } = useFavorites();
const { hideIcons, hideIconText, replaceDisplayPreferences } = useDisplayPreferences();
const { decks, activeDeck, getDeckDisplayTitle, importDecks } = useDeckBuilder();

/** 匯入區原始加密備份字串 */
const rawImportText = ref<string>('');
/** 匯出區最新產生的 AES-256-GCM 加密字串 */
const exportedEncryptedText = ref<string>('');
/** 非同步解密驗證狀態與結果 */
const isDecrypting = ref<boolean>(false);
const parsedPreview = ref<BackupValidationResult | null>(null);
let decryptReqSeq = 0;

const importStatusMsg = ref<string>('');
const importStatusType = ref<'success' | 'error' | ''>('');
const exportStatusMsg = ref<string>('');
const copyStatusMsg = ref<string>('');
const selectedExportDeckId = ref<string>('');

/** 監聽匯入輸入內容，非同步以 AES-256-GCM 解密並驗證備份結構 */
watch(rawImportText, async (val) => {
  const trimmed = val.trim();
  const seq = ++decryptReqSeq;
  if (!trimmed) {
    parsedPreview.value = null;
    isDecrypting.value = false;
    return;
  }
  isDecrypting.value = true;
  const result = await decryptAndValidateBackup(trimmed);
  if (seq !== decryptReqSeq) return;
  parsedPreview.value = result;
  isDecrypting.value = false;
});

/** 單副牌組匯出／分享目標牌組 */
const targetShareDeck = computed(() => {
  const found = decks.value.find((d) => d.id === selectedExportDeckId.value);
  return found || activeDeck.value;
});

/** 單副牌組純文字牌表內容 */
const deckTextPreview = computed<string>(() => {
  return formatDeckAsText(targetShareDeck.value);
});

/** 單副牌組壓縮分享連結 */
const deckShareUrl = computed<string>(() => {
  return generateDeckShareUrl(targetShareDeck.value);
});

/** 每次開啟備份彈窗時同步預設選取目前編輯牌組並重置提示訊息 */
watch(backupModalOpen, (open) => {
  if (open) {
    selectedExportDeckId.value = activeDeck.value.id;
    exportedEncryptedText.value = '';
    importStatusMsg.value = '';
    importStatusType.value = '';
    exportStatusMsg.value = '';
    copyStatusMsg.value = '';
  }
});

/** 點擊背景遮罩關閉彈窗 */
function onBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
    closeBackupModal();
  }
}

/** 匯出全站 AES-256-GCM 加密備份字串並下載檔案 */
async function handleExportEncrypted(downloadFile: boolean): Promise<void> {
  try {
    const encrypted = await exportEncryptedBackup(
      {
        favorites: Array.from(favorites.value),
        decks: decks.value,
        displayPreferences: {
          hideIcons: hideIcons.value,
          hideIconText: hideIconText.value,
        },
      },
      { download: downloadFile },
    );
    exportedEncryptedText.value = encrypted;
    if (downloadFile) {
      exportStatusMsg.value = `✓ 已以 AES-256-GCM 加密並下載 ${decks.value.length} 副牌組與 ${favCount.value} 張收藏卡牌`;
    } else {
      await copyToClipboard(encrypted, 'AES-256-GCM 加密備份字串');
      exportStatusMsg.value = `✓ 已產生並複製加密備份字串（${decks.value.length} 副牌組、${favCount.value} 張收藏）`;
    }
  } catch (err) {
    exportStatusMsg.value = err instanceof Error ? err.message : 'AES-256-GCM 加密匯出失敗';
  }
}

/** 讀取本機上傳之加密備份檔案 */
function handleFileUpload(event: Event): void {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    rawImportText.value = typeof reader.result === 'string' ? reader.result : '';
    importStatusMsg.value = '';
    importStatusType.value = '';
  };
  reader.onerror = () => {
    importStatusMsg.value = '無法讀取檔案，請確認檔案為 UTF-8 文字加密備份檔。';
    importStatusType.value = 'error';
  };
  reader.readAsText(file, 'utf-8');
  if (input) input.value = '';
}

/** 執行匯入還原（合併或完整覆蓋） */
function handleApplyImport(strategy: 'merge' | 'replace'): void {
  const result = parsedPreview.value;
  if (!result) {
    importStatusMsg.value = '請先選擇加密備份檔或貼上 AES-256-GCM 加密備份字串。';
    importStatusType.value = 'error';
    return;
  }
  if (!result.ok) {
    importStatusMsg.value = result.error;
    importStatusType.value = 'error';
    return;
  }

  const { payload } = result;
  if (strategy === 'replace') {
    replaceFavorites(payload.favorites);
  } else {
    const mergedFavs = Array.from(new Set([...favorites.value, ...payload.favorites]));
    replaceFavorites(mergedFavs);
  }

  importDecks(payload.decks, strategy);

  if (payload.displayPreferences) {
    replaceDisplayPreferences(payload.displayPreferences);
  }

  selectedExportDeckId.value = activeDeck.value.id;
  importStatusType.value = 'success';
  importStatusMsg.value =
    strategy === 'replace'
      ? `✓ 已完整覆蓋還原 ${payload.decks.length} 副牌組與 ${payload.favorites.length} 張收藏`
      : `✓ 已合併匯入 ${payload.decks.length} 副牌組與收藏清單`;
}

/** 通用剪貼簿複製 helper（含受限環境 fallback） */
async function copyToClipboard(text: string, label: string): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else if (typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    copyStatusMsg.value = `✓ 已複製${label}`;
  } catch {
    copyStatusMsg.value = `無法自動寫入剪貼簿，請手動全選複製${label}`;
  }
}
</script>

<template>
  <div
    id="backupModal"
    class="modal-backdrop backup-backdrop"
    :class="{ open: backupModalOpen }"
    role="dialog"
    aria-modal="true"
    aria-labelledby="backupModalTitle"
    @click="onBackdropClick"
  >
    <div class="modal-sheet backup-sheet">
      <div class="modal-header">
        <h2 id="backupModalTitle" class="modal-title">資料備份與牌組分享</h2>
        <button
          id="closeBackupModalBtn"
          type="button"
          class="modal-btn"
          title="關閉"
          aria-label="關閉備份彈窗"
          @click="closeBackupModal"
        >
          ✕
        </button>
      </div>

      <div class="modal-body backup-body">
        <!-- 區塊一：AES-256-GCM 加密完整備份匯出 -->
        <section class="backup-section">
          <h3 class="backup-section-title">1. 全站資料匯出（AES-256-GCM 加密字串）</h3>
          <p class="backup-desc">
            將您目前儲存的所有牌組（{{ decks.length }} 副）、收藏卡牌（{{ favCount }} 張）與顯示偏好以
            <strong>AES-256-GCM</strong> 加密為純文字字串，支援下載加密檔或直接複製轉移至其他裝置。
          </p>
          <div class="backup-actions-row">
            <button
              id="backupExportJsonBtn"
              type="button"
              class="backup-btn backup-btn-primary"
              @click="handleExportEncrypted(true)"
            >
              下載加密備份檔 (.txt)
            </button>
            <button
              id="backupCopyEncryptedBtn"
              type="button"
              class="backup-btn"
              @click="handleExportEncrypted(false)"
            >
              產生並複製加密字串
            </button>
            <span v-if="exportStatusMsg" class="backup-feedback success">
              {{ exportStatusMsg }}
            </span>
          </div>
          <textarea
            v-if="exportedEncryptedText"
            id="backupEncryptedOutput"
            readonly
            class="backup-textarea backup-textarea-mono"
            rows="3"
            :value="exportedEncryptedText"
            aria-label="AES-256-GCM 加密備份字串"
          />
        </section>

        <!-- 區塊二：AES-256-GCM 加密匯入還原 -->
        <section class="backup-section">
          <h3 class="backup-section-title">2. 匯入加密備份還原（自動 AES-256-GCM 解密）</h3>
          <div class="backup-upload-row">
            <label for="backupFileInput" class="backup-file-label">
              選擇加密備份檔案 (.txt)
            </label>
            <input
              id="backupFileInput"
              type="file"
              accept=".txt,.ahc,text/plain"
              class="backup-file-input"
              @change="handleFileUpload"
            />
          </div>

          <label for="backupJsonInput" class="backup-field-label">
            或直接貼上 AES-256-GCM 加密備份字串（系統將自動解密驗證）：
          </label>
          <textarea
            id="backupJsonInput"
            v-model="rawImportText"
            class="backup-textarea backup-textarea-mono"
            rows="4"
            placeholder="AHC-ENC-V1...."
          />

          <div v-if="isDecrypting" class="backup-preview-box">
            <div class="backup-desc">正在進行 AES-256-GCM 解密與規則校驗...</div>
          </div>

          <div v-else-if="parsedPreview" class="backup-preview-box">
            <template v-if="parsedPreview.ok">
              <div class="backup-preview-ok">
                AES-256-GCM 解密成功：包含 <strong>{{ parsedPreview.payload.decks.length }}</strong> 副牌組、
                <strong>{{ parsedPreview.payload.favorites.length }}</strong> 張收藏卡牌
                <span v-if="parsedPreview.payload.displayPreferences">、顯示偏好設定</span>
              </div>
              <ul v-if="parsedPreview.warnings.length > 0" class="backup-warnings">
                <li v-for="(warn, idx) in parsedPreview.warnings" :key="idx">
                  {{ warn }}
                </li>
              </ul>
            </template>
            <div v-else class="backup-preview-err">
              ✕ {{ parsedPreview.error }}
            </div>
          </div>

          <div class="backup-actions-row">
            <button
              id="backupImportMergeBtn"
              type="button"
              class="backup-btn"
              :disabled="isDecrypting || !parsedPreview || !parsedPreview.ok"
              @click="handleApplyImport('merge')"
            >
              合併匯入（保留現有）
            </button>
            <button
              id="backupImportReplaceBtn"
              type="button"
              class="backup-btn backup-btn-danger"
              :disabled="isDecrypting || !parsedPreview || !parsedPreview.ok"
              @click="handleApplyImport('replace')"
            >
              完整覆蓋還原
            </button>
          </div>
          <p v-if="importStatusMsg" class="backup-feedback" :class="importStatusType">
            {{ importStatusMsg }}
          </p>
        </section>

        <!-- 區塊三：單副牌組純文字與分享連結 -->
        <section class="backup-section">
          <h3 class="backup-section-title">3. 單副牌組純文字牌表與分享連結</h3>
          <div class="backup-share-select-row">
            <label for="backupShareDeckSelect" class="backup-field-label">選擇牌組：</label>
            <select
              id="backupShareDeckSelect"
              v-model="selectedExportDeckId"
              class="backup-select"
            >
              <option
                v-for="(d, idx) in decks"
                :key="d.id"
                :value="d.id"
              >
                {{ getDeckDisplayTitle(d, idx) }}
              </option>
            </select>
          </div>

          <label for="backupShareUrlInput" class="backup-field-label">壓縮分享連結：</label>
          <div class="backup-share-url-row">
            <input
              id="backupShareUrlInput"
              type="text"
              readonly
              class="backup-input"
              :value="deckShareUrl"
              aria-label="單副牌組分享連結"
            />
            <button
              id="backupCopyUrlBtn"
              type="button"
              class="backup-btn backup-btn-primary"
              @click="copyToClipboard(deckShareUrl, '分享連結')"
            >
              複製連結
            </button>
          </div>

          <label for="backupDeckTextPreview" class="backup-field-label">純文字牌表預覽：</label>
          <textarea
            id="backupDeckTextPreview"
            readonly
            class="backup-textarea backup-textarea-mono"
            rows="6"
            :value="deckTextPreview"
            aria-label="單副牌組純文字牌表"
          />
          <div class="backup-actions-row">
            <button
              id="backupCopyTextBtn"
              type="button"
              class="backup-btn"
              @click="copyToClipboard(deckTextPreview, '純文字牌表')"
            >
              複製純文字牌表
            </button>
            <span v-if="copyStatusMsg" class="backup-feedback success">
              {{ copyStatusMsg }}
            </span>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.backup-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: var(--bg);
  display: none;
  align-items: stretch;
  justify-content: stretch;
  padding: 0;
}

.backup-backdrop.open {
  display: flex;
}

.backup-sheet {
  width: 100vw;
  max-width: 100vw;
  height: 100vh;
  height: 100dvh;
  max-height: 100dvh;
  background: var(--surface, var(--bg-elevated));
  border: none;
  border-radius: 0;
  box-shadow: none;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: calc(13px + env(safe-area-inset-top, 0px)) max(18px, env(safe-area-inset-right, 0px)) 13px max(18px, env(safe-area-inset-left, 0px));
  border-bottom: 1px solid var(--border);
  background: var(--bg-card);
  flex-shrink: 0;
}

.modal-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 700;
  color: var(--text);
}

.modal-btn {
  height: 34px;
  min-width: 34px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid var(--border-strong, var(--border));
  background: var(--surface, var(--bg-elevated));
  color: var(--text-soft, var(--text));
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.modal-btn:hover,
.modal-btn:focus-visible {
  border-color: var(--gold);
  color: var(--gold);
  outline: none;
}

.backup-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.backup-section {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.backup-section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--gold);
}

.backup-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
}

.backup-field-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.backup-upload-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.backup-file-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 9px;
  border: 1px dashed var(--border-strong, var(--border));
  background: rgba(15, 17, 23, 0.55);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.backup-file-label:hover {
  border-color: var(--gold);
  color: var(--gold);
}

.backup-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
}

.backup-textarea,
.backup-input,
.backup-select {
  width: 100%;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 8px 10px;
  color: var(--text);
  font-size: 12.5px;
  font-family: inherit;
}

.backup-textarea-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  line-height: 1.45;
}

.backup-textarea:focus,
.backup-input:focus,
.backup-select:focus {
  border-color: var(--gold);
  outline: none;
}

.backup-preview-box {
  background: rgba(15, 17, 23, 0.7);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 9px 11px;
  font-size: 12.5px;
}

.backup-preview-ok {
  color: #6ee7b7;
}

.backup-preview-err {
  color: #fca5a5;
}

.backup-warnings {
  margin: 6px 0 0;
  padding-left: 16px;
  color: #fcd34d;
  font-size: 12px;
}

.backup-actions-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.backup-share-select-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.backup-share-url-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.backup-share-url-row .backup-input {
  flex: 1 1 auto;
  min-width: 0;
}

.backup-btn {
  padding: 7px 13px;
  border-radius: 9px;
  border: 1px solid var(--border-strong, var(--border));
  background: var(--surface, var(--bg-elevated));
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.backup-btn:hover:not(:disabled),
.backup-btn:focus-visible:not(:disabled) {
  border-color: var(--gold);
  color: var(--gold);
  outline: none;
}

.backup-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.backup-btn-primary {
  background: rgba(217, 174, 95, 0.16);
  border-color: rgba(217, 174, 95, 0.55);
  color: var(--gold);
}

.backup-btn-danger {
  border-color: rgba(214, 69, 80, 0.5);
  color: #fda4af;
}

.backup-btn-danger:hover:not(:disabled) {
  border-color: #f43f5e;
  color: #ffe4e6;
  background: rgba(214, 69, 80, 0.16);
}

.backup-feedback {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
}

.backup-feedback.success {
  color: #6ee7b7;
}

.backup-feedback.error {
  color: #fca5a5;
}
</style>
