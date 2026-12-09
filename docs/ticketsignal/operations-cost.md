# 운영 조건·비용·복구·한계 수치

티켓시그널과 다이어리를 실제로 운영하는 데 필요한 비용, 데이터 이용 조건, 권한, 장애 복구 절차, 코드에 정해 둔 한계 수치를 정리한다. 기준일은 2026-12-09다. 운영 수치는 [실사용 지표](../evidence/usage-metrics-2026-12-07.md)(2026-10-28~12-07, 41일)에서 가져왔다.

## 1. 한 달 비용

| 항목 | 방식 | 한 달 추가 비용 |
|---|---|---|
| 도메인 `ticket-signal.co.kr` | 1년 16,000원 | 약 1,333원 |
| 서버 | 원래 가지고 있던 미니PC를 사용(Node.js + SQLite, systemd, Caddy) | 0원(추가 장비비 없음) |
| HTTPS 인증서 | Caddy 자동 발급 | 0원 |
| 메일 발송 | Resend 무료 구간 | 0원 |
| 다이어리 AI(Claude) | 서버에 로그인된 기존 개인 Claude 구독(Claude Code CLI 헤드리스 실행, API 키 미사용). 구독 사용량 한도를 개인 사용과 함께 쓴다 | 0원(추가 구독 없음) |
| 피클AI | 기존 개인 구독 | 0원(추가 구독 없음) |
| **합계** | | **약 1,333원** |

전기료와 인터넷 요금은 원래 쓰던 미니PC·회선을 그대로 쓰므로 따로 계산하지 않았다. 메일 발송량은 코드에서 Resend 하루 90통, 한 달 2,700통으로 막아 둔다(5절).

## 2. 데이터 이용 조건

- **수집 대상**: NOL 티켓·티켓링크·멜론티켓·YES24가 누구에게나 공개한 **티켓 오픈 예정 공지 목록**만 읽는다([`SOURCE_URLS`](../../server/tickets.mjs)). 로그인, 회원 정보, 예매 기능은 쓰지 않는다.
- **수집 빈도**: 하루 1회 06:00(한국시간) 전체 수집([`deploy/systemd/ticketsignal-refresh.timer`](../../deploy/systemd/ticketsignal-refresh.timer)). 실패한 예매처만 매시 45분에 다시 확인하며, 30·60·120분 간격으로 최대 3회 재시도한다([`ticketsignal-retry.timer`](../../deploy/systemd/ticketsignal-retry.timer), [재시도 정책](source-retries.md)).
- **요청 절제**: 수집 1회 전체 시간 예산은 3분, 요청 하나는 18초로 제한한다. 상세 페이지는 동시에 3개까지만 읽는다. 접근 제한 응답(예: 423)은 우회하지 않고 실패로 기록한다.
- **화면 표시**: 공연명·오픈 시각·공연장·포스터 링크를 보여 주고, 예매는 원래 예매처 페이지로 보낸다. 공연 정보와 이미지의 권리는 각 권리자에게 있다.
- **다이어리**: 사용자 본인의 Obsidian 볼트 Markdown만 읽는다. 공개 체험은 저장소의 가상 샘플 볼트만 읽는다([체험 설계](../diary/demo-mode-design.md)).

## 3. 필요한 권한·계정

| 필요한 것 | 용도 | 위치 |
|---|---|---|
| 도메인과 DNS 관리 권한 | `ticket-signal.co.kr` A 레코드 | [도메인 연결 기록](domain-activation.md) |
| 외부에서 서버의 80·443 포트로 들어오는 경로 | HTTPS 접속(공유기 포트 개방 등) | [공개 배포 보안](public-deployment.md) |
| Caddy 설정·reload 권한 | HTTPS 인증서, 리버스 프록시 | [`deploy/caddy/ticket-signal.co.kr.Caddyfile`](../../deploy/caddy/ticket-signal.co.kr.Caddyfile) |
| systemd 사용자 서비스 | 웹 서버와 타이머 6종 | [`deploy/systemd/`](../../deploy/systemd/) |
| Resend API 키 | 확인·알림 메일 발송 | 서버의 Git 밖 설정 파일(`.env.example`에는 빈 값) |
| 서버에 로그인된 Claude 계정 | 다이어리 질문·초안 생성 | `claude` CLI 로그인 |
| 관리자 비밀번호 해시 | `/admin`, `/diary` 로그인 | `ADMIN_PASSWORD_HASH` |

예매처 계정이나 유료 API는 필요 없다.

## 4. 반복 실행과 장애 복구

