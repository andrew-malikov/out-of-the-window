import { mkdir, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { capture, type View } from "./capture";
import { compare, snapshot } from "./compare";
import { inspect } from "./inspect";
import { theme, withCode } from "./session";
import type { ThemeMode } from "../../src/types";

const usage = `bun preview sample.ts[:line:column] [--theme dark|light] [--view editor|sidebar|terminal|suggest|diagnostics]
bun inspect sample.ts:line:column [--theme dark|light]
bun compare sample.ts|--all [--theme dark|light] [--base @-]

Files are relative to examples/. Positions start at 1. PNGs and diffs go to .window/.`;

async function main() {
  const [action, ...args] = Bun.argv.slice(2);
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      theme: { type: "string" },
      view: { type: "string" },
      all: { type: "boolean" },
      base: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) return console.log(usage);
  const comparing = action === "compare";
  const view = values.view ?? "editor";
  if (
    !["preview", "inspect", "compare"].includes(action) ||
    (values.theme !== undefined && !["dark", "light"].includes(values.theme)) ||
    (values.view !== undefined && action !== "preview") ||
    !["editor", "sidebar", "terminal", "suggest", "diagnostics"].includes(
      view,
    ) ||
    (!comparing && (values.all || values.base !== undefined)) ||
    values.base === "" ||
    positionals.length !== (values.all ? 0 : 1)
  )
    throw new Error(usage);
  const modes: ThemeMode[] = values.theme
    ? [values.theme as ThemeMode]
    : comparing
      ? ["dark", "light"]
      : ["dark"];
  const match = /^(?:examples\/)?([^/:]+)(?::([1-9]\d*):([1-9]\d*))?$/.exec(
    positionals[0] ?? "",
  );
  if (
    !values.all &&
    (!match || (!!match[2] && comparing) || (!match[2] && action === "inspect"))
  )
    throw new Error(usage);
  const samples = (await readdir("examples"))
    .filter((file) => file.startsWith("sample."))
    .sort();
  const files = values.all ? samples : [match![1]];
  if (!samples.includes(files[0]))
    throw new Error("Unknown example. Choose from " + samples.join(", "));
  const line = Number(match?.[2] ?? 1);
  const column = Number(match?.[3] ?? 1);
  const base = comparing ? (values.base ?? "@-") : undefined;
  await withCode(async (session) => {
    for (const file of files) {
      const info = (await session.command(
        "window.open",
        resolve("examples", file),
        line,
        column,
      )) as { language: string; semantic: boolean };
      if (info.language === "plaintext")
        console.error(
          `${file}: VS Code has no built-in grammar. Rendering as plain text.`,
        );
      for (const mode of modes) {
        async function render(before: boolean) {
          await theme(session, mode, before);
          // Semantic highlighting can be applied after the provider resolves.
          await Bun.sleep(info.semantic ? 500 : 200);
          await session.page
            .locator(".part.editor .view-line")
            .first()
            .waitFor();
        }
        if (action === "inspect") {
          await render(false);
          console.log(JSON.stringify(await inspect(session), null, 2));
          return;
        }
        const dir = join(".window", action, mode);
        await mkdir(dir, { recursive: true });
        const output = join(dir, file);
        if (action === "preview") {
          await render(false);
          const path = output + "." + view + ".png";
          await capture(session, view as View, path);
          console.log(path);
          return;
        }
        async function take(before: boolean) {
          await render(before);
          const path = output + (before ? ".before.png" : ".after.png");
          await capture(session, "editor", path);
          return { path, tokens: await snapshot(session.page) };
        }
        const changes = await compare(
          await take(true),
          await take(false),
          output,
        );
        console.log(`${output}.png  ${changes} changed spans`);
      }
    }
  }, base);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
