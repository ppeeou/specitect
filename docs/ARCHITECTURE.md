# 구조

```
YAML/JSON ─ parse ─▶ Spec ─ computeLayout ─▶ Layout ─ toSvg ─▶ SVG
              │               ▲     ▲                    ▲
          diagnostics     Tokens   icons               CSS
                              └──── Theme ───────────────┘
```

## 패키지

| 패키지 | 역할 | 라이선스 |
|---|---|---|
| `specitect` | 코어 API와 CLI | MIT |
| `@specitect/icons-aws` | AWS 아이콘 팩 | 아이콘 CC-BY-ND 2.0, 코드 MIT |
| `@specitect/icons-k8s` | Kubernetes 아이콘 팩 | 아이콘 Apache-2.0 또는 CC-BY-4.0, 코드 MIT |

코어는 아이콘 팩에 의존하지 않는다. 팩이 없으면 라벨만 있는 상자로 그린다. 팩은 데이터만 내보내고 코어를 가져오지 않는다.

## 모듈 (`packages/specitect/src`)

| 파일 | 역할 |
|---|---|
| `schema.ts` | zod 스키마, 타입, JSON Schema. 포맷의 원본 |
| `parse.ts` | YAML 파싱, 구조 검증, 참조·순환·중복 검사, 아이콘 검사. 위치와 힌트가 있는 진단 생성 |
| `diagnostics.ts` | 진단 타입, 사람이 읽는 출력, 비슷한 이름 찾기 |
| `theme.ts` | 기본 CSS, 테마 겹치기, CSS에서 변수 읽기, 변수 풀어쓰기 |
| `measure.ts` | 글자 폭 추정과 줄바꿈 |
| `layout.ts` | 노드와 그룹 크기 계산, ELK 실행, 좌표 수집 |
| `render.ts` | 레이아웃을 SVG 문자열로 |
| `icons.ts` | 아이콘 팩(Iconify JSON, SVG), 검색, 별칭 |
| `guide.ts` | LLM용 작성 가이드 |
| `node.ts` | 파일 시스템이 필요한 것: 아이콘 폴더, 설치된 팩, 테마 파일 |
| `cli.ts` | 명령줄 |
| `index.ts` | 브라우저에서도 쓸 수 있는 공개 API. 파일 시스템을 쓰지 않는다 |

## API

```ts
parse(source: string, options?: { icons?: IconRegistry }): { spec?: Spec; diagnostics: Diagnostic[] }
render(spec: Spec, options?: RenderOptions): Promise<{ svg, width, height, layout, diagnostics }>
buildTheme(input?: { layers?: string[]; vars?: Record<string, string> }): Theme
```

`render`의 `layout`에는 모든 요소의 좌표가 있어, 그림을 보지 못하는 에이전트나 테스트가 배치를 검사할 수 있다.

## CLI

```
specitect guide | schema | theme [name]
specitect validate <file...> [--json] [--strict]
specitect render <file...> [-o file | --out-dir dir] [--theme name|file]... [--set var=value]...
                           [--scale n] [--fluid] [--flatten] [--json] [--strict]
specitect icons [query] [--json] [--limit n]
공통: --icons <dir>=<prefix>, --no-default-icons, 파일 자리에 "-"를 쓰면 표준 입력
종료 코드: 0 정상, 1 명세에 문제 있음, 2 잘못된 사용
```

## 크기와 레이아웃

레이아웃은 그리기 전에 모든 요소의 크기를 알아야 한다. 그래서 다음과 같이 나눈다.

- 테마의 `.specitect` 블록에 있는 크기 변수를 `theme.ts`가 읽어 `Tokens`로 만든다.
- `layout.ts`가 토큰으로 노드 크기를 계산하고 ELK로 배치한다.
- `render.ts`가 위치, 크기, 글자 크기를 SVG 속성으로 쓴다. CSS는 색과 선만 맡는다.

CSS 규칙에서 `font-size`를 직접 바꾸면 레이아웃이 알 수 없어 글자가 넘친다. 이 경우 `theme-font-size` 경고를 낸다.

## 알아둘 점

- **글자 폭은 추정값이다.** DOM 없이 문자 종류별 평균 폭으로 계산한다(`measure.ts`). 한글은 1em으로 본다. 폭이 특이한 글꼴은 `--sp-text-width-factor`로 보정한다.
- **ELK 간격 옵션은 상속되지 않는다.** 그룹마다 같은 옵션을 다시 넣는다.
- **연결선 라벨은 선 위로 옮긴다.** ELK가 라벨 자리를 선 옆에 잡아주면, 가장 가까운 직선 구간 위로 옮긴다(`snapToLine`).
- **순서가 결과에 반영된다.** `considerModelOrder`로 명세의 순서를 따른다.
- **보안:** 명세의 글자는 모두 이스케이프한다. 아이콘은 `<image>`로 넣어 안의 스크립트가 실행되지 않는다. 테마 CSS는 CDATA로 감싼다.
- **한 페이지에 테마가 다른 그림 여러 개:** 모든 규칙이 `.specitect`로 시작하므로, 인라인으로 넣으면 서로 영향을 준다. `<img>`로 넣으면 문제없다. 아직 해결하지 않았다.
