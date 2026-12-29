# Window Theme

Window includes light and dark themes for VS Code. Both emphasize types, function calls, and strings while keeping punctuation and modifiers subtle.

![Window Theme preview](./frontpage/preview.jpg)

## Build

Install Bun with `mise install` if needed, then run `bun install`.

- Run `bun run build` to regenerate both themes in `themes/`.
- Run `bun run package` to rebuild both themes and create a VSIX.

The VS Code snapshots in `reference/` come from [VS Code 1.151.1](https://github.com/microsoft/vscode/tree/1.151.1/extensions/theme-defaults/themes).
Both Window themes cover the combined UI color keys from the dark and light snapshots.

## Release

1. Run `bun run check`, then commit your changes with `jj commit`.
2. Use `jj status` to confirm the working copy is clean.
3. Run `mise run tag` to tag the last commit locally.
4. Run the printed `jj git push --tag <version>` command to publish.

GitHub Actions attaches the VSIX to a GitHub release and publishes it to the Visual Studio Marketplace.

Leave `package.json` at `0.0.0`. The tag uses the commit’s UTC year, month, and seconds since the month began. Midnight UTC on January 1, 2027 gives `2027.1.0`.
