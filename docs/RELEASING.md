# Releasing to npm

Publishing needs the project owner. A published version cannot be replaced, and can only be removed within 72 hours under npm's rules.

## Before the first release

1. Settle the open point in [DECISIONS.md](DECISIONS.md): the trademark check.
2. Create the npm organization `specitect` (free for public packages) at https://www.npmjs.com/org/create. The scoped packages cannot be published without it.
3. `npm login`, with two-factor authentication on the account.

## Every release

1. Set the same `version` in the five public packages: `specitect`, `mcp`, `icons-aws`, `icons-k8s`, `icons-generic`.
2. Give the version a date in [CHANGELOG.md](../CHANGELOG.md).
3. Check. `check:packages` packs everything, installs it in an empty project and uses the CLI, the library with its types, and the MCP server.

   ```sh
   pnpm install --frozen-lockfile
   pnpm build && pnpm typecheck && pnpm test && pnpm check:packages
   ```

4. Commit, push, and wait for CI.
5. Look at what would be published, then publish. Use `pnpm`, not `npm`: it replaces the `workspace:` versions. It publishes dependencies first and skips the private `web` package.

   ```sh
   pnpm -r publish --dry-run
   pnpm -r publish
   ```

   npm may hold a release for approval, as it did with 0.1.0: `latest` is then `0.0.0-stage` for a new package. Approve every package under "Staged Packages" on npmjs.com.

   The command is done when it has printed `Published package` for all five; it waits for the authentication in the browser before the first. It can then take five minutes until all five show the new version, one after the other. `npm view <package> version` shows it.

6. Tag and push: `git tag -a v<version> <published commit> -m v<version> && git push origin v<version>`.
7. Try it from the registry in an empty folder: `npx -y specitect@latest --version`.
