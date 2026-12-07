# 다이어리 체험 모드 설계 명세서

- 작성: Architect, 2026-12-07 / 기준 커밋 `d452fa6`
- 상태: 구현 대기. 이 문서와 다른 판단이 필요하면 Architect에게 보고하고, 이 문서의 「변경 기록」에 남긴다.

## 1. 개요

**목표**: 채점자가 로그인 없이 `/diary/demo`, `/diary/demo/graph`, `/diary/demo/smallville`에서 가상의 샘플 일기로 다이어리 트랙(일기 책, 노트 우주, 스몰빌)이 실제로 동작하는 모습을 볼 수 있게 한다. 운영(ticket-signal.co.kr)과 로컬(`npm ci → npm run build:node → npm run start:node`) 모두 해당된다.

**범위**
- 서버: 체험용 핸들러 3개, 라우트 등록, 관련 함수 몇 개에 볼트 경로 인자 추가
- 페이지 HTML: 체험 배너, 링크 기준 경로 주입
- 프런트엔드: 하드코딩된 `/diary...` URL을 기준 경로로 바꾸기, 쓰기·AI 버튼 비활성화
- 저장소에 들어가는 샘플 볼트 `examples/sample-vault/`(가상 데이터, 스몰빌 결과를 미리 만든 `world.json` 포함)
- `node --test` 테스트와 HTTP 통합 검사

**범위 밖**: 실제 다이어리 기능 변경, 폴더 구조 변경, 관리자 인증 방식 변경.

**전제와 불변 조건**
- 불변 조건 1: 체험 경로의 어떤 코드도 `vaultPath()`나 `OBSIDIAN_VAULT_PATH`를 읽지 않는다.
- 불변 조건 2: 체험 경로는 파일 쓰기, `callClaude`, `spawn`/`execFile`, git/CLI 세션 조회를 하지 않는다.
- 불변 조건 3: 체험 경로의 응답은 관리자 쿠키가 있어도 없어도 똑같다(`isAdmin`을 호출하지 않는다).

## 2. 아키텍처

```mermaid
flowchart LR
  B[브라우저] -->|GET /diary/demo*| H[http.mjs 라우터]
  H -->|routes Map 정확 일치| D[diary-demo.mjs<br/>demoDiaryPage / demoGraphPage / demoSmallvillePage]
  D -->|root=DEMO_VAULT 고정| VG[vault-graph.mjs<br/>vaultGraph·readNote]
  D -->|directory=DEMO_VAULT/Diary| SB[smallville-build.mjs<br/>diaryDays·townOf·loadStore(root)]
  D -->|parseDiary| F[diary-format.mjs]
  VG & SB --> S[(examples/sample-vault<br/>읽기 전용, git 관리)]
  H -->|GET /diary*| P[기존 diaryPage 등<br/>isAdmin → vaultPath()]
  P --> V[(실제 볼트<br/>OBSIDIAN_VAULT_PATH)]
  D -. import 금지 .-> X[diary-ai.mjs callClaude<br/>save/appendChat/startTownBuild]
```

핵심은 **모듈을 분리해 import 단계에서 막는 것**이다. 체험 핸들러는 새 모듈 `server/node/diary-demo.mjs`에만 있고, 이 모듈은 쓰기·AI 함수를 import하지 않는다. 볼트 경로는 모듈 상수 `DEMO_VAULT` 하나뿐이고 요청 값으로 바꿀 수 없다. 기존 핸들러는 체험 모드를 알 필요가 없으므로 `demo` 분기를 넣지 않는다.

## 3. 라우트와 인증 경계

| 경로 | 메서드 | 인증 | 쿼리 | 응답 |
|---|---|---|---|---|
| `/diary/demo` | GET | 없음 | 없음 | 일기 책 HTML(체험 배너 포함) |
| `/diary/demo` | GET | 없음 | `format=json&date=YYYY-MM-DD`(date 생략 가능) | 일기 JSON(아래 5절) |
| `/diary/demo` | GET | 없음 | `format=md&date=…` | 샘플 Markdown 원문, 없으면 404 |
| `/diary/demo` | POST 등 | — | — | 405, `allow: GET`(라우트 테이블에 GET만 등록) |
| `/diary/demo/graph` | GET | 없음 | 없음 / `format=json` / `format=note&id=…` | 기존 graphPage와 같은 형식 |
| `/diary/demo/smallville` | GET | 없음 | 없음 / `format=json` | 기존 형식, `pending:[]`, `building:null`, `failed:[]`로 고정 |

- 그 밖의 `format`은 400 `{error:'지원하지 않는 형식입니다.'}`(기존 문구 그대로)
- `format=job`은 체험 모드에 없으므로 400
- 라우트 등록(`server/node/http.mjs:28` routes Map)에 다음을 추가한다:
  `['/diary/demo',{GET:demoDiaryPage}],['/diary/demo/graph',{GET:demoGraphPage}],['/diary/demo/smallville',{GET:demoSmallvillePage}]`
  routes는 pathname 정확 일치이므로 `/diary/demo/../graph` 같은 경로는 `new URL`이 정규화한 뒤 일치 여부만 본다. 접두어 매칭을 새로 만들지 않는다.
- `dashboard.mjs:16` `afterLogin` 허용 목록은 **바꾸지 않는다**(체험 경로는 로그인이 필요 없다).

