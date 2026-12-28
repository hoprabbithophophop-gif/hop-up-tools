import { Link } from "react-router-dom";
import { RULES_TITLE } from "../../rules/rules";

// クロスワードの画面で共通に使う小物（アイコンとフッター）。
// アイコンの綴り（help・extension など）は読み上げない（aria-hidden。2026-10-06 アクセシビリティの直し）
// 中身は段階1の CrosswordPage.tsx にあった物と同じ。一覧の画面でも使うためにここへ移した。
export const Icon = ({ icon, size = 20, className = "" }: { icon: string; size?: number; className?: string }) => (
  <span aria-hidden="true" className={`material-symbols-outlined leading-none ${className}`} style={{ fontSize: `${size}px` }}>
    {icon}
  </span>
);

// クロスワードには非公式の一文を出さない（Hop 決定 2026-10-03・DESIGN.md §1 の例外）。
// クロスワードはハロプロ以外の問題も作れる道具で、アップフロントが権利を持つ物ではないため。
// 画面下のカギの帯に中身が隠れないよう、下の余白だけ残す
export const Footer = ({ bottomGap = false }: { bottomGap?: boolean }) => (
  <div style={{ minHeight: bottomGap ? "9rem" : "6rem", textAlign: "center", paddingTop: "0.5rem" }}>
    <Link to="/rules/crossword" className="text-xs underline" style={{ display: "inline-block", padding: "14px 8px", color: "#5f6368", textUnderlineOffset: "0.2rem" }}>{RULES_TITLE}</Link>
  </div>
);
