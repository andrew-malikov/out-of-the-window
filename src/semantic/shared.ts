import { syntax } from "../palette";
import type { ThemeMode, ThemeModeFragment } from "../types";

function semanticTokens(mode: ThemeMode) {
  const palette = syntax(mode);
  const callable = { foreground: palette.function, bold: true };
  const type = { foreground: palette.type, italic: true, bold: false };

  return {
    variable: palette.variable,
    parameter: palette.variable,
    property: palette.property,
    function: callable,
    method: callable,
    keyword: palette.keyword,
    operator: palette.operator,
    namespace: mode === "dark" ? palette.type : palette.keyword,
    type,
    class: type,
    interface: type,
    enum: type,
    struct: type,
    newOperator: palette.keyword,
    stringLiteral: palette.string,
    customLiteral: mode === "dark" ? palette.constant : palette.number,
    numberLiteral: palette.number,
  };
}

export const sharedSemanticTokens: ThemeModeFragment = {
  dark: {
    semanticTokenColors: {
      ...semanticTokens("dark"),
      // Keep both names in [value, setValue] together at declaration.
      "function.declaration.readonly.local": {
        foreground: syntax("dark").variable,
        bold: false,
      },
    },
  },
  light: { semanticTokenColors: semanticTokens("light") },
};