### 실제 볼트 비노출 보장(설정·코드 수준)
1. `DEMO_VAULT=resolve('examples/sample-vault')`를 모듈 상수로 둔다. `public`(`http.mjs:30`)과 같이 cwd 기준이다. 환경변수로 바꾸지 **않는다**. 바꿀 수 있으면 운영에서 실수로 실제 볼트를 가리킬 수 있기 때문이다.
2. 모듈 로드 시 가드: `DEMO_VAULT`와 `vaultPath()`를 `realpath`로 비교해 같거나 한쪽이 다른 쪽 안에 있으면 체험 핸들러가 503 `{error:'체험 모드를 사용할 수 없습니다.'}`를 반환한다. 로드 시 1회만 계산(지연 Promise)하고, 실제 볼트 경로가 없어서 realpath가 실패하면 문자열 resolve로 비교한다. 비교만 하고 실제 볼트 내용은 읽지 않는다.
3. 노트 id·날짜 입력은 기존 방어를 그대로 쓴다: `readNote(id, DEMO_VAULT)`는 스캔 목록에 있는 id만 허용(dot 폴더·심볼릭 링크 제외), 날짜는 `validDate`로 검사한 뒤 `join(DEMO_VAULT,'Diary',date+'.md')`.
4. `diary-demo.mjs`의 import 허용 목록: `node:fs/promises`(readFile, realpath만), `node:path`, `../diary-format.mjs`(parseDiary, SECTIONS, TEXT_BYTE_LIMIT, validDate), `./vault-graph.mjs`(vaultGraph, readNote, vaultPath는 2번 가드에만 사용), `./smallville-build.mjs`(diaryDays, townOf, loadStore), 페이지 렌더 함수. **금지**: `diary-ai.mjs`, `dashboard.mjs`, `node:child_process`, `writeFile/mkdir/rename`, `startTownBuild`, `scheduleTownBuild`. 테스트 체험 테스트 10이 소스 정적 검사로 강제한다.

## 4. 기존 코드 변경(최소)

| 파일 | 변경 | 이유 |
|---|---|---|
| `server/node/smallville-build.mjs` | `loadStore(root=vaultPath())`: 경로 계산을 `join(root,'.smallville','world.json')`으로. `storeDirectory/storePath`도 root 인자를 받게 하고 기존 호출은 기본값을 쓴다. 동작은 바뀌지 않는다. | 체험 모드가 미리 만든 world.json을 그대로 읽기 위해 |
| `server/node/diary.mjs` | 페이지 문자열 `page`를 `export function diaryHtml({demo=false}={})`로 바꾼다. demo면 ① `<body data-base="/diary/demo" data-demo>` ② 배너 삽입 ③ 로그아웃 폼·옵시디언(Tailscale) 링크 제거 ④ 스몰빌·노트 우주 링크를 `/diary/demo/...`로. demo가 아니면 지금과 바이트 단위로 같아야 한다(`data-base="/diary"`만 추가 허용). | HTML 중복을 피하기 위해 |
| `server/node/diary-graph.mjs`, `server/node/smallville.mjs` | 같은 방식으로 `graphHtml({demo})`, `smallvilleHtml({demo})`를 export한다. "일기로 돌아가기"는 `/diary/demo`로. 스몰빌의 "마을은 어떻게 생기나요?" 문구는 demo일 때 "체험 모드의 마을은 미리 만들어 둔 결과입니다(AI 호출 없음)"로. | 같음 |
| `server/node/diary-demo.mjs`(**새 파일, 기존 폴더**) | 체험 핸들러 3개 | 2절 |
| `server/node/http.mjs` | routes 3개 추가, 분석 제외 조건 수정(7절) | |
| `scripts/build-node.mjs` | `diary-demo.mjs`가 번들 진입점에서 import되면 자동으로 포함되는지 확인한다(확인 필요). `examples/`는 런타임에 cwd 기준으로 읽으므로 복사하지 않는다. | |

새 함수 시그니처:
```js
// server/node/diary-demo.mjs
export const DEMO_VAULT;                       // resolve('examples/sample-vault')
export async function demoDiaryPage(request)   // Request → Response
export async function demoGraphPage(request)
export async function demoSmallvillePage(request)
```

`demoDiaryPage`는 기존 `diary.mjs`의 `read/dates/entries`와 같은 일을 `DEMO_VAULT/Diary` 기준으로 하는 내부 함수를 쓴다. 이 세 함수는 짧으므로 export해서 재사용하는 대신 체험 모듈에 다시 작성하는 것을 허용한다. diary.mjs는 쓰기 코드를 함께 가진 모듈이라 import 경계를 단순하게 유지하는 편이 낫다.

## 5. 응답 명세

공통 헤더: `content-type`, `cache-control: public, max-age=300`(HTML·JSON 모두. 샘플은 정적이고 개인 정보가 없다), `x-robots-tag: noindex`(검색 노출 방지), `referrer-policy: same-origin`. 체험 응답은 **`set-cookie`를 보내지 않는다**.

`GET /diary/demo?format=json[&date=]` 예시:
```json
{
  "demo": true,
  "date": "2026-11-28", "today": "2026-11-28",
  "exists": true, "markdown": "---\ntype: diary\n...",
  "meta": {"mood":"설렘","energy":4,"people":["하린"],"tags":["공연","티켓팅"],"updated":"2026-11-28T23:10:00+09:00"},
  "sections": {"summary":"...","events":"..."},
  "fields": [/* SECTIONS */], "limit": 6000,
  "messages": [{"role":"assistant","text":"...","at":"..."}],
  "entries": [{"date":"2026-11-28","summary":"..."}]
}
```
- `today`는 실제 날짜가 아니라 **샘플 중 가장 늦은 날짜**(`SAMPLE_LAST`, 디렉터리 스캔 결과의 최댓값)다. date를 생략하면 이 날짜를 쓴다. 프런트엔드는 `today`로 미래 버튼 비활성화와 연속 기록을 계산하므로(`public/diary-book.mjs:92-130`), 이렇게 하면 실제 날짜와 상관없이 화면이 채워진다.
- `messages`는 `DEMO_VAULT/.diary-chat/<date>.json`이 있으면 읽고, 없으면 `[]`. 일부 날짜에만 샘플 대화를 넣어 대화 UI를 보여 준다.
- 샘플에 없는 유효 날짜는 기존과 같이 `exists:false`인 빈 페이지를 돌려준다(오류가 아니다).

오류 형식은 기존과 같다: `{"error":"한국어 메시지"}` + 400/404/503.

## 6. 쓰기·AI 차단과 UI

