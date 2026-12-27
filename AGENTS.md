# Specitect 작업 인계

문법이 정해진 명세를 입력받아 시스템 아키텍처를 그리는 라이브러리. 이 문서가 시작점이다.

## 현재 상태 (2026-12-27)

- 동작함: 명세 파싱과 검증, 레이아웃, SVG 렌더링, CSS 테마, AWS·Kubernetes 아이콘 팩, CLI, LLM용 가이드
- 검사: 테스트 69개, 타입 검사, 빌드 모두 통과
- 아직 없음: npm 배포, 공개 저장소(원격 없음), PNG 출력, 웹 에디터, 자체 아이콘 세트
- 다음 할 일: [docs/ROADMAP.md](docs/ROADMAP.md)

## 명령

```sh
pnpm install
pnpm typecheck && pnpm test && pnpm build    # 변경 후 항상 실행
pnpm specitect <명령>                         # 소스에서 바로 CLI 실행 (빌드 불필요)
pnpm examples                                 # examples/out 다시 생성
```

Node 22.18 이상이 필요하다. 소스의 `.ts`를 Node가 직접 실행하므로, enum처럼 타입만 지워서는 실행할 수 없는 문법은 쓰지 않는다.

## 구조

```
packages/specitect/src   코어와 CLI (schema → parse → layout → render, theme, icons, guide, cli)
packages/specitect/test  테스트
packages/icons-aws       AWS 아이콘 팩 (CC-BY-ND 2.0, 원본 수정 금지)
packages/icons-k8s       Kubernetes 아이콘 팩
examples                 예제 명세, 예제 테마, 렌더링 결과(out)
docs                     문서
```

## 문서

| 문서 | 내용 |
|---|---|
| [docs/DECISIONS.md](docs/DECISIONS.md) | 확정된 요구사항, 설계 결정, 미결정 사항. **먼저 읽을 것** |
| [docs/SPEC_FORMAT.md](docs/SPEC_FORMAT.md) | 명세 포맷과 검증 규칙 |
| [docs/THEMING.md](docs/THEMING.md) | 테마 변수, 클래스, 크기 조절. 사용자 CSS가 의존하는 공개 API |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 처리 단계와 모듈 |
| [docs/ASSETS.md](docs/ASSETS.md) | 아이콘 출처와 라이선스 조건 |
| [docs/PRIOR_ART.md](docs/PRIOR_ART.md) | 비슷한 도구에서 참고한 점 |
| [docs/ROADMAP.md](docs/ROADMAP.md) | 남은 작업 |

## 작업 원칙

1. DECISIONS.md의 "사용자 요구사항"은 지킨다. "설계 결정"은 근거가 있으면 바꾸고 문서도 갱신한다.
2. 명세에는 의미만 쓴다. 좌표, 픽셀 크기, 색상, 글꼴은 명세에 넣지 않는다. 크기는 `size`(sm, md, lg)와 테마 변수로 조절한다.
3. 같은 명세와 테마는 항상 같은 결과를 낸다.
4. 검증 오류에는 위치, 원인, 고치는 방법을 담는다. LLM이 오류만 보고 고칠 수 있어야 한다.
5. 포맷을 바꾸면 `schema.ts`, `guide.ts`, SPEC_FORMAT.md, 예제를 함께 갱신한다. 가이드가 스키마와 어긋나면 `guide.test.ts`가 실패한다.
6. 테마 변수와 클래스 이름은 공개 API다. 바꾸면 THEMING.md를 갱신하고 호환성 영향을 적는다.
7. 아이콘은 ASSETS.md에 적힌 출처와 조건대로만 넣는다. AWS 아이콘은 수정하지 않는다.
8. 커밋, npm 배포, 공개 저장소 생성은 사용자가 요청할 때만 한다.

## 그림 확인 방법

테스트는 겹침과 넘침을 기하학적으로 검사하지만 보기 좋은지는 판단하지 못한다. 레이아웃이나 테마를 바꾸면 눈으로 확인한다.

```sh
pnpm specitect render examples/web-3tier.specitect.yaml -o /tmp/a.svg
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --window-size=1302,447 --screenshot=/tmp/a.png file:///tmp/a.svg
```

`--window-size`에는 render가 출력한 크기를 넣는다.
