import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import theme from "../reference/zed_window_dark.json";

const usage = "bun preview:zed sample.ts[:line:column]";
const dark = theme.themes[0];
const settings = {
  theme: dark.name,
  buffer_font_family: "Menlo",
  buffer_font_size: 15,
  cursor_blink: false,
  // This disposable profile only opens a private copy of one sample.
  session: { trust_all_worktrees: true },
  prettier: { allowed: false },
  enable_language_server: false,
  disable_ai: true,
  auto_update: false,
  auto_install_extensions: { html: false },
  suggest_extensions: false,
  scrollbar: { show: "never" },
  telemetry: { metrics: false, diagnostics: false },
  title_bar: {
    show_user_menu: false,
    show_sign_in: false,
    show_onboarding_banner: false,
  },
};

type ZedWindow = { window_id: number; layer: number; title: string };

async function driver(tool: string, args: object) {
  const result = await Bun.$`cua-driver call ${tool} ${JSON.stringify(args)}`
    .quiet()
    .json();
  if (result.ok === false) throw new Error(result.detail ?? result.code);
  return result;
}

// A window can appear before Zed loads the local theme.
function hasEditorBackground(png: Buffer) {
  const { data, width, height } = PNG.sync.read(png);
  const rgb = parseInt(dark.style["editor.background"].slice(1, 7), 16);
  for (let y = Math.floor(height / 3); y < height * 0.9; y += 20) {
    const offset = (y * width + Math.floor(width * 0.8)) * 4;
    if (data.readUIntBE(offset, 3) === rgb) return true;
  }
  return false;
}

async function capture(proc: Bun.Subprocess, file: string, root: string) {
  const pid = proc.pid;
  const path = join(root, "preview.png");
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null || proc.signalCode !== null)
      throw new Error("Zed exited before opening the preview.");
    await Bun.sleep(150);
    const { windows } = await driver("list_windows", { pid });
    const target = windows.find(
      (w: ZedWindow) => w.layer === 0 && w.title.includes(file),
    );
    if (!target) continue;
    await Bun.sleep(350);
    const result = await driver("get_window_state", {
      pid,
      window_id: target.window_id,
      include_accessibility_tree: false,
      screenshot_format: "png",
      max_image_dimension: 0,
      screenshot_out_file: path,
    });
    if (!result.screenshot_frame_valid) continue;
    const png = await readFile(path);
    if (hasEditorBackground(png)) return png;
  }
  throw new Error(
    `Could not capture ${file} in Zed with ${dark.name}. Check cua-driver permissions status.`,
  );
}

async function main() {
  const args = Bun.argv.slice(2);
  if (args[0] === "--help" || args[0] === "-h") return console.log(usage);
  const match = /^(?:examples\/)?(sample\.[\w-]+)(:[1-9]\d*:[1-9]\d*)?$/.exec(
    args[0] ?? "",
  );
  if (!match || args.length !== 1) throw new Error(usage);
  const [, file, position = ""] = match;
  const source = join("examples", file);
  if (!(await Bun.file(source).exists()))
    throw new Error("Unknown example: " + file);
  if (process.platform !== "darwin" || !Bun.which("cua-driver"))
    throw new Error("Zed previews require macOS and cua-driver.");

  const root = await mkdtemp(join(tmpdir(), "window-zed-"));
  try {
    const sample = join(root, "examples", file);
    await Bun.write(sample, Bun.file(source));
    await Bun.write(
      join(root, "config/themes/window.json"),
      JSON.stringify(theme),
    );
    await Bun.write(
      join(root, "config/settings.json"),
      JSON.stringify(settings),
    );
    // Launch the app directly so we own the PID even when Zed is running.
    const proc = Bun.spawn(
      [
        process.env.ZED_EXECUTABLE ??
          "/Applications/Zed.app/Contents/MacOS/zed",
        "--user-data-dir",
        root,
        sample + position,
      ],
      {
        env: {
          ...process.env,
          ZED_STATELESS: "1",
          // Keep the preview separate from the desktop app's saved login.
          ZED_SERVER_URL: "https://preview.invalid",
          ZED_WINDOW_SIZE: "1040,800",
          ZED_WINDOW_POSITION: "80,80",
        },
        stdout: "ignore",
      },
    );
    const stop = () => proc.kill();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    try {
      const png = await capture(proc, file, root);
      const output = join(".window/preview/zed", file + ".editor.png");
      await Bun.write(output, png);
      console.log(output);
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

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
