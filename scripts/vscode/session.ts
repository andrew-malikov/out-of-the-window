import { chromium, type Page } from "playwright-core";
import { mkdtemp, mkdir, rm, rename, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildTheme } from "../../src/build";
import type { ThemeMode } from "../../src/types";

export type Session = {
  page: Page;
  command: (id: string, ...args: unknown[]) => Promise<unknown>;
};

const settings = {
  "workbench.startupEditor": "none",
  "workbench.tips.enabled": false,
  "workbench.enableExperiments": false,
  "workbench.editor.enablePreview": true,
  "workbench.secondarySideBar.defaultVisibility": "hidden",
  "workbench.activityBar.location": "hidden",
  "workbench.layoutControl.enabled": false,
  "workbench.colorTheme": "Window Dark",
  "window.zoomLevel": 0,
  "window.restoreWindows": "none",
  "telemetry.telemetryLevel": "off",
  "update.mode": "none",
  "git.enabled": false,
  "editor.occurrencesHighlight": "off",
  "editor.lightbulb.enabled": "off",
  "extensions.autoCheckUpdates": false,
  "extensions.autoUpdate": false,
  "chat.disableAIFeatures": true,
  "editor.fontFamily": "Menlo, monospace",
  "editor.fontSize": 15,
  "editor.lineHeight": 22,
  "editor.minimap.enabled": false,
  "editor.stickyScroll.enabled": false,
  "editor.folding": false,
  "editor.links": false,
  "editor.wordWrap": "off",
  "editor.cursorBlinking": "solid",
  "editor.hover.enabled": false,
  "editor.smoothScrolling": false,
  "terminal.integrated.gpuAcceleration": "off",
  "terminal.integrated.initialHint": false,
  "security.workspace.trust.enabled": false,
};

async function install(dir: string, revision?: string) {
  await mkdir(dir, { recursive: true });
  // VS Code ships no grammars for these five samples. Let its own TextMate
  // engine tokenize them with the same grammar files on every machine.
  const languages = [];
  const grammars = [];
  for (const [id, ext] of Object.entries({
    erlang: ".erl",
    elixir: ".ex",
    haskell: ".hs",
    kotlin: ".kt",
    scala: ".scala",
  })) {
    const { default: entries } = await import(`@shikijs/langs/${id}`);
    const grammar = entries.at(-1);
    const path = `./${id}.tmLanguage.json`;
    await Bun.write(join(dir, path), JSON.stringify(grammar));
    languages.push({ id, extensions: [ext] });
    grammars.push({ language: id, scopeName: grammar.scopeName, path });
  }
  const themes = [];
  for (const mode of ["dark", "light"] as const) {
    const name = `window_${mode}.json`;
    const uiTheme = mode === "dark" ? "vs-dark" : "vs";
    const label = mode === "dark" ? "Window Dark" : "Window Light";
    await Bun.write(join(dir, name), JSON.stringify(buildTheme(mode)));
    themes.push({ label, uiTheme, path: "./" + name });
    if (revision) {
      const previous = await Bun.$`jj file show -r ${revision} themes/${name}`
        .quiet()
        .nothrow();
      if (previous.exitCode !== 0 || !previous.stdout.length) {
        throw new Error(
          `Cannot read themes/${name} at ${revision}. ${previous.stderr.toString().trim()}`,
        );
      }
      await Bun.write(join(dir, "before_" + name), previous.stdout);
      themes.push({
        label: label + " Before",
        uiTheme,
        path: "./before_" + name,
      });
    }
  }
  await Bun.write(
    join(dir, "package.json"),
    JSON.stringify({
      name: "window-preview",
      publisher: "window",
      version: "1.0.0",
      engines: { vscode: "^1.85.0" },
      contributes: { themes, languages, grammars },
      activationEvents: ["*"],
      main: "./extension.cjs",
    }),
  );
  const bundle = await Bun.build({
    entrypoints: [join(import.meta.dir, "extension.ts")],
    target: "node",
    format: "cjs",
    external: ["vscode"],
  });
  await Bun.write(join(dir, "extension.cjs"), bundle.outputs[0]!);
}

export async function withCode(
  run: (session: Session) => Promise<void>,
  revision?: string,
) {
  const root = await mkdtemp(join(tmpdir(), "window-"));
  const profile = join(root, "profile");
  const extensions = join(root, "extensions");
  const dir = join(extensions, "window.window-preview-1.0.0");
  try {
    await install(dir, revision);
    await Bun.write(
      join(profile, "User/settings.json"),
      JSON.stringify(settings),
    );
    const executable =
      process.env.VSCODE_EXECUTABLE ??
      (process.platform === "darwin"
        ? "/Applications/Visual Studio Code.app/Contents/MacOS/Code"
        : "/usr/share/code/code");
    if (!Bun.which(executable)) {
      throw new Error(
        `VS Code missing at ${executable}. Set VSCODE_EXECUTABLE to the desktop binary.`,
      );
    }
    const proc = Bun.spawn(
      [
        executable,
        "--user-data-dir=" + profile,
        "--extensions-dir=" + extensions,
        "--remote-debugging-port=0",
        "--locale=en",
        "--skip-welcome",
        "--skip-release-notes",
        "--disable-updates",
        "--new-window",
        join(process.cwd(), "examples"),
      ],
      {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined },
        stdout: "ignore",
        stderr: "ignore",
      },
    );
    const stop = () => proc.kill();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    async function waitFile(path: string, label: string) {
      const file = Bun.file(path);
      const end = Date.now() + 25000;
      while (!(await file.exists())) {
        if (proc.exitCode !== null || Date.now() > end)
          throw new Error("VS Code did not respond to " + label);
        await Bun.sleep(30);
      }
      return file.text();
    }
    try {
      const port = (
        await waitFile(join(profile, "DevToolsActivePort"), "startup")
      ).split("\n")[0];
      const browser = await chromium.connectOverCDP(
        "http://127.0.0.1:" + port,
        { timeout: 15000 },
      );
      const context = browser.contexts()[0]!;
      const page =
        context.pages()[0] ??
        (await context.waitForEvent("page", { timeout: 15000 }));
      await page.setViewportSize({ width: 1440, height: 1100 });
      page.setDefaultTimeout(10000);
      await page.locator(".monaco-workbench").waitFor();
      const command = async (id: string, ...args: unknown[]) => {
        await Bun.write(join(dir, "pending"), JSON.stringify([id, ...args]));
        await rename(join(dir, "pending"), join(dir, "request"));
        const path = join(dir, "response");
        const response = JSON.parse(await waitFile(path, id));
        await unlink(path);
        if (response.error) throw new Error(id + ": " + response.error);
        return response.value;
      };
      await command("workbench.action.closeSidebar");
      try {
        await run({ page, command });
      } finally {
        await browser.close();
      }
    } finally {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
      stop();
      await proc.exited;
    }
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

export async function theme(session: Session, mode: ThemeMode, before = false) {
  const name = mode === "dark" ? "Window Dark" : "Window Light";
  await session.command("window.theme", name + (before ? " Before" : ""));
  await session.page
    .locator(
      `.monaco-workbench.window-window-preview-${before ? "before_" : ""}window_${mode}-json`,
    )
    .waitFor();
}
