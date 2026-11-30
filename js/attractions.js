const TYPES = { 12: '관광지', 14: '문화시설', 15: '축제/공연/행사', 25: '여행코스', 28: '레포츠', 32: '숙박', 38: '쇼핑', 39: '음식점' };
const ICONS = { '': 'grid', 12: 'tree', 14: 'bank', 15: 'balloon', 25: 'signpost-split', 28: 'bicycle', 32: 'building', 38: 'bag', 39: 'cup-hot' };
// 상세 정보(detailIntro2) 항목: 콘텐츠 유형마다 필드 이름이 달라서 같은 라벨로 묶어 표시
const INFO_FIELDS = { infocenter: '문의', infocenterculture: '문의', infocenterleports: '문의', infocenterlodging: '문의', infocentershopping: '문의', infocenterfood: '문의', sponsor1tel: '문의', tel: '문의',
  eventstartdate: '시작일', eventenddate: '종료일', eventplace: '행사 장소', playtime: '공연 시간', usetime: '이용 시간', usetimeculture: '이용 시간', usetimeleports: '이용 시간', opentime: '영업 시간', opentimefood: '영업 시간',
  restdate: '쉬는 날', restdateculture: '쉬는 날', restdateleports: '쉬는 날', restdateshopping: '쉬는 날', restdatefood: '쉬는 날', usefee: '이용 요금', usefeeleports: '이용 요금', usetimefestival: '이용 요금',
  checkintime: '체크인', checkouttime: '체크아웃', roomcount: '객실 수', reservationlodging: '예약 안내', firstmenu: '대표 메뉴', treatmenu: '취급 메뉴', packing: '포장',
  distance: '코스 거리', taketime: '소요 시간', parking: '주차', parkingculture: '주차', parkingleports: '주차', parkinglodging: '주차', parkingshopping: '주차', parkingfood: '주차', chkpet: '반려동물' };
