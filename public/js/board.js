const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
let currentPost = null; let currentPage = 1;
const PAGE_SIZE = 10; const PAGE_GROUP = 5; // 한 페이지 10개, 페이지 번호는 5개씩 묶어서 표시
// 정렬 기준: 병합 정렬(algorithms.js)이 안정 정렬이라 값이 같으면 앞 단계(최신순) 순서가 유지됨
const SORTS = {
  latest: (a, b) => b.no - a.no,
  hits: (a, b) => b.hits - a.hits,
  title: (a, b) => a.title.localeCompare(b.title, 'ko', { numeric: true }), // '후기 3'이 '후기 13'보다 앞에 오도록 숫자는 크기로 비교
};
function renderBoard() {
  const key = $('#bKey').value; const word = $('#bWord').value.trim(); const sort = $('#bSort').value;
  const found = getPosts().filter(post => !word || post[key].includes(word));
  const posts = mergeSort(mergeSort(found, SORTS.latest), SORTS[sort]); // 1차: 최신순, 2차: 선택한 기준
  const pageCount = Math.max(1, Math.ceil(posts.length / PAGE_SIZE)); currentPage = Math.min(Math.max(1, currentPage), pageCount);
  const pagePosts = posts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  $('#boardSummary').textContent = word ? `'${word}' 검색 결과 ${posts.length}건` : `지금까지 ${posts.length}개의 여행 이야기가 모였어요.`;
  $('#pageInfo').textContent = posts.length ? `${currentPage} / ${pageCount} 페이지` : '';
  $('#boardBody').innerHTML = pagePosts.length ? pagePosts.map(post => `<tr data-no="${post.no}" tabindex="0"><td class="d-none d-md-table-cell">${post.no}</td><td class="post-title">${escapeHtml(post.title)}${post.date === today() ? '<span class="badge-new">N</span>' : ''}</td><td><span class="author-chip"><i class="bi bi-person-circle"></i>${escapeHtml(post.author)}</span></td><td class="d-none d-md-table-cell">${post.hits}</td><td class="d-none d-sm-table-cell">${post.date}</td></tr>`).join('')
    : `<tr class="board-empty"><td colspan="5"><i class="bi bi-${word ? 'search' : 'journal-text'}"></i>${word ? '검색 결과가 없습니다.' : '아직 게시글이 없습니다. 첫 여행 이야기를 남겨 보세요!'}</td></tr>`;
  renderPages(pageCount);
}
// 페이지 번호: 현재 페이지가 속한 묶음(1~5, 6~10 …)만 보여주고, 이전·다음 묶음으로 이동
function renderPages(pageCount) {
  const groupStart = Math.floor((currentPage - 1) / PAGE_GROUP) * PAGE_GROUP + 1; const groupEnd = Math.min(groupStart + PAGE_GROUP - 1, pageCount);
  const button = (page, label, disabled, extra = '') => `<button type="button" data-page="${page}" ${disabled ? 'disabled' : ''} ${extra}>${label}</button>`;
  const numbers = []; for (let page = groupStart; page <= groupEnd; page++) numbers.push(button(page, page, false, page === currentPage ? 'class="active" aria-current="page"' : `aria-label="${page}페이지"`));
  $('#boardPages').hidden = pageCount <= 1;
  $('#boardPages').innerHTML = button(1, '<i class="bi bi-chevron-double-left"></i>', currentPage === 1, 'aria-label="첫 페이지"') + button(groupStart - 1, '<i class="bi bi-chevron-left"></i>', groupStart === 1, 'aria-label="이전 묶음"')
    + numbers.join('') + button(groupEnd + 1, '<i class="bi bi-chevron-right"></i>', groupEnd === pageCount, 'aria-label="다음 묶음"') + button(pageCount, '<i class="bi bi-chevron-double-right"></i>', currentPage === pageCount, 'aria-label="마지막 페이지"');
}
$('#boardPages').addEventListener('click', event => { const page = event.target.closest('[data-page]'); if (!page || page.disabled) return; currentPage = Number(page.dataset.page); renderBoard(); $('.board-bar').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
$('#bSort').addEventListener('change', () => { currentPage = 1; renderBoard(); });
const search = () => { currentPage = 1; renderBoard(); };
$('#bSearch').addEventListener('click', search);
$('#bWord').addEventListener('keydown', event => { if (event.key === 'Enter') search(); });
$('#writeBtn').addEventListener('click', () => {
  if (!user) return bootstrap.Modal.getOrCreateInstance('#loginModal').show();
  $('#postTitle').textContent = '글쓰기'; $('#postNo').value = ''; $('#postForm').reset(); bootstrap.Modal.getOrCreateInstance('#postModal').show();
});
$('#postForm').addEventListener('submit', event => {
  event.preventDefault(); if (!user) return;
  const posts = getPosts(); const number = Number($('#postNo').value);
  if (number) { const post = posts.find(item => item.no === number); post.title = $('#postSubject').value; post.content = $('#postContent').value; }
  else posts.push({ no: Math.max(0, ...posts.map(post => post.no)) + 1, title: $('#postSubject').value, content: $('#postContent').value, author: user.id, hits: 0, date: today() });
  save('posts', posts); bootstrap.Modal.getOrCreateInstance('#postModal').hide(); renderBoard();
});
function openPost(row) {
  const posts = getPosts(); currentPost = posts.find(post => post.no === Number(row.dataset.no)); currentPost.hits++; save('posts', posts);
  $('#vTitle').textContent = currentPost.title; $('#vContent').textContent = currentPost.content; $('#vMeta').innerHTML = `<span><i class="bi bi-person"></i>${escapeHtml(currentPost.author)}</span><span><i class="bi bi-calendar3"></i>${currentPost.date}</span><span><i class="bi bi-eye"></i>조회 ${currentPost.hits}</span>`;
  $('#vOwner').classList.toggle('d-none', !(user && user.id === currentPost.author)); bootstrap.Modal.getOrCreateInstance('#viewModal').show(); renderBoard();
}
$('#boardBody').addEventListener('click', event => { const row = event.target.closest('[data-no]'); if (row) openPost(row); });
$('#boardBody').addEventListener('keydown', event => { const row = event.target.closest('[data-no]'); if (row && event.key === 'Enter') openPost(row); });
$('#editBtn').addEventListener('click', () => { bootstrap.Modal.getOrCreateInstance('#viewModal').hide(); $('#postTitle').textContent = '글수정'; $('#postNo').value = currentPost.no; $('#postSubject').value = currentPost.title; $('#postContent').value = currentPost.content; bootstrap.Modal.getOrCreateInstance('#postModal').show(); });
$('#delBtn').addEventListener('click', () => { if (!confirm('이 글을 삭제할까요?')) return; save('posts', getPosts().filter(post => post.no !== currentPost.no)); bootstrap.Modal.getOrCreateInstance('#viewModal').hide(); renderBoard(); });
renderBoard();
