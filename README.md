# Specitect

**Spec + Architect.** Write the spec. Get the architecture.

문법이 정해진 명세(YAML)를 쓰면 시스템 아키텍처 다이어그램(SVG)을 그려주는 라이브러리와 CLI입니다.

![3계층 웹 서비스](examples/out/web-3tier.svg)

위 그림은 [examples/web-3tier.specitect.yaml](examples/web-3tier.specitect.yaml)에서 만들어졌습니다.

```yaml
specitect: 1
title: 주문 서비스
groups:
  - id: vpc
    label: VPC
    kind: network
nodes:
  - id: api
    label: 주문 API
    icon: aws:ecs
    group: vpc
  - id: db
    label: 주문 DB
    icon: aws:rds
    group: vpc
    tags: [critical]
edges:
  - from: api
    to: db
    label: 주문 저장
    kind: data
```

## 특징

- **에이전트 친화적:** `specitect guide`만 읽으면 LLM이 명세를 쓸 수 있습니다. 검증 오류는 위치, 원인, 고치는 방법을 함께 알려주고 `--json`으로도 받을 수 있습니다.
- **자유로운 수정:** 테마는 CSS 파일 하나입니다. 모든 요소를 클래스, 종류, 태그, id로 지정해 바꿀 수 있습니다.
- **유연한 크기:** 글꼴, 아이콘, 여백, 간격을 CSS 변수로 바꾸면 그 크기에 맞춰 배치를 다시 계산합니다.
- **잘 알려진 에셋:** AWS 아이콘 871개와 Kubernetes 아이콘 40개를 제공합니다. Iconify 형식 팩과 회사 자체 SVG 폴더도 쓸 수 있습니다.
- **항상 같은 결과:** 같은 명세와 테마는 같은 SVG를 만듭니다.

## 시작하기

아직 npm에 배포하지 않았습니다. 저장소에서 실행합니다. Node 22.18 이상과 pnpm이 필요합니다.

```sh
pnpm install
pnpm specitect guide                                   # 명세 작성법 (LLM에게 전달)
pnpm specitect validate examples/web-3tier.specitect.yaml
pnpm specitect render examples/web-3tier.specitect.yaml -o out.svg
pnpm specitect render examples/web-3tier.specitect.yaml -o out.svg --theme dark --set sp-font-size=16px
pnpm specitect icons queue                             # 아이콘 이름 찾기
pnpm specitect theme > company.css                     # 테마 시작점
```

라이브러리로 쓸 때:

```ts
import { parse, render } from 'specitect';
import { loadInstalledPacks } from 'specitect/node';

const icons = await loadInstalledPacks();
const { spec, diagnostics } = parse(source, { icons });
if (spec) {
  const { svg } = await render(spec, { icons, theme: ['dark'], vars: { '--sp-font-size': '16px' } });
}
```

## 문서

- [명세 포맷](docs/SPEC_FORMAT.md)
- [테마와 크기 조절](docs/THEMING.md)
- [아이콘과 라이선스](docs/ASSETS.md)
- [구조](docs/ARCHITECTURE.md)
- [예제](examples/)
- 이어서 개발한다면 [AGENTS.md](AGENTS.md)

## 라이선스

코드는 [MIT](LICENSE)입니다. 아이콘 패키지의 그림은 각자의 라이선스를 따릅니다.
AWS 아이콘은 CC-BY-ND 2.0이라 수정할 수 없고, Kubernetes 아이콘은 Apache-2.0 또는 CC-BY-4.0입니다.
Specitect는 AWS나 Kubernetes와 제휴하지 않은 비공식 프로젝트입니다.
