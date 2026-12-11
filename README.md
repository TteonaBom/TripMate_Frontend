# 떠나봄 프론트엔드

기존 HTML/JavaScript 화면을 Vue 3의 Composition API와 단일 파일 컴포넌트(SFC)로 옮긴 여행 서비스입니다. Vite로 개발·빌드하고 Vue Router로 페이지를 전환합니다.

## 실행

Node.js 22.12 이상인 22.x 또는 Node.js 24.x를 사용합니다.

~~~sh
npm ci
cp .env.example .env.local
npm run dev
~~~

터미널에 표시된 로컬 주소로 접속합니다. 기본 포트는 5173이며, 다른 포트는 `npm run dev -- --port 5500`처럼 지정할 수 있습니다. HTML 파일을 직접 열거나 Live Server로 실행하는 대신 Vite를 사용하세요.

~~~sh
npm test           # 컴포넌트·상태·알고리즘·API 프록시 회귀 테스트
npm run build      # dist/에 프로덕션 빌드 생성
npm run preview    # 빌드 결과 로컬 미리보기
~~~

프록시 통합 테스트는 외부 백엔드 대신 임시 로컬 HTTP 서버를 사용하므로 로컬 포트를 열 수 있어야 합니다.

## 백엔드 연결

기본 개발 설정은 브라우저의 `/api/*` 요청을 `http://localhost:8080/tteonabom/api/*`로 전달합니다. 기존 세션 쿠키 기반 인증을 사용하며, 개발 프록시가 쿠키 경로도 프론트엔드 경로에 맞춥니다.

| 환경 변수 | 기본값 | 용도 |
| --- | --- | --- |
| `VITE_BASE_PATH` | `/` | 프론트엔드 배포 경로 |
| `API_PROXY_TARGET` | `http://localhost:8080` | 개발·미리보기 API 서버 |
| `API_PROXY_CONTEXT` | `/tteonabom` | 백엔드 컨텍스트 경로 |
| `VITE_API_BASE_URL` | 프론트엔드 배포 경로 | API를 다른 주소로 직접 호출할 때의 기본 주소 (`api/` 앞까지) |

환경 변수는 `.env.local`에서 설정하며 변경 후 Vite를 다시 실행합니다. `VITE_` 변수는 브라우저 번들에 포함되므로 비밀 값을 넣지 않습니다. 다른 origin의 API를 직접 호출할 경우 백엔드에서 해당 origin의 CORS와 쿠키 전달을 허용해야 합니다.

## 배포와 기존 주소

`index.html`, `attractions.html`, `board.html`은 Vue 앱을 띄우는 진입 파일만 담당합니다. 실제 화면·상태·이벤트 처리는 모두 `src/`에 있습니다.

- `/` 또는 `/index.html`: 홈
- `/attractions.html`: 지역별 관광지, 지도, 통계, 여행 계획
- `/board.html`: 여행정보 공유 게시판
- 기존 `?area=6&sigungu=1&type=12&q=부산` 형태의 검색 주소도 유지합니다.

세 진입 파일을 모두 빌드하므로 기존 `.html` 주소를 직접 열거나 새로고침할 수 있습니다. `dist/`의 **전체 내용**을 정적 파일 서버에 배포합니다.

기존 Tomcat의 `/tteonabom/` 아래에 배포하려면 `.env.local`에서 `VITE_BASE_PATH=/tteonabom/`으로 지정한 뒤 빌드합니다. 운영 환경에서는 Vite 프록시가 동작하지 않으므로 같은 배포 경로 아래의 `/api/*`를 백엔드가 제공하거나 별도 리버스 프록시/API 주소를 구성해야 합니다.

## 주요 구조

~~~text
src/
  App.vue                    공통 레이아웃
  main.js                    Vue 앱과 스타일 진입점
  router/                    페이지 경로와 메타 정보
  views/                     홈·게시판·관광지 화면
  components/                내비게이션·회원 창·AI 채팅
    attractions/             지도·상세 정보·통계·여행 계획
  composables/useTripPlan.js  여행 계획과 서버 저장
  stores/                    로그인 상태·게시글 공유 상태
  services/                  API 요청·관광지 캐시·지도 초기화
  utils/                     기존 알고리즘·저장소·모달 처리
  assets/css/                기존 디자인과 반응형 스타일
public/img/                  기존 사진·아이콘
tests/                       회귀 테스트
~~~

## 데이터와 검증 범위

게시판은 기존과 동일하게 `localStorage.posts`를 사용합니다. 회원·관광지·여행 계획·AI 채팅은 기존 REST API를 호출합니다. 로그인 캐시(`session`), 저장한 아이디(`savedId`), 여행 계획 초안(`tripPlanDraft`)의 키를 유지합니다.

기존 브라우저 데이터를 이어 쓰려면 같은 origin(프로토콜·호스트·포트)으로 접속해야 합니다. 개발 서버의 포트를 바꾸면 브라우저 저장 공간도 달라집니다.

회귀 테스트는 로그인, 작성 권한, 게시글 검색·정렬·페이지 이동, 홈 글쓰기, 안전한 텍스트 출력, 관광지 검색 조건 복원·추가 로딩·응답 순서·재시도, 여행 계획 초안·순서·장소 수 제한·저장 요청·로그아웃 경합, 경로 최적화, 루트/하위 경로의 API 및 세션 쿠키 프록시를 검증합니다. 회원 변경·계획 저장·AI 응답은 테스트용 응답으로 확인하며 실제 계정이나 서버 데이터를 변경하지 않습니다.

Vue 구성은 [Vue 공식 시작 안내](https://vuejs.org/guide/quick-start.html), 라우팅은 [Vue Router 문서](https://router.vuejs.org/guide/essentials/history-mode.html)를 참고했습니다.
