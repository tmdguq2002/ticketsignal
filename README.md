# 티켓시그널 · 다이어리

[![test](https://github.com/tmdguq2002/ticketsignal/actions/workflows/test.yml/badge.svg)](https://github.com/tmdguq2002/ticketsignal/actions/workflows/test.yml)

서로 독립된 두 트랙으로 구성된 프로젝트입니다. 같은 Node 런타임과 도메인에서 운영합니다.

- **티켓시그널**: 4개 예매처의 티켓 오픈 일정을 한 화면에 모으고, 관심 공연의 오픈을 이메일로 알립니다.
- **다이어리**: 에이전트를 활용한 **일기 쓰기 자동화**입니다. 앱의 Claude CLI가 묻고 개인 에이전트 피클AI가 사용자 대신 답해 하루를 일기로 정리하고, 사람은 저장만 승인합니다.

- **운영 주소:** https://ticket-signal.co.kr · 다이어리 체험 https://ticket-signal.co.kr/diary/demo (로그인 불필요) · [공개 저장소](https://github.com/tmdguq2002/ticketsignal)
- **라이선스:** [MIT](LICENSE) · **실행 환경:** Node.js 22.13 이상
- **근거 기준:** 운영·테스트 수치는 각 기록의 검증 날짜 기준입니다.

| 트랙 | 대상 사용자 | 해결하는 문제 | 핵심 기능 | 상태 | 데모 경로 |
|---|---|---|---|---|---|
| 티켓시그널 | 티켓 예매자 모두(현재 회사 공연 예매 품앗이 멤버들이 주 1회 이상 사용) | 여러 예매처를 확인하다 티켓 오픈을 놓침 | 4개 예매처 통합, 관심 저장, 이메일 오픈 알림·해지 | 2026-10-28부터 미니PC 자체 호스팅 운영 | 운영 https://ticket-signal.co.kr, 로컬 `http://127.0.0.1:4173` |
| 다이어리 | 나(개인 에이전트와 함께 쓰는 개인 도구) | 에이전트 시대의 핵심 자산인 개인 데이터가 매일 쌓이지 않음 | Claude CLI↔피클AI 대화로 일기 자동 작성, 사람은 저장 승인; 일기 책·노트 우주·스몰빌 회고 | 2026-11-07부터 30일 연속 기록, 2026-12-07 읽기 전용 체험 공개 | 운영 https://ticket-signal.co.kr/diary/demo, 로컬 `http://127.0.0.1:4174/diary/demo` |

## 목차

- [평가 요소 대응표](#평가-요소-대응표)
- [티켓시그널 트랙](#티켓시그널-트랙)
- [다이어리 트랙](#다이어리-트랙)
- [아키텍처와 배포](#아키텍처와-배포)
- [에이전트 활용](#에이전트-활용)
- [가점 항목 체크리스트](#가점-항목-체크리스트)
- [빠른 실행 (Quick Start)](#빠른-실행-quick-start)
- [라이선스와 비밀정보](#라이선스와-비밀정보)
- [문서 목록](#문서-목록)

## 평가 요소 대응표

| 요소 | 티켓시그널 근거 | 다이어리 근거 |
|---|---|---|
| 실현가능성 | **한 달 추가 비용 약 1,333원**(도메인만, 기존 미니PC·Resend 무료 구간·기존 구독 사용), 예매처 4곳의 공개 오픈 공지만 읽고 로그인 불필요, 필요한 권한 목록([운영 조건·비용](docs/ticketsignal/operations-cost.md)). 실데이터·실계정으로 [41일 운영](docs/ticketsignal/operations-cost.md#4-반복-실행과-장애-복구)(2026-10-28~), [실제 알림 수신 검증](docs/ticketsignal/email-alerts-live.md)(Gmail 발송 경로) | 기존 Claude 구독으로 추가 비용 0원, 사용자 본인 볼트만 읽음. 실제 운영 30일 연속 기록([지표](docs/evidence/usage-metrics-2026-12-07.md#5-diary-트랙)); 로그인·볼트·claude CLI 없이 도는 [읽기 전용 체험](server/node/diary-demo.mjs) |
| 실제 동작 | 공개 운영 https://ticket-signal.co.kr, [`npm test` 124개 통과](#예상-결과)와 [GitHub Actions](.github/workflows/test.yml) 매 push·PR 자동 실행([첫 실행 성공](https://github.com/tmdguq2002/ticketsignal/actions/runs/47809438269)), [공연 통합](docs/ticketsignal/validation-grouping.md)·[필터·정렬](docs/ticketsignal/validation-sorting.md) 검증, [setup 재현 기록](docs/ticketsignal/reproduction-2026-12-06-setup.md) | 체험 https://ticket-signal.co.kr/diary/demo, [일기](tests/diary.test.mjs)·[AI](tests/diary-ai.test.mjs)·[스몰빌](tests/smallville.test.mjs)·[체험 격리](tests/diary-demo.test.mjs) 테스트, 실제 [대화·저장 화면](docs/diary/methodology.md#증거-claude-cli와-피클ai의-대화-화면) |
| 지속가능성 | systemd 타이머로 매일 수집·매시 재시도·알림·백업·5분 점검, 웹 서버 자동 재시작. 41일간 health 99.49%(11,410/11,468), 정기 수집 41/42회. **실제 장애 복구 기록**: 12-04 네트워크 단절 → 재시도 4회 → 10:45 4곳 모두 자동 복구([타임라인·복구 절차](docs/ticketsignal/operations-cost.md#4-반복-실행과-장애-복구)) | 원본은 사용자 소유 [Markdown 볼트](docs/diary/diary.md#저장), 매일 반복 기록 30일 연속, 스몰빌은 [변경된 날만 다시 생성](server/node/smallville-build.mjs) |
| 확장성 | 예매처 추가를 문서로 떼어 낸 [템플릿 가이드](docs/ticketsignal/adding-a-source.md), [Node+SQLite / Cloudflare D1·R2 런타임](docs/ticketsignal/implementation-details.md#운영-환경과-로컬의-차이), 코드에 정한 [한계 수치](docs/ticketsignal/operations-cost.md#5-한계-수치코드에-정해-둔-값)(요청 18초·수집 3분, IP당 분당 180/30회, 메일 하루 90·월 2,700통) | **두 번째 사용자 사례**: 같은 코드가 가상 인물의 [샘플 볼트](examples/sample-vault/)를 읽어 체험으로 운영. [diary/v1 형식](server/diary-format.mjs)이면 어떤 에이전트가 써도 같은 화면에서 회고, 사용자별 스몰빌 설정은 [볼트별 canon.json](tests/smallville-canon.test.mjs) |
| 도메인 지식 | 선예매·일반예매 분리, 판매 회차 보존, 지역·연도·공연장이 다르면 묶지 않기, 72시간 경계 — 각 규칙이 **없으면 틀리는 반례**와 코드·테스트 위치([도메인 규칙과 반례](docs/ticketsignal/domain-rules.md#1-티켓시그널)) | 전날 '내일 할 일'에서 시작하는 질문, 다섯 섹션 회고 틀, 지어내기 금지 규칙([반례](docs/ticketsignal/domain-rules.md#2-다이어리), [회고 방법론](docs/diary/methodology.md#2-회고-방법론)) |
| 에이전트 활용 | 개발·운영 관리에서 PM·Architect·Backend·Frontend·QA·DevOps·Data Scientist 역할 분담, **에이전트가 틀린 것을 잡아 복구한 기록**(공개 파일 개인정보 분리, 덮어쓴 운영 빌드 복구 등)([사례](docs/agents/agents-in-operation.md#2-개발운영-관리-역할별-에이전트-팀), [Paseo 팀](docs/agents/paseo-team.md)) | **운영 중 에이전트가 일하는 단계**: 앱의 Claude가 묻고 초안을 쓰고, 피클AI가 사용자 대신 답하고, 사람은 저장을 승인. **사람이 에이전트의 오류를 잡은 운영 사례**: 메일의 학교 시스템 로그인 기록을 보고 일기 초안을 쓴 에이전트가 "예습·복습하러 로그인"이라고 목적을 잘못 추론 → 실제로는 점심 메뉴 확인 → 사용자가 저장 전 확인 단계에서 고침([사례](docs/agents/agents-in-operation.md#1-서비스-운영-중-다이어리)) ([단계·확인 지점](docs/agents/agents-in-operation.md#1-서비스-운영-중-다이어리), [흐름](#두-에이전트가-대화로-쓰는-일기)) |
| 유용성 | 이전엔 예매처 4곳을 매일 직접 돌며 20~30분 → 한 화면·알림으로, **한 달 약 10~15시간 절감**(사용자 보고 기준). **① 효과** 위 절감 시간, **② 다른 사람 사용** 회사 공연 예매 품앗이 멤버들("매일 일일이 예매처에 들어가던 수고를 덜었다"), **③ 반복 사용** 멤버들이 주 1회 이상 계속 사용(사용자 보고), 보조 근거로 하루 평균 요청 24(첫 주)→67(12-05~12-07, 3일 평균)([이전 방식과 달라진 점](docs/ticketsignal/usefulness.md#1-티켓시그널)) | **직접 쓰지 않아도 매일 기록이 쌓임**: 대화는 에이전트끼리, 사람은 저장 승인만. 30일 연속 기록, 쌓인 일기가 회고 자산이자 다음 질문의 개인 맥락이 됨([달라진 점](docs/ticketsignal/usefulness.md#2-다이어리)). 로그인 없이 [체험](#로그인-없는-읽기-전용-체험) 가능 |

**가산점 항목**

| 항목 | 근거 |
|---|---|
| AI로 만든 AX 프로젝트 | 사람이 기획·판단하고 Codex·Claude Code가 구현·검증([협업 기록](docs/agents/agent-work-log.md)). 예매처 확인 업무와 일기 쓰기 자체를 자동화 |
| 일반 배포 가능 형태 | 도메인·HTTPS·systemd [배포 구성](docs/ticketsignal/implementation-details.md#배포-구성-미니pc-자체-호스팅), README대로 실행([가점 체크리스트](#가점-항목-체크리스트)) |
| README·LICENSE·.gitignore·.env.example·비밀정보 없음 | [가점 항목 체크리스트](#가점-항목-체크리스트) |

## 티켓시그널 트랙

여러 예매처를 방문하다 관심 공연의 오픈을 놓치는 문제를 해결합니다. NOL 티켓·티켓링크·멜론티켓·YES24의 공개 오픈 예정 공지를 모아 한국시간 오늘부터 **14일** 일정을 보여 줍니다. 선예매와 일반예매는 별도 일정으로 구분합니다.

같은 공연을 한 카드로 묶되 예매처·판매 회차는 보존합니다. 오늘·72시간·7일 필터, 오픈일·관심 수·최신 등록순 정렬, 브라우저별 관심 저장을 제공합니다. 이메일 구독 확인 후 매시간 앞으로 24시간 안에 열리는 키워드 일치 공연을 한 번씩 안내합니다. 매일 한국시간 06시에 수집하고, 실패한 예매처만 자동으로 다시 수집합니다.

운영 주소 https://ticket-signal.co.kr 또는 아래 [Quick Start](#빠른-실행-quick-start)로 확인합니다. [검증 보고서](docs/ticketsignal/validation-summary.md), [공연 통합](docs/ticketsignal/validation-grouping.md), [필터·정렬](docs/ticketsignal/validation-sorting.md), [실제 이메일 수신](docs/ticketsignal/email-alerts-live.md)에 증거를 연결했습니다([메일 발송 구성](docs/ticketsignal/implementation-details.md#이메일-알림-동작)).

### 중간 발표 피드백 반영: 알림 해지 방법

중간 발표회 피드백에 따라 관심(알림) 등록 후 해지하는 방법을 추가했습니다. 카드의 ♥를 다시 누르면 관심을 해제합니다. 이메일은 메일의 해지 링크 또는 “내 알림 관리”에서 삭제를 확인하면 해지되고, 이메일·키워드·발송 이력이 함께 삭제됩니다. 자동 테스트와 격리 브라우저에서 검증했고, 운영에서도 해지 기능이 실제로 사용됐습니다([상세 절차](docs/ticketsignal/feedback-unsubscribe.md), [운영 지표](docs/evidence/usage-metrics-2026-12-07.md#42-행동구독-business_events-외)).

## 다이어리 트랙

**에이전트 시대에 가장 중요한 자산인 개인의 데이터를, 일기로 매일 쌓아 주는 자동화 도구**입니다. 개인 에이전트는 나의 하루와 생각을 많이 알수록 나를 더 잘 돕습니다. 하지만 그 맥락은 사람이 매일 직접 기록해야 쌓이고, 매일 쓰는 일은 쉽게 끊깁니다. 다이어리는 쓰는 일 자체를 에이전트에게 맡겨, 사람은 저장만 승인하면 개인 맥락이 Markdown으로 매일 쌓이게 합니다.

### 두 에이전트가 대화로 쓰는 일기

앱 `/diary`의 대화 화면에서 서버의 **Claude CLI**가 질문하고, 사용자의 메일·일정·대화를 아는 개인 에이전트 **피클AI**가 사용자 대신 답합니다. Claude CLI는 전날 일기의 '내일 할 일'과 그날의 작업 기록을 근거로 묻고, 이야기가 모이면 다섯 섹션 초안으로 정리합니다. 피클AI가 초안을 보여 주면 사람은 "이대로 Obsidian에 저장해 줘"로 승인합니다. 아래 대화 예시는 개인 내용을 빼고 일반화했습니다.

```mermaid
sequenceDiagram
  autonumber
  participant C as Claude CLI<br/>(앱 /diary 서버)
  participant P as 피클AI<br/>(사용자 대신 답함)
  actor U as 사용자
  participant V as Obsidian 볼트
  C->>P: 어제 '내일 할 일'의 납부 건은 처리하셨나요?
  P->>C: 네, 어젯밤 처리하고 영수증 요청 메일까지 보냈어요.
  C->>P: 확인해 보니 어떠셨어요?
  P->>C: 아침에 확인한 내용과 받은 안내 메일을 바탕으로 답함
  C->>P: 오늘 이야기는 충분히 모인 것 같아요. '일기로 정리하기'를 눌러 주세요.
  P->>C: '일기로 정리하기' 버튼 누름(피클AI 또는 사용자)
  C->>P: DRAFT_SYSTEM으로 다섯 섹션 초안 생성(한 줄 요약·있었던 일·감정·배운 점·내일 할 일)
  P->>U: 일기 초안 카드 제시
  U->>P: 이대로 Obsidian에 저장해 줘.
  P->>V: Diary/YYYY-MM-DD.md 저장
```

- 앱의 Claude는 서버가 Claude Code CLI를 헤드리스 모드(`claude -p`)로 실행해 호출합니다([`server/node/diary-ai.mjs`](server/node/diary-ai.mjs#L124-L129) `callClaude`). 도구·MCP를 끈(`--tools ''`, `--strict-mcp-config`) 글 생성 전용 실행이고, `--json-schema`로 구조화된 답을 받으며, API 키 없이 서버에 로그인된 Claude 구독 계정으로 인증합니다(실행 시 `API_KEY`·`SECRET` 등이 든 환경변수는 넘기지 않음).
- 실제 화면: 피클AI의 [초안 카드와 저장 승인 화면](docs/diary/methodology.md#증거-피클ai-초안과-저장-화면)(개인 항목 가림). 저장 결과 메시지가 `Diary/2026-12-06.md` 저장과 30일 연속 기록을 보여 줍니다. Claude CLI와 피클AI의 [대화 화면](docs/diary/methodology.md#증거-claude-cli와-피클ai의-대화-화면)도 함께 정리했습니다. 캡처의 오른쪽 답변은 피클AI가 사용자 대신 입력한 것입니다.

| Claude CLI ↔ 피클AI 대화 1 | 대화 2 |
|---|---|
| <img src="docs/diary/evidence/claude-pickle-chat-1.png" alt="Claude CLI와 피클AI의 대화 1" width="400"> | <img src="docs/diary/evidence/claude-pickle-chat-2.png" alt="Claude CLI와 피클AI의 대화 2" width="400"> |

피클AI ↔ 나: 초안 확인 후 저장 승인(원본)

<img src="docs/diary/evidence/pickle-me-chat.png" alt="피클AI와 나의 대화: 초안 확인 후 저장 승인" width="400">

- 쌓인 일기는 **일기 책**(날짜별 회고), 위키링크·태그를 잇는 **노트 우주**, 하루를 장소·주민·장면으로 재생하는 픽셀 마을 **스몰빌**에서 다시 볼 수 있습니다([작성 방식·회고 방법론](docs/diary/methodology.md), [기능·개인정보](docs/diary/diary.md)).
- 사람이 직접 대화하거나 "직접 쓰기"로 쓰는 것도 같은 화면에서 할 수 있습니다.

### 로그인 없는 읽기 전용 체험

가상 인물 ‘윤서’의 공연·티켓팅 한 달(일기 18편)을 일기 책, 노트 우주, 스몰빌로 볼 수 있습니다. 로그인·개인 볼트·claude CLI·`.env.local`이 필요 없습니다.

- 운영: **https://ticket-signal.co.kr/diary/demo** · 노트 우주 `/diary/demo/graph` · 스몰빌 `/diary/demo/smallville`
- 로컬: 아래 명령 후 **http://127.0.0.1:4174/diary/demo**

```bash
npm ci
npm run build:node
npm run start:node
```

- 데이터는 저장소의 [`examples/sample-vault/`](examples/sample-vault/)(모두 가상)이며 실제 일기 볼트와 코드 수준에서 분리됩니다([설계](docs/diary/demo-mode-design.md)).
- 읽기 전용입니다. 저장, AI 대화·초안, 스몰빌 생성은 꺼져 있고 스몰빌은 미리 만든 결과를 보여 줍니다. 서버는 체험 경로에 GET만 등록합니다.

**검증 결과 (2026-12-07):** 새 임시 폴더에서 위 세 명령을 `.env.local` 없이 실행했을 때 체험 세 경로 200, `POST /diary/demo` 405, `/diary`는 로그인 페이지로 303이었습니다. 비밀 문자열을 넣은 가짜 볼트를 `OBSIDIAN_VAULT_PATH`로 지정해도 응답에 그 문자열은 0건이었고 claude CLI는 호출되지 않았습니다. 브라우저 1280px·390px에서 콘솔 오류 0건, 쓰기 요청 0건이었습니다. 운영 HTTPS에서도 세 경로 200, `POST` 405, 응답 헤더 `X-Robots-Tag: noindex`를 확인했습니다. 자동 검사는 [tests/diary-demo.test.mjs](tests/diary-demo.test.mjs)와 [tests/node-http-check.mjs](tests/node-http-check.mjs)입니다.

| 일기 책 | 노트 우주 | 스몰빌 |
|---|---|---|
| ![체험 일기 책](docs/diary/screenshots/demo-diary-desktop.png) | ![체험 노트 우주](docs/diary/screenshots/demo-graph-desktop.png) | ![체험 스몰빌](docs/diary/screenshots/demo-smallville-desktop.png) |

모바일 화면: [일기 책](docs/diary/screenshots/demo-diary-mobile.png) · [노트 우주](docs/diary/screenshots/demo-graph-mobile.png) · [스몰빌](docs/diary/screenshots/demo-smallville-mobile.png)

### 실제 사용 설정과 개인정보

실제 작성·저장·AI 기능은 `/diary`에서 **관리자 로그인**, `OBSIDIAN_VAULT_PATH`로 지정한 볼트, 로그인된 **claude CLI**로 동작합니다. 설정은 [.env.example](.env.example)과 [일기 안내](docs/diary/diary.md)를 참고하세요. 일기 원본은 SQLite가 아닌 볼트의 Markdown에 저장합니다.

질문 생성 시 Anthropic에 대화, 해당 날짜·직전 7일 일기, 해당 날짜 Git 커밋 제목과 Claude Code·Codex·Hermes 세션 제목을 보냅니다. 코드 변경·커밋 본문·세션 대화 본문은 읽지 않습니다. 피클AI가 가진 메일·일정 원본은 저장소와 앱에 들어오지 않고, 피클AI가 대화창에 입력한 답변만 대화로 전달됩니다. 상세 범위는 [개인정보 안내](docs/diary/diary.md#맞춤-질문)를 확인하세요.

스몰빌의 사용자 고유 장소·인물 이름은 저장소 밖 볼트의 `<vault>/.smallville/canon.json`에서 읽고, 저장소의 [`public/smallville-world.mjs`](public/smallville-world.mjs)에는 일반 기본값(‘우리 집’, ‘회사’, 나와 AI 비서)만 둡니다([설계 부록 A](docs/diary/demo-mode-design.md#부록-a-canonical-개인정보-분리-설계안-사용자-결정-대기-구현-지시-아님), [테스트](tests/smallville-canon.test.mjs)).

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
  Pickle[피클AI 개인 에이전트] <-->|대화| Diary
```

공유 서버 구성은 [HTTP 라우터](server/node/http.mjs), [SQLite 런타임](server/node/runtime.mjs), [배포 템플릿](deploy/), [운영 기록](docs/ticketsignal/mini-pc-operations.md)에서 확인할 수 있습니다. 다이어리 원본은 볼트에 저장하고, SQLite는 티켓·운영 데이터를 담당합니다. 티켓시그널은 Cloudflare D1·R2 기반 Worker 런타임도 지원합니다. 아래 Quick Start는 로컬 Worker, 다이어리 실행은 Node 기준입니다. 예약 수집·알림은 운영 서버의 systemd 타이머가 담당합니다.

## 에이전트 활용

사람이 범위·우선순위·체험 방식·공개 범위를 결정하고 운영 변경을 승인합니다. Codex·Claude Code 구현 기록을 보존하고, Paseo에서 PM → Architect(필요 시) → Backend·Frontend 등 구현 → 독립 QA → PM 통합·승인으로 역할을 나눴습니다. 프로필의 모델·권한과 QA 재작업 사례는 [Paseo 팀 공개 기록](docs/agents/paseo-team.md)에 담았습니다. 서비스 안에서도 다이어리는 [Claude CLI와 피클AI의 대화](#두-에이전트가-대화로-쓰는-일기)로 일기를 씁니다. [기존 Codex 작업 기록](docs/agents/agent-work-log.md), [협업 사례 요약](docs/agents/collaboration-summary.md)도 함께 제공합니다.

## 가점 항목 체크리스트

| 기준 항목 | 충족 근거 |
|---|---|
| README: 해결하려는 문제 | 이 문서의 [티켓시그널 트랙](#티켓시그널-트랙)과 [다이어리 트랙](#다이어리-트랙)의 문제 설명 |
| README: 실행 방법 | 이 문서의 [빠른 실행 (Quick Start)](#빠른-실행-quick-start) |
| LICENSE | [LICENSE](LICENSE): MIT License. 포함된 제삼자 코드의 라이선스는 별도 파일로 유지([라이선스와 비밀정보](#라이선스와-비밀정보)) |
| .gitignore | [.gitignore](.gitignore): `.env*`(단 `.env.example`은 공개), `.dev.vars*`, `*.pem`·`*.key`·`*.p12`·`*.pfx`, `node_modules/`, `dist/`, 로컬 DB·도구 상태(`.wrangler/`, `.sites-runtime/`), 자체 호스팅 데이터(`data/`), 장비 전용 Caddy 설정을 제외 |
| .env.example | [.env.example](.env.example): 인증·비밀 변수(`GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `SUBSCRIPTION_SECRET`, `RESEND_API_KEY`, `ADMIN_PASSWORD_HASH`, `ANALYTICS_SECRET` 등)는 모두 빈 값. 나머지는 안전한 기본값(`GMAIL_MODE=disabled`, `MAIL_MODE=disabled`, `SUBSCRIPTIONS_ENABLED=false`, `HOST=127.0.0.1`, `TRUST_PROXY_LOOPBACK=false`). 실제 비밀값은 서버의 Git 밖 설정 파일에만 둠 |
| 다른 사람이 README대로 실행 가능 | [빠른 실행](#빠른-실행-quick-start)은 2026-12-06 깨끗한 폴더에서 검증([setup 재현 검증](docs/ticketsignal/reproduction-2026-12-06-setup.md)): `npm test` [101개 통과·실패 0](docs/evidence/automated-tests-2026-12-06-setup.txt). 2026-12-07부터 [GitHub Actions](.github/workflows/test.yml)가 매 push·PR마다 깨끗한 환경에서 `npm ci → npm test → npm run test:node`를 자동 실행합니다([첫 실행 성공](https://github.com/tmdguq2002/ticketsignal/actions/runs/47809438269)). 최신 데이터 실행은 [기존 재현 기록](docs/ticketsignal/reproduction.md#2026-12-06-재실행) 참고 |
| 비밀정보 없음 | `.gitignore` 규칙 + 2026-12-06 커밋 이력 검사: 전체 이력에서 알려진 키 패턴(개인 키, GitHub 토큰, AWS 키, Google API 키·OAuth 비밀값, Resend API 키 등) 0건, `.env.example` 외의 환경·키 파일이 커밋된 이력 0건, `.env.example`의 비밀 변수에 값이 들어간 이력 0건. 2026-12-07 공개 이력 재작성 후 GitHub에서 새로 clone한 전체 이력을 다시 검사해 개인정보·실제 IP 0건. 공개 전 점검 방법은 [재현 기록의 공개 전 점검](docs/ticketsignal/reproduction.md#공개-전-점검) |

## 빠른 실행 (Quick Start)

### 필요 조건

- Node.js **22.13 이상**(`package.json`의 `engines`), npm, Git
- Linux(Ubuntu)에서 Quick Start 절차를 검증했고, GitHub Actions(ubuntu-latest)에서 매 push마다 `npm test`와 Node HTTP 검사를 자동 실행합니다.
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
- 운영·비용·효과: [운영 조건·비용·복구·한계 수치](docs/ticketsignal/operations-cost.md), [도메인 규칙과 반례](docs/ticketsignal/domain-rules.md), [이전 방식과 달라진 점](docs/ticketsignal/usefulness.md), [에이전트가 맡는 단계](docs/agents/agents-in-operation.md)
- 설계·구현: [기획 대비 비교](docs/ticketsignal/plan-vs-implementation.md), [구현 상세](docs/ticketsignal/implementation-details.md), [알림](docs/ticketsignal/email-alerts.md), [재시도](docs/ticketsignal/source-retries.md), [예매처 추가](docs/ticketsignal/adding-a-source.md)
- 피드백: [관심 해제·알림 해지](docs/ticketsignal/feedback-unsubscribe.md), [알림 관리](docs/ticketsignal/subscription-management.md)
- 검증: [제출용 보고서](docs/ticketsignal/validation-summary.md), [통합](docs/ticketsignal/validation-grouping.md), [정렬](docs/ticketsignal/validation-sorting.md), [실제 메일](docs/ticketsignal/email-alerts-live.md)
- 운영: [배포](docs/ticketsignal/mini-pc-deployment.md), [운영](docs/ticketsignal/mini-pc-operations.md), [도메인](docs/ticketsignal/domain-activation.md), [공개 보안](docs/ticketsignal/public-deployment.md)
- 협업: [작업 기록](docs/agents/agent-work-log.md), [협업 사례](docs/agents/collaboration-summary.md)

- 다이어리: [기능·개인정보·운영 조건](docs/diary/diary.md), [작성 방식·회고 방법론](docs/diary/methodology.md), [체험 모드 설계](docs/diary/demo-mode-design.md)
- Paseo: [팀 구성·실제 사례](docs/agents/paseo-team.md)
- 운영 지표: [실사용 지표 원자료](docs/evidence/usage-metrics-2026-12-07.md)
