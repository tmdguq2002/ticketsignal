# 도메인 규칙과 반례

공연 예매와 일기 회고에서 쓰는 규칙을 정리한다. 각 규칙마다 "이 규칙이 없으면 이렇게 틀린다"는 사례와, 그 규칙이 들어 있는 코드·프롬프트 위치, 이를 막는 테스트를 함께 적었다. 사례는 저장소의 테스트와 [공연 통합 검증](validation-grouping.md)에서 가져왔다.

## 1. 티켓시그널

| 규칙 | 규칙이 없으면 생기는 오류 | 코드 위치 | 막는 테스트 |
|---|---|---|---|
| 선예매와 일반예매는 **별도 일정**이다 | 오픈 시각이 하나로 합쳐져 팬클럽 선예매(하루 먼저 열림)를 놓친다. 예: YES24 공지 한 줄에 일반예매 10/29 16:00과 팬클럽 선예매 10/28 12:00이 함께 있다 | [`server/tickets.mjs`](../../server/tickets.mjs) `parseYesList`, `normalizeNol` | [`tests/live.test.mjs`](../../tests/live.test.mjs) "YES24 ordinary and presale dates are preserved", "NOL multiple presales have separate event IDs" |
| 1차·2차 **판매 회차를 보존**한다 | 멜론 상세의 1차(10/26)·2차(11/2) 오픈 중 하나만 남거나, 페이지 다른 곳의 날짜(공연일)를 오픈일로 잘못 읽는다 | `parseMelonSchedules`(일정 영역만 읽음) | `tests/live.test.mjs` "Melon multi-round detail parsing only uses schedule section" |
| 같은 공연이면 **예매처가 달라도 한 카드**로 묶는다 | 같은 공연이 NOL·티켓링크 카드 두 장으로 나와 비교가 어렵다. 실제 2026-10-24 수집본에서 159개 일정이 121개 공연으로 묶였고, 여러 예매처를 가진 카드가 18개였다 | [`public/grouping.mjs`](../../public/grouping.mjs) `groupEvents` | [`tests/grouping.test.mjs`](../../tests/grouping.test.mjs) "same performance combines sellers…", "real snapshot merges … sellers" |
| **지역·연도·공연장·공연 기간·오픈 시각**이 다르면 묶지 않는다 | 제목이 같은 전국 투어의 서울 공연과 부산 공연, 2026년 공연과 2027년 공연이 한 카드가 되어 엉뚱한 지역 예매처로 이동한다 | `performanceTitle`(지역·연도 문구 유지), `compatible`(공연장·기간 충돌 검사) | `tests/grouping.test.mjs` "region, season, venue, performance period and opening conflicts remain separate", "real snapshot … keeps regional tour stops distinct"(실제 수집본에서 지역 투어 4곳 이상 분리) |
| 공연장 정보가 **없는** 공지가 서로 다른 공연장을 잇지 못하게 한다 | A극장 공연 – 공연장 미상 공지 – B극장 공연이 한 덩어리로 묶인다 | `groupEvents`의 충돌 덩어리 분리 | `tests/grouping.test.mjs` "missing venue cannot bridge two conflicting venues" |
| 공지 꾸밈말(「단독판매」, 「티켓오픈 안내」, 「2차 티켓 오픈」)만 지우고 제목을 비교한다 | 같은 공연이 꾸밈말 차이로 다른 공연이 되거나, 반대로 지역 문구까지 지워 다른 공연이 합쳐진다 | `performanceTitle` | 위 통합 테스트 |
| 오픈 시각은 **한국시간 명시**로 해석한다(오전/오후, `2026.10.29(목) 16:00` 등) | 서버 시간대에 따라 9시간 어긋난 시각이 표시된다 | `parseKst` | `tests/live.test.mjs` "Korean notice formats resolve to explicit timezone" |
| "3일 이내"는 **지금부터 정확히 72시간**까지(지난 오픈 제외) | 이미 열린 공연이 남거나, 72시간 경계에 걸린 오픈이 빠진다 | [`public/core.mjs`](../../public/core.mjs) `filterEvents` | [`tests/sorting.test.mjs`](../../tests/sorting.test.mjs) "72 hours includes now and exact upper boundary; excludes past, +1ms, invalid", [정렬 검증](validation-sorting.md) |
| 한 예매처 수집이 실패하면 **그 예매처의 이전 정상 데이터를 유지**한다 | 네트워크가 잠깐 끊긴 날 목록에서 한 예매처 공연이 전부 사라진다 | `mergeSnapshot` | `tests/live.test.mjs` "failed source preserves last good events…", [`tests/source-retry.test.mjs`](../../tests/source-retry.test.mjs) |

## 2. 다이어리

| 규칙 | 규칙이 없으면 생기는 문제 | 위치 |
|---|---|---|
| 첫 질문은 **전날 일기의 '내일 할 일'**과 그날의 작업 기록에서 시작하고, 무엇을 보고 묻는지 밝힌다 | "오늘 어땠어요?" 같은 막연한 질문이 반복되고, 어제 계획한 일의 결과가 기록에서 빠진다 | [`server/node/diary-ai.mjs`](../../server/node/diary-ai.mjs) `CHAT_SYSTEM`, `buildContext`(직전 7일 일기) |
| 한 번에 **한 가지**만 묻고 직전 답에서 이어 묻는다 | 설문지처럼 항목을 나열해 답이 짧아진다 | `CHAT_SYSTEM` |
| 일기에 없는 사실을 **지어내지 않는다** | 초안과 스몰빌 장면에 없었던 일이 기록된다 | `DRAFT_SYSTEM`, [`server/node/smallville-build.mjs`](../../server/node/smallville-build.mjs) `TOWN_SYSTEM` |
| 하루를 **다섯 섹션**(한 줄 요약·있었던 일·감정·배운 점·내일 할 일)으로 나눈다 | 사실과 감정이 섞이고, 다음 날 질문의 근거가 될 '내일 할 일'이 남지 않는다 | [`server/diary-format.mjs`](../../server/diary-format.mjs) `SECTIONS` |
| 저장할 때 해당 섹션만 바꾸고 Obsidian에서 추가한 내용은 보존한다 | 앱에서 저장할 때 Obsidian에서 붙인 속성·첨부 링크가 지워진다 | `applyUpdate`, [`tests/diary.test.mjs`](../../tests/diary.test.mjs) |
| 모든 일기에 붙는 `diary` 태그는 그래프에서 뺀다 | 노트 우주의 모든 노트가 태그 하나에 묶여 연결이 보이지 않는다 | [`server/node/vault-graph.mjs`](../../server/node/vault-graph.mjs) `noteTags` |

회고 틀이 각 화면에서 어떻게 쓰이는지는 [작성 방식·회고 방법론](../diary/methodology.md#2-회고-방법론)에 있다.