**서버**: 체험 라우트에는 GET만 등록하므로 POST는 라우터에서 405로 끝난다. 핸들러에는 POST 분기 자체가 없다. 스몰빌은 `isPending`/`startTownBuild`를 호출하지 않는다.

**프런트엔드**(`public/diary-book.mjs`, `public/diary-graph.mjs`, `public/smallville.mjs`):
- `const BASE = document.body.dataset.base || '/diary'; const DEMO = 'demo' in document.body.dataset;`
- 모든 `fetch('/diary…')`, `location.href='/diary…'`, `history.replaceState(... '/diary?date=')`, 링크 href를 `BASE` 기준으로 바꾼다. graph·smallville은 `BASE + '/graph'`, `BASE + '/smallville'`. 대상 줄: diary-book.mjs 23,33,46,579,587,648 / diary-graph.mjs 257,266,381 / smallville.mjs 534.
- `DEMO`일 때 401을 받아도 `/admin`으로 이동하지 않는다(체험 모드에서는 401이 나오면 안 되지만 방어 차원).
- `DEMO`일 때 비활성화할 것: `start`, `send`, `draft`, `retry`, `save`, `discard`, `tag-input`, 섹션 편집 textarea(`readonly`), `[data-manual]`. 각 컨트롤에 `disabled`와 `title="체험 모드에서는 저장·AI 대화가 꺼져 있어요"`를 단다. `start` 버튼 문구는 "체험 모드: AI 대화 꺼짐", 저장 버튼은 "체험 모드: 저장 안 됨"으로 바꾼다. `post()` 함수 첫 줄에서 `if (DEMO) throw Error('체험 모드에서는 저장할 수 없어요.')`로 한 번 더 막는다.
- 날짜 이동, 아카이브 검색, 읽기 대화상자, Markdown 원문 보기, 그래프 탐색, 스몰빌 재생은 그대로 동작한다.

**배너**(서버 HTML이 넣는다. JS가 실패해도 보이도록): 세 페이지 상단에 고정
`<div class="demo-banner" role="note">체험 모드 · 가상의 인물 ‘윤서’의 샘플 일기입니다. 저장·AI 대화는 꺼져 있어요. <a href="/">티켓시그널 홈</a></div>`
스타일은 각 페이지 CSS에 `.demo-banner{position:sticky;top:0;z-index:50;background:#fff4cc;color:#4a3b00;padding:6px 12px;font-size:14px;text-align:center}`. 노트 우주와 스몰빌은 `position:fixed`인 상단바와 겹치지 않도록 `body[data-demo] .top, body[data-demo] .bar{top:32px}`로 조정한다(Frontend가 화면에서 확인).

## 7. 남용·보안

- **요청 제한**: 기존 전역 `rateLimit`(IP당 읽기 180회/분)을 그대로 적용한다. 체험 응답은 파일 몇 개만 읽어서 비용이 낮다. 노트 그래프는 요청마다 디렉터리를 스캔하지만 샘플이 30여 개라 문제가 없다. 별도 제한기는 만들지 않는다.
- **캐시**: 응답 `public, max-age=300`. 서버 메모리 캐시는 두지 않는다(단순성 우선, 샘플은 작다).
- **경로 조작**: 3절의 3번. 추가로 체험 테스트 6이 `id=../../..`, `id=.smallville/world.json`, URL 인코딩 변형, `date=../x`를 검증한다.
- **분석 기록**: `http.mjs:42`의 제외 조건은 현재 `path!=='/admin'&&path!=='/diary'&&...` 형태라, 그대로 두면 체험 경로가 **기록된다**. 체험 방문 수는 채점·운영 지표로 쓸모가 있으므로 **기록한다**. 다만 실제 다이어리 경로만 제외되도록 조건을 `!PRIVATE_PATHS.has(path)`(`new Set(['/admin','/diary','/diary/graph','/diary/smallville','/api/analytics'])`)로 정리한다. 동작은 같고 가독성만 좋아진다. 기록되는 내용은 기존과 같은 path, status, ip, ua다.
- **관리자 쿠키**: 체험 모듈은 `isAdmin`을 import하지 않으므로(불변 조건 3) 쿠키가 있어도 실제 데이터로 갈 경로가 없다. 체험 HTML의 링크는 모두 `/diary/demo*` 또는 `/`만 가리킨다. 실제 `/diary`로 가는 링크는 넣지 않는다.
- **샘플 데이터 위생**: 실명, 실제 이메일·전화·주소, 실제 예매 번호가 없어야 한다. 체험 테스트 12가 금지 패턴(이메일, 휴대폰 번호, `ticket-signal.co.kr` 외 URL)을 검사한다.
- **응답 헤더**: 기존 `securityHeaders`가 적용된다. HTML 인라인 스크립트는 추가하지 않는다(배너는 정적 HTML).

## 8. 샘플 볼트 `examples/sample-vault/`

