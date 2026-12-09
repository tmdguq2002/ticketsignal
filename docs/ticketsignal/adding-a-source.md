# 새 예매처(source) 추가 가이드

이 문서는 2026-12-07 저장소 코드를 기준으로, 티켓시그널에 다섯 번째 예매처를 추가할 때 바꿔야 하는 곳을 정리한다. 파일 경로와 함수명은 모두 실제로 있는 것이다. 추가 전에 확인할 항목은 4절 체크리스트에 있다.

## 1. 현재 구조

수집기는 모두 [`server/tickets.mjs`](../../server/tickets.mjs) 한 파일에 있다. 예매처는 짧은 키로 구분한다(`nol`, `link`, `melon`, `yes24`).

| 역할 | 함수·상수 | 설명 |
|---|---|---|
| 원본 주소 | `SOURCE_URLS` | 예매처별 공개 공지 페이지 주소 |
| 표시 기간 | `windowKst(now)`, `inWindow(value, w)` | 한국시간 오늘부터 14일. 수집기는 이 기간의 일정만 돌려준다 |
| 날짜 해석 | `parseKst(value)` | 한국어 날짜·오전/오후 표기를 `+09:00` ISO 문자열로 바꾼다 |
| 링크 검증 | `safeUrl(value, base)` | http(s)만 허용하고 https로 바꾼다 |
| 일정 객체 생성 | `event(platform, id, title, opensAt, url, other)`(내보내지 않는 내부 함수) | 공통 필드(`id`, `platform`, `title`, `opensAt`, `url`, `category`, `sale`, `venue`, `imageUrl`, `isDemo`)를 채운다. `id`는 `` `${platform}-${id}` `` 형식이다 |
| 수집기 | `collectNol`, `collectLink`, `collectMelon`, `collectYes` | 시그니처 `(w, fetcher=fetch) → {events, scanned, ...}`. 응답 구조가 바뀌면 `throw Error('… response schema changed')`로 실패한다 |
| 파서(테스트용으로 export) | `normalizeNol`, `parseYesList`, `parseMelonList`, `parseMelonSchedules` | 네트워크 없이 HTML/JSON을 일정으로 바꾼다 |
| 병합 | `mergeSnapshot(old, results, now, {retry})` | 예매처별로 성공이면 교체, 실패면 이전 데이터를 유지하고 재시도 정보를 기록한다 |
| 전체 수집 | `collectAll(old, now, fetcher)` | 네 수집기를 병렬로 실행한다. 예외는 `{error}`로 바꿔 다른 예매처에 영향이 없게 한다 |
| 실패분 재수집 | `dueRetrySources(snapshot, now)`, `collectFailed(old, now, fetcher)`, `retryAllowedNow(now)` | [실패 예매처 재시도](source-retries.md) 참고 |

호출부는 [`server/store.ts`](../../server/store.ts)의 `refreshSnapshot({retryOnly})`다. [`server/refresh-lock.mjs`](../../server/refresh-lock.mjs)의 `withRefreshLease`로 공통 잠금을 잡은 뒤 `collectAll` 또는 `collectFailed`를 호출한다. 잠금은 예매처별이 아니라 스냅샷 전체에 하나이므로, 새 예매처를 추가해도 잠금 코드는 바꿀 필요가 없다.

## 2. 추가 절차

새 키를 `newsrc`라고 하자. 키는 영문 소문자로 짧게 짓는다. `event()`가 일정 id 앞에 이 키를 붙인다.

### 2-1. 수집기 작성 (`server/tickets.mjs`)
1. `SOURCE_URLS`에 `newsrc` 공개 공지 주소를 추가한다.
2. 순수 파서 `parseNewsrcList(html|json)`를 export한다. 각 일정은 `event('newsrc', 원본ID, 제목, parseKst(오픈시각), safeUrl(상세링크, 기준주소), {sale, venue, imageUrl})`로 만든다.
   - 선예매와 일반예매는 **별도 일정**으로 만든다. id 뒤에 `-general`, `-pre1`처럼 회차를 붙인다(`parseYesList`, `normalizeNol` 방식).
   - 오픈 시각을 해석할 수 없는 공지는 버린다. 날짜 없는 일정을 만들지 않는다.
3. `export async function collectNewsrc(w, fetcher=fetch)`를 작성한다.
   - 요청은 기존 내부 함수 `textFetch` 또는 `postForm`을 쓴다(18초 시간 제한, 8MB 크기 제한, HTTP 오류 시 예외).
   - 페이지네이션에는 상한을 둔다(기존 100~200페이지). 같은 커서나 페이지가 반복되면 예외를 던진다(`collectNol`, `collectMelon` 참고).
   - 응답 구조가 예상과 다르면 `throw Error('Newsrc response schema changed')`. 빈 결과로 성공 처리하면 이전 정상 데이터가 지워지므로 반드시 실패로 처리한다.
   - 반환값은 `{events: events.filter(e=>inWindow(e.opensAt,w)), scanned}`. 상세 페이지를 추가로 읽는다면 `mapLimit`(동시 3개)를 쓴다.
   - 접근 제한(예: 423, 차단 페이지)을 우회하지 않는다.

### 2-2. 등록 (키 목록 네 곳)
예매처 키는 한곳에 모여 있지 않고 다음 네 곳에 직접 적혀 있다. 모두 고쳐야 한다.

