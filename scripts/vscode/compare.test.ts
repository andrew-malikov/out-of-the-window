import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { compare } from "./compare";

test("reports only restyled text across split and merged spans", async () => {
  const dir = await mkdtemp(join(tmpdir(), "window-compare-"));
  try {
    const path = join(dir, "editor.png");
    const output = join(dir, "comparison");
    await Bun.write(path, PNG.sync.write(new PNG({ width: 10, height: 2 })));
    const normal = {
      color: "rgb(255, 255, 255)",
      backgroundColor: "transparent",
      fontWeight: "400",
      fontStyle: "normal",
      textDecorationLine: "none",
    };
    const bold = { ...normal, fontWeight: "700" };
    const run = (column: number, text: string, style = normal) => ({
      line: 3,
      left: column - 1,
      bottom: 1,
      width: text.length,
      column,
      text,
      style,
    });
    const before = { path, tokens: [run(1, "let us"), run(7, "er;")] };
    const after = {
      path,
      tokens: [
        run(1, "let "),
        run(5, "u", bold),
        run(6, "ser", bold),
        run(9, ";"),
      ],
    };
    expect(await compare(before, after, output)).toBe(1);
    const image = PNG.sync.read(
      Buffer.from(await Bun.file(output + ".png").arrayBuffer()),
    );
    expect(image.width).toBe(20);
    expect(image.data.readUInt32BE(4 * (image.width + 14))).toBe(0xec7c35ff);
    expect(image.data.readUInt32BE(4 * (image.width + 4))).toBe(0);
    expect(await Bun.file(output + ".json").json()).toEqual([
      { line: 3, column: 5, text: "user", before: normal, after: bold },
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
