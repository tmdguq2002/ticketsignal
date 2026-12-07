# 외부 공개 준비 (2026-10-28)

## 완료한 보완

- HTTP 요청 IP별 고정 1분 창에 조회 180회, 변경 30회 제한. 초과 시 429 및 Retry-After 반환. 최대 10,000개 IP 상태를 보관하며 재시작하면 카운터가 초기화된다. 같은 NAT 사용자는 한도를 공유한다. 대규모 DDoS 방어 서비스는 아니다.
- 요청 본문 8 KiB, 헤더/요청/소켓 타임아웃, 최대 연결 512개 제한.
- 예상하지 않은 Host는 421, 잘못 인코딩된 URL은 400. 실제 공개 파일 경로 확인으로 공개 디렉터리 밖의 심볼릭 링크 대상 차단.
- CSP, 프레임 삽입 금지, MIME 추측 방지, referrer 및 브라우저 권한 제한. 외부 포스터와 Google Fonts는 기존 화면에 필요한 범위에서 허용.
- 관리 `/mcp`는 비공개 상태. 사용자 전달 인증 헤더는 삭제한다.
- `TRUST_PROXY_LOOPBACK=true`일 때에만 loopback 소켓에서 받은 단일 유효 `X-TicketSignal-Client-IP`를 사용한다. Caddy는 이 헤더를 클라이언트 실제 소켓 주소로 **덮어쓴다**. 임의의 X-Forwarded-For·Cloudflare 인증 헤더는 신뢰하지 않는다. 현재 실제 서비스에는 이 옵션을 켜지 않았다.
- 이 프록시 구성은 인터넷에서 Caddy로 직접 들어오는 연결 기준이다. 추후 CDN/터널을 추가하면 IP 신뢰 경계를 다시 구성해야 한다.

Caddy 동작은 공식 [reverse_proxy 문서](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)와 [request_body 문서](https://caddyserver.com/docs/caddyfile/directives/request_body)를 참고했고, 설치된 Caddy 2.10.2로 템플릿 파싱 및 실제 프록시 통합 테스트를 수행했다.

## 운영 의존성 검사

기존 전체 프로젝트의 `npm audit --omit=dev`에서는 6개 패키지 경고(critical 1, high 3, moderate 2)가 보고됐다. Next.js, Zod, sharp, source-map-js, fast-uri, baseline-browser-mapping이며 **이 경고를 모두 수정한 것은 아니다**. 기존 Sites/Next 경로를 다시 배포하려면 해당 경로의 의존성 업데이트와 재검증이 필요하다.

미니PC 네이티브 빌드는 기존 프레임워크를 실행하지 않는다. 이를 빌드에서 확인하도록 변경했다:

- 실제 필요한 패키지를 Node 빌드에 묶고, 외부 import는 `node:` 내장 모듈만 허용한다.
- `dist/node/build-inputs.json`에 실제 입력과 패키지 버전을 기록한다. 현재 포함되는 외부 패키지는 `node-html-parser@9.0.5`다.
- `deploy/runtime/package-lock.json`의 검사 대상 버전과 실제 빌드 버전이 다르면 빌드를 실패시킨다.
- `npm audit --omit=dev --prefix deploy/runtime` 결과 **알려진 취약점 0개** (검사 시점 기준). 이는 전체 개발 도구나 OS의 무결성을 보증하지 않는다.

## 네트워크 확인 결과

- 앱은 `127.0.0.1:4174`에만 바인딩되어 있다.
- 미니PC 내부 IPv4는 `<server-lan-ip>`, 공유기 주소는 `<router-lan-ip>`, 연결은 Wi-Fi다.
- 관측한 외부 출구 IPv4와 기존 `code.shkwon.dedyn.io`의 DNS A 레코드가 일치했다.
- 미니PC에서 기존 도메인의 HTTPS 요청은 Caddy를 거쳐 로그인 페이지로 302 응답했다. 이는 외부 LTE/다른 네트워크에서의 접속 검증을 대신하지 않는다.
- 기존 80/443 Caddy에는 code/n8n 서비스가 있다. 기존 Caddy 설정과 공유기 설정은 변경하지 않았다.
- `sudo -n ufw status`가 비밀번호 필요로 실패하여 호스트 방화벽 정책은 확인하지 못했다. 포트 개방 여부를 추정해 방화벽을 수정하지 않았다.
- 공유기 WAN 주소, 공인 IP 고정 여부, 포트 전달 규칙, 외부 네트워크에서의 접속 여부는 아직 미확인이다.

## 도메인 결정 후 적용 순서

1. 도메인을 정하고 앱의 단일 정식 주소를 선택한다. DNS A 레코드는 당시의 외부 IPv4로 연결한다. IPv6 경로를 검증하기 전 AAAA 레코드는 추가하지 않는다.
2. 공유기에서 미니PC 내부 주소를 DHCP 예약하고 80/443 전달 규칙을 확인한다. 외부에 4174 포트를 직접 열지 않는다. Wi-Fi 대신 유선 연결 여부도 정한다.
3. `deploy/caddy/ticketsignal.Caddyfile`의 예시 도메인을 실제 주소로 교체한다. 기존 Caddyfile을 백업한 후 새 호스트 블록만 추가한다. 기존 다른 서비스의 블록을 대체하지 않는다.
4. 서버 설정 `~/.config/ticketsignal/server.env`의 `SITE_ORIGIN=https://실제도메인`, `TRUST_PROXY_LOOPBACK=true`를 설정한다. HOST는 `127.0.0.1`로 유지한다. 메일은 계속 disabled로 둔다.
5. 관리자 권한으로 `caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile` 후 Caddy를 reload한다. 앱도 재시작한다. Caddy의 도메인 HTTPS 인증서 발급을 확인한다. 현재 세션은 sudo 비밀번호 없이 이 시스템 설정을 수정할 수 없다.
6. 외부 네트워크에서 HTTPS 인증서, HTTP→HTTPS 이동, 화면·관심 저장, Secure 쿠키, origin 거부, 관리 경로 404, 과다 요청 429를 확인한다. 실제 프록시 IP 전달과 health 정상도 확인한다.
7. 공개 확인 후 Gmail 설정과 실제 수신 검증을 별도로 진행한다. 도메인만 연결해도 이메일 발송이 자동 활성화되지는 않는다.

템플릿의 HSTS는 해당 호스트에만 적용하며 하위 도메인 일괄 적용/preload를 요청하지 않는다. 도메인 연결 전 템플릿은 운영 Caddy에 적용하지 않았다.

## 이번 단계 검증

- Node 자동 테스트 59/59 통과.
- HTTP 검사: 재시작 보존, 421/400, CSP 헤더, 요청 횟수·본문 제한, origin 차단.
- 별도 loopback Caddy 통합 검사: 화면/API 연결, 관리·설정 경로 404, 교차 origin 403, 헤더를 바꿔도 요청 제한 우회 불가 확인. 테스트 Caddy는 종료했으며 기존 Caddy에 변경 없음.
- 실제 Chrome 화면 158개 공연, CSP 위반 0, JavaScript 예외 0.
- 실제 서비스에 보완 빌드 적용 후 관심 저장 HTTP 검사 7개 통과, 상태 점검 정상.

재검증 명령:

```bash
npm test
npm run test:node
python3 tests/proxy-check.py
npm audit --omit=dev --prefix deploy/runtime
```
