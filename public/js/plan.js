// F104 내 여행 계획
// - 담은 장소를 끌어서(드래그 앤 드롭) 방문 순서를 정하고, 최단 경로(algorithms.js 의 solveRoute)와 비교해 본다.
// - 계획 이름·기간·경비·메모와 함께 서버 DB에 저장한다. (로그인 필요, /api/plans)
// - 저장 전 작업 중인 내용은 새로고침해도 남도록 localStorage(tripPlanDraft)에 임시 보관한다.
const PLAN_LIMIT = 20; // 서버 TripPlanServiceImpl.MAX_PLACES 와 같은 값
const emptyPlan = () => ({ planId: null, title: '', startDate: '', endDate: '', budget: '', memo: '', items: [], dirty: false });
localStorage.removeItem('tripPlan'); // 이전 버전(로그인 없이 브라우저에만 저장)의 데이터 정리
let planState = { ...emptyPlan(), ...load('tripPlanDraft', {}) }; // items: 방문 순서대로 { no, title, addr, type, image, lat, lng }
let planMap; let planLayer; let dragIndex = null;

const isInPlan = no => planState.items.some(item => item.no === Number(no));
const routeKm = items => items.reduce((sum, item, i) => i ? sum + haversine(items[i - 1], item) : 0, 0);
function setPlanMsg(text = '', kind = '') { const msg = $('#planMsg'); msg.textContent = text; msg.className = `plan-msg${kind ? ` ${kind}` : ''}`; }
// 장소·순서·입력값이 바뀔 때마다: 임시 저장 → 다시 그리기 → 저장 안내
function planChanged() {
  planState.dirty = true; save('tripPlanDraft', planState); renderPlan();
  setPlanMsg(user ? '저장하지 않은 변경 사항이 있어요.' : '로그인하면 이 계획을 저장할 수 있어요.');
}

function togglePlan(place) {
  if (!place) return;
  if (isInPlan(place.no)) return removeFromPlan(place.no);
  if (planState.items.length >= PLAN_LIMIT) return alert(`여행 계획에는 최대 ${PLAN_LIMIT}곳까지 담을 수 있어요.`);
  const point = toPoint(place); if (!point.lat || !point.lng) return alert('위치 정보가 없는 장소는 경로 계산에 넣을 수 없어요.');
  planState.items.push({ no: place.no, title: place.title, addr: place.addr1 || '', type: place.contenttypeid, image: place.firstimage || '', ...point });
  planChanged();
}
function removeFromPlan(no) { planState.items = planState.items.filter(item => item.no !== Number(no)); planChanged(); updatePlanButtons(); }
// from 위치의 장소를 빼서 to 위치(빼기 전 기준)에 끼워 넣는다.
function moveItem(from, to) {
  if (from === to || to < 0 || to > planState.items.length) return;
  const [item] = planState.items.splice(from, 1);
  planState.items.splice(from < to ? to - 1 : to, 0, item);
  planChanged();
}

function initPlanMap() {
  planMap = L.map('planMap', { scrollWheelZoom: false }).setView([36.3, 127.8], 7);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(planMap);
  planLayer = L.layerGroup().addTo(planMap);
  planMap.on('focus', () => planMap.scrollWheelZoom.enable()); planMap.on('blur', () => planMap.scrollWheelZoom.disable());
}

