<script setup>
import { computed, onMounted, ref } from 'vue'
import { CATEGORIES, collectChannel, collectSummary, deleteChannel, listChannels, registerChannel } from '../../services/youtube'

/** 관리자: 이 탭(분류)에서 코스를 한꺼번에 수집할 유튜브 채널 등록·수집·삭제 */
const props = defineProps({ category: { type: String, required: true } })
const emit = defineEmits(['collected'])
const channels = ref([])
const input = ref('')
const busy = ref('')
const message = ref('')
const error = ref('')
const max = ref(20)
const mine = computed(() => channels.value.filter(channel => channel.category === props.category))
const formatDate = value => value ? value.slice(0, 16).replace('T', ' ') : '아직 안 함'

async function load() {
  try { channels.value = await listChannels() } catch (failure) { error.value = failure.message }
}
async function run(key, task) {
  if (busy.value) return
  busy.value = key; error.value = ''; message.value = ''
  try { await task() } catch (failure) { error.value = failure.message } finally { busy.value = '' }
}
const register = () => run('register', async () => {
  if (!input.value.trim()) { error.value = '채널 주소나 @핸들을 입력해 주세요.'; return }
  const channel = await registerChannel(input.value.trim(), props.category)
  input.value = ''
  message.value = `${channel.title} 채널을 ${CATEGORIES[props.category]}에 등록했어요. '새 영상 수집'을 눌러 코스를 모아 보세요. 누를 때마다 더 예전 영상까지 확인해요.`
  await load()
})
const collect = (channel, refresh = false) => run(channel.channelId, async () => {
  const result = await collectChannel(channel.channelId, { max: max.value, refresh })
  message.value = collectSummary(result)
  await load()
  emit('collected')
})
const remove = channel => run(channel.channelId, async () => {
  if (!window.confirm(`'${channel.title}' 채널을 수집 대상에서 뺄까요? (이미 저장한 코스는 남아요)`)) return
  await deleteChannel(channel.channelId)
  await load()
})
onMounted(load)
</script>

<template>
  <details class="channel-admin">
    <summary><i class="bi bi-gear"></i>{{ CATEGORIES[category] }} 채널 관리 <small>관리자</small></summary>
    <form class="channel-admin-form" @submit.prevent="register">
      <input v-model="input" class="form-control" type="text" :placeholder="'채널 주소 또는 @핸들 (예: https://www.youtube.com/@채널)'" :disabled="Boolean(busy)" aria-label="채널 주소 또는 핸들">
      <button class="btn btn-dark" :disabled="Boolean(busy)">{{ busy === 'register' ? '찾는 중…' : '채널 등록' }}</button>
    </form>
    <label class="channel-admin-max">한 번에 확인할 새 영상
      <select v-model.number="max" class="form-select form-select-sm" :disabled="Boolean(busy)"><option :value="10">10개</option><option :value="20">20개</option><option :value="50">50개</option></select>
    </label>
    <p v-if="busy && busy !== 'register'" class="channel-admin-msg" role="status">수집하는 중이에요. 영상마다 설명란·댓글·AI를 거쳐서 몇 분 걸릴 수 있어요…</p>
    <p v-else-if="message" class="channel-admin-msg ok" role="status">{{ message }}</p>
    <p v-if="error" class="text-danger mb-2" role="alert">{{ error }}</p>
    <ul v-if="mine.length" class="channel-admin-list">
      <li v-for="channel in mine" :key="channel.channelId">
        <img v-if="channel.thumbnailUrl" :src="channel.thumbnailUrl" alt="">
        <span class="channel-admin-name"><strong>{{ channel.title }}</strong><small>{{ channel.handle }} · 코스 {{ channel.courseCount }}개 · 마지막 수집 {{ formatDate(channel.lastCollectedAt) }}</small></span>
        <button type="button" class="btn btn-sm btn-primary" :disabled="Boolean(busy)" @click="collect(channel)">{{ busy === channel.channelId ? '수집 중…' : '새 영상 수집' }}</button>
        <button type="button" class="btn btn-sm btn-light" :disabled="Boolean(busy)" title="이미 수집한 영상도 다시 뽑아 최신 정보로 덮어써요" @click="collect(channel, true)">다시 수집</button>
        <button type="button" class="btn btn-sm btn-light text-danger" :disabled="Boolean(busy)" :aria-label="channel.title + ' 채널 빼기'" @click="remove(channel)"><i class="bi bi-trash"></i></button>
      </li>
    </ul>
    <p v-else class="channel-admin-empty">등록한 {{ CATEGORIES[category] }} 채널이 없어요.</p>
  </details>
</template>
