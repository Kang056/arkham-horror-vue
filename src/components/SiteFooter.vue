<script setup lang="ts">
// 權利人聯繫／下架通知信箱（可依需要替換為專用信箱）
const contactEmail = 'your-contact@example.com';
</script>

<template>
  <footer class="site-footer" role="contentinfo">
    <div class="site-footer-inner">
      <p class="footer-brand">
        詭鎮奇談：卡牌速查手冊（非官方同好輔助工具）｜無商業行為、無收費
      </p>

      <div class="footer-disclaimer">
        <p>
          <strong>非官方免責聲明：</strong>
          本網站為玩家自製之非營利桌遊輔助與查卡工具，與 Fantasy Flight Games、Asmodee 及《詭鎮奇談：卡牌版》繁體中文代理商無任何關聯、授權或贊助關係。所有遊戲名稱、商標、圖示與相關素材之著作權均歸原權利人所有。
        </p>
        <p class="footer-disclaimer-en" lang="en">
          <strong>Unofficial Fan Site:</strong>
          This is an unofficial, non-commercial fan-made companion tool and is not affiliated with, endorsed, or sponsored by Fantasy Flight Games or Asmodee.
          <em>Arkham Horror: The Card Game</em> and all related trademarks and copyrights belong to their respective owners.
        </p>
      </div>

      <p class="footer-contact">
        權利人聯繫／下架通知（DMCA &amp; Rights Holder Contact）：
        <a :href="`mailto:${contactEmail}`">{{ contactEmail }}</a>
      </p>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  border-top: 1px solid rgba(201, 162, 92, 0.22);
  background: rgba(10, 12, 18, 0.92);
  color: rgba(215, 219, 230, 0.72);
  padding: 1.5rem 1rem calc(1.5rem + env(safe-area-inset-bottom));
  font-size: 0.8rem;
  line-height: 1.65;
}

.site-footer-inner {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.footer-brand {
  margin: 0;
  color: #e4c580;
  font-weight: 600;
  letter-spacing: 0.03em;
}

.footer-disclaimer {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.footer-disclaimer p {
  margin: 0;
}

.footer-disclaimer-en {
  color: rgba(190, 198, 214, 0.58);
  font-size: 0.75rem;
}

.footer-contact {
  margin: 0.2rem 0 0;
  font-size: 0.75rem;
  color: rgba(190, 198, 214, 0.68);
}

.footer-contact a {
  color: #e4c580;
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