| 자동 작업 | 주기 | 타이머 파일 |
|---|---|---|
| 웹 서버 | 상시, 종료되면 5초 뒤 자동 재시작(`Restart=always`) | [`ticketsignal.service`](../../deploy/systemd/ticketsignal.service) |
| 전체 수집 | 매일 06:00 | `ticketsignal-refresh.timer` |
| 실패 예매처 재시도 | 매시 45분 | `ticketsignal-retry.timer` |
| 알림 메일 | 매시 정각 | `ticketsignal-alerts.timer` |
| 백업 | 매일 06:30 | `ticketsignal-backup.timer` |
| 상태 점검 | 5분마다 | `ticketsignal-health.timer` → [`scripts/healthcheck.py`](../../scripts/healthcheck.py) |

41일 동안 정기 수집 41/42회, 상태 점검 11,410/11,468회(99.49%), 백업 48회와 알림 959회는 실패 없이 실행됐다([지표](../evidence/usage-metrics-2026-12-07.md#2-서비스-기간가동)).

**실제 실패와 복구 기록: 2026-12-04**

| 시각(한국시간) | 일어난 일 |
|---|---|
| 06:00 | 외부 네트워크 단절로 정기 수집에서 4개 예매처 모두 `fetch failed`. 직전 정상 데이터를 그대로 유지 |
| 06:45, 07:45, 08:45, 09:45 | 재시도 타이머가 실패 예매처만 다시 수집했고 모두 실패. 재시도 횟수 기록 |
| 10:45 | 재시도로 4개 예매처 모두 복구 |

사람이 손대지 않고 약 4시간 45분 만에 복구됐다. 같은 시간대 상태 점검 실패는 서비스 로그에 기록됐다([지표 3절](../evidence/usage-metrics-2026-12-07.md#3-수집)).

**복구 절차**
1. 자동: 실패한 예매처는 이전 데이터를 유지하고 재시도 타이머가 다시 수집한다. 웹 서버가 멈추면 systemd가 5초 뒤 재시작한다.
2. 수동: 재시도 3회가 모두 실패하면 다음 06:00 전체 수집까지 기다리거나, 운영자가 `admin` 명령으로 즉시 수집한다([운영 문서](mini-pc-operations.md)).
3. 상태 확인: 5분 주기 상태 점검 결과는 systemd 로그(journal)에 남는다. 점검 실패를 사람에게 메일이나 메신저로 보내는 기능은 현재 없다.

## 5. 한계 수치(코드에 정해 둔 값)

| 구분 | 값 | 코드 위치 |
|---|---|---|
| 수집 1회 전체 시간 | 3분 | [`server/refresh-lock.mjs`](../../server/refresh-lock.mjs) |
| 수집 잠금 만료 | 10분 | 같은 파일, [재시도 정책](source-retries.md) |
| 예매처 요청 하나 | 18초, 응답 8,000,000자 | [`server/tickets.mjs`](../../server/tickets.mjs) `textFetch` |
| 예매처 페이지 상한 | NOL·YES24 100페이지, 티켓링크 200페이지 | 같은 파일 `collectNol`·`collectYes`·`collectLink` |
| 화면 일정 범위 | 한국시간 오늘부터 14일 | 같은 파일 `windowKst` |
| HTTP 요청 | 본문 8,192바이트, 15초 시간 제한, 동시 연결 512 | [`server/node/http.mjs`](../../server/node/http.mjs) |
| IP당 요청 | 1분에 읽기 180회, 쓰기 30회 | [`server/node/security.mjs`](../../server/node/security.mjs) |
| 구독 신청 | IP당 1시간 5회 | [`server/subscriptions.mjs`](../../server/subscriptions.mjs) |
| 메일 예산(Resend) | 하루 90통, 한 달 2,700통 | 같은 파일 |
| 다이어리 AI 호출 | 2분 시간 제한, 출력 1MB | [`server/node/diary-ai.mjs`](../../server/node/diary-ai.mjs) |
| 다이어리 질문 근거 | 직전 7일 일기(하루 4,000자), 커밋·세션 제목 각 30개 | 같은 파일 |
| 대화 길이 | 하루 80개 메시지, 메시지 하나 7,000바이트 | [`server/node/diary.mjs`](../../server/node/diary.mjs), [`server/diary-format.mjs`](../../server/diary-format.mjs) |
| 노트 우주 | 노트 2,000개, 노트당 1MB | [`server/node/vault-graph.mjs`](../../server/node/vault-graph.mjs) |
| 스몰빌 입력 | 하루 일기 6,000자 | [`server/node/smallville-build.mjs`](../../server/node/smallville-build.mjs) |

AI 비용은 API 과금이 아니라 개인 구독의 사용량 한도 안에서 쓴다. 다이어리는 하루 대화 수와 입력 길이를 위 값으로 제한한다.
