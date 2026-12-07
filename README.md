# 티켓시그널 · 다이어리

[![test](https://github.com/tmdguq2002/ticketsignal/actions/workflows/test.yml/badge.svg)](https://github.com/tmdguq2002/ticketsignal/actions/workflows/test.yml)

공연을 좋아하는 사람의 **예매 전(티켓시그널)**과 **관람 후 기록(다이어리)**을 잇는 두 트랙 프로젝트입니다. 다이어리는 공연에 한정되지 않는 개인 일기 도구이며, 두 트랙의 데이터가 자동 연동되지는 않습니다.

- **운영 주소:** https://ticket-signal.co.kr · [공개 저장소](https://github.com/tmdguq2002/ticketsignal)
- **라이선스:** [MIT](LICENSE) · **실행 환경:** Node.js 22.13 이상
- **근거 기준:** 운영·테스트 수치는 각 기록의 검증 날짜 기준입니다. 다이어리 체험 모드는 2026-12-07 로컬 Node 런타임에서 검증했고, 같은 날 20:03(한국시간) 운영에 반영했습니다.

| 트랙 | 문제·사용자 | 핵심 기능 | 상태 | 데모 경로 |
|---|---|---|---|---|
| 티켓시그널 | 공연 관람객이 여러 예매처를 확인하다 오픈을 놓침 | 4개 예매처 통합, 관심 저장, 이메일 알림·해지 | 미니PC 운영, 2026-12-06 HTTP 200 기록 | 운영 `/`, 로컬 `http://127.0.0.1:4173` |
| 다이어리 | 개인 기록자가 빈 페이지에서 시작하고 지난 기록을 연결하기 어려움 | 에이전트(피클AI)가 대신 쓴 Markdown 일기를 일기 책·노트 우주·스몰빌로 회고(앱 내 AI 대화 작성은 보조) | 관리자용 기능 + 로그인 없는 읽기 전용 체험(2026-12-07 운영 반영) | 운영 https://ticket-signal.co.kr/diary/demo, 로컬 `http://127.0.0.1:4174/diary/demo` |

## 목차

- [9개 평가 기준 대응표](#9개-평가-기준-대응표)
- [티켓시그널 트랙](#티켓시그널-트랙)
- [다이어리 트랙](#다이어리-트랙)
- [아키텍처와 배포](#아키텍처와-배포)
- [에이전트 활용](#에이전트-활용)
- [가점 항목 체크리스트](#가점-항목-체크리스트)
- [빠른 실행 (Quick Start)](#빠른-실행-quick-start)
- [라이선스와 비밀정보](#라이선스와-비밀정보)
- [문서 목록](#문서-목록)

## 9개 평가 기준 대응표

| 기준 | 티켓시그널 근거 | 다이어리 근거 |
|---|---|---|
| ① AI 제작·AX | 사람이 기획·판단하고 Codex·Claude Code가 구현·검증한 [협업 기록](docs/agents/agent-work-log.md); 예매처 확인·알림 업무 자동화 | 일기 쓰기 자체를 개인 에이전트 피클AI에 맡기고 앱은 회고·시각화를 담당하는 [AX 흐름](docs/diary/methodology.md#1-실제-운영-흐름-쓰기는-에이전트가-회고는-앱에서)(피클AI 연동은 저장소 밖), 초안 작성 → 사람 저장 승인 → `Diary/YYYY-MM-DD.md` 저장을 보여 주는 [피클AI 화면 증거](docs/diary/methodology.md#증거-피클ai-초안과-저장-화면)(개인 항목 가림); 보조 경로로 claude CLI [대화 작성](server/node/diary-ai.mjs), [전송 범위](docs/diary/diary.md#맞춤-질문) |
| ② 실현가능성 | [4개 예매처 수집 구현](server/tickets.mjs), 이전 Gmail 배포에서 [실제 알림 수신·중복 방지 검증](docs/ticketsignal/email-alerts-live.md) | 기존 Node 서버에서 [일기 저장·인증](server/node/diary.mjs), [그래프 테스트](tests/vault-graph.test.mjs); 로그인·볼트·claude CLI 없이 도는 [읽기 전용 체험](server/node/diary-demo.mjs)과 [가상 샘플 볼트](examples/sample-vault/) |
| ③ 일반 배포 형태 | 도메인·HTTPS·systemd [배포 구성](docs/ticketsignal/implementation-details.md#배포-구성-미니pc-자체-호스팅), [setup 재현](docs/ticketsignal/reproduction-2026-12-06-setup.md) | 같은 Node 런타임의 `/diary`; 관리자 인증·볼트·CLI [운영 조건](docs/diary/diary.md). 체험은 `npm ci → build:node → start:node`만으로 `.env.local` 없이 실행 확인; 2026-12-07 운영 반영, 운영 HTTPS에서 체험 세 경로 200 확인 |
| ④ 실제 동작 | 2026-12-06 [101개 테스트 통과](docs/evidence/automated-tests-2026-12-06-setup.txt), [121건 목록·HTTP 검사 기록](docs/ticketsignal/reproduction-2026-12-06-setup.md) | [일기](tests/diary.test.mjs)·[AI](tests/diary-ai.test.mjs)·[스몰빌](tests/smallville.test.mjs) 테스트 포함 2026-12-07 `npm test` 124개 통과, [GitHub Actions](.github/workflows/test.yml)에서 매 push·PR마다 `npm test`·`npm run test:node` 자동 실행([첫 실행 성공](https://github.com/tmdguq2002/ticketsignal/actions/runs/47809438269)); [체험 격리 테스트](tests/diary-demo.test.mjs)(실제 볼트 비노출·쓰기 차단·경로 조작 거부), [HTTP 검사](tests/node-http-check.mjs), [화면](docs/diary/screenshots/demo-diary-desktop.png) |
| ⑤ 지속가능성 | 매일 수집·실패 재시도·백업·헬스체크·Resend 발송 예산을 갖춘 [미니PC 운영](docs/ticketsignal/mini-pc-operations.md). [실사용 지표](docs/evidence/usage-metrics-2026-12-07.md)(2026-10-28~12-07, 41일): health 점검 성공 99.49%(11,410/11,468), 정기 수집 41/42회 성공. 12-04 네트워크 단절로 1회 실패했으나 자동 재시도로 4개 예매처 모두 복구 | [Markdown 원본·AI 실패 시 직접 쓰기](docs/diary/diary.md), [변경분 해시·재시도](server/node/smallville-build.mjs); 볼트 백업은 별도 관리 필요 |
| ⑥ 확장성 | [예매처별 수집 함수](server/tickets.mjs), [Node+SQLite / Cloudflare D1·R2 런타임](docs/ticketsignal/implementation-details.md#운영-환경과-로컬의-차이). [새 예매처 추가 가이드](docs/ticketsignal/adding-a-source.md): 수집기·등록 위치·재시도·테스트 | [볼트 Markdown·위키링크·태그 그래프](server/node/vault-graph.mjs), [diary/v1 형식](server/diary-format.mjs), 볼트 경로 인자로 같은 코드가 실제·샘플 볼트를 읽음, 스몰빌 고유 장소·인물은 [볼트별 canon.json](tests/smallville-canon.test.mjs). 다이어리는 Node 전용 |
| ⑦ 도메인 지식 | 선예매·일반예매 분리, 판매 회차를 보존하는 [공연 통합](docs/ticketsignal/validation-grouping.md), [72시간 경계 검증](docs/ticketsignal/validation-sorting.md) | [회고 방법론](docs/diary/methodology.md#2-회고-방법론): 다섯 섹션(사실·감정·교훈·행동), 위키링크·태그 연결, 장소·인물·장면 재구성; [Obsidian frontmatter·기존 섹션 보존](docs/diary/diary.md#저장) |
| ⑧ 에이전트 활용 | [Codex 작업 기록](docs/agents/agent-work-log.md), [Paseo 역할 프로필·QA 재작업 사례](docs/agents/paseo-team.md) | [Architect 체험 설계와 Backend·Frontend 분담](docs/diary/demo-mode-design.md#12-작업-분할), [PM·QA 승인 흐름](docs/agents/paseo-team.md#운영-흐름), [설계 보완·사고 복구 사례](docs/agents/paseo-team.md#다이어리-체험-모드) |
| ⑨ 유용성 | 여러 예매처 탐색을 통합하고 관심 공연을 이메일로 안내; [알림 해지 피드백 반영](docs/ticketsignal/feedback-unsubscribe.md). [실사용 지표](docs/evidence/usage-metrics-2026-12-07.md)(11-07~12-07): 페이지 조회 845회(5xx 0), 주간 하루 평균 요청 24(첫 주)→67(12-05~12-07, 3일 평균), 공연 상세 열람 14·예매처 이동 7·알림 신청 창 8·해지 1회 실사용. 한계: 전환은 아직 적어 현재 구독자 0명·관심 등록 0건, 알림 메일 발송 1회 | 에이전트가 대신 쓰므로 쓰는 부담 없이 [그래프·마을로 회고](docs/diary/methodology.md)에 집중, 채점자가 로그인 없이 [체험](#로그인-없는-읽기-전용-체험)으로 확인 가능; 운영 볼트 일기 30개·30일 연속(2026-11-07~12-06, 파일명 기준, [지표](docs/evidence/usage-metrics-2026-12-07.md#5-diary-트랙)); 시간 절감·사용자 만족도는 정량 측정하지 않음 |

## 티켓시그널 트랙

여러 예매처를 방문하다 관심 공연의 오픈을 놓치는 문제를 해결합니다. NOL 티켓·티켓링크·멜론티켓·YES24의 공개 공지를 모아 한국시간 오늘부터 13일 뒤까지 **14일**을 표시합니다. 선예매와 일반예매는 별도 일정이며, 날짜 미정·비공개·원본에서 제외된 일정의 완전성은 보장하지 않습니다.

같은 공연을 한 카드로 묶되 예매처·판매 회차는 보존합니다. 오늘·72시간·7일 필터, 오픈일·관심 수·최신 등록순 정렬, 브라우저별 관심 저장을 제공합니다. 이메일 구독 확인 후 매시간 앞으로 24시간 이내 열리는 키워드 일치·미발송 공연을 안내합니다. 매일 한국시간 06시 수집하며 실패 예매처만 재시도합니다.

운영 주소 https://ticket-signal.co.kr 또는 아래 [Quick Start](#빠른-실행-quick-start)로 확인합니다. [검증 보고서](docs/ticketsignal/validation-summary.md), [공연 통합](docs/ticketsignal/validation-grouping.md), [필터·정렬](docs/ticketsignal/validation-sorting.md), [실제 이메일 수신](docs/ticketsignal/email-alerts-live.md)에 증거를 연결했습니다. 실제 공연 알림 수신 기록은 이전 Gmail 배포 기준이며, 현재 Resend는 테스트 메일 수신 기록이 있습니다([범위](docs/ticketsignal/implementation-details.md#이메일-알림-동작)).

### 중간 발표 피드백 반영: 알림 해지 방법

중간 발표회 피드백에 따라 관심(알림) 등록 후 해지할 수 있는 방법을 추가해 완성본을 만들었습니다. 카드의 ♥를 다시 누르면 관심을 해제합니다. 이메일은 메일의 해지 링크 또는 “내 알림 관리”에서 삭제 확인 후 해지하며 이메일·키워드·발송 이력이 삭제됩니다. 이미 발송 중인 메일은 도착할 수 있습니다. 자동 테스트·격리 브라우저에서 검증했으나 운영 구독의 실제 해지는 수동 검증하지 않았습니다([상세 절차](docs/ticketsignal/feedback-unsubscribe.md)).

## 다이어리 트랙

매일 빈 페이지에서 시작하는 부담 없이 흩어진 기록을 돌아보고 싶은 개인 기록자를 위한 회고 도구입니다. 실제 운영에서는 사용자가 직접 쓰지 않고, 메일·일정·대화를 아는 개인 에이전트 **피클AI**가 일기를 대신 써서 Obsidian 볼트에 쌓습니다(연동은 저장소 밖 사용자 운영 방식, [초안·저장 승인 화면 증거](docs/diary/methodology.md#증거-피클ai-초안과-저장-화면)). 앱은 그 기록을 회고 화면으로 보여 주고, 앱 안의 claude CLI 대화 작성과 직접 쓰기는 보조 경로입니다([작성 방식·회고 방법론](docs/diary/methodology.md)). **일기 책**, 위키링크·태그를 연결하는 **노트 우주**, 기록을 장소·주민·장면으로 보여 주는 픽셀 마을 **스몰빌**을 제공합니다([기능·개인정보·제한](docs/diary/diary.md)).

### 로그인 없는 읽기 전용 체험

가상 인물 ‘윤서’의 공연·티켓팅 한 달(일기 18편)을 일기 책, 노트 우주, 스몰빌로 볼 수 있습니다. 로그인·개인 볼트·claude CLI·`.env.local`이 필요 없습니다.

```bash
npm ci
npm run build:node
npm run start:node
```

- 로컬: **http://127.0.0.1:4174/diary/demo** · 노트 우주 `/diary/demo/graph` · 스몰빌 `/diary/demo/smallville`
- 운영 체험: **https://ticket-signal.co.kr/diary/demo** (2026-12-07 20:03 한국시간 반영). 운영 HTTPS에서 체험 세 경로 200, `POST /diary/demo` 405, 응답 헤더 `X-Robots-Tag: noindex`, 로그인 없는 `/diary` 계열은 `/admin`으로 303, 체험 응답에 사용자 고유 스몰빌 값 0건을 확인했습니다.
- 데이터는 저장소의 [`examples/sample-vault/`](examples/sample-vault/)(모두 가상)이며 실제 일기 볼트와 코드 수준에서 분리됩니다([설계](docs/diary/demo-mode-design.md)).
- 읽기 전용: 저장, AI 대화·초안, 스몰빌 생성이 꺼져 있고 스몰빌은 미리 만든 결과를 보여 줍니다. 서버는 체험 경로에 GET만 등록합니다.

**검증 결과 (2026-12-07):** 저장소 파일을 새 임시 폴더에 복사해 위 세 명령을 `.env.local` 없이 실행했습니다. 체험 세 경로 200, `POST /diary/demo` 405, `/diary`는 로그인 페이지로 303이었습니다. 비밀 문자열을 넣은 가짜 볼트를 `OBSIDIAN_VAULT_PATH`로 지정해도 응답에 그 문자열과 스몰빌 기본값 밖의 개인 값은 0건이었고 claude CLI는 호출되지 않았습니다. 브라우저 1280px·390px에서 콘솔 오류 0건, 쓰기 요청 0건이었습니다. 자동 검사는 [tests/diary-demo.test.mjs](tests/diary-demo.test.mjs)와 [tests/node-http-check.mjs](tests/node-http-check.mjs)입니다.

| 일기 책 | 노트 우주 | 스몰빌 |
|---|---|---|
| ![체험 일기 책](docs/diary/screenshots/demo-diary-desktop.png) | ![체험 노트 우주](docs/diary/screenshots/demo-graph-desktop.png) | ![체험 스몰빌](docs/diary/screenshots/demo-smallville-desktop.png) |

모바일 화면: [일기 책](docs/diary/screenshots/demo-diary-mobile.png) · [노트 우주](docs/diary/screenshots/demo-graph-mobile.png) · [스몰빌](docs/diary/screenshots/demo-smallville-mobile.png)

실제 작성·저장·AI 기능은 `/diary`에서 **관리자 로그인**, `OBSIDIAN_VAULT_PATH`로 지정한 볼트, 로그인된 **claude CLI**가 필요합니다. 설정은 [.env.example](.env.example)과 [일기 안내](docs/diary/diary.md)를 참고하세요. 일기 원본은 SQLite가 아닌 볼트의 Markdown에 저장하며 볼트 백업은 별도입니다.

AI 작성 시 Anthropic에 대화, 해당 날짜·직전 7일 일기, 해당 날짜 Git 커밋 제목과 Claude Code·Codex·Hermes 세션 제목을 보냅니다. 코드 변경·커밋 본문·세션 대화 본문은 읽지 않습니다. 스몰빌 생성에는 해당 일기의 태그·다섯 섹션을 보냅니다. 상세 범위와 대화 원문 저장 위치는 [개인정보 안내](docs/diary/diary.md#맞춤-질문)를 확인하세요.

스몰빌의 사용자 고유 장소·인물 이름과 설명은 저장소 밖 볼트의 `<vault>/.smallville/canon.json`에서 읽고, 저장소의 [`public/smallville-world.mjs`](public/smallville-world.mjs)에는 일반 기본값(‘우리 집’, ‘회사’, 나와 AI 비서)만 둡니다. 파일이 없거나 손상되면 일반 기본값으로 동작합니다([설계 부록 A](docs/diary/demo-mode-design.md#부록-a-canonical-개인정보-분리-설계안-사용자-결정-대기-구현-지시-아님), [테스트](tests/smallville-canon.test.mjs)).

## 아키텍처와 배포

```mermaid
flowchart LR
  Browser[브라우저] --> Caddy[Caddy HTTPS]
  Caddy --> Node[공유 Node HTTP 런타임]
  Systemd[systemd 서비스·타이머] --> Node
  Systemd --> CLI[수집·알림·백업·헬스체크 CLI]
  Node --> Ticket[티켓시그널]
  Node --> Diary[다이어리]
  Ticket --> DB[(SQLite·파일 스냅샷)]
  CLI --> DB
  CLI --> Sources[외부 예매처 4곳]
  Ticket --> Mail[Resend / Gmail 메일 모듈]
  CLI --> Mail
  Diary --> Vault[(Obsidian Markdown 볼트)]
  Diary --> Claude[claude CLI → Anthropic]
```

공유 서버 구성은 [HTTP 라우터](server/node/http.mjs), [SQLite 런타임](server/node/runtime.mjs), [배포 템플릿](deploy/), [운영 기록](docs/ticketsignal/mini-pc-operations.md)에서 확인할 수 있습니다. 다이어리 원본은 볼트에 저장하고, SQLite는 티켓·운영 데이터를 담당합니다. 티켓시그널에는 별도로 Cloudflare D1·R2 기반 Worker 런타임이 있습니다. 아래 Quick Start는 로컬 Worker, 다이어리 실행은 Node 기준입니다. 로컬 실행만으로 예약 수집·알림이 생성되지는 않습니다.

## 에이전트 활용

사람이 범위·우선순위·체험 방식·공개 범위를 결정하고 운영 변경을 승인합니다. Codex·Claude Code 구현 기록을 보존하고, Paseo에서 PM → Architect(필요 시) → Backend·Frontend 등 구현 → 독립 QA → PM 통합·승인으로 역할을 나눴습니다. 프로필의 모델·권한과 QA 재작업, 초기 범용 에이전트 사용을 바로잡은 교훈은 [Paseo 팀 공개 기록](docs/agents/paseo-team.md)에 담았습니다. [기존 Codex 작업 기록](docs/agents/agent-work-log.md), [협업 사례 요약](docs/agents/collaboration-summary.md)도 함께 제공합니다.

## 가점 항목 체크리스트

| 기준 항목 | 충족 근거 |
|---|---|
| README: 해결하려는 문제 | 이 문서의 [티켓시그널 트랙의 문제 설명](#티켓시그널-트랙) |
| README: 실행 방법 | 이 문서의 [빠른 실행 (Quick Start)](#빠른-실행-quick-start) |
| LICENSE | [LICENSE](LICENSE): MIT License. 포함된 제삼자 코드의 라이선스는 별도 파일로 유지([라이선스와 비밀정보](#라이선스와-비밀정보)) |
| .gitignore | [.gitignore](.gitignore): `.env*`(단 `.env.example`은 공개), `.dev.vars*`, `*.pem`·`*.key`·`*.p12`·`*.pfx`, `node_modules/`, `dist/`, 로컬 DB·도구 상태(`.wrangler/`, `.sites-runtime/`), 자체 호스팅 데이터(`data/`), 장비 전용 Caddy 설정을 제외 |
| .env.example | [.env.example](.env.example): 인증·비밀 변수(`GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `SUBSCRIPTION_SECRET`, `RESEND_API_KEY`, `ADMIN_PASSWORD_HASH`, `ANALYTICS_SECRET` 등)는 모두 빈 값. 나머지는 안전한 기본값(`GMAIL_MODE=disabled`, `MAIL_MODE=disabled`, `SUBSCRIPTIONS_ENABLED=false`, `HOST=127.0.0.1`, `TRUST_PROXY_LOOPBACK=false`). 실제 비밀값은 서버의 Git 밖 설정 파일에만 둠 |
| 다른 사람이 README대로 실행 가능 | [빠른 실행](#빠른-실행-quick-start)은 2026-12-06 깨끗한 폴더에서 검증([setup 재현 검증](docs/ticketsignal/reproduction-2026-12-06-setup.md)): `npm test` [101개 통과·실패 0](docs/evidence/automated-tests-2026-12-06-setup.txt). 2026-12-07부터 [GitHub Actions](.github/workflows/test.yml)가 매 push·PR마다 깨끗한 환경에서 `npm ci → npm test → npm run test:node`를 자동 실행합니다([첫 실행 성공](https://github.com/tmdguq2002/ticketsignal/actions/runs/47809438269)). 최신 데이터 실행은 [기존 재현 기록](docs/ticketsignal/reproduction.md#2026-12-06-재실행) 참고 |
| 비밀정보 없음 | `.gitignore` 규칙 + 2026-12-06 커밋 이력 검사: 전체 이력에서 알려진 키 패턴(개인 키, GitHub 토큰, AWS 키, Google API 키·OAuth 비밀값, Resend API 키 등) 0건, `.env.example` 외의 환경·키 파일이 커밋된 이력 0건, `.env.example`의 비밀 변수에 값이 들어간 이력 0건. 2026-12-07 공개 이력 재작성 후 GitHub에서 새로 clone한 전체 이력을 다시 검사해 개인정보·실제 IP 0건. 공개 전 점검 방법은 [재현 기록의 공개 전 점검](docs/ticketsignal/reproduction.md#공개-전-점검) |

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

- `npm test`: **124개 통과**, 실패 0 (2026-12-07, 다이어리 체험·스몰빌 canon 테스트 포함). GitHub Actions에서 매 push 자동 실행([워크플로](.github/workflows/test.yml)). 2026-12-06 기준 101개 [실행 로그](docs/evidence/automated-tests-2026-12-06-setup.txt).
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

- `npm run setup`은 빌드·설정 복사·로컬 DB 초기화를 수행하며 재실행할 수 있습니다. [setup이 하는 일과 수동 명령](docs/ticketsignal/local-setup.md). `drizzle/0003_analytics.sql`, `drizzle/0004_business_analytics.sql`은 미니PC용 Node 런타임에서만 쓰며, Node 런타임은 시작할 때 `drizzle/`의 모든 SQL을 자동 적용합니다. 위 로컬 Worker 실행에는 필요하지 않습니다.
- `.env.example`은 설명용 템플릿이고, 빌드 후 로컬 Worker가 읽는 파일은 `dist/server/.dev.vars`입니다. 인증값은 비워 두고 메일 모드는 `disabled`로 유지합니다.
- `npm run build` 출력 끝의 `vinext start` 안내 대신 위의 `npm start -- --port 4173` 명령을 사용합니다.
- 화면 수정은 `npm run dev`로 실행할 수 있습니다. 제출 재현은 위 빌드·로컬 Worker 절차를 기준으로 합니다. 로컬 상태는 `.wrangler/state`에 보관됩니다.

### 문제 해결

- **`npm ci`나 실행이 실패할 때:** `node -v`로 22.13 이상인지 확인합니다. 그보다 낮은 버전은 지원하지 않습니다.
- **목록이 비어 있을 때:** 초기 수집본의 일정(마지막 일정 2026-12-18)이 지났기 때문입니다. [최신 데이터로 실행](#목록이-0건일-때-최신-데이터로-실행)하거나 운영 주소 https://ticket-signal.co.kr 에서 확인합니다. 데이터 로직 검증은 `npm test`로 확인합니다.
- **재빌드 후 설정이 사라지거나 로컬 데이터를 초기화하고 싶을 때:** `npm run setup`은 기존 `dist/server/.dev.vars`를 보존합니다. 로컬 DB를 초기화하려면 서버를 종료하고 `.wrangler/state`를 삭제한 뒤 `npm run setup`을 실행합니다.

## 라이선스와 비밀정보

프로젝트 코드에는 [MIT License](LICENSE)를 적용합니다. 포함된 제삼자 코드의 별도 라이선스([scripts/vite/sites-vite-plugin.LICENSE](scripts/vite/sites-vite-plugin.LICENSE), [vendor/shadcn-tailwind-4.13.0.LICENSE.md](vendor/shadcn-tailwind-4.13.0.LICENSE.md))는 유지합니다. 예매처 로고·공연 포스터·공연 정보의 권리는 각 권리자에게 있으며, 프로젝트의 MIT 라이선스가 해당 콘텐츠의 권리까지 부여하지 않습니다.

[.gitignore](.gitignore)는 `.env*`(예시 제외), `.dev.vars*`, 인증 키, 로컬 DB·도구 상태, 자체 호스팅 데이터, 의존성·빌드 산출물을 제외합니다. 인증정보는 실제 환경 파일 또는 호스팅 비밀변수에 저장하고 Git에 넣지 않습니다. 커밋 이력 검사 결과는 [가점 항목 체크리스트](#가점-항목-체크리스트)에 있습니다.

## 문서 목록

- 실행: [setup·수동 명령](docs/ticketsignal/local-setup.md), [재현 기록](docs/ticketsignal/reproduction.md), [setup 재현 검증](docs/ticketsignal/reproduction-2026-12-06-setup.md)
- 설계·구현: [기획 대비 비교](docs/ticketsignal/plan-vs-implementation.md), [구현 상세](docs/ticketsignal/implementation-details.md), [알림](docs/ticketsignal/email-alerts.md), [재시도](docs/ticketsignal/source-retries.md), [예매처 추가](docs/ticketsignal/adding-a-source.md)
- 피드백: [관심 해제·알림 해지](docs/ticketsignal/feedback-unsubscribe.md), [알림 관리](docs/ticketsignal/subscription-management.md)
- 검증: [제출용 보고서](docs/ticketsignal/validation-summary.md), [통합](docs/ticketsignal/validation-grouping.md), [정렬](docs/ticketsignal/validation-sorting.md), [실제 메일](docs/ticketsignal/email-alerts-live.md)
- 운영: [배포](docs/ticketsignal/mini-pc-deployment.md), [운영](docs/ticketsignal/mini-pc-operations.md), [도메인](docs/ticketsignal/domain-activation.md), [공개 보안](docs/ticketsignal/public-deployment.md)
- 협업: [작업 기록](docs/agents/agent-work-log.md), [협업 사례](docs/agents/collaboration-summary.md)

- 다이어리: [기능·개인정보·운영 조건](docs/diary/diary.md), [작성 방식·회고 방법론](docs/diary/methodology.md), [체험 모드 설계](docs/diary/demo-mode-design.md)
- Paseo: [팀 구성·실제 사례·한계](docs/agents/paseo-team.md)