```
examples/sample-vault/
├── README.md                     # "가상 데이터" 고지. 볼트 노트로도 그래프에 나타난다
├── Diary/2026-11-01.md … 2026-11-28.md   # 일기 18편(빈 날짜를 섞어 달력·연속 기록이 자연스럽게)
├── People/하린.md, 도윤.md, 피클.md      # 피클 = AI 비서(kind ai)
├── Places/별빛아트홀.md, 강변 연습실.md, 카페 오후세시.md   # 모두 가상 장소
├── Topics/티켓팅 전략.md, 관심 아티스트.md, 티켓시그널 알림 로그.md, 셋리스트 메모.md
├── .diary-chat/2026-11-27.json, 2026-11-28.json   # 샘플 대화(각 4~6턴)
└── .smallville/world.json        # 18일 분량, TOWN_SCHEMA 형식, cleanDay를 통과해야 함
```
- **분량**: 일기 18편(2026-11-01 ~ 11-28 중), 보조 노트 10편 내외. 합쳐서 약 30노트, 그래프 노드 약 45개(태그 포함).
- **인물·이야기**: 가상의 20대 직장인 「윤서」가 가상 밴드 「노을주파수」의 연말 공연 티켓을 준비하는 한 달. 흐름: 관심 아티스트 등록 → 티켓시그널 오픈 알림 메일 수신 → 오픈 당일 대기열 → 예매 성공/일부 실패 → 친구와 연습실·카페 → 공연 관람(11-28). 트랙 1(티켓 알림)과 트랙 2(일기)가 이야기로 이어진다. 실존 아티스트·공연장·예매처 이름은 쓰지 않는다(예매처는 「A예매처」처럼 표기).
- **형식**: 일기는 반드시 `diary/v1` frontmatter와 다섯 섹션(`server/diary-format.mjs` SECTIONS)을 따른다. `newDiary()`로 틀을 만든 뒤 내용을 채우는 것을 권장한다.
- **링크 구성**: 각 일기에 wikilink 1~4개(`[[하린]]`, `[[별빛아트홀]]`, `[[티켓팅 전략]]`), 태그 2~4개. 태그는 반복되는 6~8종(`공연`, `티켓팅`, `연습`, `카페`, `회사`, `회고`, `알림`)으로 묶어 허브가 생기게 한다. 날짜 순서 링크는 buildGraph가 자동으로 만든다.
- **스몰빌**: `world.json`의 `days` 키는 일기 날짜와 일치해야 한다(`townOf`는 일기가 있는 날짜만 사용). `hash`는 `diaryText` 결과의 sha256으로 채운다. 체험 모드는 hash를 검사하지 않지만, 누군가 이 볼트로 일반 모드를 실행했을 때 AI 재빌드가 일어나지 않게 하기 위해서다. 장소는 기본 PLACES(home, office 등) 외에 새 장소 3개, 인물은 me + 3명 + AI 1명. 날마다 장면 2~5개.
- **만드는 방법**: Backend가 일반 모드의 `startTownBuild`를 **샘플 볼트를 가리키는 임시 환경**(`OBSIDIAN_VAULT_PATH=$PWD/examples/sample-vault`, 로컬에서 별도 포트)으로 한 번 실행해 생성하거나 직접 작성한다. 어느 쪽이든 결과에 실명이나 개인 정보가 없는지 사람이 검토하고 체험 테스트 9로 검증한다. 운영 서비스와 실제 볼트는 사용하지 않는다.
- **날짜 기준**: 모든 화면은 샘플 날짜만 쓴다. 일기 책은 5절의 `today=SAMPLE_LAST`. 스몰빌 클라이언트는 `town.days`의 인덱스로 이동하므로 실제 날짜와 관계가 없다(초기 선택은 마지막 날. 다르면 Frontend가 확인 후 보고).

## 9. 로컬 실행

- 새 환경변수는 없다. 체험 모드는 `ADMIN_PASSWORD_HASH`, `OBSIDIAN_VAULT_PATH`, claude CLI가 없어도 동작해야 한다.
- 확인 필요: 현재 `start:node`가 `.env.local` 없이 기동되는지(`runtime.mjs`는 `./data`에 SQLite를 만든다. `SITE_ORIGIN` 기본값은 `http://127.0.0.1:4174`). 기동되지 않으면 그 원인(필수 환경변수)을 Backend가 보고하고, 기본값을 넣을지 `npm run setup`을 안내할지는 PM이 정한다.
- 채점자 경로: `npm ci && npm run build:node && npm run start:node` → `http://127.0.0.1:4174/diary/demo`. 로컬 개발용 포트 4174가 운영과 겹치므로 **구현자는 검증할 때 `PORT=4180` 등 다른 포트를 쓴다**.

## 10. 테스트 명세

새 파일 `tests/diary-demo.test.mjs`(`node --test`, 핸들러를 직접 호출. 서버 기동 없음):

| 테스트 | 케이스 | 기대 |
|---|---|---|
| 체험 테스트 1 | 쿠키 없이 `GET /diary/demo`, `/graph`, `/smallville` | 200, `text/html`, 배너 문구 포함, `data-demo` 포함, `/admin` 링크·로그아웃 폼 없음 |
| 체험 테스트 2 | `format=json`(date 생략) | `demo:true`, `today`=샘플 최댓값, `exists:true`, entries 길이=샘플 일기 수 |
| 체험 테스트 3 | `process.env.OBSIDIAN_VAULT_PATH`를 임시 폴더(가짜 일기 `2026-11-28.md`에 고유 문자열 `REAL-SECRET`)로 지정한 뒤 세 경로의 모든 format 호출 | 어떤 응답에도 `REAL-SECRET`이 없음. 임시 폴더 mtime·파일 목록이 바뀌지 않음 |
| 체험 테스트 4 | 관리자 쿠키(`isAdmin`이 true가 되는 세션)를 붙여 체험 테스트 3 반복 | 같은 결과. 응답 본문이 쿠키 없는 경우와 동일 |
| 체험 테스트 5 | graph `format=json` | 노드 ≥ 30, `type:'tag'` 노드 ≥ 5, `wikilink`/`tag`/`sequence` 링크가 모두 있음 |
| 체험 테스트 6 | graph `format=note` 경로 조작: `../../package.json`, `%2e%2e/x`, `.smallville/world.json`, `.diary-chat/2026-11-28.json`, 절대경로 | 모두 404 |
| 체험 테스트 7 | diary `date=../x`, `2026-02-30`, `format=job`, `format=xml` | 400 |
| 체험 테스트 8 | smallville `format=json` | `town.days.length`=world.json 일수, `pending:[]`, `building:null`. `callClaude`가 호출되지 않음(`startTownBuild`의 `state.running`이 null로 유지되는지 확인) |
| 체험 테스트 9 | world.json의 각 day `data`가 `cleanDay`를 통과하고 결과가 원본과 같음. 모든 키가 Diary 파일과 대응 | 통과 |
| 체험 테스트 10 | 정적 검사: `server/node/diary-demo.mjs` 소스에 `diary-ai`, `dashboard`, `child_process`, `writeFile`, `mkdir`, `rename`, `startTownBuild`, `scheduleTownBuild`, `process.env` 문자열이 없음 | 통과 |
| 체험 테스트 11 | 볼트 동일 가드: `OBSIDIAN_VAULT_PATH`=`DEMO_VAULT`(또는 상위 폴더)로 모듈을 새로 import(쿼리스트링으로 캐시 회피)한 뒤 호출 | 503 |
| 체험 테스트 12 | 샘플 볼트 전체 위생: 이메일 정규식, `01[016789]-?\d{3,4}-?\d{4}`, `http(s)://`(허용: 없음) | 일치 없음 |
| 체험 테스트 13 | `diaryHtml()`(demo 아님)이 변경 전과 같음(`data-base` 속성 제외) | 기존 diary 페이지 회귀 방지 |

