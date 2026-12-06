# 티켓시그널

NOL 티켓·티켓링크·멜론티켓·YES24 티켓의 공개 오픈 일정을 한 화면에 모아 보여 주고, 관심 아티스트의 티켓 오픈을 이메일로 알려 주는 웹서비스입니다.

- **운영 주소:** https://ticket-signal.co.kr (도메인을 구입해 미니PC에 직접 배포, [배포 구성](#배포-구성-미니pc-자체-호스팅))
- **이전 배포(중간 MVP 데모):** https://ticket-signal.kmu-mba-1095.chatgpt.site
- **라이선스:** [MIT](LICENSE) · **실행 환경:** Node.js 22.13 이상

## 목차

- [해결하려는 문제](#해결하려는-문제)
- [핵심 기능](#핵심-기능)
- [채점 기준 대응표](#채점-기준-대응표)
- [빠른 실행 (Quick Start)](#빠른-실행-quick-start)
- [중간 발표 피드백 반영: 알림 해지 방법](#중간-발표-피드백-반영-알림-해지-방법)
- [배포 구성 (미니PC 자체 호스팅)](#배포-구성-미니pc-자체-호스팅)
- [구현 검증](#구현-검증)
- [라이선스와 비밀정보](#라이선스와-비밀정보)
- [에이전트 작업 기록](#에이전트-작업-기록)
- [문서 목록](#문서-목록)

## 해결하려는 문제

공연 관람객은 티켓 오픈 일정을 확인하려고 네 예매처(NOL 티켓, 티켓링크, 멜론티켓, YES24)를 각각 방문해야 하고, 그러다 관심 공연의 예매 일정을 놓치기 쉽습니다. 티켓시그널은 여러 예매처의 오픈 일정을 한 화면에서 확인하고, 관심 아티스트의 일정을 놓치지 않도록 이메일로 알려 주는 것을 목표로 합니다.

## 핵심 기능

- **통합 목록:** 네 예매처의 공개 오픈예정 공지를 수집해 한국시간 오늘부터 13일 뒤까지 총 14일의 오픈 일정을 표시합니다. 선예매와 일반예매는 별도 일정입니다. 날짜 미정·비공개·원본에서 이미 제외된 일정의 완전성은 보장하지 않습니다.
- **동일 공연 통합:** 같은 공연은 한 카드로 묶고 예매처별 링크와 판매 회차를 보존합니다.
- **검색·필터·정렬:** 오늘·72시간·7일 필터, 오픈일·관심 수·최신 등록순 정렬.
- **관심 공연 저장:** 브라우저별 관심 등록·해제, 새로고침 후 유지.
- **이메일 알림:** 이메일·관심 키워드를 등록하고 확인 메일의 버튼을 누르면 구독이 활성화됩니다. 매시간 앞으로 24시간 이내 열리는 일정 중 키워드가 맞는 미발송 공연을 안내합니다.
- **알림 관리·해지:** 메일 속 해지 링크 또는 [내 알림 관리](#중간-발표-피드백-반영-알림-해지-방법) 페이지에서 키워드를 수정하거나 구독을 해지할 수 있습니다(중간 발표 피드백 반영).
- **자동 갱신:** 매일 한국시간 06시 전체 수집, 실패한 예매처만 백오프 후 재시도.

## 채점 기준 대응표

| 기준 항목 | 충족 근거 |
|---|---|
| README: 해결하려는 문제 | 이 문서의 [해결하려는 문제](#해결하려는-문제) |
| README: 실행 방법 | 이 문서의 [빠른 실행 (Quick Start)](#빠른-실행-quick-start) |
| LICENSE | [LICENSE](LICENSE): MIT License. 포함된 제삼자 코드의 라이선스는 별도 파일로 유지([라이선스와 비밀정보](#라이선스와-비밀정보)) |
| .gitignore | [.gitignore](.gitignore): `.env*`(단 `.env.example`은 공개), `.dev.vars*`, `*.pem`·`*.key`·`*.p12`·`*.pfx`, `node_modules/`, `dist/`, 로컬 DB·도구 상태(`.wrangler/`, `.sites-runtime/`), 자체 호스팅 데이터(`data/`), 장비 전용 Caddy 설정을 제외 |
| .env.example | [.env.example](.env.example): 인증·비밀 변수(`GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `SUBSCRIPTION_SECRET`, `RESEND_API_KEY`, `ADMIN_PASSWORD_HASH`, `ANALYTICS_SECRET` 등)는 모두 빈 값. 나머지는 안전한 기본값(`GMAIL_MODE=disabled`, `MAIL_MODE=disabled`, `SUBSCRIPTIONS_ENABLED=false`, `HOST=127.0.0.1`, `TRUST_PROXY_LOOPBACK=false`). 실제 비밀값은 서버의 Git 밖 설정 파일에만 둠 |
| 다른 사람이 README대로 실행 가능 | [빠른 실행](#빠른-실행-quick-start)은 2026-12-06 깨끗한 폴더에서 검증([setup 재현 검증](docs/reproduction-2026-12-06-setup.md)): `npm test` [101개 통과·실패 0](docs/evidence/automated-tests-2026-12-06-setup.txt). 최신 데이터 실행은 [기존 재현 기록](docs/reproduction.md#2026-12-06-재실행) 참고 |
| 비밀정보 없음 | `.gitignore` 규칙 + 2026-12-06 커밋 이력 검사: 전체 이력에서 알려진 키 패턴(개인 키, GitHub 토큰, AWS 키, Google API 키·OAuth 비밀값, Resend API 키 등) 0건, `.env.example` 외의 환경·키 파일이 커밋된 이력 0건, `.env.example`의 비밀 변수에 값이 들어간 이력 0건. 공개 전 점검 방법은 [재현 기록의 공개 전 점검](docs/reproduction.md#공개-전-점검) |

## 빠른 실행 (Quick Start)

### 필요 조건

- Node.js **22.13 이상**(`package.json`의 `engines`), npm, Git
- Linux(Ubuntu)에서 검증했습니다. macOS·Windows WSL은 같은 절차로 실행 가능하지만 미검증입니다.
- Cloudflare 계정이나 메일 인증은 필요 없습니다. 로컬 D1·R2 에뮬레이터를 사용하며 메일 발송은 비활성 상태입니다.

### 실행 명령

```bash
git clone https://github.com/tmdguq2002/ticketsignal.git && cd ticketsignal
npm ci
npm test
npm run setup
npm start -- --port 4173
```

### 예상 결과

- `npm test`: **101개 통과**, 실패 0 (2026-12-06 기준, [실행 로그](docs/evidence/automated-tests-2026-12-06-setup.txt)).
- 브라우저에서 **http://127.0.0.1:4173** 을 열면 공연 목록이 표시됩니다.
- 포함된 공연 데이터는 **2026-12-06 기준 수집본**(오픈 일정 **121건**, 2026-12-07~12-18)입니다. 원본은 `server/initial-snapshot.json`입니다. 서버는 실제 오늘(한국시간)부터 14일 범위만 보여 주므로, 날짜가 지날수록 목록이 줄고 **2026-12-19부터는 0건**이 됩니다. 과거 일정을 현재 일정으로 꾸미지 않기 위한 의도된 동작입니다. 고정 데이터 기반 필터·정렬·통합 검증은 `npm test`로 언제든 재현할 수 있습니다.
- **목록이 0건이면** 아래 [목록이 0건일 때: 최신 데이터로 실행](#목록이-0건일-때-최신-데이터로-실행) 방법으로 실행하거나, 운영 주소 https://ticket-signal.co.kr 에서 확인합니다.

### 관심 저장 확인

서버를 켠 상태에서 다른 터미널에서 실행합니다. 검증용 관심은 종료 시 삭제됩니다.

```bash
node tests/interest-http-check.mjs http://127.0.0.1:4173
```

- 성공하면 `{"passed":7,...}`를 출력하고 종료 코드 0으로 끝납니다.
- `/api/events`가 0건이면 검사할 공연이 없으므로 `SKIPPED (exit 2)` 안내를 출력하고 **종료 코드 2**로 끝납니다(통과가 아님). 이 경우 아래 최신 데이터 실행 방법으로 서버를 켠 뒤 그 주소로 다시 검사합니다.

### 목록이 0건일 때: 최신 데이터로 실행

포함된 수집본이 14일 범위를 벗어났다면, 미니PC 운영과 같은 Node 런타임으로 예매처의 최신 공개 일정을 직접 수집해 실행할 수 있습니다. Cloudflare 계정·`.env.local`·메일 설정 없이 동작하며 메일은 보내지 않습니다. 위 `npm ci`를 마친 폴더에서 실행합니다.

```bash
npm run build:node
npm run start:node
```

기본 주소는 **http://127.0.0.1:4174** 이고 데이터는 `data/`(Git 제외)에 저장됩니다. 서버를 켠 채로 다른 터미널에서 최신 일정을 수집합니다(네 예매처에 접속하므로 1분 안팎 걸릴 수 있음).

```bash
npm run admin:node -- refresh
curl -s http://127.0.0.1:4174/api/events
node tests/interest-http-check.mjs http://127.0.0.1:4174
```

- `refresh`는 예매처별 수집 결과(JSON)를 출력합니다. 이후 브라우저나 `/api/events`에서 오늘부터 14일 범위의 최신 일정이 보입니다. 일부 예매처가 실패해도 성공한 예매처의 일정은 반영됩니다.
- Node 런타임에는 IP별 요청 제한(쓰기 분당 30회)이 있어 관심 저장 검사를 1분 안에 여러 번 반복하면 `429`로 실패할 수 있습니다. 반복할 때는 1분 간격을 둡니다.
- 포트 4174가 이미 사용 중이면 `PORT=4175 npm run start:node`처럼 다른 포트로 실행하고 위 주소의 포트도 같이 바꿉니다(`refresh`는 포트와 무관). 데이터 위치는 `TICKETSIGNAL_DATA_DIR=/경로`로 바꿀 수 있으며, 이 경우 `start:node`와 `admin:node`에 같은 값을 지정합니다.

### 참고 사항

- `npm run setup`은 빌드·설정 복사·로컬 DB 초기화를 수행하며 재실행할 수 있습니다. [setup이 하는 일과 수동 명령](docs/local-setup.md). `drizzle/0003_analytics.sql`, `drizzle/0004_business_analytics.sql`은 미니PC용 Node 런타임에서만 쓰며, Node 런타임은 시작할 때 `drizzle/`의 모든 SQL을 자동 적용합니다. 위 로컬 Worker 실행에는 필요하지 않습니다.
- `.env.example`은 설명용 템플릿이고, 빌드 후 로컬 Worker가 읽는 파일은 `dist/server/.dev.vars`입니다. 인증값은 비워 두고 메일 모드는 `disabled`로 유지합니다.
- `npm run build` 출력 끝의 `vinext start` 안내 대신 위의 `npm start -- --port 4173` 명령을 사용합니다.
- 화면 수정은 `npm run dev`로 실행할 수 있습니다. 제출 재현은 위 빌드·로컬 Worker 절차를 기준으로 합니다. 로컬 상태는 `.wrangler/state`에 보관됩니다.

### 문제 해결

- **`npm ci`나 실행이 실패할 때:** `node -v`로 22.13 이상인지 확인합니다. 그보다 낮은 버전은 지원하지 않습니다.
- **목록이 비어 있을 때:** 초기 수집본의 일정(마지막 일정 2026-12-18)이 지났기 때문입니다. [최신 데이터로 실행](#목록이-0건일-때-최신-데이터로-실행)하거나 운영 주소 https://ticket-signal.co.kr 에서 확인합니다. 데이터 로직 검증은 `npm test`로 확인합니다.
- **재빌드 후 설정이 사라지거나 로컬 데이터를 초기화하고 싶을 때:** `npm run setup`은 기존 `dist/server/.dev.vars`를 보존합니다. 로컬 DB를 초기화하려면 서버를 종료하고 `.wrangler/state`를 삭제한 뒤 `npm run setup`을 실행합니다.

## 중간 발표 피드백 반영: 알림 해지 방법

중간 발표회 피드백에 따라 관심(알림) 등록 후 해지할 수 있는 방법을 추가해 완성본을 만들었습니다.

- **관심 해제:** 공연 카드의 ♥를 다시 누릅니다. 푸터의 "개인정보 안내" → "브라우저 입력 기록·관심 공연 삭제"로 일괄 삭제할 수 있습니다. 이메일 구독은 별도입니다.
- **이메일 해지:** 알림 메일의 "구독 해지 및 저장 정보 삭제" 링크를 연 뒤 버튼을 누르거나, "내 알림 관리"에서 이메일로 받은 관리 링크를 열어 삭제 확인 후 해지합니다. 이메일·키워드·발송 이력이 삭제되며 이미 발송 중인 메일은 도착할 수 있습니다.
- 자동 테스트·격리 브라우저에서 검증했으며 운영 구독의 실제 해지는 수동 검증하지 않았습니다. 관리 페이지는 Node 런타임에서 제공하며 로컬 Worker는 메일을 보내지 않습니다. [상세 절차·검증 근거](docs/feedback-unsubscribe.md), [관리 기능](docs/subscription-management.md).

## 배포 구성 (미니PC 자체 호스팅)

구입한 도메인 https://ticket-signal.co.kr 에 미니PC의 Node.js + SQLite 서버를 연결하고 systemd와 Caddy HTTPS로 운영합니다(2026-12-06 HTTP 200 확인). [구성·기존 배포 기록](docs/implementation-details.md#배포-구성-미니pc-자체-호스팅), [배포 절차](docs/mini-pc-deployment.md), [운영 절차](docs/mini-pc-operations.md), [도메인 연결](docs/domain-activation.md).

기획 대비 변경 이유는 [비교표](docs/plan-vs-implementation.md)에 보존했습니다. 이메일 알림·실패 예매처 재시도·운영과 로컬 차이·주요 파일·관리자 부가 기능은 [구현 상세](docs/implementation-details.md)를 참고하세요. 로컬 실행만으로 예약 수집·알림이 생성되지는 않습니다.

## 구현 검증

공연 탐색부터 이메일 구독 확인·실제 알림 수신까지 검증했습니다. 자동 테스트는 2026-12-06 재실행 기준 **101개** 통과했습니다([실행 로그](docs/evidence/automated-tests-2026-12-06-setup.txt)). 아래 표의 데이터 건수와 각 문서의 수치는 해당 검증 날짜의 기록입니다.

| 검증 항목 | 실제 결과 | 근거 |
|---|---|---|
| 통합 목록·14일 범위 | 2026-10-27 복구 후 네 예매처 170개 일정, 범위 밖 0개 | [운영 검증](docs/validation-live.md) |
| 검색·동일 공연 통합 | 백지영 1개 카드·2개 예매처, 원본 판매 회차 보존 | [통합 검증](docs/validation-grouping.md) |
| 필터·정렬 | 72시간 경계와 오픈일·관심 수·최신 등록순 확인 | [필터·정렬 검증](docs/validation-sorting.md) |
| 관심 공연 저장 | 등록·새로고침 후 유지·해제 및 중복 집계 방지 확인 | [저장 검증](docs/validation-live.md#관심-등록-저장) |
| 실제 이메일 알림 | 이전 배포(Gmail)에서 구독 확인 후 테이 공연 알림 1건 발송·사용자 수신 확인. 재실행 시 추가 발송 0건·중복 건너뜀 1건 | [이메일 검증](docs/email-alerts-live.md) |
| 알림 관리·해지 | 자동 테스트와 격리 환경 브라우저 확인. 운영 해지 수동 검증은 미수행 | [해지 방법과 근거](#중간-발표-피드백-반영-알림-해지-방법) |
| 미니PC 배포 | 재시작 후 데이터 보존, 백업 복원, 도메인 HTTPS·외부망 접속 확인 | [배포 구성](#배포-구성-미니pc-자체-호스팅) |

검증 방법·기대 결과·실제 결과·증거를 연결한 [제출용 검증 보고서](docs/validation-summary.md)와 [재현 검증 기록](docs/reproduction.md)을 제공합니다.

## 라이선스와 비밀정보

프로젝트 코드에는 [MIT License](LICENSE)를 적용합니다. 포함된 제삼자 코드의 별도 라이선스([scripts/vite/sites-vite-plugin.LICENSE](scripts/vite/sites-vite-plugin.LICENSE), [vendor/shadcn-tailwind-4.13.0.LICENSE.md](vendor/shadcn-tailwind-4.13.0.LICENSE.md))는 유지합니다. 예매처 로고·공연 포스터·공연 정보의 권리는 각 권리자에게 있으며, 프로젝트의 MIT 라이선스가 해당 콘텐츠의 권리까지 부여하지 않습니다.

[.gitignore](.gitignore)는 `.env*`(예시 제외), `.dev.vars*`, 인증 키, 로컬 DB·도구 상태, 자체 호스팅 데이터, 의존성·빌드 산출물을 제외합니다. 인증정보는 실제 환경 파일 또는 호스팅 비밀변수에 저장하고 Git에 넣지 않습니다. 커밋 이력 검사 결과는 [채점 기준 대응표](#채점-기준-대응표)에 있습니다.

## 에이전트 작업 기록

사람은 범위·우선순위와 결과를 판단하고 Codex는 구현·검증·문서화를 수행했습니다. 이후 Claude Code도 사용했습니다. 사용자 피드백·실패 복구·검증 한계는 [협업 사례 요약](docs/collaboration-summary.md), [전체 작업 기록](docs/agent-work-log.md)에 보존했습니다.

## 문서 목록

- 실행: [setup·수동 명령](docs/local-setup.md), [재현 기록](docs/reproduction.md), [setup 재현 검증](docs/reproduction-2026-12-06-setup.md)
- 설계·구현: [기획 대비 비교](docs/plan-vs-implementation.md), [구현 상세](docs/implementation-details.md), [알림](docs/email-alerts.md), [재시도](docs/source-retries.md)
- 피드백: [관심 해제·알림 해지](docs/feedback-unsubscribe.md), [알림 관리](docs/subscription-management.md)
- 검증: [제출용 보고서](docs/validation-summary.md), [통합](docs/validation-grouping.md), [정렬](docs/validation-sorting.md), [실제 메일](docs/email-alerts-live.md)
- 운영: [배포](docs/mini-pc-deployment.md), [운영](docs/mini-pc-operations.md), [도메인](docs/domain-activation.md), [공개 보안](docs/public-deployment.md)
- 협업: [작업 기록](docs/agent-work-log.md), [협업 사례](docs/collaboration-summary.md)
