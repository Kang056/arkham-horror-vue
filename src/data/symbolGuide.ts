/**
 * @file 常用符號與遭遇組說明清單資料（Symbol Guide）
 * 供全站「常用符號說明」彈窗渲染 18 張速查卡片，涵蓋觸發類型、混亂標記、基礎資源、遭遇組與裝備槽位。
 */
import type { SymbolGuideItem } from '../types/card';

/**
 * 常用符號與遭遇組說明清單（共 18 張說明卡）
 * 顯示時需透過 renderGameIcons 進行向量 SVG 圖示替換。
 */
export const SYMBOL_GUIDE_ITEMS: SymbolGuideItem[] = [
  // --- 觸發時機與卡牌狀態符號 ---
  {
    id: 'action',
    titleHtml: '⏩ 行動觸發',
    descriptionHtml:
      '必須花費 <strong>1 個行動</strong> 才能執行；若與敵人交戰，非「攻擊 / 躲避 / 談判 / 撤退」的行動通常會觸發趁亂攻擊。',
  },
  {
    id: 'reaction',
    titleHtml: '↩ 反應觸發',
    descriptionHtml:
      '<strong>不花費行動</strong>。當卡面指定的條件剛發生時，你可以選擇是否立刻發動該效果。',
  },
  {
    id: 'free',
    titleHtml: '⚡ 免費觸發 / 快速',
    descriptionHtml:
      '<strong>不花費行動</strong>。只要滿足費用與指定時機即可隨時發動，也不會觸發趁亂攻擊。',
  },
  {
    id: 'exhaust',
    titleHtml: '🔄 橫置（轉 90 度）',
    descriptionHtml:
      '把卡牌順時針轉 90 度表示本輪已用過該能力；要等到<strong>補給階段</strong>才會全部重置轉正。',
  },
  {
    id: 'unique',
    titleHtml: '✦ 獨有卡',
    descriptionHtml:
      '全場所有調查員加起來，同名卡牌最多只能同時存在 <strong>1 張</strong> 在場上。',
  },
  {
    id: 'per-inv',
    titleHtml: '每位調查員',
    descriptionHtml:
      '數值須乘上<strong>本場遊戲初始的調查員人數</strong>（例如 2[每位調查員] 在 3 人局即為 6）。',
  },
  // --- 混亂標記與混亂袋實體標記 ---
  {
    id: 'chaos-tokens',
    titleHtml: '混亂標記',
    descriptionHtml:
      '包含 ☆ 💀 [異教徒] [石板] [古神] [自動失敗] 等符號標記。抽出「舊印」時，結算你所操控調查員卡面上的「舊印效果」；其餘符號依當前劇本參考卡對應的效果結算；抽到「自動失敗」時本次技能檢定視為總值 0 並直接失敗。',
  },
  {
    id: 'chaos-bag-tokens',
    titleHtml: '混亂袋與實體混亂標記',
    descriptionHtml:
      '從混亂袋隨機抽取的圓形實體混亂標記，包含數值修正 [混亂+1] [混亂0] [混亂-1] [混亂-2] [混亂-3] [混亂-4] [混亂-5] [混亂-6] [混亂-7] [混亂-8] 與符號標記 [混亂遠古印記] [混亂骷髏] [混亂異教徒] [混亂碑匾] [混亂古老者] [混亂大失敗]（對應卡面符號 ☆ 💀 [異教徒] [石板] [古神] [自動失敗]）。',
  },
  // --- 基礎資源、傷恐、弱點與檢定類型 ---
  {
    id: 'damage-horror',
    titleHtml: '傷害 / 恐懼',
    descriptionHtml:
      '調查員或支援卡承受的生命值損失為「傷害」，神智值損失為「恐懼」；當累積量達上限時該卡牌會被擊敗（標示「直接」者必須分配至調查員本體）。',
  },
  {
    id: 'resource',
    titleHtml: '資源',
    descriptionHtml:
      '用於打出支援、事件卡與支付能力費用的木箱資源標記；每輪補給階段每位調查員會自動獲得 1 點資源。',
  },
  {
    id: 'weakness',
    titleHtml: '弱點 / 基礎弱點',
    descriptionHtml:
      '抽到時通常必須立刻結算的負面卡牌；基礎弱點為建構牌庫時隨機加入的通用弱點，與調查員專屬弱點區分。',
  },
  {
    id: 'combat-agility',
    titleHtml: '戰鬥 / 攻擊 / 躲避',
    descriptionHtml:
      '「戰鬥」與「攻擊」使用力量圖示代表與敵人作戰的檢定；「躲避」使用敏捷圖示代表擺脫交戰並橫置敵人的檢定。',
  },
  // --- 核心盒劇本主題與各遭遇組圖示 ---
  {
    id: 'scenario-themes',
    titleHtml: '劇本主題',
    descriptionHtml: '核心盒三大冒險劇本主題圖示：火舌蔓延、煙與鏡、灰燼女王。',
  },
  {
    id: 'scenario-locations',
    titleHtml: '劇本場景遭遇組',
    descriptionHtml: '三大劇本對應的地點與場景遭遇組：米斯卡塔尼克大學、阿卡姆、下水道。',
  },
  {
    id: 'scenario-treacheries',
    titleHtml: '劇本詭計遭遇組',
    descriptionHtml:
      '宇宙邪祟、駭人知識、著火！、幻覺、瘋狂科學、秘術鎖鑰、惡劣天氣、死路、惡臭腐朽、苦痛折磨。',
  },
  {
    id: 'scenario-enemies',
    titleHtml: '劇本敵人遭遇組',
    descriptionHtml: '灰燼朝聖者、旁人、飛行懼物、阿卡姆幫派、阿卡姆居民、三聲夜鶯、異教徒。',
  },
  // --- 場景推進標記與調查員裝備槽位 ---
  {
    id: 'clue-doom',
    titleHtml: '線索 / 毀滅標記',
    descriptionHtml:
      '「線索」為推進場景所需的綠色放大鏡標記；「毀滅標記」為累積於密謀或部分卡牌上的暗紅邪眼標記，達到毀滅閾值時將推進密謀並清空場上所有毀滅標記。',
  },
  {
    id: 'equipment-slots',
    titleHtml: '裝備槽位',
    descriptionHtml:
      '限制調查員同時在場的支援卡牌數量。預設可用：1 個飾品槽位、1 個頭部槽位、1 個身體槽位、1 個盟友槽位、2 個手部槽位（含 1 個手部槽位與 2 個手部槽位支援）及 2 個法術槽位（含 1 個法術槽位與 2 個法術槽位支援）；未標示槽位者不佔用任何槽位。',
  },
];
