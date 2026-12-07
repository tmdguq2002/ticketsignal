# TicketSignal · Diary 실사용 운영 지표 (2026-12-07 집계)

- 집계 시각: 2026-12-07 20:30 KST 전후 (운영 DB는 그 시점에 읽기 전용 복사본을 떠서 집계, 복사본은 바로 삭제)
- 대상: 자체 호스팅 운영 인스턴스 https://ticket-signal.co.kr (미니PC, Node + SQLite, systemd --user)
- 원칙: 집계 수치만 싣습니다. 이메일·IP·방문자 식별자(HMAC)·토큰·개별 행은 출력하거나 기록하지 않았습니다. 측정하지 않은 항목(시간 절감, 만족도 등)은 넣지 않았습니다.

## 1. 핵심 수치 요약

| 구분 | 지표 | 값 | 출처 | 관측 기간 |
|---|---|---|---|---|
| 운영 | 자체 호스팅 첫 기동 | 2026-10-28 | journal `ticketsignal.service` 첫 `Started` | journal 보존 범위 |
| 운영 | 운영 일수(첫 기동 ~ 집계일) | 41일 | 위와 동일 | 2026-10-28 ~ 2026-12-07 |
| 가동 | health 점검 성공률 | 11,410 / 11,468회 (99.49%) | journal `ticketsignal-health.service` | 2026-10-28 ~ 2026-12-07 |
| 수집 | 정기 refresh(매일 06:00) 성공 | 41 / 42회 (97.6%) | journal `ticketsignal-refresh.service` 출력 JSON | 2026-10-28 ~ 2026-12-07 |
| 수집 | 실패 예매처 재시도 후 복구 | 1 / 1건 (4개 예매처 모두 복구) | journal `ticketsignal-retry.service` | 2026-12-04 |
| 수집 | 현재 공연 수 | 121건 | 스냅샷 `ticket-openings/v1/snapshot.json` | 2026-12-06 21:00 UTC 갱신분 |
| 사용 | 페이지 조회(봇·API·오류 제외) | 845회 | `traffic_events` | 2026-11-07 ~ 2026-12-07 (31일) |
| 사용 | 일별 방문 추정 합계 | 772 (페이지 기준 715) | `traffic_events` 일별 HMAC 식별자 | 위와 동일 |
| Diary | 일기 파일 수 / 연속 기록 | 30개 / 30일 연속 | 볼트 `Diary/` 파일명만 | 2026-11-07 ~ 2026-12-06 |

## 2. 서비스 기간·가동

| 지표 | 값 | 출처·비고 |
|---|---|---|
| 첫 운영 시작 | 2026-10-28 20:43 KST | `ticketsignal.service` 첫 `Started` 로그 |
| 관측 기간 | 2026-10-28 ~ 2026-12-07 | user journal 보존 범위 안의 값입니다. 보존 범위 밖 기록은 없습니다 |
| health 타이머 실행(5분 주기) | 11,468회 | `ticketsignal-health.service`의 `Finished`, `Failed` 합계 |
| health 실패 | 58회 (2026-11-14 1회, 2026-12-04 57회) | `Failed with result 'exit-code'`. 12-04 실패는 아래 수집 실패와 같은 시간대(06:00~10:45 KST)의 외부 네트워크 단절(`fetch failed`, `URLError`)과 겹칩니다 |
| health 성공률 | 99.49% | 11,410 / 11,468 |
| 웹 서비스 기동(재시작 포함) | 25회 | `ticketsignal.service` `Started` 수. 일자별로 10-28 8회, 11-01 3회, 11-07 6회, 11-14 3회, 11-09·11-23·11-28·12-04·12-07 각 1회. 대부분 배포·설정 변경에 따른 재시작이고, 장애 때문인지는 로그로 구분하지 않았습니다 |
| 백업 타이머 | 48회 실행, 실패 0회 | `ticketsignal-backup.service` |
| 알림 타이머 | 959회 실행, 실패 0회 | `ticketsignal-alerts.service` |

## 3. 수집

| 지표 | 값 | 출처·비고 |
|---|---|---|
| 정기 refresh | 42회 중 41회는 4개 예매처 모두 `ok` | 매 실행의 출력 JSON `sources.*.status` |
| refresh 실패 | 1회 (2026-12-04 06:00 KST, 4개 예매처 모두 `fetch failed`) | 같은 시각 health도 실패해 외부 네트워크 단절로 판단됩니다 |
| retry 실행(출력 파싱 가능분) | 921회 중 917회 모두 `ok` | `ticketsignal-retry.service`. 타이머 실행은 961회이고 그중 40회는 상태 JSON을 남기지 않았습니다 |
| 재시도 경과 | 12-04 06:45·07:45·08:45·09:45 실패 → 10:45 4개 예매처 모두 복구 | 각 예매처의 `retryCount` 1→2를 거쳐 회복. 실패 후 약 4시간 45분 만에 복구 |
| 예매처별 실패/복구 | NOL·LINK·멜론·YES24 각각 refresh 실패 1회, retry 실패 4회 뒤 복구 1회 | 예매처 하나만 따로 실패한 사례는 관측되지 않았습니다 |