`tests/node-http-check.mjs`(`npm run test:node`, 빌드 결과로 서버 기동)에 추가:
- HTTP 검사 1: 쿠키 없이 `/diary/demo` 200, 기존 `/diary`는 계속 303(현재 54행 유지)
- HTTP 검사 2: `POST /diary/demo`(origin 정상, JSON 본문) → 405, 샘플 볼트 파일 목록·mtime 변화 없음
- HTTP 검사 3: 체험 경로 방문 후 관리자 트래픽 기록에 `/diary/demo`가 있고 `/diary`는 없음(기존 analytics 조회 방식 재사용)

## 11. 디렉터리(변경되는 것만)

```
server/node/diary-demo.mjs        (신규) 체험 핸들러
server/node/{diary,diary-graph,smallville}.mjs   HTML 렌더 함수 export
server/node/smallville-build.mjs  loadStore(root)
server/node/http.mjs              라우트·분석 제외 목록
public/{diary-book,diary-graph,smallville}.mjs   BASE/DEMO 처리
public/{diary-book,smallville}.css (+ diary-graph 인라인 CSS)  .demo-banner
examples/sample-vault/            (신규) 가상 볼트
tests/diary-demo.test.mjs         (신규)
tests/node-http-check.mjs         HTTP 검사 1~3
docs/diary.md                     체험 모드 절 추가(문서 담당)
```
`public/diary.mjs`는 현재 페이지에서 쓰지 않는 것으로 보인다(페이지는 `diary-book.mjs`를 로드한다). 이번 작업에서는 건드리지 않는다.

## 12. 작업 분할

| 순서 | 담당 | 작업 | 파일 | 의존 |
|---|---|---|---|---|
| 1 | Backend | 샘플 볼트 작성(일기·노트·대화·world.json) | `examples/sample-vault/**` | — |
| 2 | Backend | `loadStore(root)`, HTML 렌더 함수 export(배너·data-base 포함 마크업) | `server/node/smallville-build.mjs`, `diary.mjs`, `diary-graph.mjs`, `smallville.mjs` | — |
| 3 | Backend | `diary-demo.mjs`, 라우트·분석 목록 | `server/node/diary-demo.mjs`, `http.mjs` | 1, 2 |
| 4 | Backend | 체험 테스트 1~13, HTTP 검사 1~3, `.env.local` 없이 기동 확인 | `tests/**` | 3 |
| 5 | Frontend | BASE/DEMO 처리, 비활성 UI, 배너 CSS, 화면 확인(데스크톱·모바일) | `public/diary-book.mjs`, `public/diary-graph.mjs`, `public/smallville.mjs`, `public/*.css`, `diary-graph.mjs`의 인라인 `<style>`만 | 2(마크업 계약: `data-base`, `data-demo`, `.demo-banner`) |
| 6 | 문서 | README 요약(아래), docs/diary.md 체험 절 | `README.md`, `docs/diary.md` | 3~5 |

경계: 서버 HTML 마크업(배너 텍스트, data 속성)은 Backend, 그 스타일과 클라이언트 동작은 Frontend 담당이다. `diary-graph.mjs`의 인라인 CSS만 예외적으로 Frontend가 서버 파일을 수정한다.

## 13. 결정 기록

| 결정 | 대안 | 이유 |
|---|---|---|
| 별도 모듈 + 별도 라우트 | 기존 핸들러에 `demo` 플래그/쿼리 | 플래그 분기는 실수 한 번으로 실제 볼트가 노출된다. import 경계는 테스트(체험 테스트 10)로 강제할 수 있다 |
| 샘플 경로는 코드 상수 | `DEMO_VAULT_PATH` 환경변수 | 설정 실수로 실제 볼트를 가리킬 여지를 없앤다 |
| 스몰빌은 미리 만든 world.json | 체험 때 AI로 생성 | AI 호출은 비용과 남용 위험이 있고, claude CLI가 없는 채점 환경에서는 동작하지 않는다 |
| `today`=샘플 마지막 날 | 실제 KST 오늘 | 실제 날짜를 쓰면 첫 화면이 빈 페이지가 된다 |
| 체험 경로는 분석에 기록 | 제외 | 개인 정보가 아니고 채점·사용 지표로 쓸모가 있다 |
| 응답 공개 캐시 5분 | no-store | 정적인 가상 데이터라 문제가 없고 부하를 줄인다 |
| `/diary/demo/*` 하위 경로 | `/demo/diary` | 기존 다이어리 경로 체계와 일관된다. 정확 일치 라우팅이라 충돌이 없다 |

## 14. 위험 및 미결 사항

