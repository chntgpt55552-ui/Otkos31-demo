<script setup>
defineProps({ row: { type: Object, required: true } });
</script>

<template>
  <div class="az-project">
    <div class="az-project-head" :style="{ paddingLeft: (8 + row.depth * 14) + 'px' }">
      <button class="az-side" :class="{ 'az-active': row.showKids }" :data-orders-kids="row.id" title="Подпроекты">{{ row.showKids ? '▾' : '▸' }}</button>
      <button class="az-project-title" :data-orders-open="row.id">
        <strong>{{ row.name }}</strong>
        <small><span class="ot-status-mark" :data-status="row.status"><template v-if="row.icon">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;margin-right:4px" v-html="row.icon" />
        </template>{{ row.status }}</span>{{ row.archived ? ' · Архив' : '' }} · {{ row.operationCount }} операций</small>
        <span class="ot-row-metrics"><span>Цена {{ row.price }}</span><span class="az-green">Получено {{ row.received }}</span></span>
        <span v-if="row.progress !== null" class="ot-row-progress" :aria-label="`Выполнено ${row.progress}%`"><i :style="{ width: `${row.progress}%` }" /></span>
        <small v-if="row.progress !== null">Работы: {{ row.progress }}%</small>
      </button>
      <button class="az-side" :class="{ 'az-active': row.finance !== null }" :data-orders-finance="row.id" title="Финансы">{{ row.finance !== null ? '▾' : '›' }}</button>
      <button class="az-side" :data-archive-order="row.id" :title="row.archived ? 'Восстановить' : 'Архивировать'" aria-disabled="true">{{ row.archived ? '↶' : '▣' }}</button>
    </div>
    <OrderBranch v-for="child in row.children" :key="child.id" :row="child" />
    <!-- The transaction list still uses the existing escaped formatter and category handlers. -->
    <div v-if="row.finance !== null" class="az-branch-contents" v-html="row.finance" />
  </div>
</template>
