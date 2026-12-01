# BEANMAP

## 개발 환경

카페 위치는 Kakao Places에서 검색합니다. 점주가 작성하는 카페 소개, 영업 정보, 원두와 카페 연결은 MySQL에 저장합니다. 관리자와 점주 계정은 역할을 구분하며, 점주 권한은 관리자가 승인한 카페에서만 활성화됩니다.

### 시작하기

1. `.env.example`을 `.env`로 복사하고 DB 비밀번호, 관리자 이메일·비밀번호, Kakao JavaScript 키를 채웁니다. 관리자 비밀번호는 12자 이상으로 설정합니다.
2. MySQL과 API를 시작합니다.

   ```sh
   docker compose up --build -d
   ```

3. 고객 웹을 실행합니다.

   ```sh
   npm install
   npm run dev
   ```

고객 화면은 `http://localhost:5173`, API 상태는 `http://localhost:8787/api/health`에서 확인할 수 있습니다. Kakao SDK 도메인과 API의 `WEB_ORIGIN`을 이 주소와 맞춰야 합니다. 처음 API가 시작될 때 `.env`의 `ADMIN_EMAIL`과 `ADMIN_PASSWORD`로 관리자 계정을 만듭니다. 계정이 이미 있으면 비밀번호를 덮어쓰지 않습니다.

### 역할과 데이터

- **고객**은 카카오 장소 검색 결과를 보고, BEANMAP에 등록된 카페 소개·영업 정보·원두 연결을 함께 확인합니다.
- **점주**는 Kakao Place에서 본인 카페를 선택해 관리 권한을 신청합니다. 관리자가 승인하면 본인 카페의 소개, 영업 정보, 태그와 원두를 관리할 수 있습니다.
- **관리자**는 점주 승인, 카페·원두 공개 상태, 점주·일반 회원 상태, 결제 기록과 관리자 메모를 관리합니다.
- 주소, 전화번호, 좌표와 Kakao 링크는 Kakao Places 제공 값입니다. 소개, 영업 정보, 맛 노트, 원두 가격은 점주 입력 값입니다.
- 실제 결제사 연동은 아직 설정되지 않았습니다. `payments` 표와 관리자 조회 API가 마련되어 있으며, 결제 승인·취소·환불은 PG 연동 후에만 처리할 수 있습니다.
- 이 저장소에는 실사용 카페나 상품을 시드하지 않습니다. 점주가 등록하고 관리자가 승인한 정보만 고객 화면에 공개됩니다.

### API 요약

- `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/register-owner`
- `GET /api/cafes/by-place?placeIds=...`, `GET /api/cafes/:id`, `GET /api/beans`
- `/api/owner/*`: 로그인한 점주의 카페·원두 관리
- `/api/admin/*`: 관리자 전용 회원·점주 요청·카페·원두·결제 관리

브라우저의 세션 쿠키는 HTTP 개발 환경에서 `COOKIE_SECURE=false`를 사용합니다. HTTPS 배포에서는 `COOKIE_SECURE=true`와 해당 배포 도메인의 `WEB_ORIGIN`을 설정해야 합니다. API와 데이터베이스는 Docker Compose로 실행하고, 고객 Vite 앱은 개발 중 호스트에서 실행합니다.

MySQL 초기 스키마는 새 데이터 볼륨을 만들 때 한 번 적용됩니다. 스키마 변경은 마이그레이션으로 관리해야 합니다.

## Kakao Places 설정

Kakao Developers에서 JavaScript 키를 발급하고 SDK 허용 도메인에 개발 주소와 배포 도메인을 등록합니다. 키는 `.env`의 `VITE_KAKAO_MAP_KEY`에 넣고 Vite를 다시 시작합니다. 브라우저에 노출되는 JavaScript 키이므로 Kakao Developers에서 허용 도메인을 제한해 주세요.
