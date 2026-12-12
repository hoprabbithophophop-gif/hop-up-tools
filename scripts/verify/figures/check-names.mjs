// 説明のページの図に描いたボタンの名前が、道具の画面のプログラムに今もあるかを見る。元の画面のファイルが変わった図も名指しで知らせる。
// 組み立て（npm run build）の頭でも毎回回る（知らせるだけで、組み立ては止めない）。
// 使い方: npm run verify:figure-names             … 見るだけ。食い違いがあれば失敗で終わる
//         npm run verify:figure-names -- --accept … 図と道具の画面を見比べて合っていると確かめた後に、元の画面の控えを取り直す
// 拾えない物: 文字もファイルも変わらずに、動きだけが変わった時（データの中身で並びが変わる時など）。
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const WARN = process.argv.includes("--warn");
const SEEN = join(import.meta.dirname, "sources.json");
const yt = "src/features/youtube/components/", bal = "src/pages/the-ballad/components/", hi = "src/pages/hi-tension/", gem = "src/pages/hai-to-diamond/", cw = "src/pages/crossword/";

// 図 → 元の画面のファイル
const FIGS = {
  "src/pages/youtube/aboutFigures.tsx": {
    SearchFig: [`${yt}BrowseView.tsx`, `${yt}SearchBar.tsx`, `${yt}FilterPanel.tsx`, "src/pages/youtube/YouTubePage.tsx"],
    ChapterFig: [`${yt}VideoChapterSheet.tsx`],
    PlaylistFig: [`${yt}PlayView.tsx`, `${yt}QueueList.tsx`, `${yt}FloatingBar.tsx`, "src/pages/youtube/YouTubePage.tsx"],
    SortFig: [`${yt}PlayView.tsx`],
    TrimFig: [`${yt}PlayView.tsx`, `${yt}TrimPanel.tsx`, `${yt}PlayControls.tsx`],
    ShareFig: [`${yt}PlayView.tsx`, `${yt}ShareModal.tsx`],
    ReceiveFig: ["src/pages/youtube/YouTubePage.tsx"],
    ChapterShareFig: [`${yt}VideoChapterSheet.tsx`],
  },
  "src/pages/the-ballad/aboutFigures.tsx": {
    SongFig: [`${bal}SongView.tsx`, `${bal}VideoChips.tsx`, `${bal}PlayChip.tsx`, `${bal}ShareChip.tsx`],
    TabsFig: ["src/pages/the-ballad/TheBalladPage.tsx"],
    CompareFig: [`${bal}SongView.tsx`, `${bal}CompareView.tsx`, `${bal}CompareModal.tsx`],
    MineFig: [`${bal}MineView.tsx`],
    QuizFig: [`${bal}OmakeView.tsx`, `${bal}FurusatoQuiz.tsx`],
    ReportFig: [`${bal}VideoModal.tsx`],
  },
  "src/pages/hi-tension/aboutFigures.tsx": {
    EntryFig: [`${hi}components/HiTensionEntry.tsx`],
    PlayFig: [`${hi}HiTensionPage.tsx`, `${hi}components/HiTapButton.tsx`, `${hi}components/LiveHeatmap.tsx`],
    SettingsFig: [`${hi}data.ts`, `${hi}components/HiTensionEntry.tsx`, `${hi}components/SettingsSheet.tsx`],
    EndFig: [`${hi}components/EndCard.tsx`, `${hi}components/HeatmapChart.tsx`],
    PracticeFig: [`${hi}data.ts`, `${hi}components/HiTensionEntry.tsx`, `${hi}HiTensionPracticePage.tsx`],
  },
  "src/pages/hi-tension/arigatoAboutFigures.tsx": {
    LevelFig: [`${hi}ArigatoBeatQuizPage.tsx`], CallFig: [`${hi}ArigatoBeatQuizPage.tsx`], ResultFig: [`${hi}ArigatoBeatQuizPage.tsx`], ReviewFig: [`${hi}ArigatoBeatQuizPage.tsx`],
  },
  "src/pages/hai-to-diamond/aboutFigures.tsx": {
    EntryFig: [`${gem}DiamondEntry.tsx`], PlayFig: [`${gem}HaiToDiamondPage.tsx`, `${gem}DiamondColorCarousel.tsx`], CommentFig: [`${gem}DiamondCommentTicker.tsx`, `${gem}HaiToDiamondPage.tsx`],
    EndFig: [`${gem}HaiToDiamondPage.tsx`], SettingsFig: [`${gem}DiamondSettingsSheet.tsx`, `${gem}DiamondEntry.tsx`],
  },
  "src/pages/crossword/aboutFigures.tsx": {
    GalleryFig: [`${cw}GalleryPage.tsx`, `${cw}components/PuzzleGalleryCard.tsx`],
    BoardFig: [`${cw}CrosswordPage.tsx`, `${cw}components/PuzzleGridMinimal.tsx`],
    KeypadFig: [`${cw}components/PuzzleKeypad.tsx`, `${cw}components/PuzzleCloseupModal.tsx`, `${cw}CrosswordPage.tsx`],
    NameFig: [`${cw}components/NameEntryModal.tsx`],
    RankingFig: [`${cw}RankingPage.tsx`, `${cw}components/PuzzleRanking.tsx`, `${cw}components/PuzzleGalleryCard.tsx`],
    CreateFig: [`${cw}GalleryPage.tsx`, `${cw}create/CreatePage.tsx`, `${cw}create/texts.ts`],
    HintFig: [`${cw}components/HintField.tsx`, `${cw}components/HintPlayer.tsx`, `${cw}create/CreatePage.tsx`, `${cw}create/texts.ts`],
    PublishFig: [`${cw}create/CreatePage.tsx`, `${cw}components/PuzzleGalleryCard.tsx`, `${cw}create/texts.ts`],
    MineFig: [`${cw}MyPuzzlesPage.tsx`], TransferFig: [`${cw}MyPuzzlesPage.tsx`],
  },
};

