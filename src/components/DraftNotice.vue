<script setup>
// 기획서 1-7 초안 이어받기 알림: 비회원일 때 담아 둔 장소가 있으면 로그인 직후 화면 오른쪽 아래에 몇 초간 알린다.
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../stores/auth'
import { newPlanDraft } from '../services/youtube'
import { save } from '../utils/storage'

const SHOW_MS = 7000
const route = useRoute()
const { user } = useAuth()
const count = ref(0)
let timer
function close() { clearTimeout(timer); count.value = 0 }

watch(() => user.value?.id, (id, previous) => {
  close()
  if (!id || previous) return
  const draft = newPlanDraft(id)
  // owner 가 있으면 이 회원이 로그인한 상태로 쓰던 초안이므로 알리지 않는다.
  if (!draft || draft.owner || !draft.items.length) return
  save('tripPlanDraft', { ...draft, owner: id })
  // 이미 그 초안을 작성하는 화면이면 알릴 필요가 없다.
  if (route.name === 'plans' && route.query.new) return
  count.value = draft.items.length
  timer = setTimeout(close, SHOW_MS)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="draft-notice-area" role="status">
    <div v-if="count" class="draft-notice">
      <span>로그인 전에 담은 장소 {{ count }}곳을 내 여행 계획으로 가져왔어요.</span>
      <RouterLink :to="{ name: 'plans', query: { new: '1' } }" @click="close">계획 보기</RouterLink>
    </div>
  </div>
</template>
