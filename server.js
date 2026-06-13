const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

loadDotEnv();

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, `http://${req.headers.host}`);

    if (requestUrl.pathname.startsWith('/api/')) {
      await routeApi(req, res, requestUrl);
      return;
    }

    serveStatic(requestUrl.pathname, res);
  } catch (error) {
    sendJson(res, error.statusCode || 500, {
      error: error.statusCode ? 'BAD_REQUEST' : 'SERVER_ERROR',
      message: error.message,
    });
  }
});

server.listen(PORT, () => {
  console.log(`STAIP assistant is running at http://localhost:${PORT}`);
});

async function routeApi(req, res, requestUrl) {
  if (req.method === 'GET' && requestUrl.pathname === '/api/config') {
    sendJson(res, 200, getSafeConfig());
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/api/assistant') {
    const body = await readJson(req);
    const answer = await askGroq(body);
    sendJson(res, 200, answer);
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname === '/api/search/naver') {
    const query = requestUrl.searchParams.get('query') || '';
    const result = await searchNaver(query);
    sendJson(res, 200, result);
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname === '/api/search/kakao') {
    const query = requestUrl.searchParams.get('query') || '';
    const result = await searchKakao(query);
    sendJson(res, 200, result);
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/api/kakao/message') {
    const body = await readJson(req);
    const result = await sendKakaoMemo(body.message || body.text || 'STAIP 테스트 메시지');
    sendJson(res, 200, result);
    return;
  }

  if (req.method === 'POST' && requestUrl.pathname === '/api/kakaopay/ready') {
    const body = await readJson(req);
    const result = await readyKakaoPay(body);
    sendJson(res, 200, result);
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname === '/api/mcp/tools') {
    const result = await listMcpTools();
    sendJson(res, 200, result);
    return;
  }

  sendJson(res, 404, { error: 'NOT_FOUND', message: 'API route not found.' });
}

async function askGroq({ messages = [], toolHints = [] }) {
  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

  const systemPrompt = [
    '너는 STAIP 종합 인공지능 비서다.',
    '한국어로 간결하고 실행 가능한 답변을 한다.',
    '사용자가 외부 API 작업을 요청하면 필요한 권한, 키, 사용자 확인 절차를 먼저 설명한다.',
    `활성화된 도구 힌트: ${toolHints.join(', ') || '없음'}`,
  ].join('\n');

  if (!apiKey || apiKey.includes('your_')) {
    const lastUserMessage = [...messages].reverse().find((message) => message.role === 'user')?.content || '';
    return {
      provider: 'mock',
      model: 'local-demo',
      message: `데모 모드입니다. .env에 GROQ_API_KEY를 넣으면 Groq 모델이 응답합니다.\n\n요청 내용: ${lastUserMessage}\n\n현재 UI에서 Naver/Kakao 검색, KakaoTalk 메시지, KakaoPay 결제 준비, MCP 도구 조회를 연결할 수 있도록 서버 프록시가 준비되어 있습니다.`,
    };
  }

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages,
      ],
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error?.message || 'Groq request failed.');
  }

  return {
    provider: 'groq',
    model,
    message: data.choices?.[0]?.message?.content || '',
    rawUsage: data.usage,
  };
}

async function searchNaver(query) {
  requireText(query, '검색어를 입력하세요.');
  requireEnv(['NAVER_CLIENT_ID', 'NAVER_CLIENT_SECRET']);

  const url = new URL('https://openapi.naver.com/v1/search/webkr.json');
  url.searchParams.set('query', query);
  url.searchParams.set('display', '5');

  return fetchJson(url, {
    headers: {
      'X-Naver-Client-Id': process.env.NAVER_CLIENT_ID,
      'X-Naver-Client-Secret': process.env.NAVER_CLIENT_SECRET,
    },
  });
}

async function searchKakao(query) {
  requireText(query, '검색어를 입력하세요.');
  requireEnv(['KAKAO_REST_API_KEY']);

  const url = new URL('https://dapi.kakao.com/v2/search/web');
  url.searchParams.set('query', query);
  url.searchParams.set('size', '5');

  return fetchJson(url, {
    headers: {
      authorization: `KakaoAK ${process.env.KAKAO_REST_API_KEY}`,
    },
  });
}

