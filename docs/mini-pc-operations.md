# 미니PC 운영 절차

## 현재 설치

- 코드: `~/ticketsignal`, Node 22.23.3, Python 3 표준 라이브러리 사용.
- 상시 서비스: `ticketsignal.service`, 내부 주소 `http://127.0.0.1:4174`.
- 데이터: `~/.local/share/ticketsignal`.
- 설정: `~/.config/ticketsignal/server.env` (권한 600). 저장소 `.env.local`은 이 파일을 가리키는 링크다.
- 백업: `~/.local/share/ticketsignal-backups` (권한 700), 최근 성공 백업 14개 보관.
- systemd 사용자 유닛: `~/.config/systemd/user/ticketsignal*`. 저장소 원본은 `deploy/systemd/`에 있다. 해당 템플릿은 `%h/ticketsignal`에 코드가 설치되어 있다고 가정한다.

`Restart=always`로 비정상 종료 후 5초 뒤 재실행한다. 사용자 lingering이 활성화되어 로그인하지 않아도 부팅 시 사용자 서비스가 실행되도록 설정되어 있다. 실제 장비 재부팅은 수행하지 않았다.

## 예약 작업 (한국시간)

| 작업 | 실행 시각 | 동작 |
|---|---|---|
| refresh | 매일 06:00 | 네 예매처 전체 수집 |
| retry | 매시 45분 | 백오프가 지난 실패 예매처만 재시도 |
| backup | 매일 06:30 | SQLite 온라인 백업 및 파일 스냅샷 복사·검증 |
| health | 5분마다 | API 응답, 데이터 최신성, 예매처 상태, DB 접근 확인 |

타이머의 `Persistent=true`는 장비가 꺼져 있는 동안 놓친 실행을 복귀 후 한 번 수행하도록 한다. 수집·재시도·백업은 동일한 `maintenance.lock`을 사용해 겹치지 않게 실행한다. 수집 로직의 DB 임대 잠금도 유지된다. 수동 운영도 아래 systemd 명령을 사용해야 같은 OS 잠금이 적용된다. 백업 중 직접 `npm run admin:node -- refresh`를 실행하지 않는다.

메일 발송 타이머는 아직 설치하지 않았다. 현재 `GMAIL_MODE=disabled`, `SUBSCRIPTIONS_ENABLED=false`다.

## 상태 확인과 수동 실행

```bash
systemctl --user status ticketsignal --no-pager
systemctl --user list-timers 'ticketsignal-*' --no-pager
systemctl --user --failed --no-pager
cat ~/.local/share/ticketsignal/health.json
journalctl --user -u ticketsignal -u ticketsignal-refresh -u ticketsignal-retry -u ticketsignal-backup -u ticketsignal-health -n 100 --no-pager

systemctl --user start ticketsignal-refresh.service
systemctl --user start ticketsignal-retry.service
systemctl --user start ticketsignal-backup.service
systemctl --user start ticketsignal-health.service
systemctl --user restart ticketsignal.service
```

상태 점검 실패는 `health.json`의 `ok: false`, 작업의 실패 상태 및 journal에 남는다. 다음 성공 시 상태 파일이 갱신된다. 외부 알림 전송은 아직 구성하지 않았다. 전체 수집 명령이 정상 종료해도 일부 예매처가 실패할 수 있으며, health가 이 경우를 별도로 감지한다.

## 백업 검증과 복원

SQLite는 실행 중인 DB를 단순 복사하지 않고 Python의 온라인 backup API로 WAL 내용을 포함해 백업한다. JSON 스냅샷과 함께 SHA-256을 기록하고, 무결성 확인이 성공한 백업만 완료 디렉터리로 전환한다. 백업에 이메일 구독 데이터가 포함될 수 있으므로 소유자 전용 권한을 유지한다. 인증 설정은 포함하지 않는다.

```bash
cd ~/ticketsignal
python3 scripts/backup.py verify ~/.local/share/ticketsignal-backups/<백업이름>
python3 scripts/backup.py restore ~/.local/share/ticketsignal-backups/<백업이름> ~/.local/share/ticketsignal-restored
```

복원 대상은 **존재하지 않는 새 디렉터리**여야 한다. 기존 운영 데이터를 덮어쓰지 않는다. 복원 도구는 체크섬과 SQLite 무결성을 먼저 검사한다. 복원 시험은 별도 경로·포트·메일 비활성화 상태로 수행한다.

