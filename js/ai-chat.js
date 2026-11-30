// AI 여행 도우미 채팅 창 (Spring AI): 모든 페이지 오른쪽 아래에 버튼을 붙인다. common.js 의 request() 를 사용한다.
(() => {
  const TOOL_LABELS = { searchAttractions: '관광지 검색', getAttractionDetail: '관광지 상세', getWeather: '날씨 예보', getMyPlans: '내 계획 목록', getPlanDetail: '계획 상세' };
  const EXAMPLES = ['부산 해운대구 맛집 알려줘', '경주 관광지 3곳 추천하고 내일 날씨도 알려줘', '내 여행 계획 첫날 날씨 괜찮아?'];
  const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  document.body.insertAdjacentHTML('beforeend', `
    <button type="button" class="ai-fab" id="aiFab" aria-expanded="false" aria-controls="aiPanel"><i class="bi bi-stars" aria-hidden="true"></i><span>AI 여행 도우미</span></button>
    <section class="ai-panel" id="aiPanel" hidden aria-label="AI 여행 도우미">
      <header class="ai-head"><div><strong>AI 여행 도우미</strong><small>떠나봄 관광지 DB · OpenWeatherMap 예보로 답해요</small></div><button type="button" class="btn-close" id="aiClose" aria-label="닫기"></button></header>
      <div class="ai-log" id="aiLog" aria-live="polite">
        <div class="ai-msg bot"><p>안녕하세요! 관광지, 날씨, 내 여행 계획을 물어보세요.</p><div class="ai-examples">${EXAMPLES.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>
      </div>
      <form class="ai-form" id="aiForm"><input id="aiInput" class="form-control" maxlength="500" placeholder="예: 제주 숙소 추천해줘" autocomplete="off" aria-label="질문"><button class="btn btn-primary" id="aiSend" aria-label="보내기"><i class="bi bi-send-fill"></i></button></form>
    </section>`);

  const panel = $('#aiPanel'); const fab = $('#aiFab'); const log = $('#aiLog'); const input = $('#aiInput'); const send = $('#aiSend');
  const toggle = open => { panel.hidden = !open; fab.setAttribute('aria-expanded', String(open)); if (open) input.focus(); };
  fab.addEventListener('click', () => toggle(panel.hidden));
  $('#aiClose').addEventListener('click', () => toggle(false));

  // 답변 아래에 서버가 실행한 Tool 을 순서대로 보여준다. (Tool 결과를 근거로 답했다는 표시)
  const toolTrace = calls => !calls?.length ? '<div class="ai-tools none">Tool 없이 답변</div>'
    : `<ol class="ai-tools">${calls.map(c => {
      const args = Object.entries(c.arguments || {}).filter(([, v]) => v !== null && v !== '').map(([k, v]) => `${k}=${v}`).join(', ');
      return `<li class="${c.success ? '' : 'fail'}" title="${esc(c.error || args)}"><i class="bi bi-${c.success ? 'check-circle' : 'x-circle'}"></i>${esc(TOOL_LABELS[c.name] || c.name)}<code>${esc(args)}</code></li>`;
    }).join('')}</ol>`;
  const add = (who, html) => { log.insertAdjacentHTML('beforeend', `<div class="ai-msg ${who}">${html}</div>`); log.scrollTop = log.scrollHeight; return log.lastElementChild; };

  async function ask(question) {
    add('me', `<p>${esc(question)}</p>`);
    const pending = add('bot pending', '<p><span class="spinner-border spinner-border-sm"></span> 데이터를 찾아보는 중…</p>');
    input.disabled = true; send.disabled = true;
    try {
      const { answer, toolCalls } = await request('api/ai/chat', { method: 'POST', json: { message: question } });
      pending.classList.remove('pending');
      // LLM 이 쓰는 **굵게** 표시만 살린다. (먼저 HTML 을 이스케이프한 뒤 바꾸므로 태그가 끼어들 수 없다)
      const html = esc(answer).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
      pending.innerHTML = `<p>${html}</p>${toolTrace(toolCalls)}`;
    } catch (error) {
      pending.classList.replace('pending', 'error');
      pending.innerHTML = `<p>${esc(error.message)}</p>`;
    } finally {
      input.disabled = false; send.disabled = false; input.focus(); log.scrollTop = log.scrollHeight;
    }
  }
  $('#aiForm').addEventListener('submit', event => { event.preventDefault(); const q = input.value.trim(); if (!q || send.disabled) return; input.value = ''; ask(q); });
  log.addEventListener('click', event => { const b = event.target.closest('[data-q]'); if (b && !send.disabled) ask(b.dataset.q); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) toggle(false); });
})();