1. **(PM)** `.env.local` 없이 `start:node`가 기동되는지 확인되지 않았다. 기동되지 않으면 기본값을 넣을지, `npm run setup`을 안내할지 정해야 한다.
2. **(PM/사용자)** 가상 인물·밴드 이름(「윤서」, 「노을주파수」 등)은 제안일 뿐이다. 바꿔도 설계에는 영향이 없다.
3. **(사용자)** world.json을 로컬 claude CLI로 생성하면 샘플 일기(가상)가 Anthropic으로 전송된다. 수용 가능한지, 아니면 직접 작성할지 정해야 한다.
4. **완료(2026-12-07 20:03 한국시간 운영 반영)**: 운영 HTTPS(Caddy 경유)에서 체험 세 경로 200, `POST` 405, 응답 헤더 `X-Robots-Tag: noindex`를 확인했다.
5. 스몰빌 초기 날짜 선택 등 클라이언트 세부 동작은 코드를 일부만 읽고 판단했다. Frontend가 다르게 확인하면 보고한다.
6. `x-robots-tag: noindex`로 검색 노출을 막는다. 공개 홍보가 목적이라면 바꿀 수 있다(PM 판단).

## 15. README용 요약(문서 담당 전달, 5줄)

- 체험: https://ticket-signal.co.kr/diary/demo (로컬: `npm run start:node` 후 http://127.0.0.1:4174/diary/demo), 로그인 필요 없음
- 가상 인물 ‘윤서’의 공연·티켓팅 한 달(일기 18편)을 일기 책, 노트 우주(`/diary/demo/graph`), 픽셀 마을 스몰빌(`/diary/demo/smallville`)로 볼 수 있습니다.
- 데이터는 저장소의 `examples/sample-vault/`(모두 가상)이며 실제 일기 볼트와 분리되어 있습니다.
- 읽기 전용: 일기 저장, AI 대화·초안, 스몰빌 생성은 꺼져 있고 스몰빌은 미리 생성된 결과를 보여 줍니다.
- 전체 기능(AI 대화형 작성, 저장)은 관리자 로그인 후 `/diary`에서 사용합니다.

## 16. 변경 내역 v2 (Backend 구현 중 발견, PM 승인, 2026-12-07)

상태: 16.1과 16.2는 PM이 승인했고 Backend가 구현에 반영했다. 16.1은 페이지 출력을 바꾸지 않는다(체험 테스트 13으로 보장). 부록 A가 반영되면 16.2의 후처리를 대체할 수 있다(A.6).

### 16.1 HTML 렌더러 분리 — 승인
- 문제: `diary.mjs`/`diary-graph.mjs`/`smallville.mjs`를 import하면 `dashboard.mjs`를 거쳐 `store`(cloudflare)와 `runtime.mjs` DB 초기화가 함께 일어나므로, `node --test`에서 직접 import할 수 없다.
- 결정: 순수 모듈 `server/node/diary-html.mjs`(새 파일, 기존 폴더)를 만든다. `diaryHtml({demo})`, `graphHtml({demo})`, `smallvilleHtml({demo})`를 여기에 두고, 기존 3개 모듈은 이것을 import해서 쓰며 re-export한다. 4절의 "각 모듈에서 export"를 대체한다.
- 제약: `diary-html.mjs`는 **import가 없는** 순수 문자열 모듈이어야 한다. 체험 테스트 10과 같은 방식의 정적 검사를 추가한다(체험 테스트 14: `import` 문 0개).
- `diary-demo.mjs`는 렌더러를 `diary-html.mjs`에서 직접 import한다. 기존 3개 모듈과 `dashboard.mjs`는 import하지 않는다. 그래서 체험 테스트 1~체험 테스트 13은 `diary-demo.mjs`만 import해서 실행할 수 있어야 한다. `vault-graph.mjs`, `smallville-build.mjs`(→ `diary-ai.mjs` import)의 import 체인도 DB를 초기화하지 않는지 확인한다. smallville-build가 diary-ai를 import하는 것은 허용한다(호출하지 않으면 부작용이 없다). 체험 테스트 10의 금지 대상은 diary-demo.mjs **자신의 소스**에 한정한다.

### 16.2 스몰빌 기본 장소·인물 값 덮어쓰기 — 승인
- 문제: `public/smallville-world.mjs`의 `PLACES`/`CHARACTERS` 기본값(예: me.role, office.name)에 실제 조직·학교·인명이 들어 있다. `buildWorld`가 이 기본값을 우선 적용하므로, 체험 `townOf` 결과에 실제 정보가 섞여 나온다.
- 결정: `diary-demo.mjs`에서 `townOf(store,days)` 결과를 후처리한다. 체험 town의 모든 place/character에 대해:
  1. 샘플 `world.json`의 어느 날짜 `data.places`/`data.characters`에 같은 id가 선언되어 있으면 `name`/`note`/`role`을 그 선언 값(가장 이른 날짜의 값)으로 덮어쓴다. 장면 lines의 화자 이름 등 이름을 복사해 둔 다른 필드가 있으면 그것도 같은 맵으로 바꾼다(Backend가 buildWorld 출력 구조를 확인).
  2. 선언이 없는 기본 id가 출력에 나타나면 **샘플 데이터 결함**이다. world.json에 선언을 추가해 해결한다. 런타임 대체 문구는 두지 않는다.
- `public/` 렌더러 파일은 수정하지 않는다(요청대로).
- 샘플 world.json 규칙 추가: 사용하는 모든 기본 id(home, office, cafe, me, pickle 등)를 가상 이름·설명으로 선언한다. `me`의 role은 가상 인물 「윤서」 설명으로 쓴다.
- 테스트 체험 테스트 15: 체험 smallville JSON 응답 문자열에 `PLACES`/`CHARACTERS`의 모든 `name`/`note`/`role` 값 중 샘플 선언 값과 다른 것이 **하나도 포함되지 않음**(`public/smallville-world.mjs`를 import해서 목록을 만든다). 짧은 일반어("나", "우리 집", "동네 카페", "공연장" 등)는 샘플 선언과 같으면 허용된다.

