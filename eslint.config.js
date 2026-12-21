import eslint from "@eslint/js";
import i18next from "eslint-plugin-i18next";
import tseslint from "typescript-eslint";

export default [
    {
        ignores: [
            "dist/**",
            "node_modules/**",
            "uploads/**",
            "public/**",
            ".history/**",
            "**/*.d.ts",
        ],
    },
    eslint.configs.recommended,
    i18next.configs["flat/recommended"],
    {
        files: ["src/client/**/*.{ts,tsx}"],
        languageOptions: {
            parser: tseslint.parser,
        },
        plugins: {
            "@typescript-eslint": tseslint.plugin,
        },
        rules: {
            "no-undef": "off",
            "no-unused-vars": "off",
            "@typescript-eslint/no-unused-vars": [
                "error",
                {
                    argsIgnorePattern: "^_",
                    varsIgnorePattern: "^_",
                    caughtErrorsIgnorePattern: "^_",
                },
            ],
            "i18next/no-literal-string": ["error", { mode: "jsx-text-only" }],
        },
    },
];