# Window Theme

Window includes light and dark themes for VS Code and a dark theme for Zed. The themes emphasize types, function calls, and strings while keeping punctuation and modifiers subtle.

![Window dark theme in VS Code showing C# and Python](./frontpage/preview.png)

## Install in Zed

1. Download `window-theme-zed-<version>.zip` from [GitHub Releases](https://github.com/andrew-malikov/out-of-the-window/releases/latest).
2. Extract the `window-theme` folder somewhere permanent. Zed uses the folder after installation.
3. Run `zed: install dev extension` from the command palette and select the folder containing `extension.toml`.
4. Run `theme selector: toggle` and choose **Window Dark**.

To try the theme from a checkout, select the [zed](./zed) directory in step 3.

## Build

Install Bun with `mise install` if needed, then run `bun install`.

- Run `bun run build` to regenerate both themes in `themes/`.
- Run `bun run package` to rebuild the VS Code themes and create a VSIX.
- Run `bun run package:zed` to create `window-theme-zed-0.0.0.zip` using Bash and `zip`.

The VS Code snapshots in `reference/` come from [VS Code 1.151.1](https://github.com/microsoft/vscode/tree/1.151.1/extensions/theme-defaults/themes).
Both Window themes cover the combined UI color keys from the dark and light snapshots.

## Preview in VS Code

Run from the project root with desktop VS Code installed. Each command opens a temporary profile and builds Window from source. Your settings, extensions and generated themes stay untouched.

```sh
bun preview sample.ts --theme light
bun preview sample.ts:23:6 --view suggest
bun inspect sample.ts:23:7
bun compare sample.ts --base @-
bun compare --all
```

- `preview` saves a PNG in `.window/preview/<theme>/`. Views include `editor`, `sidebar`, `terminal`, `suggest` and `diagnostics`. The terminal displays ANSI swatches. The Problems panel uses sample diagnostics.
- `inspect` prints VS Code’s token inspector as JSON, including effective colors, contrast, styles and matching rules. Lines and columns start at 1.
- `compare` uses the generated theme files from a `jj` revision, defaulting to the parent (`@-`). It compares both variants unless you pass `--theme dark` or `--theme light`.

Open `.window/compare/<theme>/<sample>.png` to see the baseline on the left and current source on the right. Orange dots mark changed text. The adjacent JSON lists visible style changes, skipping whitespace and counting expanded tabs. Both original screenshots are saved separately.

The profile uses VS Code’s built-in extensions plus TextMate grammars from `@shikijs/langs` for Elixir, Erlang, Haskell, Kotlin and Scala. Semantic highlighting depends on the available language providers.

Tested on macOS with VS Code 1.151.1. Set `VSCODE_EXECUTABLE` to the desktop application binary for a custom installation. The tools read VS Code’s UI and may need updates when its markup changes.

## Preview in Zed

On macOS, install Zed and `cua-driver` with Accessibility and Screen Recording permissions. Run `cua-driver permissions status` to check access.

```sh
bun preview:zed sample.ts
bun preview:zed sample.py:12:5
```

The command opens a temporary Zed window with [Window Dark](./zed/themes/window.json) and a copy of the example. It saves a native-resolution PNG in `.window/preview/zed/`, then closes the window. Your window manager may override the requested size.

The preview uses built-in grammars with language servers disabled. Languages requiring extensions may appear as plain text. Set `ZED_EXECUTABLE` to the app binary for a custom installation.

Use [Zed’s Theme Builder](https://zed.dev/theme-builder) to explore individual interface and syntax colors.

## Release

1. Run `bun run check`, then commit your changes with `jj commit`.
2. Use `jj status` to confirm the working copy is clean.
3. Run `mise run tag` to tag the last commit locally.
4. Run the printed `jj git push --tag <version>` command to publish.

GitHub Actions attaches the VSIX and Zed dev extension ZIP to the same GitHub release. Only the VSIX is published to the Visual Studio Marketplace.

Leave `package.json` and `zed/extension.toml` at `0.0.0`. Both packages use the release tag as their version. The tag uses the commit’s UTC year, month, and seconds since the month began. Midnight UTC on January 1, 2027 gives `2027.1.0`.
