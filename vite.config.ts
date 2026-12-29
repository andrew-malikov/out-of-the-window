import { defineConfig } from "vite-plus";

const ignorePatterns = [
  ".jj/**",
  ".window/**",
  ".serena/**",
  "examples/**",
  "reference/**",
  "themes/**",
  "zed/themes/**",
];

export default defineConfig({
  fmt: {
    ignorePatterns,
    printWidth: 80,
    sortPackageJson: false,
  },
  lint: {
    ignorePatterns,
    options: { typeAware: true, typeCheck: true },
  },
});
