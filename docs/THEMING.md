# 테마와 크기 조절

테마는 CSS 파일 하나다. 기본 테마 위에 겹쳐 쓰므로 바꿀 것만 적으면 된다.

```sh
specitect theme > company.css          # 기본 테마 전체를 시작점으로
specitect render a.specitect.yaml --theme company.css
specitect render a.specitect.yaml --theme dark --theme company.css   # 여러 개를 겹침. 뒤의 것이 우선
specitect render a.specitect.yaml --set sp-font-size=16px            # 변수 하나만 변경
```

예시는 [examples/themes/acme.css](../examples/themes/acme.css), 결과는 [examples/out/web-3tier.acme.svg](../examples/out/web-3tier.acme.svg).

아래의 변수 이름, 클래스 이름, 속성 이름은 사용자 CSS가 의존하는 공개 API다.

## 크기 변수

`.specitect { ... }` 블록에 적는다. 값은 px 또는 단위 없는 숫자다. 이 변수를 바꾸면 **배치를 다시 계산**하므로 겹치거나 넘치지 않는다.

| 변수 | 기본값 | 설명 |
|---|---|---|
| `--sp-font-size` | 14px | 노드 라벨 |
| `--sp-title-font-size` | 20px | 제목 |
| `--sp-group-font-size` | 13px | 그룹 라벨 |
| `--sp-edge-font-size` | 12px | 연결선 라벨 |
| `--sp-line-height` | 1.35 | 줄 높이 배수 |
| `--sp-text-width-factor` | 1 | 글자 폭 보정. 넓은 글꼴이면 1보다 크게 |
| `--sp-icon-size` | 48px | 노드 아이콘 |
| `--sp-group-icon-size` | 20px | 그룹 아이콘 |
| `--sp-node-layout` | stack | `stack`은 아이콘 아래 라벨, `row`는 아이콘 옆 라벨 |
| `--sp-node-padding` | 12px | 노드 안쪽 여백 |
| `--sp-node-min-width` | 104px | 노드 최소 폭 |
| `--sp-node-max-width` | 176px | 이 폭을 넘는 라벨은 줄바꿈 |
| `--sp-node-radius` | 10px | 노드 모서리 |
| `--sp-group-padding` | 20px | 그룹 안쪽 여백 |
| `--sp-group-radius` | 12px | 그룹 모서리 |
| `--sp-gap` | 36px | 나란한 요소 사이 간격 |
| `--sp-layer-gap` | 72px | 흐름 방향의 간격 |
| `--sp-canvas-padding` | 28px | 그림 바깥 여백 |
| `--sp-edge-radius` | 8px | 연결선이 꺾이는 곳의 둥글기 |
| `--sp-arrow-size` | 9px | 화살촉 |
| `--sp-size-sm` | 0.8 | 명세의 `size: sm` 배율 |
| `--sp-size-lg` | 1.3 | 명세의 `size: lg` 배율 |

주의:

- 크기 변수는 `.specitect` 블록에서만 읽는다. `.sp-node { --sp-font-size: ... }`처럼 좁은 선택자에 쓰면 배치에 반영되지 않는다.
- CSS 규칙에 `font-size`를 직접 쓰지 않는다. 레이아웃이 알 수 없어 글자가 넘치고, `theme-font-size` 경고가 나온다.

## 전체 크기

| 방법 | 효과 |
|---|---|
| `--scale 2` | 픽셀 크기만 2배. 그림은 같다 |
| `--fluid` | 고정 크기를 빼서 컨테이너 폭에 맞춘다 |
| 명세의 `size: sm \| md \| lg` | 노드 하나의 상대 크기 |
| 크기 변수 | 글꼴, 아이콘, 간격을 바꾸고 다시 배치 |

## 색과 모양 변수

| 변수 | 설명 |
|---|---|
| `--sp-font-family` | 글꼴 |
| `--sp-bg`, `--sp-text`, `--sp-muted` | 배경, 글자, 보조 글자 |
| `--sp-node-bg`, `--sp-node-border` | 노드 |
| `--sp-group-bg` | 그룹 배경 |
| `--sp-group-boundary`, `--sp-group-network`, `--sp-group-zone`, `--sp-group-cluster` | 그룹 종류별 테두리와 라벨 색 |
| `--sp-edge`, `--sp-edge-data`, `--sp-edge-label-bg` | 연결선 |
| `--sp-critical` | `critical` 태그 강조색 |

## 요소 지정하기

변수로 부족하면 일반 CSS 규칙을 쓴다. 모든 규칙은 `.specitect`로 시작한다.

| 요소 | 클래스 | 속성 |
|---|---|---|
| 그림 전체 | `svg.specitect` | `data-direction` |
| 배경, 제목 | `.sp-bg`, `.sp-title` | |
| 그룹 | `.sp-group` > `.sp-group-box`, `.sp-group-label`, `.sp-icon` | `data-id`, `data-kind`, `data-depth`, `data-tags` |
| 노드 | `.sp-node` > `.sp-node-box`, `.sp-label`, `.sp-icon` | `data-id`, `data-size`, `data-icon`, `data-group`, `data-tags` |
| 연결선 | `.sp-edge` > `.sp-edge-line`, `.sp-edge-arrow`, `.sp-edge-label`, `.sp-edge-label-bg` | `data-from`, `data-to`, `data-kind`, `data-tags` |

```css
/* 태그로: 명세에 tags: [external]을 붙인 노드 */
.specitect .sp-node[data-tags~="external"] .sp-node-box { stroke-dasharray: 4 3; }
/* 종류로 */
.specitect .sp-edge[data-kind="async"] .sp-edge-line { stroke: #9333ea; }
/* 특정 요소 하나 */
.specitect .sp-node[data-id="order-db"] .sp-node-box { fill: #fef3c7; }
```

태그 이름은 자유롭게 정한다. 기본 테마는 `critical`만 꾸민다.

## 한계

- **아이콘 그림은 바꿀 수 없다.** 아이콘은 이미지로 들어가서 CSS가 닿지 않는다. AWS 아이콘은 라이선스상 수정도 금지다. 다른 그림이 필요하면 `--icons ./icons=acme`로 자체 SVG 폴더를 쓴다.
- **CSS 변수를 모르는 변환기:** 일부 SVG → PNG 변환기는 `var()`를 지원하지 않는다. `--flatten`을 쓰면 값을 풀어서 넣는다. 이때 좁은 선택자에서 변수를 다시 정의한 것은 반영되지 않으니, 그런 곳에는 `stroke: #dc2626`처럼 속성을 직접 쓴다.
