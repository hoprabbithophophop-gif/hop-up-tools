// 別のページへ移る前に、そのページの中身を先に読む口。
// 駅のトップは、通信が切れている時に店を押しても駅ごと消えないよう、読めたと分かってから移る（src/pages/station/goPage.ts）。
// 読み方の表は src/App.tsx が持っているので、App.tsx がここへ渡す（ページの側から App.tsx を読み込むと、互いに読み合う形になるため）
let loader: ((path: string) => Promise<unknown>) | null = null;

export const setPageLoader = (f: (path: string) => Promise<unknown>) => {
  loader = f;
};
export const loadPage = (path: string): Promise<unknown> => (loader ? loader(path) : Promise.resolve());
