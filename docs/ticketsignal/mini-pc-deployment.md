# 미니PC 배포 진행 기록

## 1단계: 원본 재현 완료 (2026-10-28 UTC)

- 위치: `~/ticketsignal`
- 기준 커밋: `c8039f1cbfe672b89b27314e58a76a32aa01a8ba`
- 환경: Ubuntu Linux x86_64, Node 22.23.3, npm 10.9.9. 확인 당시 가용 메모리 약 11 GiB, 디스크 여유 약 49 GiB.
- `npm ci`, `npm test` (55/55), `npm run build` 성공.
- README의 SQL 마이그레이션 3개로 새 로컬 D1 초기화. `d1 migrations apply`는 기본 migrations 디렉터리가 없어 실패했으며, README의 파일별 execute 방식으로 완료했다.
- 루트 화면, `/api/events`, `/api/subscriptions` HTTP 200.
- `node tests/interest-http-check.mjs http://127.0.0.1:4173`: 7개 검사 통과, 검증용 관심 등록 삭제 완료.
- 현재 응답: 포함된 초기 수집본에서 날짜 범위에 해당하는 일정 89개, `stale: true`. 최신 수집을 수행한 결과가 아니다.
- Gmail·구독 비활성화, 기존 Sites 운영 데이터 및 구독자 이전 없음.

## 현재 확인용 서버

Wrangler 로컬 에뮬레이터를 임시 systemd 사용자 서비스로 실행한다. 상용 운영 배포나 재부팅 자동 시작 설정은 아니다.

```bash
systemctl --user status ticketsignal-preview
journalctl --user -u ticketsignal-preview -n 50 --no-pager
systemctl --user stop ticketsignal-preview
```

주소: `http://127.0.0.1:4173` (미니PC 내부 전용).
다른 PC에서는 기존 SSH 접속 주소와 포트를 이용해 터널을 연다:

```bash
ssh -N -L 4173:127.0.0.1:4173 -p 55022 kwon@<미니PC 접속 주소>
```

터널을 연 PC의 브라우저에서 `http://127.0.0.1:4173` 접속. SSH 포트는 현재 리슨 상태 기준이며 실제 외부 연결 여부는 검증하지 않았다.

데이터: `.wrangler/state`. 설정: `dist/server/.dev.vars` (재빌드 시 소실 가능). 둘 다 Git 제외 상태다. 원본 앱 코드는 수정하지 않았다.

## 단계별 후속 작업

1. **미니PC 운영 런타임 전환**: 현재 `cloudflare:workers`, D1, R2 의존성과 Sites 관리 인증을 대체한다. Node 서버 + SQLite + 파일 스냅샷을 우선 검토하고 기존 테스트 및 HTTP 동작을 재검증한다. Wrangler 개발 서버를 그대로 공개 운영하지 않는다.
2. **상시 운영 구성**: 별도 데이터·비밀 설정 경로, systemd 자동 시작/장애 재시작, 06:00 KST 수집·매시 45분 실패 재시도·매시 알림 타이머, 중복 실행 방지, 백업과 복원 검증, 로그·상태 점검을 구성한다. 메일은 인증 정보 및 발신 정책 설정 후 검증한다.
3. **공개 전 검증**: 관리 작업을 로컬 전용 CLI나 별도 검증된 인증으로 보호한다. 현재 `oai-authenticated-user-email` 헤더를 신뢰하는 코드를 일반 인터넷에 그대로 노출하지 않는다. 실제 수집, DB 재시작 후 보존, 구독/해지, 백업 복원, 요청 제한을 확인한다. 기존 Sites 구독자·데이터 이전 필요 여부도 정한다.
4. **도메인 연결**: 준비 완료 후 도메인을 구매하고 DNS·외부 접근 경로·HTTPS를 설정한다. 기존 Caddy가 80/443에서 code 및 n8n 서비스를 제공하므로 새 호스트 블록을 추가하는 방식으로 구성한다. 공유기 포트 전달·공인 IP/CGNAT와 외부 접속은 아직 확인하지 않았다.

미니PC는 현재 Wi-Fi 연결이다. 정식 운영 전 유선 연결과 내부 IP 고정 여부를 확인한다. 기존 Caddy·n8n·Hermes 설정에는 변경하지 않았다.

## 2단계: 미니PC 독립 런타임 완료 (2026-10-28 UTC)

`server/node/`에 Node HTTP 서버, 로컬 SQLite 어댑터, 파일 스냅샷 저장, 관리 CLI를 추가했다. 기존 화면·API·수집·구독 로직은 재사용한다. `build:node`는 Cloudflare 바인딩을 로컬 런타임으로 연결해 빌드하므로 실행 시 Cloudflare 계정, Wrangler 또는 Sites 인증이 필요 없다. 기존 Sites 빌드도 그대로 가능하다.

```bash
cd ~/ticketsignal
npm ci
npm run build:node
npm run start:node
# 별도 터미널: 메일 없이 상태 확인 및 수집
npm run admin:node -- status
npm run admin:node -- refresh
npm run admin:node -- retry
```

