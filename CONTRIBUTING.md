# Contributing to Jack

Thank you for helping improve Jack (self-hosted cloud browser MCP). This repository is maintained by [AI WORKLABS](https://aiworklabs.co.uk).

## Development setup

1. Clone the repository and install dependencies:

   ```bash
   cd playwright-mcp-multi
   npm ci
   npx playwright install chromium
   ```

2. Run the test suite:

   ```bash
   npm test
   ```

   This runs Node.js unit tests and a small Python smoke test for the session viewer API.

## Pull requests

- Keep changes focused; avoid mixing unrelated refactors with feature work.
- Match existing code style and naming in the area you edit.
- Ensure `npm test` passes before opening a PR.
- Do not commit secrets, `.env` files, browser profiles, vault data, cookies, or storage-state JSON.
- Update `README.md` and `deploy/.env.example` when you add or change configuration.

## Reporting security issues

Please do not open public GitHub issues for security vulnerabilities. See [SECURITY.md](SECURITY.md) for how to report them.

## License

By contributing, you agree that your contributions will be licensed under the MIT License.