async function sendKakaoMemo(message) {
  requireText(message, '보낼 메시지를 입력하세요.');
  requireEnv(['KAKAO_ACCESS_TOKEN']);

  const templateObject = {
    object_type: 'text',
    text: message,
    link: {
      web_url: 'http://localhost:3000',
      mobile_web_url: 'http://localhost:3000',
    },
    button_title: 'STAIP 열기',
  };

  return fetchJson('https://kapi.kakao.com/v2/api/talk/memo/default/send', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.KAKAO_ACCESS_TOKEN}`,
      'content-type': 'application/x-www-form-urlencoded;charset=utf-8',
    },
    body: new URLSearchParams({ template_object: JSON.stringify(templateObject) }),
  });
}

async function readyKakaoPay(body) {
  requireEnv(['KAKAOPAY_SECRET_KEY', 'KAKAOPAY_CID']);

  const payload = {
    cid: process.env.KAKAOPAY_CID,
    partner_order_id: body.partnerOrderId || `STAIP-${Date.now()}`,
    partner_user_id: body.partnerUserId || 'staip-user',
    item_name: body.itemName || 'STAIP AI Assistant',
    quantity: Number(body.quantity || 1),
    total_amount: Number(body.totalAmount || 1000),
    tax_free_amount: Number(body.taxFreeAmount || 0),
    approval_url: process.env.KAKAOPAY_APPROVAL_URL || 'http://localhost:3000/pay/success',
    cancel_url: process.env.KAKAOPAY_CANCEL_URL || 'http://localhost:3000/pay/cancel',
    fail_url: process.env.KAKAOPAY_FAIL_URL || 'http://localhost:3000/pay/fail',
  };

  return fetchJson('https://open-api.kakaopay.com/online/v1/payment/ready', {
    method: 'POST',
    headers: {
      authorization: `SECRET_KEY ${process.env.KAKAOPAY_SECRET_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

async function listMcpTools() {
  requireEnv(['MCP_SERVER_URL']);

  const initialize = await fetchJson(process.env.MCP_SERVER_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'init-1',
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'staip-web-assistant', version: '1.0.0' },
      },
    }),
  });

  const tools = await fetchJson(process.env.MCP_SERVER_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 'tools-1', method: 'tools/list' }),
  });

  return { initialize, tools };
}

function getSafeConfig() {
  const envKeys = [
    'GROQ_API_KEY',
    'KAKAO_REST_API_KEY',
    'KAKAO_ACCESS_TOKEN',
    'KAKAOPAY_SECRET_KEY',
    'NAVER_CLIENT_ID',
    'NAVER_CLIENT_SECRET',
    'MCP_SERVER_URL',
  ];

  return {
    port: PORT,
    groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    configured: Object.fromEntries(envKeys.map((key) => [key, Boolean(process.env[key] && !process.env[key].includes('your_'))])),
  };
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};

  if (!response.ok) {
    const message = data.error_description || data.msg || data.message || data.error?.message || `${response.status} ${response.statusText}`;
    throw new Error(message);
  }

  return data;
}

function requireEnv(keys) {
  const missing = keys.filter((key) => !process.env[key] || process.env[key].includes('your_'));
  if (missing.length > 0) {
    const error = new Error(`.env에 ${missing.join(', ')} 값을 먼저 넣어주세요.`);
    error.statusCode = 400;
    throw error;
  }
}

function requireText(value, message) {
  if (!value || !String(value).trim()) {
    const error = new Error(message);
    error.statusCode = 400;
    throw error;
  }
}

function serveStatic(pathname, res) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, 'Forbidden');
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendText(res, 404, 'Not found');
      return;
    }

    const extension = path.extname(filePath);
    const contentType = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.svg': 'image/svg+xml',
    }[extension] || 'application/octet-stream';

    res.writeHead(200, { 'content-type': contentType });
    res.end(content);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, JSON_HEADERS);
  res.end(JSON.stringify(data, null, 2));
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy(new Error('Request body too large.'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(new Error('JSON 형식이 올바르지 않습니다.'));
      }
    });
    req.on('error', reject);
  });
}

function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const equalsIndex = trimmed.indexOf('=');
    if (equalsIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, equalsIndex).trim();
    const rawValue = trimmed.slice(equalsIndex + 1).trim();
    const value = rawValue.replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}
