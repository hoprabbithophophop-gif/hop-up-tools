// アイコンの帰属の一文。Font Awesome Free のアイコンは CC BY 4.0 なので、名前に加えて許諾の本文への
// リンクを示す（CC BY 4.0 の 3(a)(1)(C)）。作った会社の著作権表示も残す（3(a)(1)(A)(ii)。Hop 決定 2026-11-27）。
// 著作権表示は部品に付いている「Copyright 2026 Fonticons, Inc.」と同じ年にする。Font Awesome の版を上げて年が変わったらここも直す。
// 形を変えて使っている画面では「, modified」を足す（3(a)(1)(B)。ハイ！テンションの手は白く縁取っている）。Material Symbols は Apache License 2.0 で表示は任意だが、
// 使っている画面では同じ形で名前と許諾を出す（Hop 決定 2026-11-27「丁寧な方で」）。
// 見た目は呼ぶ側の文字の大きさと色をそのまま使い、リンクだと分かるよう下線だけ付ける。
const linkStyle = { color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" } as const;

const Ext = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" style={linkStyle}>
    {children}
  </a>
);

/** 例: <IconCredit label="Icons" modified /> → Icons: Font Awesome © 2026 Fonticons, Inc. (CC BY 4.0), modified */
export default function IconCredit({ label, material = false, modified = false }: { label: string; material?: boolean; modified?: boolean }) {
  return (
    <>
      {label}: <Ext href="https://fontawesome.com">Font Awesome</Ext> © 2026 Fonticons, Inc. (<Ext href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Ext>){modified && ", modified"}
      {material && (
        <>
          {" / "}
          <Ext href="https://fonts.google.com/icons">Material Symbols</Ext> by Google (<Ext href="https://www.apache.org/licenses/LICENSE-2.0">Apache License 2.0</Ext>)
        </>
      )}
    </>
  );
}
