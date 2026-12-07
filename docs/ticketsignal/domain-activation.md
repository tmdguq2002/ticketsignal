# ticket-signal.co.kr 연결 준비

2026-10-28 준비 기준 정식 주소는 `https://ticket-signal.co.kr`, `www.ticket-signal.co.kr`는 정식 주소로 308 이동한다.

## 사용자 작업

가비아 DNS 관리툴에서 다음 레코드를 등록하고 저장한다. TTL은 기본값을 사용할 수 있다. 이미 같은 호스트에 A/CNAME 레코드가 있다면 중복 추가하지 말고 상태를 확인한다.

| 타입 | 호스트 | 값 |
|---|---|---|
| A | @ | `<server-public-ip>` |
| A | www | `<server-public-ip>` |

위 IPv4는 준비 시점에 미니PC에서 확인한 외부 주소다. 가비아 네임서버 사용 시 설정 방법은 [가비아 공식 안내](https://customer.gabia.com/faq/detail/287/1201)를 참고한다. 2026-10-28 준비 시 Google Public DNS에서는 아직 도메인 NS/A/AAAA/CAA가 NXDOMAIN이었다. 등록·위임 반영 여부를 다음 확인에서 재조회한다.

서버 설정 적용은 미니PC의 `kwon` 사용자 터미널에서 실행한다:

```bash
bash ~/ticketsignal/scripts/activate-domain.sh
```

이 스크립트 내부에서 `sudo` 비밀번호를 터미널로 요청한다. 채팅에 비밀번호를 제공할 필요는 없다. 현재 자동 실행 환경에서 `sudo -n true`는 비밀번호 필요로 실패하여, 에이전트가 대신 적용하지 않았다.

## 준비된 설정

- `deploy/caddy/ticket-signal.co.kr.Caddyfile`: 도메인 전용 블록.
- `deploy/caddy/Caddyfile.ticket-signal.co.kr`: 기존 code/n8n 설정과 새 블록을 합친 이 장비 전용 후보. Git 제외.
- `deploy/caddy/Caddyfile.before.sha256`: 준비 당시 실제 설정의 지문. 적용 전에 기존 설정이 달라졌다면 중단한다. Git 제외.
- 스크립트는 root 권한으로 후보를 검증하고 기존 Caddyfile을 백업한 뒤 설치·reload한다. reload 실패 시 이전 파일을 복원한다.
- 이어서 사용자 앱 설정을 백업하고 `SITE_ORIGIN=https://ticket-signal.co.kr`, `TRUST_PROXY_LOOPBACK=true`로 변경한 뒤 앱을 재시작한다.
- 메일 비활성화 및 localhost 리슨 설정은 유지한다.
- 후보 Caddy 설정 유효성 및 적용 스크립트 Bash 문법 검사 통과.

DNS 반영과 적용 명령 완료 후 HTTPS 인증서, www 이동, 실제 origin 요청·Secure 쿠키, 관리자 경로 차단과 외부 접속을 확인한다. 아직 DNS 변경·후보 설치·도메인 HTTPS 검증은 완료되지 않았다.

## 적용 후 검증 (2026-10-28 12:36 UTC)

사용자가 가비아 DNS 설정과 적용 스크립트를 실행했다. 기존 Caddy 설정은 `/etc/caddy/Caddyfile.before-ticketsignal-20261028T123623Z`로 백업됐다.

- Google Public DNS: 루트 및 www A 레코드 모두 `<server-public-ip>`, AAAA 없음.
- `https://ticket-signal.co.kr`: TLS 인증서 검증을 켠 요청에서 HTTP 200.
- 인증서: Let's Encrypt YE1, 도메인 일치, 만료 2027-01-26 11:39:50 UTC.
- HTTP → HTTPS 및 www → 루트 도메인: 308 정상.
- 실제 도메인 대상 관심 저장 HTTP 검사 7개 통과. 검증용 관심 데이터는 정리했다.
- 관심 쿠키에 Secure, HttpOnly, SameSite=Lax 확인.
- `/mcp`, `/.env.local`은 404.
- 일정 202개, stale false, 네 예매처 모두 정상.
- 서비스 enabled/active, 이메일 구독은 아직 disabled.
- 서버와 같은 네트워크의 Chrome에서도 정식 HTTPS 페이지 렌더링 확인. 별도 웹 조회 도구는 접근 오류여서 외부 네트워크 접속의 증거로 쓰지 않았다. 휴대폰 LTE/5G 확인은 사용자에게 요청했다.

앞선 '아직 설치되지 않았다' 설명은 준비 당시 기록이다. 현재 도메인 설정은 적용됐으며, 남은 독립 외부망 검증과 이메일 연결을 별도로 진행한다.

사용자가 휴대폰 Wi-Fi를 끈 LTE/5G 접속에서 공연 목록 표시를 확인했다. 독립 외부망 접속 검증까지 완료했다. Chrome 확인 결과는 통합 공연 157개·일정 202개, CSP 위반 0·JavaScript 예외 0이었다. 도메인 연결 완료 상태이며 이메일 알림 연결은 후속 작업이다.