- 기본 주소: `http://127.0.0.1:4174`.
- 현재 임시 서비스: `ticketsignal-node-preview.service`. 상태/로그/중지는 위의 preview 명령에서 서비스 이름을 교체한다. 재부팅 자동 시작은 다음 단계다.
- 다른 PC에서 SSH 터널을 쓸 경우 `-L 4174:127.0.0.1:4174`로 설정한다.
- 설정 파일: 저장소 루트 `.env.local`. Node 실행 명령이 읽으며 Git에서 제외된다. 설정을 바꾼 뒤 서버를 재시작한다.
- 설정값: `HOST` (기본 `127.0.0.1`), `PORT` (기본 `4174`), `SITE_ORIGIN` (기본 `http://127.0.0.1:4174`), `TICKETSIGNAL_DATA_DIR` (기본 `./data`). 포트 변경 시 기본 origin도 해당 포트로 변경된다.
- 데이터: `data/ticketsignal.sqlite` 및 WAL/SHM 파일, `data/objects/ticket-openings/v1/snapshot.json`. 기존 `.wrangler/state`와 별개이며 기존 구독자 이전은 하지 않았다.
- 시작 시 SQL 마이그레이션을 트랜잭션으로 적용하고 적용 이력을 저장한다. 데이터 디렉터리는 빌드 산출물 밖에 있어 재빌드로 삭제되지 않는다.
- SQLite batch는 트랜잭션이며 실패 시 전체 롤백한다. 스냅샷은 임시 파일에 쓴 후 rename으로 교체한다. 실행 프로세스의 파일 생성 권한은 소유자 전용이다.
- Node 22의 내장 `node:sqlite`를 사용하며 이 버전에서는 실험적 API 경고가 출력된다. 현재 검증 버전은 22.23.3이다.
- `/mcp` 관리 경로는 Node HTTP 서버에 등록하지 않았다. 수집·재시도·알림은 서버 사용자 권한을 가진 CLI에서만 실행한다.
- 2단계 당시 HTTP 서버는 임의로 전달된 `oai-authenticated-user-email` 및 `cf-connecting-ip`를 신뢰하지 않는다. IP는 소켓에서 얻고 origin은 서버 설정값을 사용한다. 향후 Caddy 연결 시 실제 클라이언트 IP를 안전하게 전달하는 구성을 추가해야 한다. 현재 프록시 뒤에서는 모든 사용자가 프록시 IP로 집계되므로 공개 메일 기능은 비활성화 상태를 유지한다.
- `npm run admin:node -- alerts`는 실제 메일 전송 명령이다. 현재 자격 증명과 구독 활성화 설정이 없어 발송하지 않는다. 이번 단계에서 실행하거나 메일을 보내지 않았다.

### 검증 결과

- `npm test`: 57/57 통과 (기존 55개 + 실제 SQLite/파일 저장 검사 2개).
- `npm run test:node`: 격리된 임시 DB로 화면·정적 파일·메일 페이지, 메일 비활성화, 관리 경로 비공개, 메서드 제한, origin 거부, 본문 크기 제한, 프로세스 재시작 후 SQLite 관심 및 파일 스냅샷 보존 확인.
- 실제 Node 서버 대상 `tests/interest-http-check.mjs`: 7개 통과, 테스트 관심 정리 완료.
- 신규 코드 ESLint 및 `git diff --check` 통과. 기존 `npm run build`도 성공.
- 2026-10-28 20:38:42 KST 실제 수집: NOL 83, 티켓링크 56, 멜론 28, YES24 36, 총 203개 일정. 네 예매처 모두 `ok`.
- 실제 API 응답: `stale: false`, `firstSeenAvailable: true`.
- Chrome에서 페이지 실행 후 DOM 확인: 158개 통합 공연·203개 오픈 일정 및 수집 시각 표시.

다음 단계는 영구 systemd 서비스, 예약 수집·재시도, 백업/복원 및 운영 상태 확인 구성이다. 도메인, 외부 공개, 실제 이메일, 기존 운영 데이터 이전은 아직 진행하지 않았다.

## 3단계: 상시 운영 및 백업 구성 완료 (2026-10-28 UTC)

임시 미리보기 두 서비스를 중지하고 `ticketsignal.service`로 전환했다. 데이터는 `~/.local/share/ticketsignal`, 비밀 설정은 `~/.config/ticketsignal/server.env`로 분리했으며 CLI도 동일 설정을 사용한다. 이전 저장소 `data/`는 이전 시점 사본으로 남아 있고 더 이상 운영에 사용하지 않는다.

재부팅 자동 시작 설정, 장애 자동 재시작, 한국시간 06시 수집·매시 45분 재시도·06시 30분 백업·5분 상태 점검을 설치했다. 실제 강제 종료 후 재시작과 실제 백업의 별도 서버 복원을 검증했다. 자세한 명령, 복원 절차, 운영 제한은 [미니PC 운영 절차](mini-pc-operations.md)에 정리했다.

## 4단계: 공개 전 애플리케이션 보완 및 프록시 준비 (2026-10-28)

요청 제한, 보안 헤더, Host/경로 검사, 프록시 IP 신뢰 경계를 구현하고 현재 서비스에 적용했다. 도메인용 Caddy 블록을 준비해 별도 로컬 프록시로 검증했다. 운영 빌드의 의존성을 묶어 기존 프레임워크 실행 의존성을 제거하고 별도 감사 잠금 파일과 빌드 입력 검증을 추가했다.

도메인 연결은 아직 진행하지 않았다. 방화벽/공유기 및 외부 네트워크 검증도 남아 있다. [공개 준비 결과와 적용 절차](public-deployment.md)에 완료·미확인 항목 및 의존성 경고를 구분해 기록했다.

## 5단계: 도메인·HTTPS·외부 접속 완료 (2026-10-28)

정식 주소 `https://ticket-signal.co.kr` 연결 완료. www/HTTP 주소 이동, Let's Encrypt 인증서, 실제 도메인 관심 저장 7개 검사, Secure 쿠키, 관리 경로 비공개를 확인했다. 사용자가 휴대폰 LTE/5G에서 공연 목록 표시를 확인하여 독립 외부망 검증도 완료했다. 상세 결과는 [도메인 연결 기록](domain-activation.md)에 있다. 이메일은 아직 비활성화 상태다.
