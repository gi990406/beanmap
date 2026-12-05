# BEANMAP

## 개발 환경

웹에서는 Kakao Maps JavaScript SDK, Android 앱에서는 Kakao Maps Android SDK로 지도를 표시합니다. Android 카페 검색은 서버가 Kakao Local REST API를 호출해 처리하므로 REST 키를 앱에 포함하지 않습니다. 지도 안 기본 출처 표시는 유지하며, 화면에 별도의 지도 제공처 문구를 반복하지 않습니다. 점주가 작성하는 카페 소개, 영업 정보, 메뉴, 원두와 카페 연결은 MySQL에 저장하고, 방문 손님의 최근 혼잡도 제보를 공유합니다.

### 시작하기

1. `.env.example`을 `.env`로 복사하고 DB 비밀번호, 관리자 아이디·이메일·비밀번호, Kakao JavaScript 키와 REST 키를 채웁니다. 관리자 아이디는 3~64자의 영문 소문자, 숫자, 점, 밑줄, 하이픈을 사용할 수 있습니다. 관리자 비밀번호는 길이나 특수문자 제한 없이 설정할 수 있으며 비워 둘 수 없습니다.
2. MySQL, API, 고객 웹을 시작합니다.

   ```sh
   docker compose up --build -d
   ```

고객 화면은 `http://localhost:5173`, 점주 페이지는 `http://localhost:5173/owner`, 관리자 페이지는 `http://localhost:5173/admin`에서 확인할 수 있습니다. API 상태는 `http://localhost:8787/api/health`에서 확인합니다. Kakao SDK 도메인과 API의 `WEB_ORIGIN`을 이 주소와 맞춰야 합니다. 관리자는 `.env`의 `ADMIN_ID`와 `ADMIN_PASSWORD`로 로그인하며, 이메일은 계정 연락처로 보관합니다. 처음 API가 시작될 때 `.env`의 `ADMIN_EMAIL`과 `ADMIN_PASSWORD`로 관리자 계정을 만듭니다. 계정이 이미 있으면 `ADMIN_ID`는 설정값으로 갱신하고 비밀번호는 덮어쓰지 않습니다. 기본 예시 아이디는 `admin`이며 실제 운영 전 `.env`에서 변경하세요.

유틸리티 테스트는 `npm test`로 실행합니다.

### Android 앱

Android 앱은 `android/`의 Kotlin + Jetpack Compose 프로젝트이며 고객용 5개 탭을 제공합니다. Android Studio에서 `android/` 폴더를 열고 JDK 17과 Gradle 9.6.0을 사용하도록 설정한 뒤 Gradle sync를 실행합니다. 이 저장소에는 Gradle Wrapper가 포함되어 있지 않습니다. 로컬 개발은 Android Emulator에서 `10.0.2.2:8787`을 BEANMAP API 주소로 사용합니다.

실제 기기나 배포용 빌드에서는 사용자 Gradle 설정 파일(`~/.gradle/gradle.properties`)에 다음 값을 넣습니다. API 주소는 `/api`까지 포함해야 합니다.

```properties
beanmapApiBaseUrl=https://YOUR_DOMAIN/api
kakaoNativeAppKey=YOUR_NATIVE_APP_KEY
```

`KAKAO_NATIVE_APP_KEY` 환경 변수로 네이티브 키를 전달해도 됩니다. Kakao Developers에서 패키지 이름 `com.beanmap.android`와 개발/배포 서명 인증서의 키 해시를 등록해야 네이티브 지도가 표시됩니다. 서버의 `.env`에는 `KAKAO_REST_API_KEY`를 설정하고 API를 재시작합니다. 장소 검색용 REST 키는 Android 앱에 넣지 않습니다. API가 앱과 다른 도메인에 있다면 HTTPS를 사용하세요.

## 단일 서버 운영 배포