| 위치 | 바꿀 것 |
|---|---|
| `server/tickets.mjs` `mergeSnapshot` | `for(const key of ['nol','link','melon','yes24'])` 배열 |
| `server/tickets.mjs` `collectAll` | 수집기 객체 `{nol:collectNol, …}` |
| `server/tickets.mjs` `dueRetrySources` | 재시도 대상 키 배열 |
| `server/tickets.mjs` `collectFailed` | `collectors` 객체 |

`mergeSnapshot`에서 키를 빠뜨리면 새 예매처 결과가 저장되지 않는다. `dueRetrySources`에서 빠뜨리면 실패해도 재시도하지 않는다.

### 2-3. 표시 이름 (두 곳)
- [`public/repositories.mjs`](../../public/repositories.mjs) `platforms`: `{name, color, url}`. 화면의 예매처 배지, 링크, 수집 상태 표시(`public/app.mjs` `renderHealth`)가 이 객체를 순회한다.
- [`server/subscriptions.mjs`](../../server/subscriptions.mjs) 91행 `sellers`: 알림 메일에 쓰는 예매처 이름.

### 2-4. 재시도와 잠금
새 수집기는 2-2만 하면 기존 정책을 그대로 따른다. 실패하면 이전 데이터를 유지하고, 30분·60분·120분 간격으로 최대 3회 재시도하며, 05:45~06:15에는 재시도하지 않는다. 일일 수집과 재시도는 공통 잠금을 쓴다. 수집 전체 시간 예산(3분)은 모든 예매처가 함께 쓰므로, 느린 예매처를 추가하면 다른 예매처까지 시간 초과될 수 있다. 상세 페이지 요청 수를 줄인다. 정책은 [실패 예매처 재시도](source-retries.md)에 있다.

### 2-5. 공연 통합
같은 공연을 다른 예매처와 묶는 처리는 [`public/grouping.mjs`](../../public/grouping.mjs)가 `platform`, `url`, 제목으로 한다. 예매처별 분기는 없다. 그래서 `title`(아티스트·공연명)을 원본 그대로 넣으면 기존 통합 규칙이 적용된다. 새 예매처 제목에 다른 꾸밈말(괄호, 접두어)이 붙으면 `performanceTitle`에 규칙을 더하고, 실제 데이터로 [공연 통합 검증](validation-grouping.md)을 다시 해야 한다.

## 3. 테스트 추가

모든 수집기는 `fetcher` 인자를 받으므로 네트워크 없이 테스트할 수 있다.

| 테스트 | 참고할 기존 파일 | 확인할 것 |
|---|---|---|
| 파서 단위 | [`tests/live.test.mjs`](../../tests/live.test.mjs) | 한국어 날짜 해석, 선예매·일반예매 분리, 상세 링크 |
| 페이지네이션 | [`tests/melon-pagination.test.mjs`](../../tests/melon-pagination.test.mjs) | `collectNewsrc(w, async()=>new Response(…))`로 여러 페이지, 중복, 반복 페이지 실패 |
| 실패·재시도 | [`tests/source-retry.test.mjs`](../../tests/source-retry.test.mjs) | 새 키가 `mergeSnapshot`, `dueRetrySources`, `collectFailed` 대상에 포함되는지, 실패 시 이전 데이터 유지 |
| 통합·정렬 | [`tests/grouping.test.mjs`](../../tests/grouping.test.mjs), [`tests/sorting.test.mjs`](../../tests/sorting.test.mjs) | 다른 예매처와 같은 공연이 한 카드로 묶이고 판매 회차가 보존되는지 |

`npm test`(`node --test tests/*.test.mjs`)로 실행한다. 원본 HTML 고정 파일을 둘 위치는 정해져 있지 않다. 현재 `tests/fixtures/`에는 스냅샷 하나만 있고, 기존 테스트는 HTML을 테스트 파일 안에 직접 적는다.

## 4. 새 예매처 추가 전 확인 체크리스트

현재 4개 예매처는 모두 누구나 볼 수 있는 **티켓 오픈 예정 공지 목록**만 읽고, 로그인이나 회원 기능은 쓰지 않는다([데이터 이용 조건](operations-cost.md#2-데이터-이용-조건)). 새 예매처도 같은 기준을 지킨다.

- [ ] 읽을 페이지가 로그인 없이 공개된 오픈 공지 목록인가
- [ ] 예매처 이용 약관과 robots 정책이 그 페이지의 자동 수집을 막지 않는가
- [ ] 하루 1회 수집과 실패 시 최대 3회 재시도, 요청당 18초·전체 3분 예산 안에서 수집이 끝나는가
- [ ] 접근 제한 응답을 우회하지 않고 실패로 처리하는가
- [ ] 화면에는 공연명·오픈 시각·공연장·원본 링크만 보여 주고 예매는 원래 예매처로 보내는가
- [ ] 운영 스냅샷에 새 키가 처음 들어갈 때 상태가 `pending`으로 채워지는지 확인했는가(`mergeSnapshot`). 운영 DB 마이그레이션이 필요한지도 함께 검토한다

`scripts/`와 `deploy/`에는 예매처 키(`nol`·`link`·`melon`·`yes24`)가 적힌 곳이 없어 수정할 필요가 없다(검색으로 확인).

이 문서는 예매처를 하나 더 붙일 때 그대로 따라 하는 **템플릿 문서**다.