### 16.3 새 위험(PM 보고 필요)
- 클라이언트가 기본 목록(`PLACES`/`CHARACTERS`)을 직접 화면에 그리는 경우, 서버 후처리만으로는 막을 수 없다. Frontend는 `public/smallville.mjs`가 기본 목록의 이름·설명을 서버 응답 없이 표시하는지 확인하고, 그런 경우가 있으면 보고한다.
- 별개의 기존 문제: `public/smallville-world.mjs`는 공개 정적 파일이다. 그래서 실제 조직명·학교·지인 이름이 담긴 기본값이 이미 인증 없이 누구에게나 제공되고 있고, 공개 GitHub에도 올라가 있다. 이번 체험 모드 범위 밖이므로 PM과 사용자의 판단이 필요하다. 예: 기본값을 서버 전용 설정으로 옮기거나 중립적인 값으로 바꾸기.

## 부록 A: canonical 개인정보 분리 (설계안, 사용자 결정 대기, 구현 지시 아님)

> 상태 갱신(2026-12-07): 사용자가 승인해 구현했고 운영 이전도 마쳤다(A.6). 다른 문서의 링크가 이 제목을 가리키므로 제목은 바꾸지 않는다.

### A.1 문제와 목표
`public/smallville-world.mjs`의 `PLACES`(15개)와 `CHARACTERS`(12개)에는 실제 조직명, 학교명, 지인 실명, 관람 공연 등이 들어 있다. 이 파일은 ① 공개 정적 파일로 누구나 받을 수 있고(클라이언트는 이 중 `LOTS`, `MAP_*`, `ROADS`, `SPARE_LOTS`, `TILE`, `TIME_LABEL`만 import한다), ② 공개 GitHub에 올라가 있으며, ③ 서버의 `buildWorld`와 `townPrompt`가 사용한다.
목표: 저장소에는 개인정보가 없는 일반 기본값만 남기고, 사용자 고유 목록은 볼트 내부 `<vault>/.smallville/canon.json`(저장소 밖, dot 폴더라 Obsidian과 노트 그래프에서 숨겨짐)에서 읽어 병합한다. 기존 운영 마을(world.json)의 id·lot·장면은 바뀌지 않아야 한다.

### A.2 결정
| 결정 | 대안 | 이유 |
|---|---|---|
| canon을 `buildWorld`의 **인자**로 주입: `buildWorld(days, canon=DEFAULT_CANON)` | 모듈 전역을 변경하는 setter | 순수 함수가 유지되고 테스트하기 쉽다. 데모(샘플 볼트)와 실제 볼트가 같은 프로세스에서 섞이지 않는다 |
| 사용자 목록은 볼트 내부 JSON | 환경변수, `~/.config` 파일, 저장소 내 gitignore 파일 | 일기와 함께 백업·이동되고, 볼트 경로 하나만 알면 된다. 저장소 쪽 실수로 커밋될 위험이 없다 |
| 일반 기본값의 **id는 유지**하되, 실명이 들어간 id는 일반 id로 바꾼다 | 모든 id 유지 | 친구 이름이 들어간 장소 id처럼 id 자체가 개인정보인 경우가 있다. 기존 world.json 호환은 canon.json으로 원래 id를 다시 선언하는 방식으로 보장한다(A.3의 lot 치환) |
| 읽기 실패나 형식 오류는 일반 기본값으로 동작하고 경고 1줄 로그 | 서버 기동 실패 | 마을 화면 하나 때문에 티켓시그널 전체가 멈추면 안 된다 |

### A.3 일반 기본값과 병합 규칙
**일반 기본값**(`public/smallville-world.mjs`에 남는 것): lot 0~14는 그대로 둔다(지도와 연결됨).
- 장소 예: home 「우리 집」, friend-house 「친구네 집」(lot 1, 친구 이름이 들어간 기존 장소 id 1개를 대체), school 「학교」(lot 2, 특정 학교를 가리키던 기존 장소 id 1개를 대체), study 「공부방」, office 「회사」, cafe 「동네 카페」, park 「공원」, agent-lab 「에이전트 연구소」, restaurant 「식당가」, concert-hall 「공연장」, wedding-hall 「예식장」, leisure 「놀이터」, mall 「쇼핑몰」, arena 「경기장」, station 「역」. note는 일반적인 한 줄 설명으로 쓴다.
- 인물: `me`(「나」, role 「이 일기를 쓰는 사람.」)와 AI 4종(pickle, claude, codex, hermes. 일반 role)만 남긴다. 실명 인물 6명(친구·지인·가수)은 **기본값에서 삭제**한다.
- 서버 프롬프트 `TOWN_SYSTEM`(smallville-build.mjs)의 「피클, Claude, Codex, 헤르메스처럼」은 AI 이름이라 개인정보로 보지 않는다. 그대로 둔다(사용자가 원하면 일반 문구로 바꾼다).

**canon.json 스키마**
```json
{"version":1,
 "places":[{"id":"<기존 lot 1 장소 id>","lot":1,"name":"…","kind":"home","note":"…"},{"id":"office","name":"…","note":"…"}],
 "characters":[{"id":"me","role":"…"},{"id":"<기존 인물 id>","name":"…","kind":"person","role":"…","look":{"hair":"#1d1d1d","skin":"#f0c8a0","shirt":"#…","pants":"#…"}}]}
```
**병합 규칙** `mergeCanon(base, user) → {places, characters}`(순수 함수, `public/smallville-world.mjs`에 둔다. 파일 읽기는 서버만 한다):
1. 장소의 **id가 같으면** user 값으로 name/kind/note를 덮어쓴다. lot은 base 값을 유지한다(user가 준 lot은 무시).
2. 장소의 **id가 다르고 lot이 base lot 중 하나이면** 그 lot의 base 항목을 **치환**한다(id까지 user 값으로). 예: 운영 볼트가 원래 쓰던 lot 1 장소 id가 lot 1의 `friend-house`를 대체한다. 같은 lot을 두 번 지정하면 뒤의 것은 무시한다.
3. 장소의 **id가 새것이고 lot이 없거나 base lot이 아니면** 무시하고 경고한다(지도 칸은 base lot으로만 정해진다. 새 장소는 기존처럼 AI 결과가 SPARE_LOTS로 들어온다).
4. 인물은 id가 같으면 name/kind/role/look을 덮어쓰고, 새 id는 추가한다. 최대 30명이고 초과분은 무시한다.
5. 검증: id는 `ID` 정규식, 텍스트는 기존 `text()` 길이 제한(name 30, note·role 120), kind는 `KINDS` 또는 person/ai, look 값은 `^#[0-9a-f]{6}$`. 통과하지 못한 항목은 그 항목만 버린다.
6. 파일이 없으면(ENOENT) 조용히 base를 쓴다. JSON 오류나 64KB 초과면 경고 로그(경로·내용 없이 「canon.json invalid」)를 남기고 base를 쓴다.