운영 환경은 Ubuntu 서버 한 대에서 Docker Compose로 웹, API, MySQL, HTTPS 프록시를 함께 실행합니다. MySQL 데이터는 서버의 Docker 볼륨에 보관하고 외부 포트를 열지 않습니다. 공개되는 포트는 Caddy의 HTTP/HTTPS뿐입니다. 서버를 새로 준비한다면 Ubuntu LTS를 설치하고, Docker의 [Ubuntu Engine 설치 안내](https://docs.docker.com/engine/install/ubuntu/)에 따라 Docker Engine과 Compose 플러그인을 설치합니다.

1. 도메인의 A 레코드를 서버 공인 IP로 지정합니다. AAAA 레코드는 서버에서 IPv6 연결을 실제로 제공할 때만 추가합니다. 클라우드 방화벽에는 SSH와 TCP 80·443을 허용하고, SSH는 가능한 한 관리자 IP로 제한합니다. UDP 443은 HTTP/3용 선택 항목입니다. 서버에 UFW를 쓴다면 Docker 포트 공개가 일반 UFW 규칙을 우회할 수 있으므로 [Docker 방화벽 안내](https://docs.docker.com/engine/install/ubuntu/#firewall-limitations)도 확인합니다.
2. 저장소를 서버에 가져온 다음 운영 환경 파일을 만들고 권한을 제한합니다. 저장소 URL은 해당 Git 원격 주소로 바꿉니다.

   ```sh
   git clone <저장소-URL> beanmap
   cd beanmap
   ```

   ```sh
   cp .env.production.example .env.production
   chmod 600 .env.production
   openssl rand -base64 32
   nano .env.production
   ```

   `.env.production`에서 도메인, Kakao JavaScript 키, DB 사용자·비밀번호, 관리자 아이디·이메일·비밀번호를 실제 값으로 바꿉니다. `openssl rand -base64 32`를 비밀번호마다 새로 실행해 DB 사용자와 root 암호를 다르게 설정하고, 관리자 비밀번호도 고유하고 충분히 길게 설정합니다. 관리자 계정이 최초로 만들어질 때 이 비밀번호를 사용하며, 이후 재시작으로 기존 계정 비밀번호를 바꾸지는 않습니다. Kakao Developers에서 JavaScript 키의 허용 도메인을 운영 도메인으로 제한합니다.
3. 설정을 확인한 뒤 전체 서비스를 빌드하고 시작합니다.

   ```sh
   docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
   docker compose --env-file .env.production -f docker-compose.prod.yml ps
   ```

   Caddy는 도메인 DNS와 외부 TCP 80·443이 준비되면 인증서를 발급하고 갱신합니다. [Caddy 자동 HTTPS 안내](https://caddyserver.com/docs/automatic-https)를 참고하세요. 웹과 API는 같은 도메인으로 제공되며 고객 화면, `/owner`, `/admin`, `/api/health` 경로를 사용합니다. API와 MySQL의 호스트 포트는 공개하지 않습니다.
4. 배포 후 `https://운영도메인/api/health`에 접속해 `{"status":"ok"}`를 확인합니다. 문제가 있으면 `docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=200 api caddy web db`로 로그를 확인합니다.

### 운영 업데이트와 DB 백업

배포 스크립트가 아직 서버 저장소에 없다면 한 번 `main`을 받아옵니다.

```sh
git pull --ff-only origin main
```

그다음부터는 서버 저장소의 `main` 브랜치에서 아래 명령으로 최신 코드를 반영하고 배포합니다.

```sh
bash ./scripts/deploy.sh
```

스크립트는 실행 중인 자기 파일을 별도 임시 사본으로 보존한 뒤 작업 트리가 깨끗한지 확인하고 `origin/main`을 fast-forward로 반영합니다. 서비스 빌드 후 트래픽을 멈추고 DB 백업을 만든 다음 `server/schema.sql`의 누락 테이블을 보완하고 `server/migrations/*.sql`을 파일명 순서로 적용합니다. 적용한 마이그레이션 파일명은 `beanmap_schema_migrations`에 기록합니다. API·웹·Caddy 헬스체크가 통과하면 배포를 완료합니다. 배포 중 실패하면 이전 코드로 되돌리고, 새 버전 트래픽이 열리기 전이라면 사전 DB 백업도 복원합니다. 명명된 MySQL 볼륨은 유지됩니다.

DB 백업을 만들고 복원할 스크립트는 `scripts/`에 있습니다. 백업에는 회원 정보와 점주가 제출한 문서가 포함될 수 있습니다. 기본 `backups/` 폴더에는 14일분을 보관하며, 폴더 권한은 소유자만 접근하도록 설정됩니다. 서버 장애에 대비해 생성된 파일을 접근이 제한된 암호화 저장소에도 복사하세요.

DB 관리는 서버에서 아래 명령으로 접속합니다. MySQL은 서버 외부에서 직접 접속할 수 없습니다.

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml exec db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql -u"$MYSQL_USER" "$MYSQL_DATABASE"'
```

```sh
./scripts/backup-db.sh
./scripts/restore-db.sh backups/beanmap-YYYYMMDDTHHMMSSZ-random.sql.gz
```

복원 스크립트는 먼저 백업 파일을 검증하고 `RESTORE` 입력을 받은 뒤 Caddy·API·웹을 멈춥니다. 기존 DB의 안전 백업을 별도로 만든 후 모든 기존 테이블과 뷰를 선택한 백업 내용으로 교체하고, 작업 전에 실행 중이던 서비스를 다시 시작합니다. 복원에 실패하면 안전 백업을 재적용하며, 이 복구도 실패하면 API·웹·Caddy를 멈춘 상태로 둡니다. 자동 백업은 root cron에 등록할 수 있습니다. 예를 들어 저장소가 `/opt/beanmap`에 있을 때 매일 오전 3시에 실행하려면 `sudo crontab -e`에 아래 줄을 추가합니다.

```cron
0 3 * * * cd /opt/beanmap && ./scripts/backup-db.sh >> /var/log/beanmap-backup.log 2>&1
```

MySQL 초기 스키마는 새 데이터 볼륨을 처음 만들 때 한 번 적용됩니다. 기존 DB를 가져오는 경우에도 배포 스크립트가 아직 적용되지 않은 마이그레이션을 자동 적용합니다. 운영 서버에서 수동 적용이 필요하면 API와 Caddy를 멈추고 DB 백업을 만든 뒤 `bash ./scripts/apply-migrations.sh`를 실행하세요. 컨테이너를 제거할 때 `docker compose down -v`를 실행하면 DB와 Caddy 인증서 볼륨도 삭제되므로 운영 데이터가 있는 서버에서는 사용하지 마세요.

### 역할과 데이터

- 점주는 공개 승인된 카페의 가로형 배너 광고를 신청할 수 있습니다. JPG·PNG·WebP, 5MB 이하이며 가로 600~12,000px·세로 6,000px 이하, 가로:세로 2:1 이상이어야 합니다. 1200×400px를 권장합니다. 관리자가 승인한 배너만 고객 홈에 광고 표시와 함께 노출되고, 같은 카페의 새 광고를 승인하면 이전 광고는 교체됩니다. 기존 DB에서도 API 시작 시 배너 광고 테이블을 자동으로 준비합니다.
- **고객**은 장소 검색 결과를 보고, BEANMAP에 등록된 카페 소개·영업 정보·원두 연결과 손님의 최근 혼잡도 제보를 함께 확인합니다. 혼잡도는 Kakao 장소 ID로 연결되어 점주가 BEANMAP에 등록하지 않은 카페도 제보와 위치 기반 추정을 받을 수 있습니다.
- 일반 회원은 카페, 카페가 공개한 메뉴, 원두와 콜드브루에 1~5점과 5~1,000자 리뷰를 남길 수 있습니다. 대상별로 회원당 리뷰 하나를 등록하고 수정할 수 있으며, 상세 화면에는 평균 별점과 최근 리뷰 최대 50개가 공개됩니다. 기존 DB에서도 API 시작 시 리뷰 테이블을 자동으로 준비합니다.
- **점주**는 Kakao Place에서 본인 카페를 선택해 관리 권한을 신청합니다. 가입 비밀번호는 8~12자이며 특수문자를 하나 이상 포함해야 합니다. 가입할 때 사업자등록증 이미지(JPG, PNG, WebP) 또는 PDF를 선택 첨부할 수 있으며, 파일은 MySQL에 비공개로 저장됩니다. 관리자는 점주 승인 화면에서 첨부 파일을 다운로드해 확인할 수 있습니다.
- 관리자가 승인하면 점주는 본인 카페의 소개, 영업 정보, 태그, 메뉴와 원두를 관리하고 카페 정보 변경 승인을 요청할 수 있습니다. 메뉴는 이름과 설명을 작성해 저장하면 바로 공개되며, 카페가 아직 공개되지 않았다면 카페 공개 후 고객에게 표시됩니다. 가격과 사진은 선택 입력이고, 사진은 JPG·PNG·WebP 파일을 5MB까지 첨부할 수 있습니다.
- **관리자**는 점주 승인, 점주가 요청한 카페 정보 변경, 배너 광고 승인·반려, 카페·원두 공개 상태, 점주·일반 회원 상태, 결제 기록과 관리자 메모를 관리합니다.
- 주소, 전화번호, 좌표와 Kakao 링크는 Kakao Places 제공 값입니다. 소개, 영업 정보, 메뉴 설명·가격·사진, 맛 노트, 원두 가격은 점주 입력 값입니다.
- Kakao Maps SDK가 지도를 표시하고 지도 안의 기본 출처 표기를 제공합니다. 고객 화면에는 이 기본 표기 외에 지도 제공처 문구를 반복해서 표시하지 않습니다.
- 혼잡도 제보는 로그인한 일반 회원이 카페 반경 100m 안에서 남길 수 있습니다. 웹 브라우저가 위치 정확도 50m 이내인지 확인하며, 좌표는 제보 확인 중에만 쓰고 저장하지 않습니다. 고객은 카페 찾기 화면에서 주변 위치 추정을 직접 켤 수 있습니다. 켜진 동안 화면이 보일 때 브라우저 위치를 기기 안에서 카페와 대조하고, 정확한 좌표 대신 카페 ID와 정확도만 전송합니다. 위치 신호는 메모리에 최대 90초만 유지하며 데이터베이스에는 저장하지 않습니다. 실제 제보가 최근 30분 안에 있으면 제보를 우선하고, 없을 때만 위치 신호를 참고용 추정치로 표시합니다. 위치 신호가 충분하지 않으면 혼잡도를 단정하지 않습니다. 점주는 테이블 수와 테이블당 2명 또는 4명 기준을 설정할 수 있으며, 현장 제보가 이 기준에 도달하면 혼잡으로 표시합니다. 좌석 수는 안내하지 않습니다.
- 일반 회원은 고객 화면의 `마이 BEANMAP`에서 가입할 수 있습니다. 일반 회원 비밀번호는 8~12자이며 영문·숫자·특수문자를 각각 하나 이상 포함해야 합니다. 로그인하면 커피 취향과 카페 분위기를 선택할 수 있고, 선택 정보는 회원 계정에 저장해 카페·원두 추천에 반영합니다. 점주 가입은 카카오 장소를 선택해 관리 권한을 신청하는 방식이며, 관리자 계정은 `.env`로만 초기화합니다.
- 관리자 결제 화면은 `payments` 표에 기록된 거래 내역과 메모를 표시합니다. PG의 거래 수신, 결제 승인, 취소, 환불 연동은 아직 없으므로 실제 결제 처리를 하거나 결제 기록을 생성하지 않습니다.
- 이 저장소에는 실사용 카페나 상품을 시드하지 않습니다. 점주가 등록한 메뉴는 카페가 공개된 상태에서 고객 화면에 바로 표시됩니다. 카페 소개 변경과 원두 정보는 기존 관리자 검토 절차를 따릅니다.

### API 요약

- GET /api/banners: 공개 승인된 배너와 카페 정보
- GET /api/health: API와 DB 연결 상태
- GET /api/owner/banner-ads, POST /api/owner/cafes/:id/banner-ads: 점주 배너 광고 조회·신청
- GET /api/admin/banner-ads, PATCH /api/admin/banner-ads/:id: 관리자 배너 광고 검토·승인·반려
- `GET /api/auth/me`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/register`, `POST /api/auth/register-owner`
- `GET /api/my/preferences`, `PATCH /api/my/preferences`: 일반 회원 취향 조회·저장
- `GET /api/reviews?targetType=cafe|bean|menu&targetId=...`, `POST /api/reviews`: 공개 리뷰 조회, 로그인한 일반 회원 리뷰 등록·수정
- `GET /api/cafes`, `GET /api/cafes/by-place?placeIds=...`, `GET /api/cafes/:id`, `GET /api/beans`, `GET /api/beans/:id`
- `POST /api/reservations`, `GET /api/my/reservations`, `PATCH /api/my/reservations/:id`: 예약 생성·조회·취소
- `GET /api/places/search?query=...`: Android 앱의 Kakao 카페 장소 검색 프록시
- `GET /api/crowd/status?placeIds=...`, `POST /api/crowd/reports`, `POST /api/crowd/presence`
- `/api/owner/*`: 로그인한 점주의 카페·메뉴·원두·예약 관리
- `GET /api/admin/overview`, `GET /api/admin/payments`, `PATCH /api/admin/payments/:id`: 관리자 개요·결제 기록 관리
- `/api/admin/*`: 관리자 전용 회원·점주 요청·카페·원두·배너 관리

브라우저의 세션 쿠키는 HTTP 개발 환경에서 `COOKIE_SECURE=false`를 사용합니다. HTTPS 배포에서는 `COOKIE_SECURE=true`와 해당 배포 도메인의 `WEB_ORIGIN`을 설정해야 합니다. 로컬 개발에서는 Docker Compose가 API, 데이터베이스, 고객 Vite 앱을 함께 실행합니다.

MySQL 초기 스키마는 새 데이터 볼륨을 만들 때 한 번 적용됩니다. 배포 스크립트는 기존 볼륨에도 `server/schema.sql`의 누락 테이블을 보완한 뒤 `server/migrations/`을 순서대로 적용합니다. 마이그레이션은 카페 정보 변경, 메뉴, 혼잡도, 결제 테이블과 원두 설명 컬럼 타입을 관리합니다. [결제 테이블·원두 설명 마이그레이션](server/migrations/20261205-payments-bean-description.sql)을 포함한 SQL 마이그레이션은 적용 이력 테이블에 기록됩니다. API 시작 시에도 결제 테이블을 확인하고 레거시 원두 설명 컬럼을 초기 스키마의 `TEXT` 타입으로 맞춥니다.

## Kakao Places 설정

Kakao Developers에서 JavaScript 키를 발급하고 SDK 허용 도메인에 개발 주소와 배포 도메인을 등록합니다. 키는 `.env`의 `VITE_KAKAO_MAP_KEY`에 넣고 Vite를 다시 시작합니다. 브라우저에 노출되는 JavaScript 키이므로 Kakao Developers에서 허용 도메인을 제한해 주세요.
