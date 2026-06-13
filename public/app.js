const chatLog = document.querySelector('#chatLog');
const chatForm = document.querySelector('#chatForm');
const promptInput = document.querySelector('#prompt');
const toolOutput = document.querySelector('#toolOutput');
const configStatus = document.querySelector('#configStatus');

const history = [
  {
    role: 'assistant',
    content: '안녕하세요! Groq, Kakao, Naver, KakaoPay, MCP를 묶어 실행 계획을 세우고 API 호출을 도와드리는 STAIP 비서입니다.',
  },
];

renderChat();
loadConfig();

chatForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const content = promptInput.value.trim();
  if (!content) return;

  const toolHints = [...document.querySelectorAll('.tool-hints input:checked')].map((input) => input.value);
  history.push({ role: 'user', content });
  promptInput.value = '';
  renderChat();

  try {
    const data = await api('/api/assistant', {
      method: 'POST',
      body: JSON.stringify({ messages: history.filter((message) => message.role !== 'assistant' || history.indexOf(message) > 0), toolHints }),
    });
    history.push({ role: 'assistant', content: data.message });
  } catch (error) {
    history.push({ role: 'assistant', content: `오류: ${error.message}` });
  }
  renderChat();
});

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', async () => {
    const action = button.dataset.action;
    toolOutput.textContent = '실행 중...';
    try {
      const query = encodeURIComponent(document.querySelector('#searchQuery').value.trim());
      const message = document.querySelector('#kakaoMessage').value.trim();
      const routes = {
        naver: () => api(`/api/search/naver?query=${query}`),
        kakao: () => api(`/api/search/kakao?query=${query}`),
        'kakao-message': () => api('/api/kakao/message', { method: 'POST', body: JSON.stringify({ message }) }),
        kakaopay: () => api('/api/kakaopay/ready', { method: 'POST', body: JSON.stringify({ itemName: 'STAIP 테스트 결제', totalAmount: 1000 }) }),
        mcp: () => api('/api/mcp/tools'),
      };
      const data = await routes[action]();
      toolOutput.textContent = JSON.stringify(data, null, 2);
    } catch (error) {
      toolOutput.textContent = `오류: ${error.message}`;
    }
  });
});

async function loadConfig() {
  try {
    const data = await api('/api/config');
    configStatus.innerHTML = Object.entries(data.configured)
      .map(([key, configured]) => `
        <div class="status-item">
          <strong>${key}</strong>
          <span class="${configured ? 'ok' : 'missing'}">${configured ? '설정됨' : '미설정'}</span>
        </div>
      `)
      .join('');
  } catch (error) {
    configStatus.textContent = error.message;
  }
}

function renderChat() {
  chatLog.innerHTML = history
    .map((message) => `<div class="message ${message.role}">${escapeHtml(message.content)}</div>`)
    .join('');
  chatLog.scrollTop = chatLog.scrollHeight;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || '요청에 실패했습니다.');
  }
  return data;
}

function escapeHtml(value) {
  return value.replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  }[character]));
}
