# 7번 · 공개 소스와 재현 검증

## 2026-12-06 재실행

이후 setup 테스트 4개를 추가했으며, 격리 복사본에서 `npm test` 101개 통과·실패 0을 확인했다([실행 로그](../evidence/automated-tests-2026-12-06-setup.txt)).

검증일: 2026-12-06. 환경: Ubuntu 24.04.5 LTS, Node.js v22.23.5, npm 10.9.9. 제출 작업 트리의 공개 대상 파일(`git ls-files -co --exclude-standard`)만 `/tmp`의 새 폴더에 복사했다. `node_modules`, `dist`, `.wrangler`, `.env.local`, 운영 데이터와 Git 이력은 복사하지 않았고, README의 명령을 적힌 그대로 실행했다. 메일 설정은 `.env.example` 기본값(`MAIL_MODE=disabled`, `GMAIL_MODE=disabled`)이며 메일은 보내지 않았다. 운영 서비스(포트 4174)와 겹치지 않도록 Node 런타임은 `PORT=4175`와 임시 `TICKETSIGNAL_DATA_DIR`로 실행했다.

### Quick Start (로컬 Worker)

| 확인 | 실제 결과 |
|---|---|
| `npm ci` | 종료 코드 0, 708개 패키지 설치 |
| `npm test` | 97개 통과, 실패·건너뜀 0 ([실행 로그](../evidence/automated-tests-2026-12-06.txt)) |
| `npm run build` | 종료 코드 0. 출력 끝의 `vinext start` 안내는 사용하지 않고 README의 `npm start` 명령을 사용 |
| `cp .env.example dist/server/.dev.vars` | 완료 |
| 로컬 D1 마이그레이션 3개(`0000`~`0002`) | 모두 종료 코드 0, 각각 2·6·1개 SQL 명령 실행 |
| `npm start -- --port 4173` | 로컬 Worker 시작 |
| `curl` `/`, `/api/events` | 각각 HTTP 200. `/api/events` 121건(2026-12-07~2026-12-18 오픈), `firstSeenAvailable: true` |
| `node tests/interest-http-check.mjs http://127.0.0.1:4173` 10회 반복 | 10회 모두 통과(각 7개 검사), 실패 0 |
| 같은 검사 30회 추가 반복(관심·구독 API의 본문 폐기 상한 적용 후) | 30회 모두 통과, 실패 0 |

121건은 포함된 `server/initial-snapshot.json`(2026-12-06 기준 수집본)을 검증 당일 날짜로 필터한 결과다. 마지막 일정이 2026-12-18이므로 2026-12-19부터는 0건이 된다. 이때 관심 저장 검사는 원인과 해결 방법을 출력하고 종료 코드 2로 끝나며, `/api/events`가 0건을 돌려주는 모의 서버로 이 동작(메시지 출력, 종료 코드 2)을 확인했다.

### 최신 데이터 실행 (Node 런타임)

| 확인 | 실제 결과 |
|---|---|
| `npm run build:node` | 종료 코드 0 |
| `npm run start:node` (`PORT=4175`, 임시 `TICKETSIGNAL_DATA_DIR`, `.env.local` 없음) | `.env.local not found. Continuing without it.` 후 `127.0.0.1:4175`에서 시작. `/` HTTP 200, 수집 전 `/api/events`는 포함 수집본 121건 |
| `npm run admin:node -- refresh` (같은 `TICKETSIGNAL_DATA_DIR`) | 종료 코드 0, 약 6초. 네 예매처 모두 `ok`: NOL 티켓 37, 티켓링크 33, 멜론티켓 22, YES24 29 (합계 121), `updatedAt` 2026-12-06T12:29:10Z |
| 수집 후 `/api/events` | HTTP 200, 121건, 2026-12-07~2026-12-18 오픈, 이미 지난 일정 0건, `updatedAt`이 수집 시각으로 바뀜 |
| `node tests/interest-http-check.mjs http://127.0.0.1:4175` | 통과(7개 검사). 1분 안에 10회 연속 실행하면 4회 통과 뒤 6회가 IP별 요청 제한 `429`로 실패했고, 1분 뒤 다시 실행하면 통과 |

검증일에는 포함 수집본과 같은 날 수집했기 때문에 건수가 같다. 수집이 실제로 이뤄졌다는 근거는 바뀐 `updatedAt`과 예매처별 `lastSuccessAt`이다.

### 문서 링크

