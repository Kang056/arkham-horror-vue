/**
 * @file 首頁延伸展示區靜態中繼資料（Home Meta）
 * 提供首頁四大核心工具導覽卡片（HOME_FEATURES）與六大收錄產品盒清冊（HOME_EXPANSIONS）。
 */
import type { HomeExpansionMeta, HomeFeatureMeta } from '../types/card';

/** 首頁延伸區：四大核心工具簡介（R3） */
export const HOME_FEATURES: readonly HomeFeatureMeta[] = [
  // 工具 1：卡牌速查手冊
  {
    id: 'cards',
    title: '卡牌速查手冊',
    subtitle: '359 張全收錄圖鑑 · 16 欄位全文檢索',
    description:
      '涵蓋產品、陣營、類型、槽位與功能六維篩選，雙面原圖燈箱檢視、常用符號說明與單卡收藏，網址即時同步可直達分享。',
    route: '/cards',
    badge: '圖鑑檢索',
    ctaLabel: '進入速查手冊',
  },
  // 工具 2：調查員組牌器
  {
    id: 'deck',
    title: '調查員組牌器',
    subtitle: '進階規則校驗 · 統計曲線與起手模擬',
    description:
      '支援卓越／永久關鍵字、專屬卡自動納入鎖定、起始 Lv.0 與劇本升級 XP 精算，內建費用曲線、起手重調模擬及同卡升級對照。',
    route: '/deck',
    badge: '進階組牌',
    ctaLabel: '開啟組牌器',
  },
  // 工具 3：混亂袋模擬器
  {
    id: 'chaos-bag',
    title: '混亂袋模擬器',
    subtitle: '《灰燼兄弟會》三劇本預設 · 即時機率計算',
    description:
      '內建《火舌蔓延》《煙與鏡》《灰燼女王》四難度預設配置，支援連續抽取、標記封印、手動調整 16 種標記與即時抽率面板。',
    route: '/chaos-bag',
    badge: '機率檢定',
    ctaLabel: '啟動混亂袋',
  },
  // 工具 4：桌面實戰計數器
  {
    id: 'tracker',
    title: '桌面實戰計數器',
    subtitle: '行動／資源／線索／傷恐連動 · 四階段提醒',
    description:
      '一鍵重置 3 個基礎行動與額外行動管理，連動 10 位調查員生命神智上限並預警瀕危狀態，搭配神話至補給四階段循環指引。',
    route: '/tracker',
    badge: '桌面輔助',
    ctaLabel: '開啟計數器',
  },
];

/** 首頁延伸區：收錄擴充清單（AHC100–AHC105，R3） */
export const HOME_EXPANSIONS: readonly HomeExpansionMeta[] = [
  // 核心盒 AHC100
  {
    productCode: 'AHC100',
    title: 'AHC100 核心盒：灰燼兄弟會',
    subtitle: '新版核心盒雙面調查員、玩家卡與三部曲劇本全收錄',
    factionHint: '五職雙職調查員 · 劇本遭遇卡',
    accentClass: 'faction-neutral',
    cardCount: 195,
  },
  // 守衛者擴充 AHC101
  {
    productCode: 'AHC101',
    title: 'AHC101 托米·馬爾登',
    subtitle: '守衛者新手調查員擴充｜高防禦坦克與槍械補給流',
    factionHint: '守衛者（藍）',
    accentClass: 'faction-guardian',
    cardCount: 32,
  },
  // 探求者擴充 AHC102
  {
    productCode: 'AHC102',
    title: 'AHC102 卡洛琳·弗恩',
    subtitle: '探求者新手調查員擴充｜心理治療、輔助療癒與線索引擎',
    factionHint: '探求者（黃）',
    accentClass: 'faction-seeker',
    cardCount: 32,
  },
  // 流浪者擴充 AHC103
  {
    productCode: 'AHC103',
    title: 'AHC103 安德烈·皮特爾',
    subtitle: '流浪者新手調查員擴充｜靈活閃避與多重行動經濟',
    factionHint: '流浪者（綠）',
    accentClass: 'faction-rogue',
    cardCount: 34,
  },
  // 潛修者擴充 AHC104
  {
    productCode: 'AHC104',
    title: 'AHC104 瑪麗·朗博',
    subtitle: '潛修者新手調查員擴充｜法術施放與毀滅調控體系',
    factionHint: '潛修者（紫）',
    accentClass: 'faction-mystic',
    cardCount: 33,
  },
  // 求生者擴充 AHC105
  {
    productCode: 'AHC105',
    title: 'AHC105 米格爾·德拉克魯茲',
    subtitle: '求生者新手調查員擴充｜棄牌堆回收與逆境韌性流',
    factionHint: '求生者（紅）',
    accentClass: 'faction-survivor',
    cardCount: 32,
  },
];
