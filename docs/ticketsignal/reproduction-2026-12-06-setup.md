# setup 재현 검증

검증일: 2026-12-06. 데이터 건수는 2026-12-06 기준이다. Linux, Node.js v22.23.5, npm 10.9.9. 기존 97개 테스트를 유지하고 setup 테스트 4개를 추가했다.

## 격리 재현 방법

`git ls-files -co --exclude-standard -z`의 파일 목록을 중복 제거하여 `/tmp` 새 폴더에 복사했다. Git 제외 대상인 운영 설정·빌드·DB·의존성은 복사하지 않았다. Quick Start의 복제 단계는 공개 대상 파일 복사로 대체하고, 이후 명령은 복사본에서 실행했다.

이후 README 명령 그대로 `npm ci` → `npm test` → `npm run setup` → `npm start -- --port 4173`을 실행했다. 하위 프로세스 실행을 허용하는 환경에서 검증했다.

| 검증 | 결과 |
|---|---|
| `npm ci` | 종료 0, 708개 패키지 설치 |
| `npm test` | 101개 통과, 실패·건너뜀 0 ([실행 로그](../evidence/automated-tests-2026-12-06-setup.txt)) |
| `npm run setup` 첫 실행 | 빌드·설정 복사·0000~0002 로컬 D1 적용, 종료 0 |
| `curl --fail http://127.0.0.1:4173/` | HTTP 200 |
| `curl --fail http://127.0.0.1:4173/api/events` | HTTP 200, 일정 121건 |
| `node tests/interest-http-check.mjs http://127.0.0.1:4173` | 5회 모두 종료 0, 매회 7개 검사 통과(총 35개) |

## 멱등성 및 정리

첫 서버에서 테스트 관심 1건을 저장한 뒤 서버를 종료하고 `npm run setup`을 한 번 더 실행했다(종료 코드 0). 다시 `npm start -- --port 4173`으로 시작하여 다음을 확인했다.

- `/`, `/api/events`: 각각 HTTP 200, 일정 121건 유지.
- 동일 브라우저 쿠키의 관심 1건 및 최초 수집 시각 보존. 검증 관심은 DELETE로 제거.
- 두 임시 서버 모두 종료, 검증 복사본 및 임시 파일 삭제.
- `node scripts/check-doc-links.mjs`: README 및 docs 33개 문서, 상대 링크·앵커 161개, 오류 0.
- `bash -n scripts/activate-domain.sh`, `git diff --check`: 종료 코드 0.

## 테스트 범위

`tests/setup.test.mjs`는 실제 SQLite 메모리 DB에 0000~0002를 두 번 적용하고 관심 행이 남는지 확인한다. 프로세스 호출을 대체한 테스트는 빌드 후 기본 설정 복사, 기존 설정 보존, 빌드·마이그레이션 실패 코드 전달, 후속 실행 중단과 임시 SQL 정리를 확인한다. 실제 Wrangler 실행은 위 격리 통합 검증에서 수행한다.

## 문서 이동 대응표

| 기존 README 섹션 | 보존 문서 |
|---|---|
| 기획안과 현재 구현의 차이 | [기획 대비 구현](plan-vs-implementation.md) |
| 이메일 알림 동작·실패 예매처 재시도·운영과 로컬 차이·주요 파일·관리자 전용 부가 기능·배포 상세 | [구현 및 운영 상세](implementation-details.md) |
| 관심 해제·이메일 해지 상세와 검증 근거 | [피드백 상세](feedback-unsubscribe.md) |
| 에이전트 협업 사례·검증 한계 | [협업 사례](../agents/collaboration-summary.md) |
| 기존 수동 빌드·마이그레이션 명령 | [setup 참고](local-setup.md) |

운영 장비 경로는 문서에서 `~`로 일반화했다. `scripts/activate-domain.sh`는 스크립트 위치와 사용자 홈 기준으로 바꿨으며 `bash -n scripts/activate-domain.sh`만 실행했다. 운영 서비스와 데이터를 변경하거나 메일을 발송하지 않았다. macOS·Windows 실기 검증은 수행하지 않았다.
