import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";
import { materialSymbolsSubset } from "./scripts/material-symbols-subset.mjs";

// ビルド時のコミットハッシュ（更新確認用のバージョン表記）。
// Cloudflare Pages では CF_PAGES_COMMIT_SHA が自動で入る。ローカルは "dev"。
function getCommitSha(): string {
  return process.env.CF_PAGES_COMMIT_SHA?.slice(0, 7) ?? "dev";
}

// 版数表記の表示可否。本番（Cloudflare Pages の production ブランチ = main）では隠し、
// dev・プレビューブランチでは更新確認用に出す。CF_PAGES_BRANCH はデプロイ時にブランチ名が入る
// （production デプロイなら "main"）。ローカルは undefined → 表示。
function shouldShowVersion(): boolean {
  return process.env.CF_PAGES_BRANCH !== "main";
}

// 再生回数の状態表には、作業用の覚え書き・証拠の行・画面に入口の無い機能も書いてある。見る人に配る物には、ページに出す欄だけを入れる
function playCountPublicOnly(): Plugin {
  return {
    name: "play-count-public-only",
    enforce: "pre",
    transform(code, id) {
      if (!id.split("?")[0].replaceAll("\\", "/").endsWith("/src/data/play-count.json")) return;
      const t = JSON.parse(code);
      const tools = t.tools.map((x: Record<string, unknown> & { features: Record<string, unknown>[] }) => ({
        id: x.id, name: x.name, shortName: x.shortName, path: x.path,
        features: x.features.filter((f) => f.onPage).map((f) => ({ id: f.id, item: f.item, verdict: f.verdict, onPage: true })),
      }));
      return { code: JSON.stringify({ checkedAt: t.checkedAt, newsId: t.newsId, tools, noVideo: t.noVideo }), map: null };
    },
  };
}

export default defineConfig({
  plugins: [playCountPublicOnly(), react(), tailwindcss(), materialSymbolsSubset({ srcDir: resolve(__dirname, "./src") })],
  define: {
    __COMMIT_SHA__: JSON.stringify(getCommitSha()),
    __SHOW_VERSION__: JSON.stringify(shouldShowVersion()),
  },
  // 使っている部品（three.js など）の許諾の文を、配る物に入れる
  build: { license: { fileName: "licenses.txt" } },
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
});