현재 공연 수(스냅샷 기준, 2026-12-06 21:00 UTC 갱신, health 기준 `stale: false`, `failedSources: []`):

| 예매처 | 공연 수 |
|---|---|
| NOL | 37 |
| LINK | 33 |
| YES24 | 29 |
| 멜론티켓 | 22 |
| 합계 | 121 |

누적 수집 상품(`product_first_seen`, 처음 본 시각 기준 고유 상품 키, 2026-10-23 ~ 2026-12-05): LINK 539, NOL 381, 멜론 261, YES24 212, 합계 1,393. 10-28 이전 값은 자체 호스팅 전부터 쌓인 데이터를 옮겨 온 것으로 보입니다.

## 4. 사용

### 4.1 트래픽 (`traffic_events`)

- 보존 정책: 30일 (docs/ticketsignal/admin-analytics.md). 그래서 관측 기간은 2026-11-07 ~ 2026-12-07(31개 KST 날짜)뿐이고, 이전 트래픽은 남아 있지 않습니다.
- 관리자 경로, 정적 파일, 내부 점검은 처음부터 기록하지 않습니다.
- 방문 추정은 **일별** HMAC 식별자의 고유 수입니다. 같은 사람이 여러 날 방문하면 날마다 따로 세고, 공유 IP·봇 때문에 실제 사람 수와 다릅니다.

| 지표 | 값 |
|---|---|
| 전체 요청 | 1,163 (페이지 940 · API 223) |
| 페이지 조회(GET, 봇·API·4xx 제외) | 845 |
| 방문 추정 (31일 기간 고유 식별자 수) | 772 |
| 응답 상태 | 2xx 1,118 · 4xx 45 · 5xx 0 |
| 기기 | Desktop/기타 598 · Mobile 511 · Bot 54 |

주별 추이(요청 수 / 일별 방문 추정 합계):

| 기간 | 요청 | 일별 방문 합계 | 하루 평균 요청 |
|---|---|---|---|
| 11-07 ~ 11-13 | 168 | 78 | 24.0 |
| 11-14 ~ 11-20 | 181 | 95 | 25.9 |
| 11-21 ~ 11-27 | 270 | 203 | 38.6 |
| 11-28 ~ 12-04 | 344 | 282 | 49.1 |
| 12-05 ~ 12-07 (3일) | 200 | 114 | 66.7 |

일별 원자료(요청 수 / 그날 방문 추정): 11-07 16/8, 11-08 8/6, 11-09 17/11, 11-10 10/4, 11-11 70/22, 11-12 24/15, 11-13 23/12, 11-14 53/23, 11-15 17/11, 11-16 35/18, 11-17 20/9, 11-18 26/16, 11-19 19/11, 11-20 11/7, 11-21 26/18, 11-22 11/7, 11-23 32/23, 11-24 39/35, 11-25 46/38, 11-26 48/37, 11-27 68/45, 11-28 62/50, 11-29 44/41, 11-30 50/41, 12-01 51/43, 12-02 54/42, 12-03 38/37, 12-04 45/28, 12-05 56/38, 12-06 60/39, 12-07 84/37 (12-07은 집계 시각까지).

관찰: 11월 넷째 주부터 하루 요청과 방문이 약 2배로 늘었습니다. 무엇 때문인지(홍보, 검색 노출, 봇 등)는 이 데이터로 판단할 수 없습니다.

### 4.2 행동·구독 (`business_events` 외)

`business_events` 수집 시작: 2026-11-01 (`analytics_metadata.business_started_at`). 보존 30일이라 남은 행은 2026-11-04 ~ 2026-12-04 범위입니다.

| 지표 | 값 | 출처 |
|---|---|---|
| 공연 상세 열람 | 14회 | `business_events` kind=`detail` |
| 예매처로 이동(외부 링크 클릭) | 7회 | kind=`outbound` |
| 검색 | 1회 | kind=`search` |
| 알림 신청 창 열기 | 8회 | kind=`subscribe_open` |
| 구독 해지 | 1회 (2026-11 중순) | kind=`unsubscribed`. 중간 피드백으로 넣은 해지 기능이 실제로 1회 쓰였습니다 |
| 현재 확인된 구독자 | 0명 | `email_subscriptions` |
| 확인 대기 구독 | 0건 | `email_pending` |
| 관심 등록(현재 저장분) | 0건 | `ticket_interests` |
| 알림 메일 발송 | 1회 (2026-11-01 알림 실행) | journal `ticketsignal-alerts.service`의 `sent` 합계. `email_deliveries`에는 지금 남은 행이 없습니다 |
| Resend 월별 발송 카운터 | 2026-10: 1 · 2026-11: 3 | `email_limits` `monthly:*` (확인 메일+알림 메일 합계) |

