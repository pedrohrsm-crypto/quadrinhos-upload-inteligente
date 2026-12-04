import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const __dirname = dirname(fileURLToPath(import.meta.url));
const compat = new FlatCompat({ baseDirectory: __dirname });

const config = [
  { ignores: [".next/**", ".next-demo/**", "demo-data/**", "node_modules/**", "data/**", "storage/**", "playwright-report/**", "test-results/**", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // Regra inegociável "Nunca descartar `error`" (CLAUDE.md), 2ª ocorrência: `catch {}` sem variável é proibido.
    // Descarte deliberado só com exceção comentada: `// eslint-disable-next-line no-restricted-syntax -- motivo`.
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CatchClause[param=null]",
          message: "catch sem variável descarta o erro: nomeie-o e use-o (cause, log ou decisão), ou comente a exceção com o motivo.",
        },
      ],
    },
  },
];

export default config;