실제로 운영 데이터를 되돌릴 때는 타이머와 서비스를 중지하고, 현재 데이터 디렉터리를 다른 이름으로 보존한 다음 검증한 복원 디렉터리를 원래 데이터 경로로 이동한다. 고정 경로를 사용하는 예약 작업 때문에 임의로 `TICKETSIGNAL_DATA_DIR`만 바꾸지 않는다. 설정과 경로를 확인한 후 서비스와 네 타이머를 다시 시작한다. 복원된 DB에 이전 수집 잠금이 남은 경우 최대 10분의 임대 만료를 기다린다.

현재 백업은 **동일한 미니PC 디스크**에 있으므로 디스크 고장에는 대비하지 못한다. 외장 저장장치나 원격 저장소를 정한 뒤 별도 사본을 추가해야 한다.

## 코드 변경 적용

설정과 운영 데이터는 코드·빌드 디렉터리 밖에 있다. 적용 전 백업을 실행하고, 타이머와 웹 서비스를 잠시 중지한 상태에서 의존성 설치 및 Node 빌드를 완료한다. 테스트를 통과하면 다시 시작하고 API와 상태 점검을 확인한다. `deploy/systemd/`를 수정했다면 설치된 유닛에도 반영하고 `systemctl --user daemon-reload`를 실행한다. 기존 Sites 빌드와 Node 빌드는 명령이 다르므로 미니PC에는 `npm run build:node`를 사용한다.

## 검증 기록 (2026-10-28)

- systemd 유닛 문법 검사 성공, 서비스와 네 타이머 enabled.
- SIGKILL로 메인 프로세스를 종료한 뒤 새 PID로 자동 재실행 및 HTTP 200, 203개 일정 보존 확인.
- 실제 운영 DB 백업 성공. 새 임시 경로로 복원하고 별도 Node 서버에서 HTTP 200, 203개 일정, 최초 수집 정보 조회 확인. 운영 데이터 덮어쓰기 없음.
- 백업 테스트: 열린 WAL DB 내용 보존, 보관 개수 제한, 기존 복원 경로 거부, 변조된 백업 거부 확인.
- 상태 점검 테스트: 정상·오래된 데이터·예매처 실패·서버 접속 실패 구분 확인.
- 상시 서비스 대상 관심 저장 HTTP 검사 7개 통과.
- 전체 수집·재시도·백업·상태 점검은 수동 systemd 실행으로 검증. 20:45:24 KST에 재시도·상태 점검 타이머의 실제 예약 실행도 확인했다. 매일 06시 수집·06시 30분 백업의 예약 실행과 장비 재부팅은 아직 직접 관찰하지 않았다.

외부 공개, 도메인/HTTPS, 이메일 발송, 외부 장애 알림, 다른 장치로의 백업 복제는 후속 단계다.

## Resend 활성화 (2026-10-28)

사용자가 notify@ticket-signal.co.kr 테스트 메일 수신을 확인한 후 Resend를 실제 구독 API에 연결했다. MAIL_MODE=live, SUBSCRIPTIONS_ENABLED=true로 전환하고 매시 정각 KST ticketsignal-alerts.timer를 설치했다. 개인정보 안내의 발송 대행사를 Resend로 변경했다.

발송 시도 예산은 UTC 하루 90회·월 2,700회이며 확인 메일과 알림이 공유한다. 실패·경합도 예산을 소비할 수 있는 보수적 제한이다. 다른 앱이나 Resend 대시보드 발송은 로컬 예산에 포함되지 않는다. 확인 메일 한도 초과는 재신청 안내 오류를 표시한다. 알림은 예산 부족 시 발송 완료 처리하지 않고 다음 실행에서 다시 검토한다. 이미 오픈된 일정은 발송하지 않으므로 장기간 한도 초과 시 알림 누락 가능성이 있다. 매시간 한 번 최대 25건 처리한다. 429는 전달 이력을 해제하고 다음 실행에 재검토하며, 타임아웃 등 전달 여부가 불확실한 실패는 중복 방지를 위해 자동 재전송하지 않는다.

자동 테스트 62개 및 Node HTTP 검사 통과. 실제 테스트 메일 수신은 확인됐으나 새 구독 확인 링크 클릭부터 실제 공연 알림 수신까지의 운영 검증은 별도로 남아 있다.