const PAGE_SIZE = 50;
const cache = {}; let map; let cluster; let chart; let places = []; let markers = []; let query = null; let requestId = 0;
let sortMode = 'default'; let origin = null; let originMarker = null; // 가까운 순 정렬 기준점 { lat, lng, label }
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const toText = html => new DOMParser().parseFromString(String(html || '').replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent.replace(/\n{3,}/g, '\n\n').trim();
const emptyState = (icon, text, error = false) => `<div class="list-empty${error ? ' error' : ''}"><i class="bi bi-${icon}"></i>${escapeHtml(text)}</div>`;
const pinIcon = active => L.divIcon({ className: `trip-marker${active ? ' active' : ''}`, html: '<i class="bi bi-geo-alt-fill"></i>', iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] });
const clusterIcon = group => { const count = group.getChildCount(); const size = count < 10 ? 36 : count < 50 ? 44 : 52; return L.divIcon({ className: 'trip-cluster', html: `<span>${count}</span>`, iconSize: [size, size] }); };
const selectedType = () => $('#ctype .active')?.dataset.type || '';
const toPoint = place => ({ lat: Number(place.mapy), lng: Number(place.mapx) });
const formatKm = km => km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(km < 10 ? 1 : 0)}km`;
// 백엔드(DB) 조회. 같은 조건은 다시 요청하지 않도록 캐시한다. 빈 값 조건은 보내지 않는다.
async function api(path, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null)).toString();
  const url = query ? `${path}?${query}` : path;
  if (cache[url]) return cache[url];
  return cache[url] = await request(url);
}
// DB 관광지(JSON)를 화면 코드가 쓰는 필드 이름으로 변환
const toPlace = item => ({ no: item.no, contentid: String(item.contentId ?? `no${item.no}`), contenttypeid: String(item.contentTypeId ?? ''), title: item.title || '', firstimage: item.firstImage1 || '', firstimage2: item.firstImage2 || '',
  mapy: item.latitude, mapx: item.longitude, addr1: item.addr1 || '', addr2: item.addr2 || '', tel: item.tel || '' });
function initMap() {
  map = L.map('map', { scrollWheelZoom: false }).setView([36.3, 127.8], 7); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(map);
  cluster = L.markerClusterGroup({ iconCreateFunction: clusterIcon, showCoverageOnHover: false, maxClusterRadius: 50 }).addTo(map);
  map.on('focus', () => map.scrollWheelZoom.enable()); map.on('blur', () => map.scrollWheelZoom.disable());
  map.on('popupopen', () => updatePlanButtons());
  map.getContainer().addEventListener('click', event => { const detail = event.target.closest('[data-detail]'); const plan = event.target.closest('[data-plan]'); if (detail) openDetail(Number(detail.dataset.detail)); if (plan) { togglePlan(places[Number(plan.dataset.plan)]); updatePlanButtons(); } });
}
async function initFilters() {
  const params = new URLSearchParams(location.search); const initialType = params.get('type') in TYPES ? params.get('type') : '';
  $('#ctype').innerHTML = [['', '전체'], ...Object.entries(TYPES)].map(([id, name]) => `<button type="button" class="type-chip${id === initialType ? ' active' : ''}" data-type="${id}" aria-pressed="${id === initialType}"><i class="bi bi-${ICONS[id]}"></i>${name}</button>`).join('');
  $('#keyword').value = params.get('q') || ''; $('#keywordClear').hidden = !$('#keyword').value;
  try { const sidos = await api('api/sidos'); $('#sido').innerHTML = '<option value="">시도 전체</option>' + sidos.map(area => `<option value="${area.sidoCode}">${escapeHtml(area.sidoName)}</option>`).join(''); $('#sido').value = params.get('area') || ''; if ($('#sido').selectedIndex < 0) $('#sido').value = ''; return true; }
  catch (error) { $('#placeList').innerHTML = emptyState('exclamation-circle', error.message, true); return false; }
}
async function fillSigungu() { const area = $('#sido').value; $('#sigungu').innerHTML = '<option value="">시군구 전체</option>'; $('#sigungu').disabled = !area; if (!area) return; const guguns = await api(`api/sidos/${encodeURIComponent(area)}/guguns`); $('#sigungu').innerHTML += guguns.map(item => `<option value="${item.gugunCode}">${escapeHtml(item.gugunName)}</option>`).join(''); }
function clearChart() { chart?.destroy(); chart = null; $('#chartEmpty').hidden = false; }
Chart.defaults.font.family = getComputedStyle(document.body).fontFamily; // 차트 글꼴도 페이지와 동일하게
async function drawChart(area, sigungu) {
  const ids = Object.keys(TYPES); let stats = [];
  try { stats = await api('api/attractions/stats', { sido: area, gugun: sigungu }); } catch { stats = []; }
  const counts = Object.fromEntries(stats.map(row => [row.contentTypeId, row.count])); const totals = ids.map(id => counts[id] || 0);
  if ($('#sido').value !== area || $('#sigungu').value !== sigungu) return;
  const brand = getComputedStyle(document.documentElement).getPropertyValue('--trip').trim(); const type = selectedType();
  chart?.destroy(); $('#chartEmpty').hidden = true;
  chart = new Chart($('#chart'), { type: 'bar', data: { labels: ids.map(id => TYPES[id]), datasets: [{ label: '등록 건수', data: totals, backgroundColor: ids.map(id => !type || id === type ? brand : '#d5d9f3'), borderRadius: 6, maxBarThickness: 56 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: context => ` ${context.parsed.y.toLocaleString()}건` } } }, scales: { x: { grid: { display: false }, ticks: { color: '#666' } }, y: { beginAtZero: true, border: { display: false }, grid: { color: '#eef0f4' }, ticks: { color: '#999', precision: 0 } } } } });
}
function focusPlace(index, fromMap = false) {
  markers.forEach((marker, i) => marker?.setIcon(pinIcon(i === index)));
  document.querySelectorAll('.place-item').forEach(item => item.classList.toggle('active', Number(item.dataset.index) === index));
  const marker = markers[index];
  if (fromMap) document.querySelector(`.place-item[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  else if (marker) cluster.zoomToShowLayer(marker, () => { map.setView(marker.getLatLng(), Math.max(map.getZoom(), 15)); marker.openPopup(); });
}
const fetchPage = async (q, page) => { const data = await api('api/attractions', { sido: q.area, gugun: q.sigungu, type: q.type, keyword: q.keyword, page, size: PAGE_SIZE }); return { items: data.items.map(toPlace), total: data.total }; };
const placeItem = (place, index, distance) => `<div class="place-item" data-index="${index}"><button type="button" class="place-main" data-focus="${index}"><span class="place-thumb">${place.firstimage ? `<img src="${escapeHtml(place.firstimage)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<i class="bi bi-${ICONS[place.contenttypeid] || 'image'}"></i></span><span class="place-info"><strong>${escapeHtml(place.title)}</strong><span class="place-badge">${TYPES[place.contenttypeid] || '기타'}</span>${distance === undefined ? '' : `<span class="place-distance"><i class="bi bi-geo"></i>${formatKm(distance)}</span>`}<span class="place-addr">${escapeHtml(place.addr1 || '주소 정보 없음')}</span></span></button><button type="button" class="place-more" data-detail="${index}" aria-label="${escapeHtml(place.title)} 상세 정보"><i class="bi bi-chevron-right"></i></button></div>`;
function appendPlaces(items) {
  const start = places.length; const first = start === 0; places.push(...items);
  const added = items.map((place, i) => { const point = [Number(place.mapy), Number(place.mapx)]; if (!point[0] || !point[1]) return null;
    return L.marker(point, { icon: pinIcon(false) }).bindPopup(`<b>${escapeHtml(place.title)}</b>${escapeHtml(place.addr1 || '')}<span class="popup-actions"><button type="button" class="popup-detail" data-detail="${start + i}">상세 정보 <i class="bi bi-arrow-right"></i></button><button type="button" class="popup-detail" data-plan="${start + i}"><i class="bi bi-bookmark-plus"></i> 계획에 담기</button></span>`).on('click', () => focusPlace(start + i, true)); });
  markers.push(...added); const valid = added.filter(Boolean); cluster.addLayers(valid);
  if (first && valid.length) map.fitBounds(L.featureGroup(valid).getBounds(), { padding: [30, 30], maxZoom: 14 });
  if (first && !items.length) { $('#placeList').innerHTML = emptyState('search', '조건에 맞는 장소가 없습니다.'); return; }
  renderList();
}
// 목록 그리기: 기본순은 API 순서, 가까운 순은 기준점에서 거리 순(최소 힙). 좌표가 없는 장소는 맨 뒤로.
function renderList() {
  const list = $('#placeList'); if (!places.length) return; const scroll = list.scrollTop;
  let rows = places.map((place, index) => ({ index }));
  if (sortMode === 'near' && origin) {
    const located = places.map((place, index) => ({ index, point: toPoint(place) })).filter(item => item.point.lat && item.point.lng);
    const sorted = nearestFirst(located.map(item => item.point), origin).map(({ index, distance }) => ({ index: located[index].index, distance }));
    const ids = new Set(sorted.map(row => row.index)); rows = [...sorted, ...rows.filter(row => !ids.has(row.index))];
  }
  list.innerHTML = rows.map(row => placeItem(places[row.index], row.index, row.distance)).join('')
    + (places.length < query.total ? `<button type="button" class="load-more">더 보기 <span>${places.length} / ${query.total.toLocaleString()}</span></button>` : '');
  list.scrollTop = scroll;
  $('#placeCount').textContent = `총 ${query.total.toLocaleString()}건 중 ${places.length}건`;
}
function setOrigin(point, label) {
  origin = { ...point, label }; originMarker?.remove();
  originMarker = L.circleMarker([point.lat, point.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#f08a4b', fillOpacity: 1 }).addTo(map).bindTooltip(label);
  $('#sortNote').textContent = label; renderList();
}
function setSortMode(mode) {
  sortMode = mode; document.querySelectorAll('.sort-toggle button').forEach(button => { const on = button.dataset.sort === mode; button.classList.toggle('active', on); button.setAttribute('aria-pressed', on); });
  if (mode === 'default') { originMarker?.remove(); originMarker = null; origin = null; $('#sortNote').textContent = ''; renderList(); return; }
  const useMapCenter = reason => { const center = map.getCenter(); setOrigin({ lat: center.lat, lng: center.lng }, `지도 중심 기준${reason ? ` (${reason})` : ''}`); };
  if (!navigator.geolocation) return useMapCenter('위치 기능 미지원');
  $('#sortNote').textContent = '내 위치 확인 중…';
  navigator.geolocation.getCurrentPosition(position => { if (sortMode === 'near') setOrigin({ lat: position.coords.latitude, lng: position.coords.longitude }, '내 위치 기준'); },
    () => { if (sortMode === 'near') useMapCenter('위치 권한 없음'); }, { timeout: 8000, maximumAge: 60000 });
}
async function loadMore(button) {
  const token = requestId; const page = query.page + 1; button.disabled = true; button.innerHTML = '불러오는 중…';
  try { const { items } = await fetchPage(query, page); if (token !== requestId) return; query.page = page; appendPlaces(items); }
  catch (error) { button.disabled = false; button.innerHTML = `다시 시도 <span>${escapeHtml(error.message)}</span>`; }
}
// 현재 조건을 주소에 반영: 새로고침·Live Server 자동 새로고침 때 처음 들어온 ?type= 으로 되돌아가지 않도록
function syncUrl(q) {
  const params = new URLSearchParams(Object.entries({ area: q.area, sigungu: q.sigungu, type: q.type, q: q.keyword }).filter(([, value]) => value));
  const search = params.toString(); history.replaceState(null, '', search ? `${location.pathname}?${search}` : location.pathname);
}
async function renderPlaces() {
  const q = { area: $('#sido').value, sigungu: $('#sigungu').value, type: selectedType(), keyword: $('#keyword').value.trim(), page: 1, total: 0 };
  syncUrl(q); const token = ++requestId; const list = $('#placeList'); cluster.clearLayers(); places = []; markers = []; query = q; $('#placeCount').textContent = '';
  if (!q.area && !q.keyword) { list.innerHTML = emptyState('map', '시·도를 선택하거나 키워드로 검색해 보세요.'); $('#placeSummary').textContent = '시·도를 선택하거나 키워드로 검색하면 관광지가 지도에 표시됩니다.'; clearChart(); return; }
  $('#placeSummary').textContent = [q.keyword && `'${q.keyword}' 검색`, q.area ? $('#sido').selectedOptions[0].text : '전국', q.sigungu && $('#sigungu').selectedOptions[0].text, q.type ? TYPES[q.type] : '전체 테마'].filter(Boolean).join(' · ');
  list.innerHTML = emptyState('hourglass-split', '불러오는 중…');
  try { const { items, total } = await fetchPage(q, 1); if (token !== requestId) return; q.total = total; appendPlaces(items); q.area ? drawChart(q.area, q.sigungu) : clearChart(); }
  catch (error) { if (token === requestId) list.innerHTML = emptyState('exclamation-circle', error.message, true); }
}
async function openDetail(index) {
  const place = places[index]; if (!place) return; const modal = $('#detailModal'); modal.dataset.id = place.contentid;
  const setImage = src => { $('#dImage').hidden = !src; src ? $('#dImage').src = src : $('#dImage').removeAttribute('src'); };
  setImage(place.firstimage); $('#dThumbs').innerHTML = ''; $('#dType').textContent = TYPES[place.contenttypeid] || '기타'; $('#dTitle').textContent = place.title; $('#dAddr').textContent = [place.addr1, place.addr2].filter(Boolean).join(' ') || '주소 정보 없음';
  $('#dRoute').href = `https://map.kakao.com/link/to/${encodeURIComponent(place.title)},${place.mapy},${place.mapx}`; $('#dRoute').hidden = !Number(place.mapy); $('#dHome').hidden = true; $('#dShowMap').hidden = !markers[index];
  $('#dPlan').dataset.index = index; updatePlanButtons();
  $('#dOverview').textContent = '불러오는 중…'; $('#dInfoWrap').hidden = true; $('#dShowMap').onclick = () => { bootstrap.Modal.getInstance(modal).hide(); $('#map').scrollIntoView({ behavior: 'smooth', block: 'center' }); focusPlace(index); };
  bootstrap.Modal.getOrCreateInstance(modal).show();
  let info = {};
  try { info = await api(`api/attractions/${place.no}`); } catch (error) { if (modal.dataset.id === place.contentid) $('#dOverview').textContent = error.message; return; }
  if (modal.dataset.id !== place.contentid) return;
  $('#dOverview').textContent = toText(info.overview) || '등록된 소개 정보가 없습니다.';
  const homepage = (toText(info.homepage).match(/https?:\/\/[^\s"'<>]+/) || String(info.homepage || '').match(/https?:\/\/[^\s"'<>]+/) || [])[0];
  $('#dHome').hidden = !homepage; if (homepage) $('#dHome').href = homepage;
  const rows = {}; Object.entries({ tel: info.tel }).forEach(([key, value]) => { const label = INFO_FIELDS[key]; const text = toText(value).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3'); if (label && text && !rows[label]) rows[label] = text; });
  $('#dInfo').innerHTML = Object.entries(rows).map(([label, text]) => `<dt>${label}</dt><dd>${escapeHtml(text)}</dd>`).join(''); $('#dInfoWrap').hidden = !Object.keys(rows).length;
  const gallery = [...new Set([info.firstImage1 || place.firstimage, info.firstImage2].filter(Boolean))];
  if (!$('#dImage').getAttribute('src') && gallery[0]) setImage(gallery[0]);
  $('#dThumbs').innerHTML = gallery.length > 1 ? gallery.map((src, i) => `<button type="button" class="${i ? '' : 'active'}" data-src="${escapeHtml(src)}" aria-label="사진 ${i + 1}"><img src="${escapeHtml(src)}" alt="" loading="lazy"></button>`).join('') : '';
}
$('#dThumbs').addEventListener('click', event => { const thumb = event.target.closest('[data-src]'); if (!thumb) return; $('#dImage').src = thumb.dataset.src; $('#dImage').hidden = false; $('#dThumbs').querySelectorAll('button').forEach(button => button.classList.toggle('active', button === thumb)); });
$('#dImage').addEventListener('error', () => { $('#dImage').hidden = true; });
$('#placeList').addEventListener('click', event => {
  const detail = event.target.closest('[data-detail]'); const focus = event.target.closest('[data-focus]'); const more = event.target.closest('.load-more');
  if (detail) openDetail(Number(detail.dataset.detail)); else if (focus) focusPlace(Number(focus.dataset.focus)); else if (more) loadMore(more);
});
// 여행 계획 담기 버튼(상세 창·지도 팝업) 상태 갱신
function updatePlanButtons() {
  const place = places[Number($('#dPlan').dataset.index)]; const added = place && isInPlan(place.no);
  $('#dPlan').classList.toggle('added', Boolean(added)); $('#dPlan').innerHTML = added ? '<i class="bi bi-bookmark-check-fill"></i>계획에서 빼기' : '<i class="bi bi-bookmark-plus"></i>여행 계획에 담기';
  document.querySelectorAll('.leaflet-popup [data-plan]').forEach(button => { const inPlan = isInPlan(places[Number(button.dataset.plan)]?.no); button.innerHTML = inPlan ? '<i class="bi bi-bookmark-check-fill"></i> 담김' : '<i class="bi bi-bookmark-plus"></i> 계획에 담기'; });
}
$('#dPlan').addEventListener('click', () => { togglePlan(places[Number($('#dPlan').dataset.index)]); updatePlanButtons(); });
document.querySelector('.sort-toggle').addEventListener('click', event => { const button = event.target.closest('[data-sort]'); if (button && button.dataset.sort !== sortMode) setSortMode(button.dataset.sort); });
$('#keywordForm').addEventListener('submit', event => { event.preventDefault(); renderPlaces(); });
$('#keyword').addEventListener('input', () => { $('#keywordClear').hidden = !$('#keyword').value; });
$('#keywordClear').addEventListener('click', () => { $('#keyword').value = ''; $('#keywordClear').hidden = true; $('#keyword').focus(); renderPlaces(); });
$('#sido').addEventListener('change', () => fillSigungu().then(renderPlaces)); $('#sigungu').addEventListener('change', renderPlaces);
$('#ctype').addEventListener('click', event => { const chip = event.target.closest('.type-chip'); if (!chip || chip.classList.contains('active')) return; document.querySelectorAll('.type-chip').forEach(item => { item.classList.toggle('active', item === chip); item.setAttribute('aria-pressed', item === chip); }); renderPlaces(); });
initMap(); initFilters().then(async ok => { if (!ok) return; if ($('#sido').value) { await fillSigungu(); $('#sigungu').value = new URLSearchParams(location.search).get('sigungu') || ''; if ($('#sigungu').selectedIndex < 0) $('#sigungu').value = ''; } renderPlaces(); });