// 一般の言葉・仮の数・印だけの物・データベースから来る言葉。道具のプログラムには無くてよい
let GENERAL;
const code = (f) => readFileSync(join(ROOT, f), "utf8").split(/\r?\n/).filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)).join("\n");
const flat = (s) => s.replace(/[\s　▶→←↓↑▾⚠−＋‹›？?]/g, "").toLowerCase();
const squash = (s) => flat(s.replace(/<[^>]*>/g, ""));
// 仮の数・○・区切りの記号で切って、残りの言葉が1つずつ道具にあるかを見る（「○回遊ばれた」→「回遊ばれた」）
const chunks = (w) => w.split("　").flatMap((x) => squash(x).split(/[\d○×　・:.：()（）「」【】/—…]+/)).filter(Boolean);
const ng = [], now = {};
let count = 0;

try {
  GENERAL = new Set(JSON.parse(readFileSync(join(import.meta.dirname, "general-words.json"), "utf8")));
  for (const [file, figs] of Object.entries(FIGS)) {
    const src = code(file);
    const heads = [...src.matchAll(/^(?:export )?const (\w+)/gm)].map((m) => ({ name: m[1], at: m.index }));
    const body = Object.fromEntries(heads.map((h, i) => [h.name, src.slice(h.at, heads[i + 1]?.at)]));
    for (const n of heads.filter((h) => /^export const/.test(src.slice(h.at))).map((h) => h.name)) if (!figs[n]) ng.push(`${file} の ${n}: 元の画面のファイルが決まっていない（check-names.mjs の FIGS に足す）`);
    for (const [fig, files] of Object.entries(figs)) {
      const gone = files.filter((f) => !existsSync(join(ROOT, f)));
      if (gone.length || !body[fig]) { ng.push(`${file} の ${fig}: ${gone.length ? `元の画面のファイルが無い ${gone.join("・")}` : "図が無い"}`); continue; }
      const raw = files.map(code).join("\n");
      const tool = flat(raw) + "\n" + flat(raw.replace(/<\/?[a-z][^<>]*>/g, ""));   // 後ろ半分は、字が途中で分かれて書かれている物のため
      // その図と、図の中で使っている小さな部品の字を集める
      const parts = new Set([fig]);
      for (const p of parts) for (const h of heads) if (h.name !== p && !figs[h.name] && new RegExp(`<${h.name}\\b`).test(body[p])) parts.add(h.name);
      const text = [...parts].map((p) => body[p]).join("\n").replace(/\b(alt|cap)=("[^"]*"|\{`[^`]*`\})/g, "").replace(/\b(alt|cap): ("[^"]*"|`[^`]*`)/g, "").replace(/^const \w+Alt = .*$/gm, "");
      const words = [...text.matchAll(/<(?:Btn|Txt|Field|Video)\b(?:[^<>]|=>)*>([^<>{}]*(?:<Ico[^>]*>[^<>{}]*)*)/g)].map((m) => m[1])
        .concat([...text.matchAll(/ name="([^"]+)"/g)].map((m) => m[1]), [...text.matchAll(/\ba=\{\[([^\]]*)\]\}/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1])));
      for (const w of new Set(words.map((x) => x.replace(/<[^>]*>/g, "").trim()))) {
        if (!chunks(w).length || GENERAL.has(w)) continue;
        count++;
        if (!chunks(w).every((c) => GENERAL.has(c) || tool.includes(c))) ng.push(`${file} の ${fig}: 「${w}」が道具の画面（${files.map((f) => f.split("/").pop()).join("・")}）に無い → 図を直す`);
      }
      now[`${file}#${fig}`] = Object.fromEntries(files.map((f) => [f, createHash("sha256").update(code(f)).digest("hex").slice(0, 12)]));
    }
  }
  if (process.argv.includes("--accept")) writeFileSync(SEEN, JSON.stringify(now, null, 2) + "\n");
  const old = existsSync(SEEN) ? JSON.parse(readFileSync(SEEN, "utf8")) : {};
  for (const [k, v] of Object.entries(now)) {
    const changed = Object.keys(v).filter((f) => old[k]?.[f] !== v[f]);
    if (changed.length) ng.push(`${k.replace("#", " の ")}: 元の画面が変わった ${changed.join("・")} → 図と見比べ、合っていたら --accept で控え直す`);
  }
} catch (e) { ng.push(`検査そのものが動かなかった: ${e.message}`); }

console.log(`図のボタンの名前 ${count}個 / 食い違い ${ng.length}件`);
for (const x of ng) console.log("NG", x);
if (ng.length && WARN) console.warn("[figures] 説明のページの図と道具の画面が食い違っているかもしれません。npm run verify:figure-names で確かめてください");
process.exit(ng.length && !WARN ? 1 : 0);
