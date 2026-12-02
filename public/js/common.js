const $ = selector => document.querySelector(selector);
const load = (key, fallback) => JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const today = () => new Date().toLocaleDateString('sv-SE'); // 로컬(한국) 날짜 YYYY-MM-DD
const getPosts = () => {
  let posts = load('posts', null);
  if (!posts) { posts = [{ no: 1, title: '첫 번째 여행 글', content: '부산 여행을 다녀온 후기를 공유합니다.', author: 'admin', hits: 0, date: today() }]; save('posts', posts); }
  return posts;
};

// 백엔드 API: Tomcat에서 화면을 열면 같은 주소(상대 경로), Live Server(5500)나 파일로 열면 Tomcat(8080)으로 보낸다.
const API_BASE = location.protocol === 'file:' || location.port === '5500' ? 'http://localhost:8080/tteonabom/' : '';
// json: 요청 본문. REST API 는 모든 요청 본문을 JSON 으로 보내고 서버는 @RequestBody 로 받는다.
async function request(path, { method = 'GET', json } = {}) {
  let response;
  const payload = json !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) } : {};
  try { response = await fetch(API_BASE + path, { method, credentials: 'include', ...payload }); }
  catch { throw new Error('서버에 연결할 수 없습니다. 백엔드가 실행 중인지 확인해 주세요.'); }
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) { const error = new Error(body?.message || `요청에 실패했습니다. (${response.status})`); error.status = response.status; throw error; }
  return body;
}

// 로그인 상태: 서버 세션이 기준이고, 화면이 바로 그려지도록 마지막 상태를 localStorage에 캐시한다.
let user = load('session', null);
const setUser = member => {
  user = member ? { id: member.userId, name: member.name } : null;
  member ? save('session', user) : localStorage.removeItem('session');
  updateAuth();
};

