import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import type { Page } from "playwright-core";
import { PNG } from "pngjs";

export async function snapshot(page: Page) {
  return page
    .locator(".part.editor .monaco-editor .view-lines:visible")
    .evaluate((editor) => {
      const lines = [...editor.querySelectorAll<HTMLElement>(".view-line")];
      if (!lines.length) throw new Error("No rendered editor lines");
      // Unwrapped, unfolded and scrolled to the top. Monaco expands tabs.
      return lines
        .sort((a, b) => a.offsetTop - b.offsetTop)
        .flatMap((row, index) => {
          let column = 1;
          return [...row.querySelectorAll(":scope > span > span")].map(
            (span) => {
              const text = span.textContent.replaceAll("\u00a0", " ");
              const css = getComputedStyle(span);
              const style = {
                color: css.color,
                backgroundColor: css.backgroundColor,
                fontWeight: css.fontWeight,
                fontStyle: css.fontStyle,
                textDecorationLine: css.textDecorationLine,
              };
              // CSS pixels match the PNG. The preview uses a fixed-width font.
              const { left, bottom, width } = span.getBoundingClientRect();
              const token = {
                line: index + 1,
                column,
                text,
                style,
                left,
                bottom,
                width,
              };
              column += text.length;
              return token;
            },
          );
        });
    });
}

type Capture = { path: string; tokens: Awaited<ReturnType<typeof snapshot>> };
type Style = Capture["tokens"][number]["style"];

// Monaco can merge or split spans when the theme changes.
function characters(tokens: Capture["tokens"]) {
  return tokens.flatMap(
    ({ line, column, text, style, left, bottom, width }) => {
      const advance = width / text.length;
      return text.split("").map((char, i) => ({
        line,
        column: column + i,
        char,
        style,
        x: Math.round(left + i * advance),
        y: Math.round(bottom),
        width: Math.round(advance),
      }));
    },
  );
}

export async function compare(
  before: Capture,
  after: Capture,
  output: string,
): Promise<number> {
  const b = PNG.sync.read(await readFile(after.path));
  const left = characters(before.tokens);
  const right = characters(after.tokens);
  const changes: {
    line: number;
    column: number;
    text: string;
    before: Style;
    after: Style;
  }[] = [];
  if (left.length !== right.length)
    throw new Error("Rendered text length changed");
  for (const [i, { line, column, char, style }] of left.entries()) {
    const next = right[i];
    if (line !== next.line || column !== next.column || char !== next.char)
      throw new Error(`Rendered text changed at ${line}:${column}`);
    if (!char.trim() || isDeepStrictEqual(style, next.style)) continue;
    // Mark only the composite. Leave both original screenshots untouched.
    const { x, y, width } = next;
    if (y < b.height) {
      for (let dx = 0; dx < width && x + dx < b.width; dx += 2) {
        b.data.writeUInt32BE(0xec7c35ff, 4 * (y * b.width + x + dx));
      }
    }
    const last = changes.at(-1);
    if (
      last &&
      last.line === line &&
      last.column + last.text.length === column &&
      isDeepStrictEqual(last.before, style) &&
      isDeepStrictEqual(last.after, next.style)
    ) {
      last.text += char;
    } else {
      changes.push({
        line,
        column,
        text: char,
        before: style,
        after: next.style,
      });
    }
  }

  const a = PNG.sync.read(await readFile(before.path));
  const image = new PNG({
    width: a.width + b.width,
    height: Math.max(a.height, b.height),
  });
  PNG.bitblt(a, image, 0, 0, a.width, a.height, 0, 0);
  PNG.bitblt(b, image, 0, 0, b.width, b.height, a.width, 0);
  await Bun.write(
    output + ".png",
    PNG.sync.write(image, { deflateLevel: 3, filterType: 0 }),
  );
  await Bun.write(output + ".json", JSON.stringify(changes, null, 2) + "\n");
  return changes.length;
}