README의 상대 링크와 앵커 70개를 검사 스크립트로 확인했고 오류는 0개였다.

### 알려진 제한

관심·구독 API는 조기 거절(403·415) 때 쓰지 않는 요청 본문을 메모리에 누적하거나 읽기를 취소하지 않고 끝까지 읽어 버린다. 기존 64KB 초과 시 읽기 취소로 발생하던 로컬 `wrangler dev`의 후속 요청 지연·503 문제를 수정했으며, 200KB 다른 출처 요청 거절(403) 직후 존재하지 않는 eventId 요청을 API별 5회 측정한 결과 모두 404로 32~106ms 이내 응답했다. 정상 화면과 검사 스크립트의 요청은 이 크기보다 훨씬 작으며, 운영 Node 런타임은 라우트에 닿기 전에 8KB를 넘는 본문을 413으로 거절한다.

## 최초 기록 (2026-10-27)

검증일: 2026-10-27. 환경: Linux, Node.js v22.22.1, npm 9.2.0. 기존 운영 앱의 소스 커밋 `6989d5f49be91b5f61748e6fb5fcb8e61023bc80`에서 추적된 소스를 가져오고 제출 문서를 유지했다. 운영 프로젝트는 변경·재배포하지 않았다.

### 공개 파일

- README: 해결하려는 문제, 실행 명령, 운영·로컬 차이, 알려진 제한.
- LICENSE: 프로젝트 코드 MIT, 제삼자 라이선스 보존 및 로고·포스터 권리 구분.
- .gitignore: 환경 파일, 키, 로컬 DB, 의존성, 빌드 산출물 제외.
- .env.example: 빈 인증값과 `GMAIL_MODE=disabled` 제공.
- 앱·수집기·DB 마이그레이션·테스트·고정 수집 스냅샷 포함.

### 깨끗한 폴더에서 실행

공개할 파일만 별도 임시 폴더로 복사했다. 기존 node_modules, 운영 비밀변수, .wrangler, .sites-runtime, Git 이력은 복사하지 않았다. README의 명령 순서대로 실행했다. 운영 Gmail·Cloudflare 계정 인증은 사용하지 않았다.

| 확인 | 실제 결과 |
|---|---|
| `npm ci` | 종료 코드 0, 706개 패키지 설치 |
| `npm test` | 35개 통과, 실패·건너뜀 0 |
| `npm run build` | 종료 코드 0, 네 서버 경로 빌드 완료 |
| 로컬 D1 마이그레이션 | 종료 코드 0, 스키마 생성 성공 |
| `npm start -- --port 4173` | 로컬 Worker 시작 |
| `/`, `/api/events`, `/api/interests` | 각각 HTTP 200 |
| 초기 스냅샷 조회 | 현재 날짜 범위에 남은 121개 일정, firstSeenAvailable true |
| 관심 HTTP 검사 | 7개 통과, 검사 등록 정리 |

[설치·테스트·빌드·DB·HTTP 실행 로그](../evidence/reproduction-2026-10-27.txt).

121개는 과거 수집 스냅샷을 검증 당시 날짜로 필터한 로컬 일정 수다. 운영의 170개 일정이나 공연 통합 카드 수와 혼동하지 않는다. 향후 같은 스냅샷이 만료되면 일정이 없어질 수 있으며, 고정 데이터 단위 테스트는 계속 실행할 수 있다. 실제 외부 수집과 예약 실행, 메일 수신은 이번 재현 검증에 포함하지 않았다.

### 공개 전 점검

공개 후보 텍스트에서 개인 키, GitHub 토큰, Google API 키·OAuth 비밀값·리프레시 토큰, AWS 키의 알려진 패턴을 검색했고 일치 파일은 0개였다. 인증 관련 코드·문서의 값도 확인했으며 테스트의 `client`, `secret`, `refresh` 등은 모의 값이다. package-lock의 다운로드 호스트는 registry.npmjs.org였다. 이는 모든 비밀정보 형태를 탐지하는 보증은 아니며, 운영 환경 파일과 로컬 상태 자체를 복사하지 않는 방식도 함께 적용했다.

`git check-ignore`로 .env, .dev.vars, .env.local, 키 파일, .wrangler, .sites-runtime, node_modules, dist 제외를 확인했고 .env.example은 공개 대상임을 확인했다. 원본 앱의 Git 이력은 가져오지 않고 제출 저장소에 소스 스냅샷을 추가했다.