function addAuthModals() {
  const head = (icon, title, desc) => `<div class="auth-head"><span class="auth-icon"><i class="bi bi-${icon}"></i></span><h2 class="modal-title">${title}</h2><p>${desc}</p></div><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="닫기"></button>`;
  document.body.insertAdjacentHTML('beforeend', `
    <div class="modal fade auth-modal" id="signupModal" tabindex="-1" aria-label="회원가입"><div class="modal-dialog modal-dialog-centered"><form class="modal-content needs-validation" id="signupForm" novalidate><div class="modal-header">${head('person-plus', '회원가입', '떠나봄과 함께 여행을 기록해 보세요.')}</div><div class="modal-body"><label class="form-label" for="suName">이름</label><input name="name" id="suName" class="form-control" placeholder="홍길동" maxlength="30" required><label class="form-label" for="suId">아이디 <small>영문·숫자 4~12자</small></label><input name="userId" id="suId" class="form-control" pattern="[A-Za-z0-9]{4,12}" autocomplete="username" required><label class="form-label" for="suEmail">이메일 <small>비밀번호 찾기에 사용</small></label><input name="email" id="suEmail" type="email" class="form-control" maxlength="100" autocomplete="email" required><label class="form-label" for="suPw">비밀번호 <small>8자 이상</small></label><input name="password" id="suPw" type="password" class="form-control" minlength="8" maxlength="64" autocomplete="new-password" required><label class="form-label" for="suPw2">비밀번호 확인</label><input name="password2" id="suPw2" type="password" class="form-control" autocomplete="new-password" required><div class="invalid-feedback d-block" id="signupErr"></div><button class="btn btn-primary btn-auth">가입하기</button><p class="auth-switch">이미 계정이 있으신가요? <button type="button" data-bs-toggle="modal" data-bs-target="#loginModal">로그인</button></p></div></form></div></div>
    <div class="modal fade auth-modal" id="loginModal" tabindex="-1" aria-label="로그인"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="loginForm"><div class="modal-header">${head('box-arrow-in-right', '로그인', '다시 만나서 반가워요!')}</div><div class="modal-body"><label class="form-label" for="loginId">아이디</label><input name="userId" id="loginId" class="form-control" autocomplete="username" required><label class="form-label" for="loginPw">비밀번호</label><input name="password" id="loginPw" type="password" class="form-control" autocomplete="current-password" required><div class="form-check mt-3"><input type="checkbox" class="form-check-input" id="saveId"><label class="form-check-label" for="saveId">아이디 저장</label></div><div class="text-danger small mt-2" id="loginErr" role="alert"></div><button class="btn btn-primary btn-auth">로그인</button><p class="auth-switch"><button type="button" data-bs-toggle="modal" data-bs-target="#findPwModal">비밀번호를 잊으셨나요?</button></p><p class="auth-switch">아직 회원이 아니신가요? <button type="button" data-bs-toggle="modal" data-bs-target="#signupModal">회원가입</button></p></div></form></div></div>
    <div class="modal fade auth-modal" id="findPwModal" tabindex="-1" aria-label="비밀번호 찾기"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="findPwForm"><div class="modal-header">${head('key', '비밀번호 찾기', '가입한 아이디와 이메일을 입력하면 임시 비밀번호를 알려드려요.')}</div><div class="modal-body"><label class="form-label" for="fpId">아이디</label><input name="userId" id="fpId" class="form-control" autocomplete="username" required><label class="form-label" for="fpEmail">이메일</label><input name="email" id="fpEmail" type="email" class="form-control" autocomplete="email" required><div class="small mt-2" id="findPwMsg" role="alert"></div><button class="btn btn-primary btn-auth">임시 비밀번호 받기</button><p class="auth-switch"><button type="button" data-bs-toggle="modal" data-bs-target="#loginModal">로그인으로 돌아가기</button></p></div></form></div></div>
    <div class="modal fade auth-modal" id="profileModal" tabindex="-1" aria-label="회원정보"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="profileForm"><div class="modal-header">${head('person-gear', '회원정보', '이름, 이메일, 비밀번호를 변경할 수 있어요.')}</div><div class="modal-body"><label class="form-label" for="pId">아이디</label><input id="pId" class="form-control" disabled><label class="form-label" for="pName">이름</label><input id="pName" class="form-control" maxlength="30" required><label class="form-label" for="pEmail">이메일</label><input id="pEmail" type="email" class="form-control" maxlength="100" required><label class="form-label" for="pPw">새 비밀번호 <small>변경할 때만 입력</small></label><input id="pPw" type="password" class="form-control" minlength="8" maxlength="64" autocomplete="new-password"><div class="text-danger small mt-2" id="profileErr" role="alert"></div><button class="btn btn-primary btn-auth">정보 수정</button><p class="auth-switch"><button type="button" class="text-danger" id="withdrawBtn">회원 탈퇴</button></p></div></form></div></div>`);
}

function updateAuth() {
  document.querySelectorAll('[data-guest]').forEach(element => element.classList.toggle('d-none', Boolean(user)));
  document.querySelectorAll('[data-user]').forEach(element => element.classList.toggle('d-none', !user));
  if (user) $('#navName').textContent = `${user.name}님`;
  document.dispatchEvent(new Event('authchange'));
}
const hideModal = id => bootstrap.Modal.getOrCreateInstance(id).hide();

