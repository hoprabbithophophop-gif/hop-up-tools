import { Fragment, type ReactNode } from "react";

// Safari は、かぎかっこのすぐ後ろ（一覧の「／グループ全体」）と、折らない空きの所（HELLO!／ VIDEO）でも行を折る。
// その前後の1字ずつだけを離れないようにつなぐ。言葉まるごとをつながないのは、端末の字を大きくした時に枠から出さないため
const held = (w: string): ReactNode[] =>
  w.split(/([「『（].|\S(?:\u00a0\S)+)/).map((x, i) => (i % 2 ? <span key={i} style={{ whiteSpace: "nowrap" }}>{x}</span> : x));

/** 「|」の所でだけ折れる文にする */
export const cutAt = (text: string): ReactNode =>
  text.split("|").map((w, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {held(w)}
    </Fragment>
  ));
