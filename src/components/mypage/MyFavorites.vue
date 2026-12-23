<script setup>
import { ref } from 'vue'
import AttractionDetail from '../attractions/AttractionDetail.vue'
import FavoriteButton from '../attractions/FavoriteButton.vue'
import PlanPicker from '../plans/PlanPicker.vue'
import { useFavorites } from '../../composables/useFavorites'
import { ICONS, TYPES } from '../../data/attractions'

const favorites = useFavorites(true)
const detail = ref(null)
const pendingPlace = ref(null)
const preferredPlan = ref()
function choosePlan(place) {
  detail.value = null
  pendingPlace.value = place
}
</script>

<template>
  <section aria-labelledby="favorites-title">
    <div class="d-flex justify-content-between align-items-center mb-4">
      <h2 id="favorites-title">찜한 관광지 <span v-if="!favorites.loading && !favorites.error">{{ favorites.places.length }}곳</span></h2>
      <RouterLink v-if="favorites.places.length" class="find-more" to="/attractions.html"><i class="bi bi-search" aria-hidden="true"></i> 관광지 찾기</RouterLink>
    </div>
    <p v-if="favorites.loading" role="status">찜 목록을 불러오는 중이에요.</p>
    <p v-if="favorites.error" class="text-danger" role="alert">{{ favorites.error }} <button class="btn btn-link" @click="favorites.load">다시 불러오기</button></p>
    <div v-if="!favorites.places.length && !favorites.loading && !favorites.error" class="empty-saved">
      <i class="bi bi-heart" aria-hidden="true"></i>
      <h3>아직 찜한 관광지가 없어요</h3>
      <p>관광지에서 하트를 누르면 여기에 모아 두고 여행계획에 담을 수 있어요.</p>
      <RouterLink class="btn btn-primary rounded-pill px-4" to="/attractions.html">관광지 둘러보기</RouterLink>
    </div>
    <ul v-else class="saved-places list-unstyled">
      <li v-for="place in favorites.places" :key="place.no">
        <button class="saved-place" type="button" :aria-label="place.title + ' 상세 정보'" @click="detail = place">
          <span class="saved-photo">
            <i :class="'bi bi-' + (ICONS[place.contenttypeid] || 'geo-alt')" aria-hidden="true"></i>
            <img v-if="place.firstimage || place.firstimage2" :src="place.firstimage || place.firstimage2"
              loading="lazy" alt="" @error="$event.target.hidden = true">
          </span>
          <small>{{ TYPES[place.contenttypeid] || '기타' }}</small>
          <strong>{{ place.title }}</strong>
          <span class="saved-address">{{ place.addr1 || '주소 정보 없음' }}</span>
        </button>
        <FavoriteButton :place="place" icon-only />
        <button type="button" class="add-plan" :aria-label="place.title + ' 여행계획에 담기'" @click="choosePlan(place)">
          <i class="bi bi-bookmark-plus" aria-hidden="true"></i> 여행계획에 담기
        </button>
      </li>
    </ul>
    <AttractionDetail :place="detail" hide-map @close="detail = null" @add-to-plan="choosePlan" />
    <PlanPicker v-if="pendingPlace" :place="pendingPlace" :preferred-id="preferredPlan"
      @saved="preferredPlan = $event" @close="pendingPlace = null" />
  </section>
</template>

<style scoped>
h2 span { color: var(--trip-dark); font-size: 1rem; margin-left: .3rem; }
.find-more { color: var(--trip-dark); font-size: .93rem; text-decoration: none; font-weight: 650; }
.find-more:hover { text-decoration: underline; }
.saved-places { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 278px), 1fr)); gap: 2.6rem 1.6rem; }
.saved-places li { position: relative; display: flex; flex-direction: column; min-width: 0; }
.saved-place { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 0; margin: 0 0 1rem; }
.saved-photo { position: relative; display: grid; place-items: center; aspect-ratio: 1.78; overflow: hidden;
  background: var(--sand); border-radius: .9rem; color: #8792cb; font-size: 2.25rem; margin-bottom: .9rem; }
.saved-photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.saved-place small { color: var(--trip-dark); font-weight: 700; font-size: .82rem; }
.saved-place strong { display: block; margin: .18rem 0; font-size: 1.18rem; font-weight: 750; line-height: 1.35; overflow-wrap: anywhere; }
.saved-place:hover strong { text-decoration: underline; }
.saved-address { color: #666d7d; font-size: .9rem; overflow-wrap: anywhere; }
.favorite-toggle { position: absolute; top: .8rem; right: .8rem; display: grid; place-items: center;
  width: 2.5rem; height: 2.5rem; border-radius: 50%; font-size: 1.1rem; box-shadow: 0 1px 6px #12245420; }
.add-plan { margin-top: auto; background: #f0f2ff; color: var(--trip-dark); border-radius: .65rem; padding: .65rem; border: 0; font-weight: 700; font-size: .9rem; }
.add-plan:hover { background: #e2e6ff; }
.empty-saved { text-align: center; padding: 3rem 1rem; }
.empty-saved i { color: #cc3054; font-size: 2rem; }
.empty-saved h3 { font-weight: 750; font-size: 1.15rem; margin: .85rem 0 .45rem; }
.empty-saved p { font-size: .95rem; color: #60667a; margin-bottom: 1.4rem; }
</style>
