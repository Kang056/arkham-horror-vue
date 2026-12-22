<script setup lang="ts">
/**
 * @file 全站頁尾免責聲明與版權聯繫元件（SiteFooter）
 * 呈現非官方同好輔助定位、中英文免責聲明與權利人 DMCA 聯繫信箱。
 */

/** 權利人聯繫／下架通知信箱（可依需要替換為專用信箱） */
const contactEmail = 'kanghoward886@gmail.com';
</script>

<template>
  <!-- 全站頁尾容器（含 contentinfo 地標角色） -->
  <footer class="site-footer" role="contentinfo">
    <!-- 頁尾內容置中限寬容器 -->
    <div class="site-footer-inner">
      <!-- 網站定位與非商業聲明標題 -->
      <p class="footer-brand">
        詭鎮奇談：卡牌速查手冊（非官方同好輔助工具）｜無商業行為、無收費
      </p>

      <!-- 中英文雙語免責聲明區塊 -->
      <div class="footer-disclaimer">
        <!-- 繁體中文非官方免責聲明段落 -->
        <p>
          <strong>非官方免責聲明：</strong>
          本網站為玩家自製之非營利桌遊輔助與查卡工具，與 Fantasy Flight Games、Asmodee 及《詭鎮奇談：卡牌版》繁體中文代理商無任何關聯、授權或贊助關係。所有遊戲名稱、商標、圖示與相關素材之著作權均歸原權利人所有。
        </p>
        <!-- 英文非官方免責聲明段落 -->
        <p class="footer-disclaimer-en" lang="en">
          <strong>Unofficial Fan Site:</strong>
          This is an unofficial, non-commercial fan-made companion tool and is not affiliated with, endorsed, or sponsored by Fantasy Flight Games or Asmodee.
          <em>Arkham Horror: The Card Game</em> and all related trademarks and copyrights belong to their respective owners.
        </p>
      </div>

      <!-- 權利人聯繫與下架通知信箱連結 -->
      <p class="footer-contact">
        權利人聯繫／下架通知（DMCA &amp; Rights Holder Contact）：
        <a :href="`mailto:${contactEmail}`">{{ contactEmail }}</a>
      </p>
    </div>
  </footer>
</template>

<style scoped>
/* 頁尾外層深色底板（附底部安全區內距適配） */
.site-footer {
  border-top: 1px solid rgba(201, 162, 92, 0.22);
  background: rgba(10, 12, 18, 0.92);
  color: rgba(215, 219, 230, 0.72);
  padding: 1.5rem 1rem calc(1.5rem + env(safe-area-inset-bottom));
  font-size: 0.8rem;
  line-height: 1.65;
}

/* 頁尾內容置中排版容器 */
.site-footer-inner {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

/* 網站名稱與非商業定位暖金標題 */
.footer-brand {
  margin: 0;
  color: #e4c580;
  font-weight: 600;
  letter-spacing: 0.03em;
}

/* 免責聲明段落群組容器 */
.footer-disclaimer {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

/* 移除免責聲明內預設段落外距 */
.footer-disclaimer p {
  margin: 0;
}

/* 英文版免責聲明次要灰階字樣 */
.footer-disclaimer-en {
  color: rgba(190, 198, 214, 0.58);
  font-size: 0.75rem;
}

/* 權利人聯繫資訊段落 */
.footer-contact {
  margin: 0.2rem 0 0;
  font-size: 0.75rem;
  color: rgba(190, 198, 214, 0.68);
}

/* 聯繫信箱暖金底線超連結 */
.footer-contact a {
  color: #e4c580;
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
