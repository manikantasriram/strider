# Developing Strider

Strider is preparing for an open-source release. Contributions will be welcome after the security audit and license transition are complete. Read the [licence](LICENSE) and [security policy](SECURITY.md) before sharing code, logs or screenshots.

## Run the desktop app

Use Windows x64, the Windows SDK, MSVC C++ build tools, stable Rust with the MSVC target, Node.js 22 and the WebView2 Runtime. From the repository root in PowerShell run the following commands.

```powershell
node --test scripts/workspace.test.mjs
cargo test --locked -p strider-core -p strider-layout -p strider-platform
Set-Location app
npm ci
npm run build
npm run tauri -- dev
```

Quit the tray app before switching builds. Use a disposable Windows account for installer and recovery tests. These tests change local installation state.

## Review a change

- Keep edits focused on one behaviour. Work on `develop`. Use the existing lockfiles and explain dependency changes.
- Add a regression test for a bug. Include the conditions that caused it, what should happen and what you verified.
- For Settings, compare compact and maximised windows at different scaling levels. Check keyboard focus, high contrast and long labels.
- For desktop changes, run `cargo test --locked -p strider-app --release` after building the frontend. Review the hosted Windows jobs and their evidence. Record physical display checks separately.
- For [website changes](site/README.md), test the free download, source-code links, reduced motion and narrow screens.
- Follow the [release procedure](docs/RELEASING.md) before promoting to `main`. Exclude credentials, private exports and temporary installers.
