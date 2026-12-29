import type { Session } from "./session";

export async function inspect({ page, command }: Session) {
  const widget = page.locator(".token-inspect-widget");
  // The command toggles the widget, which follows subsequent cursor moves.
  if (!(await widget.count())) await command("editor.action.inspectTMScopes");

  const ready = widget
    .filter({ has: page.locator(".tiw-token") })
    .or(
      widget.filter({ hasText: /^No grammar or semantic tokens available\.$/ }),
    );

  return ready.evaluate(readToken, undefined, { timeout: 10_000 });
}

function readToken(element: Element) {
  const token = element.querySelector(".tiw-token");
  if (!token) throw new Error(element.textContent);

  // Each table can have its own foreground row. Only the first is effective.
  const [metadata, ...details] = [...element.querySelectorAll("table")].map(
    (table) =>
      new Map(
        [...table.rows].map(({ cells }) => [cells[0].textContent, cells[1]]),
      ),
  );
  const semantic = details.find((table) => table.has("semantic token type"));
  const textMate = details.find((table) => table.has("textmate scopes"));
  const rule = textMate
    ?.get("foreground")
    ?.querySelector(".tiw-theme-selector");
  const contrast = metadata.get("contrast ratio")?.textContent;
  const length = token.querySelector(".tiw-token-length")!.textContent;

  return {
    text: token.firstChild?.nodeValue ?? "",
    length: parseInt(length, 10),
    language: metadata.get("language")?.textContent,
    type: metadata.get("standard token type")?.textContent,
    foreground: metadata.get("foreground")?.textContent ?? null,
    background: metadata.get("background")?.textContent ?? null,
    contrastRatio: contrast ? Number(contrast) : null,
    fontStyle: metadata.get("font style")?.textContent ?? "",
    semantic: semantic
      ? {
          type: semantic.get("semantic token type")!.textContent,
          modifiers: semantic.get("modifiers")?.textContent.split(" ") ?? [],
          rules: [...semantic]
            .filter(
              ([key]) => key !== "semantic token type" && key !== "modifiers",
            )
            .map(([key, value]) => ({
              properties: key.split(", "),
              definition: value.innerText,
            })),
        }
      : null,
    textMate: textMate
      ? {
          scopes: textMate.get("textmate scopes")!.innerText.split("\n"),
          rule: rule
            ? {
                selector: rule.firstChild?.nodeValue,
                settings: JSON.parse(rule.lastChild!.textContent!) as Record<
                  string,
                  string
                >,
                overridden: !!rule.closest("s"),
              }
            : null,
        }
      : null,
  };
}
