<script setup lang="ts">
import { FACTIONS, FUNCTIONS, PRODUCTS, ROLES, SLOTS, TYPES } from '../data/constants';
import { renderGameIcons, renderSlotFilterLabel } from '../utils/iconRenderer';

const props = defineProps<{
  filtersOpen: boolean;
  product: string;
  role: string;
  faction: string;
  type: string;
  slot: string;
  func: string;
}>();

const emit = defineEmits<{
  selectFilter: [group: 'product' | 'role' | 'faction' | 'type' | 'slot' | 'func', value: string];
}>();
</script>

<template>
  <section
    class="filter-panel"
    :class="{ collapsed: !props.filtersOpen }"
    id="filterPanel"
    aria-label="卡牌篩選條件"
  >
    <div class="filter-group">
      <span class="filter-label">產品編號</span>
      <div class="pill-row" id="productPills">
        <button
          v-for="p in PRODUCTS"
          :key="p.value"
          type="button"
          class="pill"
          :class="[p.cls, { active: props.product === p.value }]"
          data-group="product"
          :data-val="p.value"
          @click="emit('selectFilter', 'product', p.value)"
        >
          {{ p.label }}
        </button>
      </div>
    </div>

    <div class="filter-group">
      <span class="filter-label">角色 / 歸屬</span>
      <div class="pill-row" id="rolePills">
        <button
          v-for="r in ROLES"
          :key="r"
          type="button"
          class="pill"
          :class="{ active: props.role === r }"
          data-group="role"
          :data-val="r"
          @click="emit('selectFilter', 'role', r)"
          v-html="renderGameIcons(r)"
        />
      </div>
    </div>

    <div class="filter-group">
      <span class="filter-label">職業（陣營）</span>
      <div class="pill-row" id="factionPills">
        <button
          v-for="f in FACTIONS"
          :key="f.value"
          type="button"
          class="pill"
          :class="[f.cls, { active: props.faction === f.value }]"
          data-group="faction"
          :data-val="f.value"
          @click="emit('selectFilter', 'faction', f.value)"
          v-html="renderGameIcons(f.label)"
        />
      </div>
    </div>

    <div class="filter-group">
      <span class="filter-label">卡牌類型</span>
      <div class="pill-row" id="typePills">
        <button
          v-for="t in TYPES"
          :key="t"
          type="button"
          class="pill"
          :class="{ active: props.type === t }"
          data-group="type"
          :data-val="t"
          @click="emit('selectFilter', 'type', t)"
        >
          {{ t }}
        </button>
      </div>
    </div>

    <div class="filter-group">
      <span class="filter-label">支援槽位</span>
      <div class="pill-row" id="slotPills">
        <button
          v-for="sl in SLOTS"
          :key="sl"
          type="button"
          class="pill"
          :class="{ active: props.slot === sl }"
          data-group="slot"
          :data-val="sl"
          @click="emit('selectFilter', 'slot', sl)"
          v-html="renderSlotFilterLabel(sl)"
        />
      </div>
    </div>

    <div class="filter-group">
      <span class="filter-label">功能標籤</span>
      <div class="pill-row" id="funcPills">
        <button
          v-for="fn in FUNCTIONS"
          :key="fn"
          type="button"
          class="pill"
          :class="{ active: props.func === fn }"
          data-group="func"
          :data-val="fn"
          @click="emit('selectFilter', 'func', fn)"
          v-html="renderGameIcons(fn)"
        />
      </div>
    </div>
  </section>
</template>
