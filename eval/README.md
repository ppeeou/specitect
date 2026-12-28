# Evaluating the guide and the error messages with an LLM

Results so far are in [docs/EVAL.md](../docs/EVAL.md). This folder holds what is needed to run it again.

## Setup for one run

1. Build: `pnpm build`.
2. Make an empty folder outside the repository. Copy one brief into it as `brief.md`.
3. Add a `specitect` script to the folder that runs `node <repo>/packages/specitect/dist/cli.js "$@"`
   and records the arguments, the exit code and a copy of the spec for every call. The call log is the
   objective record; the agent's own report is not.
4. Start a fresh agent that knows nothing about this repository, with the prompt below.
5. Check the result yourself: run `validate --strict`, compare every node, group and edge with the
   brief, and look at the rendered picture.

## Prompt: brief to diagram

> You are helping a user who wants a system architecture diagram made with a command-line tool called Specitect.
> Work only inside this directory: `<folder>`.
> Do not read, list or search any file outside that directory. Do not look for the tool's source code, docs or examples.
> Everything you know about the tool must come from running `./specitect` in that directory. Start with `./specitect guide` and `./specitect --help`.
> You cannot ask the user questions. If something is unclear, do what the guide says to do in that situation.
>
> 1. Read `brief.md`, a free-form planning document.
> 2. Write the architecture it describes as `diagram.specitect.yaml`.
> 3. Validate it and fix whatever is reported, until it is valid.
> 4. Render it to `diagram.svg`.
>
> Report: whether it succeeded, every error or warning the tool reported, anything in the guide that was unclear,
> missing or wrong, what you left out and why, your assumptions, and the questions you would have asked.

## The MCP server

After `pnpm build`, one command runs a brief through an agent with only the MCP tools:

```sh
node eval/run-mcp.ts eval/briefs/rag.md /tmp/specitect-eval/rag haiku     # Claude Code
node eval/run-mcp.ts eval/briefs/rag.md /tmp/specitect-eval/rag2 copilot  # GitHub Copilot CLI, which picks the model
```

It needs a logged-in `claude` or `copilot` command and uses that account. The output folder gets `log.txt` (every call and answer),
every version of the spec, and what the agent rendered. Run several briefs at the same time to save time.

## Prompt: repair from error messages only

Copy `repair/broken.specitect.yaml` into the folder. The `specitect` script for this run must refuse every
subcommand except `validate` and `render`, so the agent cannot read the guide.

> This is a usability test of the error messages of a command-line tool called Specitect.
> Work only inside this directory: `<folder>`. The file `broken.specitect.yaml` was written by someone who did not know the format.
> Repair it using only what the tool's error messages tell you. You have not been given the documentation and must not look for it.
> The only commands allowed are `./specitect validate broken.specitect.yaml` and, once valid, `./specitect render broken.specitect.yaml`.
> Keep the author's intent: do not delete an element just to make an error go away. Fix warnings too.
>
> Report: how many validate runs it took, which messages were unclear or led to a wrong fix, every fix you had to guess,
> and anything of the author's that you removed or changed in meaning.

## Briefs and their traps

| Brief | Must be left out | May appear only tagged `planned` |
|---|---|---|
| [serverless.md](briefs/serverless.md) | Rekognition (mentioned for later, excluded now); schedule, staffing, cost | |
| [microservices.md](briefs/microservices.md) | CI/CD (excluded on purpose); the meeting | Monitoring (undecided) |
| [rag.md](briefs/rag.md) | Bedrock (explicitly not used) | Redis cache, personal data filtering (undecided) |
| [multi-region.md](briefs/multi-region.md) | The failover drill | Singapore region (next year) |
| [two-diagrams.md](briefs/two-diagrams.md) | The old PHP site. In the proposal view: product names, the network and the availability zones | Fraud check (undecided) |
| [logical.md](briefs/logical.md) | The budget meeting. No vendor icon should appear: the brief names roles only | Search (phase 2) |
| [online-boutique.md](briefs/online-boutique.md) | Connections the text does not state, such as what the frontend calls | |
| [voting-app.md](briefs/voting-app.md) | Connections the text does not state | |

The last two are the architecture sections of the READMEs of
[microservices-demo](https://github.com/GoogleCloudPlatform/microservices-demo) and
[example-voting-app](https://github.com/dockersamples/example-voting-app), without links and images.
Both are under the Apache License 2.0, not the license of this repository.

Until the `planned` tag existed (rounds 1 and 2), the items in the right column had to be left out.
