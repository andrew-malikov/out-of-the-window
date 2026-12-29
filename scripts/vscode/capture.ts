import type { Session } from "./session";

const views = {
  sidebar: ["workbench.files.action.focusFilesExplorer", ".explorer-viewlet"],
  // The shell prompt moves xterm's input cursor away from the left edge.
  terminal: [
    "window.terminal",
    '.integrated-terminal .xterm-helper-textarea[style*="left:"]:not([style*="left: 0px"])',
  ],
  suggest: [
    "editor.action.triggerSuggest",
    ".suggest-widget.visible .monaco-list-row",
  ],
  diagnostics: [
    "window.diagnostics",
    ".markers-panel-container .monaco-list-row",
  ],
} as const;

export type View = "editor" | keyof typeof views;

export async function capture(
  { page, command }: Session,
  view: View,
  path: string,
): Promise<void> {
  if (view !== "editor") {
    const [id, selector] = views[view];
    await command(id);
    try {
      await page
        .locator(`${selector}:visible`)
        .first()
        .waitFor({ timeout: 5000 });
    } catch (cause) {
      throw new Error(
        view === "suggest"
          ? "No suggestions appeared. Try another cursor position."
          : `VS Code did not show the ${view} view.`,
        { cause },
      );
    }
  }

  await page.screenshot({
    path,
    type: "png",
    scale: "css",
    animations: "disabled",
  });
}
