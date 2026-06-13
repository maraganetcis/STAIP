# STAIP 종합 AI 비서

Groq API를 중심으로 Kakao, Naver, KakaoPay, MCP 서버를 한 웹 화면에서 연결하는 Node.js 기반 종합 인공지능 비서 샘플입니다. API 키는 브라우저에 노출하지 않고 `server.js`에서만 사용합니다.

## 기능

- **Groq 채팅 비서**: `/api/assistant`가 Groq Chat Completions 형식으로 대화합니다.
- **Naver 검색**: `/api/search/naver`가 Naver Search API를 서버에서 호출합니다.
- **Kakao 검색**: `/api/search/kakao`가 Kakao Daum 검색 API를 서버에서 호출합니다.
- **KakaoTalk 메시지**: `/api/kakao/message`가 사용자 OAuth Access Token으로 나에게 보내기 메시지를 전송합니다.
- **KakaoPay 결제 준비**: `/api/kakaopay/ready`가 KakaoPay 결제 준비 API를 호출합니다.
- **MCP 도구 조회**: `/api/mcp/tools`가 HTTP MCP 서버에 `initialize`, `tools/list` 요청을 보냅니다.

## 실행 방법

```bash
cp .env.example .env
npm start
```

그 다음 브라우저에서 <http://localhost:3000>으로 접속합니다.

## API 키 넣는 방법

`.env.example`을 `.env`로 복사한 뒤 아래 값을 채웁니다.

| 변수 | 어디서 받나 | 용도 |
| --- | --- | --- |
| `GROQ_API_KEY` | Groq Console의 API Keys | AI 채팅 응답 생성 |
| `GROQ_MODEL` | Groq에서 사용 가능한 모델명 | 기본값은 `llama-3.3-70b-versatile` |
| `KAKAO_REST_API_KEY` | Kakao Developers 앱 키 | Kakao 검색 API 호출 |
| `KAKAO_ACCESS_TOKEN` | Kakao OAuth 동의 후 발급 | 카카오톡 나에게 보내기 |
| `KAKAOPAY_SECRET_KEY` | KakaoPay Developers | 결제 준비 API 인증 |
| `KAKAOPAY_CID` | KakaoPay 테스트/운영 CID | 기본 테스트 CID 예시는 `TC0ONETIME` |
| `NAVER_CLIENT_ID` | Naver Developers 애플리케이션 | Naver 검색 API 인증 |
| `NAVER_CLIENT_SECRET` | Naver Developers 애플리케이션 | Naver 검색 API 인증 |
| `MCP_SERVER_URL` | 직접 띄운 MCP HTTP 서버 | MCP 도구 목록 조회 |

## 권장 보안 방식

1. `.env`는 절대 커밋하지 않습니다.
2. 운영 배포에서는 호스팅 서비스의 Secret/Environment Variable에 키를 넣습니다.
3. KakaoTalk 메시지, 결제처럼 사용자에게 영향을 주는 작업은 실제 실행 전 확인 단계를 추가하세요.
4. MCP 서버는 신뢰할 수 있는 서버만 연결하고, 로컬 파일/쉘 접근 도구는 권한을 최소화하세요.

## 파일 구조

```text
.
├── server.js            # API 프록시와 정적 파일 서버
├── public/
│   ├── index.html       # 웹 UI
│   ├── styles.css       # 반응형 스타일
│   └── app.js           # 브라우저 상호작용
├── .env.example         # 필요한 API 키 템플릿
└── package.json         # 실행 스크립트
```

## 다음 단계

- OAuth 로그인 플로우를 추가해 Kakao/Naver 사용자 토큰을 자동 발급합니다.
- Groq 응답에 함수 호출 규칙을 붙여 검색 결과를 자동으로 가져오고 요약하게 만듭니다.
- MCP 서버별 도구 실행(`tools/call`) 화면을 추가합니다.
- 결제 승인 콜백(`/pay/success`)과 주문 DB 저장을 추가합니다.