addAuthModals();
// 회원가입 (F107)
$('#signupForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget; const values = Object.fromEntries(new FormData(form));
  form.classList.add('was-validated');
  if (!form.checkValidity()) return;
  if (values.password !== values.password2) return $('#signupErr').textContent = '비밀번호가 서로 다릅니다.';
  delete values.password2;
  try { await request('api/members', { method: 'POST', json: values }); }
  catch (error) { return $('#signupErr').textContent = error.message; }
  form.reset(); form.classList.remove('was-validated'); $('#signupErr').textContent = '';
  hideModal('#signupModal'); alert('가입이 완료되었습니다. 로그인해 주세요.');
});
// 로그인 / 로그아웃 (F108)
$('#loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget; const values = Object.fromEntries(new FormData(form));
  let member;
  try { member = await request('api/sessions', { method: 'POST', json: values }); }
  catch (error) { return $('#loginErr').textContent = error.message; }
  $('#saveId').checked ? localStorage.setItem('savedId', member.userId) : localStorage.removeItem('savedId');
  $('#loginErr').textContent = ''; form.reset(); hideModal('#loginModal'); setUser(member);
});
$('#loginModal').addEventListener('show.bs.modal', () => { $('#loginId').value = localStorage.getItem('savedId') || ''; $('#saveId').checked = Boolean(localStorage.getItem('savedId')); $('#loginErr').textContent = ''; });
$('#logoutBtn').addEventListener('click', async () => { try { await request('api/sessions', { method: 'DELETE' }); } catch { /* 서버가 꺼져 있어도 화면은 로그아웃 */ } setUser(null); });
// 비밀번호 찾기 (F108): 아이디·이메일이 맞으면 임시 비밀번호 발급
$('#findPwModal').addEventListener('show.bs.modal', () => { $('#findPwForm').reset(); $('#findPwMsg').textContent = ''; });
$('#findPwForm').addEventListener('submit', async event => {
  event.preventDefault();
  const message = $('#findPwMsg'); message.className = 'small mt-2';
  try {
    const { tempPassword } = await request('api/members/password-reset', { method: 'POST', json: Object.fromEntries(new FormData(event.currentTarget)) });
    message.classList.add('text-success'); message.textContent = `임시 비밀번호: ${tempPassword} — 로그인 후 회원정보에서 꼭 변경해 주세요.`;
  } catch (error) { message.classList.add('text-danger'); message.textContent = error.message; }
});
// 회원정보 조회·수정·탈퇴 (F107)
$('#profileModal').addEventListener('show.bs.modal', async () => {
  if (!user) return;
  $('#pId').value = user.id; $('#pName').value = user.name; $('#pEmail').value = ''; $('#pPw').value = ''; $('#profileErr').textContent = '';
  try { const member = await request('api/members/me'); $('#pName').value = member.name; $('#pEmail').value = member.email; }
  catch (error) { if (error.status === 401) { hideModal('#profileModal'); setUser(null); alert('로그인이 만료되었습니다. 다시 로그인해 주세요.'); } else $('#profileErr').textContent = error.message; }
});
$('#profileForm').addEventListener('submit', async event => {
  event.preventDefault(); if (!user) return;
  try {
    const member = await request('api/members/me', { method: 'PATCH', json: { name: $('#pName').value, email: $('#pEmail').value, password: $('#pPw').value } });
    setUser(member); hideModal('#profileModal'); alert('회원정보가 수정되었습니다.');
  } catch (error) { $('#profileErr').textContent = error.message; }
});
$('#withdrawBtn').addEventListener('click', async () => {
  if (!user || !confirm('정말 탈퇴하시겠습니까?')) return;
  try { await request('api/members/me', { method: 'DELETE' }); }
  catch (error) { if (error.status !== 401) return $('#profileErr').textContent = error.message; }
  hideModal('#profileModal'); setUser(null); alert('탈퇴가 완료되었습니다.');
});
updateAuth();
// 서버 세션과 맞추기: 세션이 만료됐거나 다른 탭에서 로그아웃했으면 화면도 로그아웃
request('api/members/me').then(setUser).catch(error => { if (error.status === 401) setUser(null); });

// 사진 배너 위의 투명 메뉴: 스크롤하면 흰 배경으로 전환
const overlayNav = $('.navbar-overlay');
if (overlayNav) { const onScroll = () => overlayNav.classList.toggle('scrolled', window.scrollY > 40); window.addEventListener('scroll', onScroll, { passive: true }); onScroll(); }
