# setup이 하는 일

`npm ci` 이후 `npm run setup`을 실행합니다. Node 내장 모듈만 사용하며 경로는 스크립트 위치를 기준으로 해석합니다.

1. `npm run build`를 실행합니다. 기존 `dist/server/.dev.vars`는 메모리에 보관했다가 빌드 후 복원합니다(빌드 실패 시에도 복원).
2. 설정 파일이 없으면 `.env.example`을 복사합니다. 기본값은 메일 비활성입니다.
3. 아래 0000~0002의 CREATE TABLE/INDEX에 `IF NOT EXISTS`를 붙인 임시 SQL을 실행합니다. 기존 행은 변경하지 않으며, 수동 설치한 DB와 부분 적용 후 재시도도 지원합니다. 현재 생성문 이외의 SQL은 오류로 중단합니다. 기존 스키마를 변경하거나 검증하는 도구는 아닙니다.
4. 임시 SQL은 성공·실패 시 삭제합니다. DB는 `.wrangler/state`에 유지합니다. 실패하면 단계·원인·종료 코드를 출력하고 후속 단계를 중단합니다.

`drizzle/0003_analytics.sql`, `drizzle/0004_business_analytics.sql`은 Node 런타임 전용이므로 제외합니다. Node 런타임은 시작할 때 모든 SQL을 자동 적용합니다. 서버를 종료한 상태에서 setup을 실행하세요.

## 기존 수동 명령 (참고용)

새 로컬 DB에 한 번만 실행하는 기존 절차입니다. 반복 실행에는 위 setup을 사용하세요. `cp`는 POSIX 셸 명령이며 setup은 Windows에서도 Node 파일 API로 복사합니다.

```bash
npm run build
cp .env.example dist/server/.dev.vars
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_lucky_scrambler.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_perpetual_pretty_boy.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_rapid_felicia_hardy.sql
```

`npm run build` 출력의 `vinext start` 대신 `npm start -- --port 4173`으로 시작합니다. 설정은 `dist/server/.dev.vars`, 로컬 상태는 `.wrangler/state`입니다. 로컬 DB를 초기화하려면 서버를 종료하고 해당 상태 디렉터리를 삭제한 뒤 setup을 실행합니다. 삭제한 데이터는 백업 없이는 복구되지 않습니다.
