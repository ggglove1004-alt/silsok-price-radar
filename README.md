# 실속한컷 특가 레이더 (1단계 초안)

서버·DB 없이 정적 파일 + GitHub Actions + 공식 API 로 도는 가격 추적 PWA.

## 실행 (Node 22 이상, 설치할 패키지 없음)
    npm run sample   # 샘플 데이터 생성 (실데이터가 있으면 거부)
    npm run serve    # http://localhost:4173
    npm test

## 구조
    site/            배포되는 폴더 (화면, PWA, data/)
    scripts/         update.mjs(수집), providers/(API 어댑터), sample.mjs, seeds.mjs, icons.mjs, serve.mjs
    data/seeds.json  추적 품목 100개 (seeds.mjs 를 다시 돌리면 덮어씀)

## 데이터 스키마
- `site/data/products.json`: `{mode:'sample'|'live', updatedAt, items:[{id, name, category, offers:{<coupang|naver|aliexpress>:{productId, title, price, originalPrice?, image, url, label, affiliate, updatedAt, min30, avg30, isLowest, discountRate, discountBasis:'list'|'avg30'}}}]}`
- `site/data/history.json`: `{"<품목id>:<제공처>": [["YYYY-MM-DD(KST)", 가격], ...]}` (최대 180일)
- `data/state.json`: 제공처별 다음에 조회할 시드 위치

할인율: API 가 정가를 주면 정가 대비, 안 주면 30일 평균 대비(화면에 구분 표시).
최저가 뱃지: 이력이 7일 이상이고 가격 변동이 있을 때만.

## API 역할
| 제공처 | 역할 | 제휴 링크 | 1회 최대 호출(환경변수) |
|---|---|---|---|
| 쿠팡 파트너스 | 가격 + 구매 링크 | 있음 | 10 (`COUPANG_MAX_CALLS`) |
| 알리 어필리에이트 | 가격 + 구매 링크 | 있음 | 120 (`ALIEXPRESS_MAX_CALLS`) |
| 네이버 쇼핑 검색 | 가격 참고 | 없음 | 300 (`NAVER_MAX_CALLS`) |

호출 한도 때문에 시드를 돌아가며 조회한다. 쿠팡은 10개씩 하루 4번이면 100품목 한 바퀴에 약 2.5일.

## 키 넣는 방법
1. 저장소 Settings → Secrets and variables → Actions → New repository secret
2. 이름: `COUPANG_ACCESS_KEY`, `COUPANG_SECRET_KEY`, `ALIEXPRESS_APP_KEY`, `ALIEXPRESS_APP_SECRET`, `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`
3. Variables 탭: `ALIEXPRESS_TRACKING_ID` (비밀 아님)
4. Actions → update-prices → Run workflow

발급처: partners.coupang.com (파트너스 API), openservice.aliexpress.com (어필리에이트 API), developers.naver.com (애플리케이션 등록 → 검색)

## 배포 (승인 뒤)
공개 저장소 생성 → 푸시 → Settings → Pages → Source 를 **GitHub Actions** 로.
(Actions 의 GITHUB_TOKEN 커밋은 브랜치 방식 Pages 를 다시 빌드하지 않아서 이 방식을 씀)

## 주의
- 저장소 활동이 60일 없으면 예약 워크플로우가 꺼진다. 가격 갱신 커밋이 활동이 되지만, 키가 없으면 커밋이 없다.
- **실제 키로 호출해 본 적 없음.** 어댑터는 공개 문서 형식을 기억해 작성했다. 키 발급 후 첫 실행 로그를 확인할 것.
- 배포 전 확인: 각 API 약관의 가격 저장·공개 표시 허용 범위, 쿠팡 API 발급 조건(최종 승인 필요 여부)과 호출 한도.
- 검색 결과 기반이라 상품이 검색에서 사라지면 다른 상품으로 바뀌고 이력을 새로 시작한다.
