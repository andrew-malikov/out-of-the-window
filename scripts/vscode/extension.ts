// Loaded only in the disposable preview profile.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import * as vscode from "vscode";

async function open(file: string, line: number, column: number) {
  const doc = await vscode.workspace.openTextDocument(file);
  const position = new vscode.Position(line - 1, column - 1);
  if (!doc.validatePosition(position).isEqual(position)) {
    throw new Error(`Position outside ${file}: ${line}:${column}`);
  }
  const editor = await vscode.window.showTextDocument(doc, { preview: true });
  editor.selection = new vscode.Selection(position, position);
  editor.revealRange(
    editor.selection,
    vscode.TextEditorRevealType.InCenterIfOutsideViewport,
  );

  if (["typescript", "javascript"].includes(doc.languageId)) {
    await vscode.extensions
      .getExtension("vscode.typescript-language-features")
      ?.activate();
  }
  const tokens = await vscode.commands.executeCommand<
    vscode.SemanticTokens | undefined
  >("vscode.provideDocumentSemanticTokens", doc.uri);
  return { language: doc.languageId, semantic: !!tokens?.data.length };
}

// Use the real terminal renderer without starting a shell or exposing a personal prompt.
function terminal() {
  const write = new vscode.EventEmitter<string>();
  const row = (start: number) =>
    Array.from({ length: 8 }, (_, i) => `\x1b[${start + i}m ███ \x1b[0m`).join(
      "",
    );
  vscode.window
    .createTerminal({
      name: "Window",
      pty: {
        onDidWrite: write.event,
        open: () =>
          write.fire(
            [
              "$ window colors",
              "",
              "Standard  " + row(30),
              "Bright    " + row(90),
              "",
              "\x1b[32m✓ Ready\x1b[0m   \x1b[33m⚠ Warning\x1b[0m   \x1b[31m✗ Error\x1b[0m",
              "",
              "$ ",
            ].join("\r\n"),
          ),
        close: () => write.dispose(),
      },
    })
    .show();
}

function diagnostics() {
  const doc = vscode.window.activeTextEditor!.document;
  const collection = vscode.languages.createDiagnosticCollection("Window");
  collection.set(
    doc.uri,
    ["Example error", "Example warning", "Example information"].map(
      (message, index) =>
        new vscode.Diagnostic(doc.lineAt(index + 1).range, message, index),
    ),
  );
  return vscode.commands.executeCommand("workbench.action.problems.focus");
}

export function activate(context: vscode.ExtensionContext) {
  const request = `${context.extensionPath}/request`;
  const response = `${context.extensionPath}/response`;
  const timer = setInterval(async () => {
    if (!existsSync(request)) return;
    renameSync(request, request + ".active");
    let result;
    try {
      const [id, ...args] = JSON.parse(
        readFileSync(request + ".active", "utf8"),
      );
      let value;
      if (id === "window.open") value = await open(args[0], args[1], args[2]);
      else if (id === "window.terminal") terminal();
      else if (id === "window.diagnostics") await diagnostics();
      else if (id === "window.theme") {
        await vscode.workspace
          .getConfiguration("workbench")
          .update("colorTheme", args[0], true);
      } else value = await vscode.commands.executeCommand(id, ...args);
      result = JSON.stringify({ value });
    } catch (error) {
      result = JSON.stringify({ error: String(error) });
    }
    writeFileSync(response + ".tmp", result);
    renameSync(response + ".tmp", response);
  }, 25);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });
}
