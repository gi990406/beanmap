# BEANMAP

## 개발 환경

지도와 카페 장소 검색은 Kakao Maps JavaScript SDK를 사용합니다. 지도 안 기본 출처 표시는 유지하며, 화면에 별도의 지도 제공처 문구를 반복하지 않습니다. 점주가 작성하는 카페 소개, 영업 정보, 원두와 카페 연결은 MySQL에 저장하고, 방문 손님의 최근 혼잡도 제보를 공유합니다.

### 시작하기

1. `.env.example`을 `.env`로 복사하고 DB 비밀번호, 관리자 아이디·이메일·비밀번호, Kakao JavaScript 키를 채웁니다. 관리자 아이디는 3~64자의 영문 소문자, 숫자, 점, 밑줄, 하이픈을 사용할 수 있습니다. 관리자 비밀번호는 길이나 특수문자 제한 없이 설정할 수 있으며 비워 둘 수 없습니다.
2. MySQL과 API를 시작합니다.

   ```sh
   docker compose up --build -d
   ```

3. 고객 웹을 실행합니다.

   ```sh
   npm install
   npm run dev
   ```

고객 화면은 `http://localhost:5173`, 점주 페이지는 `http://localhost:5173/owner`, 관리자 페이지는 `http://localhost:5173/admin`에서 확인할 수 있습니다. API 상태는 `http://localhost:8787/api/health`에서 확인합니다. Kakao SDK 도메인과 API의 `WEB_ORIGIN`을 이 주소와 맞춰야 합니다. 관리자는 `.env`의 `ADMIN_ID`와 `ADMIN_PASSWORD`로 로그인하며, 이메일은 계정 연락처로 보관합니다. 처음 API가 시작될 때 `.env`의 `ADMIN_EMAIL`과 `ADMIN_PASSWORD`로 관리자 계정을 만듭니다. 계정이 이미 있으면 `ADMIN_ID`는 설정값으로 갱신하고 비밀번호는 덮어쓰지 않습니다. 기본 예시 아이디는 `admin`이며 실제 운영 전 `.env`에서 변경하세요.

### 역할과 데이터

- **고객**은 장소 검색 결과를 보고, BEANMAP에 등록된 카페 소개·영업 정보·원두 연결과 손님의 최근 혼잡도 제보를 함께 확인합니다. 혼잡도는 Kakao 장소 ID로 연결되어 점주가 BEANMAP에 등록하지 않은 카페도 제보와 위치 기반 추정을 받을 수 있습니다.
- **점주**는 Kakao Place에서 본인 카페를 선택해 관리 권한을 신청합니다. 가입 비밀번호는 8~12자이며 특수문자를 하나 이상 포함해야 합니다. 가입할 때 사업자등록증 이미지(JPG, PNG, WebP) 또는 PDF를 선택 첨부할 수 있으며, 파일은 MySQL에 비공개로 저장됩니다. 관리자는 점주 승인 화면에서 첨부 파일을 다운로드해 확인할 수 있습니다.
- 관리자가 승인하면 점주는 본인 카페의 소개, 영업 정보, 태그와 원두를 관리하고 카페 정보 변경 승인을 요청할 수 있습니다.
- **관리자**는 점주 승인, 점주가 요청한 카페 정보 변경, 카페·원두 공개 상태, 점주·일반 회원 상태, 결제 기록과 관리자 메모를 관리합니다.
- 주소, 전화번호, 좌표와 Kakao 링크는 Kakao Places 제공 값입니다. 소개, 영업 정보, 맛 노트, 원두 가격은 점주 입력 값입니다.
- Kakao Maps SDK가 지도를 표시하고 지도 안의 기본 출처 표기를 제공합니다. 고객 화면에는 이 기본 표기 외에 지도 제공처 문구를 반복해서 표시하지 않습니다.
- 혼잡도 제보는 로그인한 일반 회원이 카페 반경 100m 안에서 남길 수 있습니다. 웹 브라우저가 위치 정확도 50m 이내인지 확인하며, 좌표는 제보 확인 중에만 쓰고 저장하지 않습니다. 고객은 카페 찾기 화면에서 주변 위치 추정을 직접 켤 수 있습니다. 켜진 동안 화면이 보일 때 브라우저 위치를 기기 안에서 카페와 대조하고, 정확한 좌표 대신 카페 ID와 정확도만 전송합니다. 위치 신호는 메모리에 최대 90초만 유지하며 데이터베이스에는 저장하지 않습니다. 실제 제보가 최근 30분 안에 있으면 제보를 우선하고, 없을 때만 위치 신호를 참고용 추정치로 표시합니다. 위치 신호가 충분하지 않으면 혼잡도를 단정하지 않습니다. 점주는 테이블 수와 테이블당 2명 또는 4명 기준을 설정할 수 있으며, 현장 제보가 이 기준에 도달하면 혼잡으로 표시합니다. 좌석 수는 안내하지 않습니다.
- 일반 회원은 고객 화면의 `마이 BEANMAP`에서 가입할 수 있습니다. 점주 가입은 카카오 장소를 선택해 관리 권한을 신청하는 방식이며, 관리자 계정은 `.env`로만 초기화합니다.
- 관리자 결제 화면은 `payments` 표에 기록된 거래 내역과 메모를 표시합니다. PG의 거래 수신, 결제 승인, 취소, 환불 연동은 아직 없으므로 실제 결제 처리를 하거나 결제 기록을 생성하지 않습니다.
- 이 저장소에는 실사용 카페나 상품을 시드하지 않습니다. 점주가 등록하고 관리자가 승인한 정보만 고객 화면에 공개됩니다.

### API 요약

- `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/register-owner`
- `GET /api/cafes/by-place?placeIds=...`, `GET /api/cafes/:id`, `GET /api/beans`
- `GET /api/crowd/status?placeIds=...`, `POST /api/crowd/reports`, `POST /api/crowd/presence`
- `/api/owner/*`: 로그인한 점주의 카페·원두 관리
- `/api/admin/*`: 관리자 전용 회원·점주 요청·카페·원두·결제 관리

브라우저의 세션 쿠키는 HTTP 개발 환경에서 `COOKIE_SECURE=false`를 사용합니다. HTTPS 배포에서는 `COOKIE_SECURE=true`와 해당 배포 도메인의 `WEB_ORIGIN`을 설정해야 합니다. API와 데이터베이스는 Docker Compose로 실행하고, 고객 Vite 앱은 개발 중 호스트에서 실행합니다.

MySQL 초기 스키마는 새 데이터 볼륨을 만들 때 한 번 적용됩니다. 기존 볼륨은 API 시작 시 관리자 아이디 컬럼·인덱스, 손님 혼잡도 제보 테이블과 위치 확인 표시, 카페 혼잡도 설정 컬럼을 자동으로 준비합니다. 카페 정보 변경 요청 테이블이 아직 없는 기존 볼륨에는 [마이그레이션 SQL](server/migrations/20261202-cafe-profile-changes.sql)을 적용하세요.

```sh
docker compose exec -T db sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' < server/migrations/20261202-cafe-profile-changes.sql
```

## Kakao Places 설정

Kakao Developers에서 JavaScript 키를 발급하고 SDK 허용 도메인에 개발 주소와 배포 도메인을 등록합니다. 키는 `.env`의 `VITE_KAKAO_MAP_KEY`에 넣고 Vite를 다시 시작합니다. 브라우저에 노출되는 JavaScript 키이므로 Kakao Developers에서 허용 도메인을 제한해 주세요.
