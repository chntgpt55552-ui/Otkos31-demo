<script setup>
import OrderBranch from './OrderBranch.vue';

defineProps({ tree: { type: Object, required: true } });
</script>

<template>
  <template v-if="tree.branches.length">
    <OrderBranch v-for="row in tree.branches" :key="row.id" :row="row" />
  </template>
  <template v-else-if="tree.groups.length">
    <div v-for="group in tree.groups" :key="group.name" class="az-card ot-view-group">
      <div class="ot-view-group-title">{{ group.name }} <span class="az-muted">{{ group.rows.length }}</span></div>
      <OrderBranch v-for="row in group.rows" :key="row.id" :row="row" />
    </div>
  </template>
  <div v-else class="az-card az-muted">По выбранным фильтрам объектов нет</div>
</template>
