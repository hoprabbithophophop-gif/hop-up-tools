// アイコンの帰属の一文。Font Awesome Free のアイコンは CC BY 4.0 なので、名前に加えて許諾の本文への
// リンクを示す（CC BY 4.0 の 3(a)(1)(C)）。作った会社の著作権表示も残す（3(a)(1)(A)(ii)。Hop 決定 2026-11-27）。Material Symbols は Apache License 2.0 で表示は任意だが、
// 使っている画面では同じ形で名前と許諾を出す（Hop 決定 2026-11-27「丁寧な方で」）。
// 見た目は呼ぶ側の文字の大きさと色をそのまま使い、リンクだと分かるよう下線だけ付ける。
const linkStyle = { color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" } as const;

const Ext = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" style={linkStyle}>
    {children}
  </a>
);

/** 例: <IconCredit label="Icons" /> → Icons: Font Awesome © Fonticons, Inc. (CC BY 4.0) */
export default function IconCredit({ label, material = false }: { label: string; material?: boolean }) {
  return (
    <>
      {label}: <Ext href="https://fontawesome.com">Font Awesome</Ext> © Fonticons, Inc. (<Ext href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Ext>)
      {material && (
        <>
          {" / "}
          <Ext href="https://fonts.google.com/icons">Material Symbols</Ext> by Google (<Ext href="https://www.apache.org/licenses/LICENSE-2.0">Apache License 2.0</Ext>)
        </>
      )}
    </>
  );
}
