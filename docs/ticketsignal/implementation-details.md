# 구현 및 운영 상세

## 이메일 알림 동작

이메일과 관심 키워드를 입력하고 확인 메일의 버튼을 누르면 구독이 활성화됩니다. 서버는 매시간 정각에 앞으로 24시간 이내 열리는 공연을 확인해 키워드가 맞는 미발송 일정을 안내합니다. 설정 변경도 이메일 재확인 또는 [내 알림 관리](../../README.md#중간-발표-피드백-반영-알림-해지-방법)에서 반영하며, 확인 완료 화면·알림 메일의 해지 링크와 관리 페이지에서 구독을 종료할 수 있습니다. 기존 브라우저 데모의 저장값은 자동 이전하지 않습니다.

- 이전 배포(Sites, Gmail)에서 매일 06시 수집과 매시간 알림 예약을 활성화했고, 실제 운영 알림의 발송·수신·중복 방지는 수동 실행으로 검증했습니다([이메일 검증](email-alerts-live.md)).
- 미니PC 운영에서는 Resend로 발송하며 매시 정각 알림 타이머를 설치했습니다. Resend 테스트 메일 수신은 확인했지만, 미니PC에서 새 구독 확인부터 실제 공연 알림 수신까지의 흐름은 별도 기록이 없습니다([운영 절차](mini-pc-operations.md#resend-활성화-2026-10-28)).
- 정확히 24시간 전 도착을 보장하지 않으며, 뒤늦게 등록하거나 발견한 일정은 오픈 전 다음 실행에 알립니다. 발송 한도와 오류 처리는 [이메일 구현·운영 안내](email-alerts.md)에 정리했습니다.


## 실패한 예매처 자동 재시도

매시 45분에 실패 예매처만 확인합니다. 실패 후 최소 30분, 재실패 후 60분·120분을 기다린 다음 예약 실행에 재시도하며 최대 3회 후 다음 전체 수집까지 보류합니다. 정상 예매처와 이전 정상 데이터는 유지합니다. 05:45~06:15에는 재시도를 쉬어 오전 6시 전체 수집을 우선합니다. 대상이 없으면 원본 사이트에 요청하지 않습니다. [동작 규칙과 검증 범위](source-retries.md).


## 운영 환경과 로컬의 차이

- **현재 운영(미니PC):** Node.js + SQLite + 파일 스냅샷, Caddy HTTPS. 비밀 설정은 서버의 Git 밖 설정 파일에 있으며, 수집·재시도·알림은 서버 사용자 권한의 CLI와 systemd 타이머로만 실행합니다.
- **이전 배포(Sites):** Cloudflare D1(`DB`)·R2(`BUCKET`)와 Sites의 인증된 소유자 갱신 도구를 사용했습니다. `.openai/hosting.json`의 프로젝트 ID는 비밀 키가 아니며 접근 권한을 부여하지 않습니다.
- **로컬 Quick Start:** 로컬 D1·R2 에뮬레이터를 사용하며 메일은 비활성입니다. 저장소를 복제하거나 로컬 서버를 켜는 것만으로 예약 수집·알림이 생성되지 않습니다.
- 빈 설정으로 실행하면 메일은 전송되지 않습니다. 실제 발송에는 메일 제공자 인증값, 구독 서명 비밀값, 서비스 origin이 필요합니다.
- 외부 예매처의 차단·구조 변경·공지 삭제로 수집이나 링크 확인이 실패할 수 있습니다.


## 주요 파일

| 경로 | 역할 |
|---|---|
| `server/tickets.mjs` | 네 예매처 수집·날짜 처리·실패 시 이전 데이터 보존 |
| `server/store.ts` | R2 스냅샷 저장·조회 |
| `server/subscriptions.mjs`, `server/mail.mjs`, `server/gmail.mjs` | 구독 확인·해지·키워드 매칭·중복 방지·메일 발송 |
| `server/subscription-management.mjs`, `server/management-page.mjs`, `public/management.mjs` | 내 알림 관리(조회·수정·해지) |
| `server/interest-store.mjs`, `db/`, `drizzle/` | 관심 등록·최초 수집 시각과 DB 스키마 |
| `server/node/` | 미니PC용 Node HTTP 서버·SQLite 저장소·관리 CLI |
| `app/api/`, `app/mcp/` | 공개 API와 인증된 운영 도구 |
| `site-shell.html`, `public/` | 공연 목록·검색·필터·정렬·상세 화면 |
| `deploy/` | systemd 유닛, Caddy 설정 템플릿, 운영 빌드 의존성 잠금 |
| `tests/` | 자동 테스트 및 HTTP 검사 |
| `docs/` | 기획 차이·검증 결과·배포·운영 근거 |


## 관리자 분석과 다이어리 트랙

`/admin`은 관리자 전용 방문·이용 분석입니다. `/diary`(일기, 노트 우주, 스몰빌)는 이번 제출에서 별도 다이어리 트랙으로 설명합니다. 실제 일기 기능은 관리자 비밀번호로 접근하며, 로그인 없는 읽기 전용 체험은 2026-12-07 구현·QA 진행 중입니다. 설명은 [관리자 분석](admin-analytics.md), [일기](../diary/diary.md) 문서를 참고하세요.


## 배포 구성 (미니PC 자체 호스팅)

운영 주소 https://ticket-signal.co.kr 는 사용자가 도메인을 구입해 집의 미니PC에 직접 배포한 서비스입니다(2026-12-06 HTTP 200 확인).

| 구성 요소 | 내용 | 근거 |
|---|---|---|
| 앱 런타임 | Cloudflare 없이 동작하는 Node.js HTTP 서버 + SQLite(`node:sqlite`) + 파일 스냅샷 저장. `127.0.0.1:4174`에만 바인딩 | [배포 기록](mini-pc-deployment.md) |
| 상시 실행 | systemd 사용자 서비스 `ticketsignal.service`(장애 시 자동 재시작) | [deploy/systemd/](../../deploy/systemd) |
| 예약 작업 | 매일 06:00 수집, 매시 45분 실패 예매처 재시도, 매시 정각 알림, 06:30 백업, 5분마다 상태 점검(한국시간) | [운영 절차](mini-pc-operations.md) |
| HTTPS | Caddy 리버스 프록시, Let's Encrypt 인증서, HTTP→HTTPS·www→루트 308 이동, 관리 경로 404 | [deploy/caddy/](../../deploy/caddy), [도메인 연결 기록](domain-activation.md) |
| 공개 보안 | IP별 요청 제한(429), 본문 크기 제한, Host 검사, CSP 등 보안 헤더, 프록시 IP 신뢰 경계 | [외부 공개 준비](public-deployment.md) |
| 메일 | Resend로 발송, 확인 메일·알림 공유 일일·월간 발송 예산 | [운영 절차](mini-pc-operations.md#resend-활성화-2026-10-28) |

도메인 연결 후 실제 도메인 대상 관심 저장 HTTP 검사 7개 통과, Secure 쿠키, 관리 경로 404를 확인했고, 사용자가 휴대폰 LTE/5G에서 공연 목록 표시를 확인했습니다([도메인 연결 기록](domain-activation.md)).

직접 Node 런타임으로 실행하려면 다음 명령을 사용합니다. 기본 주소는 `http://127.0.0.1:4174`이고 설정은 `.env.local`, 데이터는 `data/`에 보관합니다(둘 다 Git 제외).

```bash
npm ci
npm run build:node
npm run start:node
# 별도 터미널에서 최신 데이터 수집 (메일 전송 없음)
npm run admin:node -- refresh
```

`npm run test:node`로 HTTP 및 재시작 후 저장 검증을 수행합니다. 백업·복원과 코드 변경 적용 절차는 [운영 절차](mini-pc-operations.md)에 있습니다.

**이전 배포:** 중간 MVP는 https://ticket-signal.kmu-mba-1095.chatgpt.site (Cloudflare D1·R2 기반 Sites 호스팅)에 배포했으며 현재도 응답합니다(2026-12-06 HTTP 200). 이전 배포의 구독자·데이터는 미니PC로 이전하지 않았습니다.