function renderPlan() {
  const items = planState.items; const list = $('#planList'); planLayer.clearLayers();
  $('#planCount').textContent = `${items.length}곳`; $('#planClear').hidden = !items.length; $('#planSummary').hidden = items.length < 2;
  $('#planDelete').hidden = !planState.planId;
  if (!items.length) { list.innerHTML = `<li class="list-empty"><i class="bi bi-bookmark-plus"></i>관광지 상세 정보나 지도 팝업에서<br>'여행 계획에 담기'를 눌러 보세요.</li>`; return; }

  // 지금 순서(첫 장소 출발)로 간 거리와, 같은 출발지에서 계산한 최단 경로 비교
  const current = routeKm(items);
  const { order, distance, method } = solveRoute(items, 0);
  const saved = Math.max(0, current - distance); const savedRate = current > 0 ? Math.round(saved / current * 100) : 0;
  $('#planNaive').textContent = formatKm(current); $('#planDistance').textContent = formatKm(distance);
  $('#planSaved').innerHTML = `${formatKm(saved)} <small>(${savedRate}%)</small>`;
  $('#planMethod').innerHTML = method === 'bitmask-dp' ? '<i class="bi bi-cpu"></i>비트마스크 DP로 계산한 <b>정확한 최단 경로</b>' : method === 'trivial' ? '' : '<i class="bi bi-cpu"></i>최근접 이웃 + 2-opt로 계산한 <b>근사 최단 경로</b> (12곳 초과)';
  $('#planOptimize').hidden = saved < 0.001; // 1m 이상 줄일 수 있을 때만
  $('#planOptimize').dataset.order = order.join(',');

  list.innerHTML = items.map((item, i) => {
    const leg = i ? haversine(items[i - 1], item) : 0;
    return `<li class="plan-item" draggable="true" data-index="${i}"><i class="bi bi-grip-vertical plan-grip" aria-hidden="true"></i><span class="plan-no${i ? '' : ' start'}">${i ? i + 1 : '출발'}</span><span class="place-info"><strong>${escapeHtml(item.title)}</strong><span class="place-addr">${i ? `<i class="bi bi-arrow-return-right"></i> 이전 장소에서 ${formatKm(leg)}` : escapeHtml(item.addr || '출발지')}</span></span>
      <span class="plan-actions"><button type="button" data-move="-1" ${i ? '' : 'disabled'} title="앞으로" aria-label="${escapeHtml(item.title)} 앞으로"><i class="bi bi-chevron-up"></i></button><button type="button" data-move="1" ${i < items.length - 1 ? '' : 'disabled'} title="뒤로" aria-label="${escapeHtml(item.title)} 뒤로"><i class="bi bi-chevron-down"></i></button><button type="button" data-remove="${item.no}" title="계획에서 빼기" aria-label="${escapeHtml(item.title)} 계획에서 빼기"><i class="bi bi-x-lg"></i></button></span></li>`;
  }).join('');

  const path = items.map(item => [item.lat, item.lng]);
  if (path.length > 1) L.polyline(path, { color: getComputedStyle(document.documentElement).getPropertyValue('--trip').trim(), weight: 4, opacity: .85, dashArray: '8 8' }).addTo(planLayer);
  items.forEach((item, i) => L.marker(path[i], { icon: L.divIcon({ className: `plan-marker${i ? '' : ' start'}`, html: `<span>${i + 1}</span>`, iconSize: [30, 30] }) }).bindTooltip(item.title).addTo(planLayer));
  planMap.fitBounds(L.latLngBounds(path).pad(.2), { maxZoom: 14 });
}

// ── 계획 정보 입력 폼 ↔ planState ──
const PLAN_FIELDS = { title: '#planTitle', startDate: '#planStart', endDate: '#planEnd', budget: '#planBudget', memo: '#planMemo' };
const fillPlanForm = () => Object.entries(PLAN_FIELDS).forEach(([key, selector]) => { $(selector).value = planState[key] ?? ''; });
Object.entries(PLAN_FIELDS).forEach(([key, selector]) => $(selector).addEventListener('input', event => { planState[key] = event.target.value; planChanged(); }));

// ── 서버 API (TripPlanController) ──
// 서버 응답(TripPlan JSON)을 화면 상태로 변환
const fromServer = plan => ({ planId: plan.planId, title: plan.title, startDate: plan.startDate || '', endDate: plan.endDate || '', budget: plan.budget ?? '', memo: plan.memo || '', dirty: false,
  items: (plan.places || []).map(p => ({ no: p.attractionNo, title: p.title, addr: p.addr1 || '', type: String(p.contentTypeId ?? ''), image: p.firstImage1 || '', lat: Number(p.latitude), lng: Number(p.longitude) })) });
function showPlan(state, message, kind) { planState = state; save('tripPlanDraft', planState); fillPlanForm(); renderPlan(); updatePlanButtons(); setPlanMsg(message, kind); }
function onPlanError(error) {
  if (error.status === 401) { setUser(null); return setPlanMsg('로그인이 만료되었습니다. 다시 로그인해 주세요.', 'error'); }
  setPlanMsg(error.message, 'error');
}
const confirmDiscard = () => !planState.dirty || !planState.items.length || confirm('저장하지 않은 변경 사항이 사라져요. 계속할까요?');

