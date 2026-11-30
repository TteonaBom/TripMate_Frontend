// 추천 여행지: 가운데 카드를 기준으로 좌우로 넘기는 캐러셀
const track = $('#recoTrack'); const slides = [...track.children]; const dots = $('#recoDots'); let current = 0; let timer;
dots.innerHTML = slides.map((_, index) => `<button type="button" aria-label="${index + 1}번째 여행지"></button>`).join('');
function showSlide(index) {
  current = (index + slides.length) % slides.length; const half = Math.floor((slides.length - 1) / 2);
  slides.forEach((slide, i) => {
    const offset = ((i - current + slides.length + half) % slides.length) - half; // 원형 배치: -half ~ +half(+1)
    const before = Number(slide.dataset.offset ?? offset); slide.dataset.offset = offset;
    slide.classList.toggle('jump', Math.abs(offset - before) > 1); // 반대편으로 넘어가는 카드는 애니메이션 없이 이동
    slide.style.setProperty('--x', offset - i);
    slide.classList.toggle('active', i === current); slide.tabIndex = i === current ? 0 : -1;
  });
  [...dots.children].forEach((dot, i) => dot.classList.toggle('active', i === current));
}
const autoPlay = () => { clearInterval(timer); timer = setInterval(() => showSlide(current + 1), 4500); };
$('#recoPrev').addEventListener('click', () => { showSlide(current - 1); autoPlay(); });
$('#recoNext').addEventListener('click', () => { showSlide(current + 1); autoPlay(); });
dots.addEventListener('click', event => { const dot = event.target.closest('button'); if (dot) { showSlide([...dots.children].indexOf(dot)); autoPlay(); } });
track.addEventListener('click', event => { const slide = event.target.closest('.reco-slide'); const index = slides.indexOf(slide); if (index !== current) { event.preventDefault(); showSlide(index); autoPlay(); } });
let touchX = null;
track.addEventListener('touchstart', event => { touchX = event.touches[0].clientX; }, { passive: true });
track.addEventListener('touchend', event => { if (touchX === null) return; const dx = event.changedTouches[0].clientX - touchX; touchX = null; if (Math.abs(dx) > 40) { showSlide(current + (dx < 0 ? 1 : -1)); autoPlay(); } });
showSlide(0); autoPlay();

// 여행 이야기 남기기: 게시판(localStorage posts)에 바로 등록
function refreshWriter() {
  $('#writerInfo').textContent = user ? `${user.name}님으로 작성됩니다` : '로그인 후 작성할 수 있어요';
  $('#postCount').textContent = getPosts().length;
  if (user && $('#qMsg').dataset.state === 'login') { $('#qMsg').textContent = ''; delete $('#qMsg').dataset.state; }
}
$('#quickPost').addEventListener('submit', event => {
  event.preventDefault();
  if (!user) { $('#qMsg').textContent = '로그인이 필요합니다.'; $('#qMsg').dataset.state = 'login'; return bootstrap.Modal.getOrCreateInstance('#loginModal').show(); }
  const posts = getPosts(); const place = $('#qPlace').value.trim();
  posts.push({ no: Math.max(0, ...posts.map(post => post.no)) + 1, title: $('#qTitle').value.trim(), content: (place ? `📍 ${place}\n\n` : '') + $('#qContent').value, author: user.id, hits: 0, date: today() });
  save('posts', posts); event.currentTarget.reset(); refreshWriter();
  $('#qMsg').innerHTML = '게시판에 등록되었습니다. <a href="board.html" class="text-white fw-bold">글 보러 가기</a>';
});
$('#loginModal').addEventListener('hidden.bs.modal', refreshWriter);
$('#logoutBtn').addEventListener('click', refreshWriter);
document.addEventListener('authchange', refreshWriter); // 서버 세션 확인·로그인·로그아웃 후 작성자 표시 갱신
refreshWriter();