정리하면 조회 트래픽은 늘고 있지만 구독·관심 등록 같은 전환은 아주 적고, 지금 유지 중인 구독자는 0명입니다. 이 결과를 그대로 공개합니다.

## 5. Diary 트랙

- 읽은 범위: 볼트 `Diary/` 폴더의 **파일명만** 읽었고 일기 본문은 열지 않았습니다.

| 지표 | 값 |
|---|---|
| `YYYY-MM-DD.md` 형식 파일 수 | 30 (다른 형식 파일 0) |
| 최초 날짜 | 2026-11-07 |
| 최근 날짜 | 2026-12-06 |
| 2026-12-06 기준 연속 기록 | 30일 (빠진 날짜 없음) |
| 피클AI 화면("12월 6일 저장, 30일 연속 기록")과 비교 | **일치** |

## 6. 수집할 수 없었던 항목과 이유

| 항목 | 이유 |
|---|---|
| 2026-11-07 이전 트래픽 | `traffic_events` 30일 보존 정책으로 지워졌습니다 |
| 2026-11-04 이전 행동 이벤트 | `business_events`는 11-01부터 수집했고 30일 보존 정책이 적용됩니다 |
| 누적 구독자 수, 과거 관심 등록 수 | 지금 상태만 저장하고 이력 테이블은 없습니다 |
| 실제 사람 기준 고유 사용자 수 | 식별자를 날마다 바꾸는 방식(HMAC)이라 여러 날에 걸친 고유 사용자는 셀 수 없습니다 |
| 자체 호스팅 이전(Cloudflare 등) 운영 지표 | 이 서버에 해당 로그가 없습니다 |
| 재시작 원인별 분류 | journal에 원인이 기록되지 않습니다 |
| 시간 절감, 만족도 | 측정하지 않았습니다 |

## 7. 재현 방법

자리표시자: `<DATA_DIR>` = `server.env`의 `TICKETSIGNAL_DATA_DIR`, `<VAULT>` = Obsidian 볼트 경로.

```bash
# 1) DB 읽기 전용 복사(WAL 포함) 후 집계, 끝나면 삭제
T=$(mktemp -d); cp <DATA_DIR>/ticketsignal.sqlite* "$T"/
node -e '
const {DatabaseSync}=require("node:sqlite");
const db=new DatabaseSync(process.argv[1],{readOnly:true});
for (const s of process.argv.slice(2)) console.log(JSON.stringify(db.prepare(s).all()));
' "$T/ticketsignal.sqlite" \
 "SELECT count(*) n, count(DISTINCT visitor) v, min(day) a, max(day) b FROM traffic_events" \
 "SELECT count(*) n FROM traffic_events WHERE method='GET' AND path NOT LIKE '/api/%' AND device!='Bot' AND status<400" \
 "SELECT day, count(*) n, count(DISTINCT visitor) v FROM traffic_events GROUP BY day ORDER BY day" \
 "SELECT kind, count(*) n FROM business_events GROUP BY kind" \
 "SELECT (SELECT count(*) FROM email_subscriptions) subs, (SELECT count(*) FROM ticket_interests) interests, (SELECT count(*) FROM email_pending) pending" \
 "SELECT key, count FROM email_limits WHERE key LIKE 'monthly:%'"
rm -rf "$T"

# 2) 타이머 성공/실패 (journal 보존 범위 내)
journalctl --user -o cat -u ticketsignal-health.service | grep -c '^Finished'
journalctl --user -o cat -u ticketsignal-health.service | grep -c 'Failed with result'
journalctl --user -o cat -u ticketsignal.service | grep -c '^Started'
journalctl --user -o cat -u ticketsignal-refresh.service | grep -E '"status": "(ok|error)"' | sort | uniq -c

# 3) 현재 공연 수(예매처별)
node -e 'const s=require(process.argv[1]);const c={};for(const e of s.events)c[e.platform]=(c[e.platform]||0)+1;console.log(s.events.length,c)' <DATA_DIR>/objects/ticket-openings/v1/snapshot.json

# 4) Diary 파일명만
ls <VAULT>/Diary | grep -cE '^[0-9]{4}-[0-9]{2}-[0-9]{2}\.md$'
```

## 8. 개인정보 점검

- 이 문서에는 이메일 주소, IP, IP/방문자 해시, 토큰, 홈 디렉터리 경로가 들어 있지 않습니다(작성 후 grep으로 확인).
- 작은 수(해지 1회, 알림 발송 1회)는 날짜를 주 단위 이하로 좁히거나 공연명과 함께 쓰지 않았습니다.