// GET /api/plans : 내 계획 목록으로 선택 상자를 채운다.
async function loadPlanList() {
  const select = $('#planSelect'); select.innerHTML = '<option value="">새 계획</option>';
  if (!user) return;
  try {
    const plans = await request('api/plans');
    select.innerHTML += plans.map(p => `<option value="${p.planId}">${escapeHtml(p.title)} (${p.placeCount}곳${p.startDate ? ` · ${p.startDate}` : ''})</option>`).join('');
    select.value = planState.planId && plans.some(p => p.planId === planState.planId) ? planState.planId : '';
  } catch (error) { onPlanError(error); }
}
// GET /api/plans/{planId} : 저장한 계획 불러오기
$('#planSelect').addEventListener('change', async event => {
  const planId = event.target.value;
  if (!confirmDiscard()) { event.target.value = planState.planId || ''; return; }
  if (!planId) return showPlan(emptyPlan(), '새 계획을 만들어 보세요.');
  try { const plan = await request(`api/plans/${planId}`); showPlan(fromServer(plan), `'${plan.title}' 계획을 불러왔어요.`); }
  catch (error) { onPlanError(error); }
});
// POST /api/plans (새 계획) 또는 PUT /api/plans/{planId} (수정) : JSON 본문으로 보낸다.
$('#planForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!user) { setPlanMsg('로그인하면 계획을 저장할 수 있어요.', 'error'); return bootstrap.Modal.getOrCreateInstance('#loginModal').show(); }
  if (!planState.title.trim()) { setPlanMsg('계획 이름을 입력해 주세요.', 'error'); return $('#planTitle').focus(); }
  if (!planState.items.length) return setPlanMsg('여행 계획에 장소를 한 곳 이상 담아 주세요.', 'error');
  if (planState.startDate && planState.endDate && planState.endDate < planState.startDate) return setPlanMsg('여행 종료일이 시작일보다 빠릅니다.', 'error');
  const json = { title: planState.title.trim(), startDate: planState.startDate || null, endDate: planState.endDate || null,
    budget: planState.budget === '' ? null : Number(planState.budget), memo: planState.memo, attractionNos: planState.items.map(item => item.no) };
  $('#planSave').disabled = true;
  try {
    const plan = planState.planId
      ? await request(`api/plans/${planState.planId}`, { method: 'PUT', json })
      : await request('api/plans', { method: 'POST', json });
    showPlan(fromServer(plan), '계획을 저장했어요.', 'ok'); await loadPlanList();
  } catch (error) {
    if (error.status === 404) { planState.planId = null; planChanged(); } // 다른 곳에서 삭제된 계획 → 다음 저장은 새 계획으로
    onPlanError(error);
  } finally { $('#planSave').disabled = false; }
});
// DELETE /api/plans/{planId}
$('#planDelete').addEventListener('click', async () => {
  if (!planState.planId || !confirm(`'${planState.title}' 계획을 삭제할까요?`)) return;
  try { await request(`api/plans/${planState.planId}`, { method: 'DELETE' }); showPlan(emptyPlan(), '계획을 삭제했어요.', 'ok'); await loadPlanList(); }
  catch (error) { onPlanError(error); }
});
$('#planNew').addEventListener('click', () => { if (!confirmDiscard()) return; showPlan(emptyPlan(), '새 계획을 만들어 보세요.'); $('#planSelect').value = ''; });

// ── 방문 순서 바꾸기: 버튼(위·아래·빼기), 최단 순서 적용, 드래그 앤 드롭 ──
$('#planList').addEventListener('click', event => {
  const remove = event.target.closest('[data-remove]'); const move = event.target.closest('[data-move]');
  if (remove) removeFromPlan(remove.dataset.remove);
  if (move) { const index = Number(move.closest('.plan-item').dataset.index); const step = Number(move.dataset.move); moveItem(index, step > 0 ? index + 2 : index - 1); }
});
$('#planOptimize').addEventListener('click', event => {
  const order = event.currentTarget.dataset.order.split(',').map(Number);
  planState.items = order.map(i => planState.items[i]); planChanged();
});
$('#planClear').addEventListener('click', () => { if (!confirm('담은 장소를 모두 비울까요?')) return; planState.items = []; planChanged(); updatePlanButtons(); });

// HTML5 드래그 앤 드롭: 끌기 시작한 항목 번호를 기억해 두고, 놓은 항목의 위·아래 절반에 따라 앞/뒤에 끼워 넣는다.
const clearDropMarks = () => document.querySelectorAll('.plan-item').forEach(el => el.classList.remove('drop-before', 'drop-after'));
const dropPosition = (event, li) => { const box = li.getBoundingClientRect(); return event.clientY < box.top + box.height / 2 ? 'before' : 'after'; };
$('#planList').addEventListener('dragstart', event => {
  const li = event.target.closest('.plan-item'); if (!li) return;
  dragIndex = Number(li.dataset.index); li.classList.add('dragging');
  event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', li.dataset.index); // Firefox 는 setData 가 있어야 드래그가 시작됨
});
$('#planList').addEventListener('dragover', event => {
  const li = event.target.closest('.plan-item'); if (!li || dragIndex === null) return;
  event.preventDefault(); // 기본 동작(놓기 금지)을 막아야 drop 이벤트가 생긴다.
  clearDropMarks(); li.classList.add(`drop-${dropPosition(event, li)}`);
});
$('#planList').addEventListener('drop', event => {
  const li = event.target.closest('.plan-item'); if (!li || dragIndex === null) return;
  event.preventDefault();
  const target = Number(li.dataset.index); const from = dragIndex; dragIndex = null;
  moveItem(from, dropPosition(event, li) === 'before' ? target : target + 1);
});
$('#planList').addEventListener('dragend', () => { dragIndex = null; clearDropMarks(); document.querySelectorAll('.plan-item.dragging').forEach(el => el.classList.remove('dragging')); });

// 로그인·로그아웃하면 목록을 다시 불러온다. 로그아웃하면 서버 계획은 화면에서 지운다.
document.addEventListener('authchange', () => {
  if (!user && planState.planId) showPlan(emptyPlan(), '');
  loadPlanList();
});

initPlanMap(); fillPlanForm(); renderPlan(); loadPlanList();
if (planState.dirty && planState.items.length) setPlanMsg(user ? '저장하지 않은 변경 사항이 있어요.' : '로그인하면 이 계획을 저장할 수 있어요.');
