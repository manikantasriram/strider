# Developing Strider

This private repository is for authorised contributors. Read the [licence](LICENSE) and [security policy](SECURITY.md) before sharing code, logs or screenshots.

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

Quit the tray app before switching builds. Use a disposable Windows account for installer, trial and recovery tests. These tests change local installation and licence state.

## Review a change

- Keep edits focused on one behaviour. Work on `develop`. Use the existing lockfiles and explain dependency changes.
- Add a regression test for a bug. Include the conditions that caused it, what should happen and what you verified.
- For Settings, compare compact and maximised windows at different scaling levels. Check keyboard focus, high contrast and long labels.
- For desktop changes, run `cargo test --locked -p strider-app --release` after building the frontend. Review the hosted Windows jobs and their evidence. Record physical display checks separately.
- For [website changes](site/README.md), test checkout enabled and disabled, reduced motion and narrow screens. Keep the trial accessible when payments are disabled.
- Follow the [release procedure](docs/RELEASING.md) before promoting to `main`. Exclude credentials, private exports and temporary installers.