### A.4 영향 파일(최소 변경)
| 파일 | 변경 |
|---|---|
| `public/smallville-world.mjs` | PLACES/CHARACTERS를 일반 값으로 바꾸고 `DEFAULT_CANON` export. `mergeCanon` 추가. `buildWorld(days, canon=DEFAULT_CANON)`: `canonPlace`/`canonCharacter` 맵을 인자로 만든다. 클라이언트용 export는 그대로 둔다 |
| `server/node/smallville-build.mjs` | `loadCanon(root=vaultPath())`: `<root>/.smallville/canon.json`을 읽어 `mergeCanon(DEFAULT_CANON, user)`를 반환한다. 요청마다 읽는다(작은 파일). `townOf(store, days, canon)`, `townPrompt(day, town, canon)`에서 `PLACES`/`CHARACTERS` 대신 canon을 쓴다. `startTownBuild` 안에서 `loadCanon()`을 1회 호출한다 |
| `server/node/smallville.mjs` | `townOf(store, days, await loadCanon())` |
| `server/node/diary-demo.mjs` | `townOf(store, days, await loadCanon(DEMO_VAULT))`. 샘플 볼트에 `examples/sample-vault/.smallville/canon.json`(가상 값)을 둔다. 그러면 16.2의 후처리를 제거할 수 있다(체험 테스트 15는 유지) |
| `tests/smallville.test.mjs` | 「canonical lots」 테스트의 기대값(`'우리 집'`, lot 0)은 그대로 유지된다. 삭제되는 실명 기본 인물에 의존하는 기대값이 있으면 canon 인자로 주입하도록 수정 |

### A.5 테스트(추가)
- canon 테스트 1: `mergeCanon`: id 덮어쓰기에서 lot 유지, 다른 id+base lot이면 치환(기존 lot 1 장소 id→lot 1), 중복 lot 무시, 새 id+lot 없음은 무시, 잘못된 id·색상·kind는 항목만 버림, 인물 추가와 30명 상한
- canon 테스트 2: `buildWorld(days, merged)`: 기존 운영 id(lot 1 장소, 삭제된 기본 인물)를 참조하는 world.json 형태의 days를 넣으면 lot 1과 이름이 canon.json 값으로 나온다. 같은 days를 canon 없이 넣으면 일반 이름이 나온다(장소가 사라지지 않음)
- canon 테스트 3: `loadCanon`: 파일 없음 → base, 깨진 JSON·64KB 초과 → base와 경고 1회, 경고 문구에 파일 내용 없음
- canon 테스트 4: 저장소 위생(회귀 방지): `public/smallville-world.mjs` 소스에 금지어 목록이 0건. 금지어 목록은 **테스트 파일에 실명을 적지 않도록** 해시로 둔다: 각 PLACES/CHARACTERS의 name·note·role을 sha256한 값이 `tests/fixtures/canon-denylist.json`(현재 실제 값의 해시 목록, 사용자가 생성)에 없는지 검사한다. 확인 필요: 사용자가 해시 목록 생성을 원하지 않으면 canon 테스트 4는 「인물은 me + AI 4종뿐」 구조 검사로 대체한다
- canon 테스트 5: 데모: 샘플 canon.json 사용 시 체험 테스트 15 통과
- canon 테스트 6: `townPrompt`에 실제 볼트의 canon.json 값이 들어가고, 샘플 볼트 실행 시에는 샘플 값만 들어간다

### A.6 운영 볼트 이전 — 완료(2026-12-07)
- 상태: 일반 기본값과 `mergeCanon`/`loadCanon`이 구현되었고, 사용자 고유 목록을 운영 볼트의 `<vault>/.smallville/canon.json`(권한 600)으로 옮기는 작업을 2026-12-07에 마쳤다. 기존 world.json은 바꾸지 않았다(id 기준 병합).
- 이전에 쓴 1회용 내보내기 도구는 이전을 마친 뒤 저장소에서 제거한다. 저장소에는 남기지 않는다.
- 이전 확인: 배포 후 `/diary/smallville`에서 기존 장소·주민 이름이 그대로 보이는지 사용자가 확인한다.
- 남은 결정: 저장소 **git 기록**에는 이전 값이 남아 있다. 기록에서 지울지(history rewrite, 제출 저장소에 영향)는 별도로 결정해야 한다. 이 설계는 기록을 건드리지 않는다.

### A.7 미결(사용자)
- git 기록 정리 여부
- 저장소 위생 검사(canon 테스트 4)를 해시 목록 방식으로 할지 구조 검사로 할지

## 변경 기록
- 2026-12-07 v1 최초 작성(Architect)
- 2026-12-07 v2 Backend 보고 반영: `diary-html.mjs` 분리(4절 일부 대체), 스몰빌 기본값 덮어쓰기, 체험 테스트 14·체험 테스트 15 추가, 16.3 위험 추가
- 2026-12-07 v3 16절을 「변경 내역(PM 승인)」으로 명시, 부록 A(canonical 개인정보 분리 설계안) 추가
- 2026-12-07 v4 QA 반영: 실명·실명 조각 id를 범주 서술로 교체, 내부 작업 ID를 역할명·테스트 서술로 교체(테스트 코드의 케이스명과 번호 일치), 부록 A를 운영 이전 완료로 갱신
- 2026-12-07 v5 운영 반영 완료 표기(14절 4번)
