

(()=>{
// ---- 言葉（訳）：日本語の文を見出しにした対応表（lang/<言葉>.js）を引いて、画面に出す時に訳す。表に無い文は日本語のまま出す。
//      文の中身を見て動きを決めている所（「（」で始まるか、文の長さ、気持ちの種類）は 日本語のまま判断するので、訳は出口でだけ掛ける
const LANG=window.__LANG||'ja',DICT=(LANG!=='ja'&&window.__DICT)||null,DRE=DICT&&DICT.__re?DICT.__re.map(x=>[new RegExp(x[0]),x[1]]):[];
// TRSEEN＝この回に画面へ出た訳（見出し → 日本語と訳）。結果の画面の「訳がおかしい所を知らせる」に並べる。見出しは 表の日本語の文、数字の入る文は型そのもの
const TRSEEN=new Map(),TRUI=new Set(['訳がおかしい所を知らせる','おかしいと思った行を押すと 知らせます。書いた文や名前は送りません','知らせました']),trSeen=(id,ja,v)=>{if(!TRUI.has(id)&&!TRSEEN.has(id)&&TRSEEN.size<400)TRSEEN.set(id,{ja,v})};
const tr=s=>{if(!DICT||s==null)return s;const k=String(s);if(k!=='__re'&&Object.prototype.hasOwnProperty.call(DICT,k)){trSeen(k,k,DICT[k]);return DICT[k]}for(const [re,to] of DRE){const m=k.match(re);if(m){const v=typeof to==='function'?to(m,tr):k.replace(re,to);trSeen(re.source,k,v);return v}}return s};
// 画面に置かれた字と読み上げ用の名前を見張って、表にある文なら訳に替える（入力欄に打った字は触らない）
function trInit(){if(!DICT)return;{const box=document.getElementById('tbtn');if(box&&DICT.__title){const p=document.createElement('p');p.id='ttr';if(!DICT.__tm){const a=document.createElement('b');a.textContent=DICT.__title;p.appendChild(a)}if(DICT.__note){const n=document.createElement('small');n.textContent=DICT.__note;p.appendChild(n)}box.insertBefore(p,box.firstChild)}}const AT=['aria-label','placeholder','aria-valuetext'];
  const txt=n=>{const v=n.nodeValue;if(!v||n.__tr===v)return;const k=v.trim();if(!k)return;const t=tr(k);if(t!==k){const nv=v.replace(k,()=>t);n.__tr=nv;n.nodeValue=nv}};
  const el=e=>{if(!e.getAttribute)return;for(const a of AT){const v=e.getAttribute(a);if(v){const k=v.trim(),t=tr(k);if(t!==k)e.setAttribute(a,t)}}};
  const walk=r=>{if(r.nodeType===3){txt(r);return}if(r.nodeType!==1)return;const g=r.tagName;if(g==='SCRIPT'||g==='STYLE')return;el(r);if(g==='TEXTAREA')return;for(const c of r.childNodes)walk(c)};
  walk(document.body);
  new MutationObserver(ms=>{for(const m of ms){if(m.type==='characterData')txt(m.target);else if(m.type==='attributes')el(m.target);else m.addedNodes.forEach(walk)}}).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:AT})}
// ==== 画面の場所の呼び名（2026-11-22 に決めた。報告・質問・注釈ではこの呼び名を使う）====
// 観覧エリア      … 画面の上。客が並んで待ち、歩いてくる場所（部品名 #stage。「舞台」と呼ばない）
// 舞台            … アイドルの体（遊ぶ人）が立っている位置。画面の手前側で、両手（#hands）が見える側
// 下の枠          … 画面の下。心の声（#inner）・客の様子（#memo）・返し方のボタン（#cards）が出る所（#ctl）
// 聞き覚えのある声 … 観覧エリアと下の枠の境目に浮かせて出す色つきの吹き出し（#guide。以前の呼び名は「推しの声」）
// 客の吹き出し    … 話しかけてきた客の言葉。観覧エリアの上に出る（#bubble）
// スタッフの話の枠 … 始まる前・休憩・子連れの場面で、タップで読み進める枠（#over の中の #odlg）
const sh=(hex,a)=>{const n=parseInt(hex.slice(1),16);const f=v=>Math.max(0,Math.min(255,Math.round(a<0?v*(1+a):v+(255-v)*a)));return'#'+((f(n>>16)<<16)|(f(n>>8&255)<<8)|f(n&255)).toString(16).padStart(6,'0')};
const mixc=(a,b,t)=>{const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const A=p(a),B=p(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')};
let UID=0;
function person(p,rx){/* rx＝返しの後の表情の部品も描く（目の前に来る客だけ。列の人・動画・振り返りの絵は変えない） */
  const u='q'+(UID++), cx=100, top=40, cw=p.cw, H=60*p.len, ch=top+H, ye=top+H*.5+p.eyeY, yn=ye+(ch-ye)*(p.nY||.5), ym=ye+(ch-ye)*(p.mY||.71), jw=p.jw, cq=p.chin;
  const nw=cw*p.neck, ys=ch+(p.nl||10), sw=p.sw, S=p.skin, SS=mixc(S,'#A8674E',.3), SD=mixc(S,'#6E3B2C',.5), C=p.cloth, CS=sh(C,-.18), CD=sh(C,-.36), Hc=p.hair, HL=sh(Hc,.22), HD=sh(Hc,-.3);
  const dp=p.dp||1, k1=(ch-ye)*(p.k1||.6), k2=jw*(p.k2||.8), sl=p.sl||0, eE=p.ear==null?.5:p.ear;
  const FACE=`M${cx},${top} C${cx+cw*.62},${top} ${cx+cw},${ye-22} ${cx+cw},${ye+1} C${cx+cw},${ye+1+k1} ${cx+k2},${ch} ${cx},${ch} C${cx-k2},${ch} ${cx-cw},${ye+1+k1} ${cx-cw},${ye+1} C${cx-cw},${ye-22} ${cx-cw*.62},${top} ${cx},${top}Z`;
  const CHEST=`M${cx-nw-4},${ys-1} C${cx-nw-13},${ys+1} ${cx-sw+17},${ys+3+p.shL+sl*.6} ${cx-sw+8},${ys+8+p.shL+sl} L${cx-sw+13},232 L${cx+sw-13},232 L${cx+sw-8},${ys+8+sl} C${cx+sw-17},${ys+3+sl*.6} ${cx+nw+13},${ys+1} ${cx+nw+4},${ys-1} Q${cx},${ys+7.5} ${cx-nw-4},${ys-1}Z`;
  const ARM=sd=>{const X=d=>cx+sd*d, k=(sd<0?p.shL:0)+sl*.9;return`M${X(sw-17)},${ys+5+k} C${X(sw-6)},${ys+5+k} ${X(sw+1)},${ys+11+k} ${X(sw+2)},${ys+25+k} L${X(sw+4)},232 L${X(sw-12)},232 L${X(sw-13)},${ys+39+k} C${X(sw-13)},${ys+25+k} ${X(sw-15)},${ys+12+k} ${X(sw-17)},${ys+5+k}Z`};
  const hh=p.h||172, zs=1+(hh-170)*.0022, zy=(182-hh)*.9-197*(1-zs);
  const o=[`<g transform="translate(0,${zy.toFixed(2)}) translate(${cx},232) scale(${zs.toFixed(4)}) translate(${-cx},-232)"><g class="who">`], R=n=>Math.round(n*100)/100;
  let sr=7+UID*13;const rnd=()=>{sr=(sr*9301+49297)%233280;return sr/233280};
  o.push(`<defs>
  <filter id="${u}b1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.3"/></filter>
  <filter id="${u}b2" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.8"/></filter>
  <clipPath id="${u}f"><path d="${FACE}"/></clipPath>
  <clipPath id="${u}c"><path d="${CHEST}"/></clipPath>
  <clipPath id="${u}n"><path d="M${cx-nw},${ym-4} L${cx-nw-1.6},${ys+5} Q${cx},${ys+10} ${cx+nw+1.6},${ys+5} L${cx+nw},${ym-4}Z"/></clipPath>
  <clipPath id="${u}s"><rect x="0" y="0" width="200" height="${ys+54}"/></clipPath>
  <linearGradient id="${u}gf" x1="0" x2="1"><stop offset=".46" stop-color="${SD}" stop-opacity="0"/><stop offset="1" stop-color="${SD}" stop-opacity=".3"/></linearGradient>
  <linearGradient id="${u}gc" x1="0" x2="1"><stop offset="0" stop-color="${sh(C,.06)}"/><stop offset=".5" stop-color="${C}"/><stop offset="1" stop-color="${CS}"/></linearGradient>
  <linearGradient id="${u}gh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${HL}"/><stop offset=".45" stop-color="${Hc}"/><stop offset="1" stop-color="${HD}"/></linearGradient>
  <linearGradient id="${u}gs" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
  </defs>`);
  o.push(`<g class="body" style="--d:${p.d}s">`);
  // 腕（胴とは別の塊）と胴
  const T=p.top, C2=p.c2||'#F2EFEA', IN=p.inn||'#F4F0EA', open=T==='cardigan'||T==='check'||T==='blazer';
  if(T==='hoodie')o.push(`<path d="M${cx-nw-10},${ys+5} C${cx-nw-10},${ys-7} ${cx-nw-3},${ys-10} ${cx},${ys-10} C${cx+nw+3},${ys-10} ${cx+nw+10},${ys-7} ${cx+nw+10},${ys+5} Q${cx},${ys+12} ${cx-nw-10},${ys+5}Z" fill="${CS}"/>`);
  o.push(`<defs><clipPath id="${u}a"><path d="${ARM(-1)} ${ARM(1)}"/></clipPath></defs>`);
  const pat=(clip)=>{let t='';
    if(T==='border'){for(let y=ys+9;y<232;y+=p.bw*2)t+=`<rect x="20" y="${R(y)}" width="160" height="${p.bw}" fill="${C2}" opacity=".92"/>`}
    if(T==='check'){for(let x=cx-66;x<cx+66;x+=9)t+=`<rect x="${x}" y="${ys-4}" width="3.2" height="150" fill="${C2}" opacity=".34"/>`;for(let y=ys+4;y<232;y+=9)t+=`<rect x="20" y="${y}" width="160" height="3.2" fill="${C2}" opacity=".34"/>`;for(let x=cx-63;x<cx+66;x+=9)t+=`<rect x="${x+3.6}" y="${ys-4}" width=".7" height="150" fill="${CD}" opacity=".4"/>`}
    return t?`<g clip-path="url(#${clip})">${t}</g>`:''};
  for(const sd of[-1,1]){
    const X=d=>cx+sd*d;
    if(p.short){o.push(`<path d="${ARM(sd)}" fill="${sd>0?mixc(S,SD,.22):S}"/><g clip-path="url(#${u}s)"><path d="${ARM(sd)}" fill="${sd>0?CS:C}"/>${sd>0?pat(u+'a'):''}</g><path d="M${X(sw-13.5)},${ys+54} L${X(sw+3.6)},${ys+54}" stroke="#000" stroke-opacity=".22" stroke-width="1.6" filter="url(#${u}b1)"/>`)}
    else o.push(`<path d="${ARM(sd)}" fill="${sd>0?CS:C}"/>${sd>0?pat(u+'a'):''}`);
    if(sd>0)o.push(`<path d="${ARM(sd)}" fill="#000" opacity="${T==='border'||T==='check'?.1:0}" clip-path="url(#${u}s)"/>`);
  }
  o.push(`<path d="${CHEST}" fill="url(#${u}gc)"/>`);
  o.push(`<g clip-path="url(#${u}c)">`);
  o.push(pat(u+'c'));
  if(T==='border'||T==='check')o.push(`<rect x="${cx}" y="${ys-4}" width="80" height="140" fill="url(#${u}gs)"/>`);
  if(open){
    const wd=T==='blazer'?9:4;
    o.push(`<path d="M${cx-nw-2.5},${ys} L${cx-wd},232 L${cx+wd},232 L${cx+nw+2.5},${ys} Q${cx},${ys+8} ${cx-nw-2.5},${ys}Z" fill="${IN}"/><path d="M${cx-nw-2.5},${ys} L${cx-wd},232 M${cx+nw+2.5},${ys} L${cx+wd},232" stroke="${CD}" stroke-opacity=".5" stroke-width="1.2" filter="url(#${u}b1)" fill="none"/>`);
    if(p.collarIn){o.push(`<path d="M${cx-nw-2.5},${ys} Q${cx-nw-3},${ys+9} ${cx-3.5},${ys+13} L${cx},${ys+7.5} L${cx+3.5},${ys+13} Q${cx+nw+3},${ys+9} ${cx+nw+2.5},${ys} Q${cx},${ys+8} ${cx-nw-2.5},${ys}Z" fill="${sh(IN,.5)}"/><path d="M${cx-3.5},${ys+13} L${cx},${ys+7.5} L${cx+3.5},${ys+13}" stroke="${sh(IN,-.3)}" stroke-width=".6" fill="none"/>`);for(let k=0;k<4;k++)o.push(`<circle cx="${cx}" cy="${ys+24+k*17}" r="1.1" fill="${sh(IN,-.2)}"/>`)}
    else o.push(`<path d="M${cx-nw-3},${ys-.4} Q${cx},${ys+8} ${cx+nw+3},${ys-.4}" fill="none" stroke="${sh(IN,-.12)}" stroke-width="2.4" transform="translate(0,1.2)"/>`);
    if(T==='check')for(const sd of[-1,1]){const X=d=>cx+sd*d, q=`M${X(nw+1.6)},${ys-1.6} L${X(nw+11)},${ys+3.5} L${X(nw+5)},${ys+20} L${X(nw+1.4)},${ys+11}Z`;o.push(`<path d="${q}" fill="#000" opacity=".22" transform="translate(0,1.6)" filter="url(#${u}b1)"/><path d="${q}" fill="${sh(C,.14)}"/><path d="M${X(nw+11)},${ys+3.5} L${X(nw+5)},${ys+20} L${X(nw+1.4)},${ys+11}" stroke="${CD}" stroke-opacity=".5" stroke-width=".6" fill="none"/>`)}
    if(T==='blazer')for(const sd of[-1,1]){const X=d=>cx+sd*d;o.push(`<path d="M${X(nw+1.5)},${ys-1.5} L${X(nw+11)},${ys+3} L${X(nw+7)},${ys+19} L${X(nw+11)},${ys+23} L${X(8.2)},${ys+58} L${X(nw+2.4)},${ys+3}Z" fill="${sh(C,-.08)}"/><path d="M${X(nw+11)},${ys+3} L${X(nw+7)},${ys+19} L${X(nw+11)},${ys+23} L${X(8.2)},${ys+58}" stroke="${CD}" stroke-opacity=".5" stroke-width=".7" fill="none"/>`)}
  }else if(T==='shirt'||T==='polo'||T==='blouse'){
    const cc=T==='blouse'?sh(C,.4):sh(C,.16), len=T==='polo'?26:140;
    o.push(`<path d="M${cx-nw-2},${ys-.6} Q${cx},${ys+8.5} ${cx+nw+2},${ys-.6} L${cx+2.2},${ys+12} L${cx-2.2},${ys+12}Z" fill="${mixc(S,SD,.25)}"/>`);
    o.push(`<path d="M${cx},${ys+11} V${ys+len}" stroke="${CD}" stroke-opacity=".4" stroke-width=".8"/><path d="M${cx-2.4},${ys+11} V${ys+len} M${cx+2.4},${ys+11} V${ys+len}" stroke="${CD}" stroke-opacity=".14" stroke-width=".6"/>`);
    for(let k=0;k<(T==='polo'?2:5);k++)o.push(`<circle cx="${cx}" cy="${ys+17+k*(T==='polo'?7:16)}" r="1" fill="${sh(C,.35)}" stroke="${CD}" stroke-opacity=".4" stroke-width=".3"/>`);
    for(const sd of[-1,1]){const X=d=>cx+sd*d;
      if(T==='blouse')o.push(`<path d="M${X(nw+2)},${ys-1.2} C${X(nw+11)},${ys+1} ${X(nw+10)},${ys+12} ${X(2.4)},${ys+13} L${X(1.6)},${ys+8.6} Q${X(nw-1)},${ys+6} ${X(nw+2)},${ys-1.2}Z" fill="${cc}"/><path d="M${X(nw+2)},${ys-1.2} C${X(nw+11)},${ys+1} ${X(nw+10)},${ys+12} ${X(2.4)},${ys+13}" stroke="${CD}" stroke-opacity=".3" stroke-width=".6" fill="none"/>`);
      else o.push(`<path d="M${X(nw+1.6)},${ys-1.6} L${X(nw+10.5)},${ys+4} L${X(3.4)},${ys+18} L${X(1.2)},${ys+9.5} Q${X(nw-1)},${ys+6} ${X(nw+1.6)},${ys-1.6}Z" fill="#000" opacity=".22" transform="translate(0,1.6)" filter="url(#${u}b1)"/><path d="M${X(nw+1.6)},${ys-1.6} L${X(nw+10.5)},${ys+4} L${X(3.4)},${ys+18} L${X(1.2)},${ys+9.5} Q${X(nw-1)},${ys+6} ${X(nw+1.6)},${ys-1.6}Z" fill="${cc}"/><path d="M${X(nw+10.5)},${ys+4} L${X(3.4)},${ys+18} L${X(1.2)},${ys+9.5}" stroke="${CD}" stroke-opacity=".55" stroke-width=".6" fill="none"/>`)}
  }else{
    const band=T==='knit'?4.6:(T==='hoodie'?3.6:2.8);
    o.push(`<path d="M${cx-nw-4},${ys-1} Q${cx},${ys+7.5} ${cx+nw+4},${ys-1}" fill="none" stroke="${sh(C,-.1)}" stroke-width="${band}" transform="translate(0,${band/2})"/><path d="M${cx-nw-5},${ys+band} Q${cx},${ys+8.5+band} ${cx+nw+5},${ys+band}" fill="none" stroke="${CD}" stroke-opacity=".35" stroke-width="1" filter="url(#${u}b1)"/>`);
    if(T==='knit'){for(const x of[-30,-20,-10,0,10,20,30])o.push(`<path d="M${cx+x},${ys+16} V232" stroke="${CD}" stroke-opacity=".13" stroke-width="1.6"/>`)}
    if(T==='hoodie')o.push(`<path d="M${cx-4.5},${ys+7.5} q-1.2,14 .6,26 M${cx+4.5},${ys+7.5} q1.2,13 -.4,22" stroke="${sh(C,.45)}" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M${cx-4.5},${ys+7.5} q-1.2,14 .6,26 M${cx+4.5},${ys+7.5} q1.2,13 -.4,22" stroke="${CD}" stroke-opacity=".35" stroke-width="1.1" fill="none" transform="translate(.8,.6)" filter="url(#${u}b1)"/>`);
    const py=ys+44, PC=p.pc||'#fff';
    if(p.print===1)o.push(`<circle cx="${cx+sw*.3}" cy="${ys+24}" r="4.2" fill="${PC}" opacity=".9"/><circle cx="${cx+sw*.3}" cy="${ys+24}" r="2.2" fill="none" stroke="${C}" stroke-width=".8"/>`);
    if(p.print===2)o.push(`<circle cx="${cx}" cy="${py}" r="13" fill="none" stroke="${PC}" stroke-width="2.4" opacity=".9"/><circle cx="${cx}" cy="${py}" r="7.5" fill="${PC}" opacity=".9"/>`);
    if(p.print===3)o.push(`<g fill="${PC}" opacity=".88"><rect x="${cx-17}" y="${py-10}" width="34" height="4.2" rx="1"/><rect x="${cx-12}" y="${py-2.5}" width="24" height="2.6" rx="1"/><rect x="${cx-15}" y="${py+3.5}" width="30" height="2.6" rx="1"/><rect x="${cx-8}" y="${py+9.5}" width="16" height="2.6" rx="1"/></g>`);
    if(p.print===4)o.push(`<rect x="${cx-15}" y="${py-14}" width="30" height="34" rx="1.6" fill="${PC}" opacity=".9"/><rect x="${cx-12.4}" y="${py-11.4}" width="24.8" height="21" fill="${mixc(C,'#777',.5)}" opacity=".8"/><rect x="${cx-9}" y="${py+12.6}" width="18" height="2.2" fill="${C}" opacity=".6"/>`);
    if(p.print===5)o.push(`<path d="M${cx},${py-13} l3.6,8.6 9.2,.8 -7,6.1 2.2,9 -8,-4.9 -8,4.9 2.2,-9 -7,-6.1 9.2,-.8Z" fill="${PC}" opacity=".9"/>`);
    if(p.print===6)o.push(`<g fill="${PC}" opacity=".9"><rect x="${cx-20}" y="${py-4}" width="40" height="1.6"/><rect x="${cx-20}" y="${py+6}" width="40" height="1.6"/><path d="M${cx},${py-2} l4,3 -4,3 -4,-3Z"/><rect x="${cx-16}" y="${py+.2}" width="9" height="1.6"/><rect x="${cx+7}" y="${py+.2}" width="9" height="1.6"/></g>`);
  }
  // 頭が落とす影、服のしわ、肩の縫い目
  o.push(`<ellipse cx="${cx+2}" cy="${ys+7}" rx="${nw+11}" ry="5.5" fill="#000" opacity=".16" filter="url(#${u}b2)"/>`);
  o.push(`<path d="M${cx-sw+15},${ys+42} Q${cx-sw+25},${ys+52} ${cx-sw+31},${ys+70} M${cx+sw-15},${ys+42} Q${cx+sw-25},${ys+52} ${cx+sw-31},${ys+70} M${cx-sw+16},${ys+62} Q${cx-sw+24},${ys+70} ${cx-sw+26},${ys+86} M${cx+sw-16},${ys+62} Q${cx+sw-24},${ys+70} ${cx+sw-26},${ys+86}" stroke="${CD}" stroke-opacity=".17" stroke-width="2.2" fill="none" stroke-linecap="round" filter="url(#${u}b1)"/>`);
  o.push(`<path d="M${cx-sw+18},${ys+6+p.shL} Q${cx-sw+13.5},${ys+20} ${cx-sw+13},${ys+38} M${cx+sw-18},${ys+6} Q${cx+sw-13.5},${ys+20} ${cx+sw-13},${ys+38}" stroke="${CD}" stroke-opacity=".28" stroke-width=".8" fill="none"/>`);
  o.push(`</g>`);
  // 脇のすき間の影
  o.push(`<path d="M${cx-sw+12.6},${ys+40} L${cx-sw+12.6},232 M${cx+sw-12.6},${ys+40} L${cx+sw-12.6},232" stroke="#000" stroke-opacity=".2" stroke-width="1.4" filter="url(#${u}b1)"/>`);
  // 後ろ髪（肩にかかる）
  if(p.hl==='chin')o.push(`<path d="M${cx-cw-4.6},${ye+4} L${cx-cw-4},${ch-1} Q${cx},${ch+7} ${cx+cw+4},${ch-1} L${cx+cw+4.6},${ye+4}Z" fill="${HD}"/>`);
  if(p.tail){const sd=p.flip?-1:1,X=d=>cx+sd*d;o.push(`<path d="M${X(nw-1)},${ch-8} C${X(cw+5)},${ch-6} ${X(cw+6)},${ys+2} ${X(cw+1)},${ys+12} Q${X(cw-1)},${ys+15} ${X(cw-3)},${ys+11} C${X(cw-1)},${ys+2} ${X(nw+3)},${ch+2} ${X(nw-1)},${ch-2}Z" fill="${HD}"/>`)}
  if(p.bl)for(const sd of[-1,1]){const X=d=>cx+sd*d, L=ys+p.bl+(sd<0?2:-2);o.push(`<path d="M${X(cw+5)},${ye-2} C${X(cw+6.6)},${ye+24} ${X(cw+6.4)},${ch+8} ${X(cw+4.6)},${L-5} Q${X(cw+4)},${L-.6} ${X(cw+2.6)},${L} Q${X(cw+1.8)},${L-1.2} ${X(cw+1)},${L-.6} Q${X(cw)},${L+1.2} ${X(cw-1.4)},${L+1} Q${X(cw-2.2)},${L-.8} ${X(cw-3)},${L-.4} Q${X(cw-4)},${L+.2} ${X(cw-4.8)},${L-1.6} C${X(cw-7)},${L-10} ${X(nw+2.5)},${ch+6} ${X(nw+1)},${ch-6} L${X(cw-2)},${ye+4}Z" fill="${HD}"/><path d="M${X(cw+3.6)},${ye+12} C${X(cw+5)},${ye+28} ${X(cw+4.4)},${ch+8} ${X(cw+2.6)},${L-3} M${X(cw+1)},${ye+18} C${X(cw+2)},${ch} ${X(cw+1)},${ch+8} ${X(cw-.8)},${L-1} M${X(cw-2)},${ch} C${X(cw-1.6)},${ch+6} ${X(cw-2.4)},${ch+12} ${X(cw-3.2)},${L-4}" stroke="${Hc}" stroke-opacity=".6" stroke-width=".6" fill="none" stroke-linecap="round"/>`)}
  // 首（顔幅の6〜7割）とあご下の影
  o.push(`<path d="M${cx-nw},${ym-4} L${cx-nw-1.6},${ys+5} Q${cx},${ys+10} ${cx+nw+1.6},${ys+5} L${cx+nw},${ym-4}Z" fill="${S}"/>`);
  o.push(`<path d="M${cx-nw-.4},${ym-2} L${cx-nw-1},${ch+1.5} Q${cx},${ch+9.5} ${cx+nw+1},${ch+1.5} L${cx+nw+.4},${ym-2}Z" fill="${SD}" opacity=".3" filter="url(#${u}b1)" clip-path="url(#${u}n)"/>`);
  o.push(`</g>`);
  // 頭
  o.push(`<g class="head" style="--d:${p.d}s;--t:${p.tilt}deg;transform-origin:${cx}px ${ch+2}px">`);
  const ey=(ye+yn)/2+.5;
  for(const sd of[-1,1])o.push(`<path d="M${cx+sd*(cw-.6)},${ey-5.6} C${cx+sd*(cw+1.3+eE)},${ey-6.6} ${cx+sd*(cw+1.6+eE)},${ey+2} ${cx+sd*(cw+.9+eE*.4)},${ey+5.4} L${cx+sd*(cw-1)},${ey+4.6}Z" fill="${sd>0?mixc(S,SD,.3):mixc(S,SS,.5)}"/><path d="M${cx+sd*(cw+.4)},${ey-3.6} q${sd*(.8+eE*.5)},2 ${sd*.3},5" stroke="${SD}" stroke-opacity=".45" stroke-width=".7" fill="none"/>`);
  o.push(`<path d="${FACE}" fill="${S}"/>`);
  o.push(`<g clip-path="url(#${u}f)"><rect x="${cx-cw-2}" y="${top}" width="${cw*2+4}" height="${H+2}" fill="url(#${u}gf)"/>`);
  o.push(`<ellipse cx="${cx-cw*.52}" cy="${yn+.5}" rx="6" ry="4.2" fill="#D9806E" opacity="${p.female?.2:.12}" filter="url(#${u}b2)"/><ellipse cx="${cx+cw*.52}" cy="${yn+.5}" rx="6" ry="4.2" fill="#D9806E" opacity="${p.female?.2:.12}" filter="url(#${u}b2)"/>`);
  o.push(`<path d="M${cx-jw-3},${ym+2} Q${cx},${ch+1} ${cx+jw+3},${ym+2} L${cx+jw+3},${ch+4} L${cx-jw-3},${ch+4}Z" fill="${SD}" opacity=".16" filter="url(#${u}b1)"/>`);
  for(const sd of[-1,1])o.push(`<ellipse cx="${cx+sd*p.ex}" cy="${ye-1.4}" rx="${p.ea+2.8}" ry="4" fill="${SD}" opacity="${p.sock||.3}" filter="url(#${u}b1)"/><ellipse cx="${cx+sd*cw*.8}" cy="${yn+3}" rx="4.4" ry="9" fill="${SD}" opacity="${R((sd>0?.19:.12)*dp)}" filter="url(#${u}b2)"/><ellipse cx="${cx+sd*cw*.86}" cy="${ye-13}" rx="3.4" ry="7" fill="${SD}" opacity="${R(.14*dp)}" filter="url(#${u}b2)"/>`);
  o.push(`<ellipse cx="${cx-3}" cy="${ye-14}" rx="${cw*.5}" ry="5" fill="#fff" opacity=".13" filter="url(#${u}b2)"/><ellipse cx="${cx-cw*.42}" cy="${ye+5.5}" rx="4.6" ry="2.6" fill="#fff" opacity=".1" filter="url(#${u}b2)"/>`);
  if(p.bags)for(const sd of[-1,1])o.push(`<ellipse cx="${cx+sd*p.ex}" cy="${ye+4.3}" rx="${p.ea+1.2}" ry="1.7" fill="${SD}" opacity="${p.female?.2:.3}" filter="url(#${u}b1)"/><path d="M${cx+sd*(p.ex-p.ea)},${ye+4.6} q${sd*p.ea},2.4 ${sd*(p.ea*2+.6)},.2" stroke="${SD}" stroke-opacity=".3" stroke-width=".6" fill="none"/>`);
  if(p.old){
    o.push(`<path d="M${cx-p.nw-1.8},${yn-1} Q${cx-p.mw-3},${ym-2} ${cx-p.mw-1.6},${ym+2.6} M${cx+p.nw+1.8},${yn-1} Q${cx+p.mw+3},${ym-2} ${cx+p.mw+1.6},${ym+2.6}" stroke="${SD}" stroke-opacity=".55" stroke-width="1.5" fill="none" stroke-linecap="round" filter="url(#${u}b1)"/>`);
    o.push(`<path d="M${cx-p.ex-p.ea+.6},${ye+3.4} q${p.ea},2 ${p.ea*2-1},.2 M${cx+p.ex-p.ea+.4},${ye+3.4} q${p.ea},2 ${p.ea*2-1},.2 M${cx-9},${ye-15} q9,-1.6 18,0 M${cx-7},${ye-18.6} q7,-1.2 14,0" stroke="${SD}" stroke-opacity=".34" stroke-width=".9" fill="none" stroke-linecap="round" filter="url(#${u}b1)"/>`);
  }
  o.push(`</g>`);
  let stubJ='';
  if(p.stubble){
    const sc='#4E4A47', dots=(n,x0,x1,y0,y1)=>{let t='';for(let i=0;i<n;i++){const x=x0+rnd()*(x1-x0), y=y0+rnd()*(y1-y0);t+=`<circle cx="${R(x)}" cy="${R(y)}" r="${R(.09+rnd()*.09)}" fill="${rnd()<.3?'#A9A49E':sc}" opacity="${R(.3+rnd()*.25)}"/>`}return t};
    stubJ=`<path d="M${cx-jw-2},${ym} Q${cx-jw},${ch-1} ${cx},${ch+1} Q${cx+jw},${ch-1} ${cx+jw+2},${ym} Q${cx+jw-3},${ym+4} ${cx+p.mw+2},${ym+3.2} Q${cx},${ym+5.5} ${cx-p.mw-2},${ym+3.2} Q${cx-jw+3},${ym+4} ${cx-jw-2},${ym}Z" fill="${sc}" opacity=".13" filter="url(#${u}b2)"/>`+dots(260,cx-jw-1,cx+jw+1,ym+2.6,ch);
    o.push(`<g clip-path="url(#${u}f)"><path d="M${cx-p.mw-2.5},${ym+.5} Q${cx-p.mw-1},${yn+2.2} ${cx},${yn+2.6} Q${cx+p.mw+1},${yn+2.2} ${cx+p.mw+2.5},${ym+.5} Q${cx},${ym-2} ${cx-p.mw-2.5},${ym+.5}Z" fill="${sc}" opacity=".13" filter="url(#${u}b2)"/>${dots(80,cx-p.mw-1.5,cx+p.mw+1.5,yn+2.4,ym-.6)}</g>`);
  }
  o.push(`<defs><clipPath id="${u}j"><rect x="${cx-cw-4}" y="${ym}" width="${cw*2+8}" height="${H}"/></clipPath></defs>`);
  o.push(`<g class="jaw" style="transform-origin:${cx}px ${ym}px"><g clip-path="url(#${u}j)"><path d="${FACE}" fill="${S}"/><g clip-path="url(#${u}f)"><rect x="${cx-cw-2}" y="${top}" width="${cw*2+4}" height="${H+2}" fill="url(#${u}gf)"/><path d="M${cx-jw-3},${ym+2} Q${cx},${ch+1} ${cx+jw+3},${ym+2} L${cx+jw+3},${ch+4} L${cx-jw-3},${ch+4}Z" fill="${SD}" opacity=".16" filter="url(#${u}b1)"/>${stubJ}</g></g></g>`);
  // 目（小さい黒目・線ではなく影のふち）
  for(const sd of[-1,1]){
    const x=cx+sd*p.ex, y=ye+(sd>0?p.asym:0), a=p.ea*1.12, eo=p.eo*1.2, ti=p.eti, id=u+(sd<0?'l':'r');
    const upper=`M${x-sd*a},${y+.35} Q${x-sd*.7},${y-eo*2} ${x+sd*a},${y+ti}`;
    const shape=`${upper} Q${x+sd*.5},${y+(p.lo||1.9)} ${x-sd*a},${y+.35}Z`;if(rx)o.push('<g class="e0">');
    o.push(`<defs><clipPath id="${id}"><path d="${shape}"/></clipPath></defs><path d="${shape}" fill="#EFE9E3"/>`);
    o.push(`<g clip-path="url(#${id})"><g class="ir"><circle cx="${x}" cy="${y-.25}" r="${a*(p.ir||.43)}" fill="${p.iris}"/><circle cx="${x}" cy="${y-.25}" r="${p.ir?a*p.ir*.47:a*.2}" fill="#140E0C"/><circle cx="${x-.7}" cy="${y-1}" r="${p.ir?.8:.42}" fill="#fff" opacity=".85"/></g><path d="${upper}" stroke="#000" stroke-opacity=".28" stroke-width="1.8" fill="none"/></g>`);
    o.push(`<path d="${upper}" stroke="#2C201C" stroke-width="${p.female?1.2:.95}" fill="none" stroke-linecap="round"/>`);
    o.push(`<path d="M${x-sd*(a-.8)},${y-eo-1} Q${x-sd*.4},${y-eo*2-1.3} ${x+sd*(a-.2)},${y+ti-1.2}" stroke="${SD}" stroke-opacity="${p.dbl===0?0:.62}" stroke-width=".6" fill="none" stroke-linecap="round"/><path d="M${x-sd*a*.8},${y+1.7} Q${x},${y+2.9} ${x+sd*a*.85},${y+1.5}" stroke="${SD}" stroke-opacity=".34" stroke-width=".5" fill="none" stroke-linecap="round"/>`);
    o.push(`<ellipse class="lid" style="--b:${p.d*1.9}s" cx="${x}" cy="${y-.2}" rx="${a+.9}" ry="${eo+1.5}" fill="${mixc(S,SD,.12)}"/>`);
    if(rx){const e1=clamp(eo*1.35,a*.74,a*.98),up=`M${x-sd*a},${y+.5} Q${x-sd*.7},${y-e1*2} ${x+sd*a},${y+ti*.6}`,s1=`${up} Q${x+sd*.5},${y+(p.lo||1.9)+1.5} ${x-sd*a},${y+.5}Z`,r1=a*Math.max(.5,p.ir||0);
      o.push(`</g><g class="e1"><defs><clipPath id="${id}w"><path d="${s1}"/></clipPath></defs><path d="${s1}" fill="#F6F2EE"/><g clip-path="url(#${id}w)"><circle cx="${x}" cy="${y-.5}" r="${r1}" fill="${p.iris}"/><circle cx="${x}" cy="${y-.5}" r="${r1*.52}" fill="#140E0C"/><circle cx="${x-.9}" cy="${y-1.6}" r=".95" fill="#fff"/><circle cx="${x+.9}" cy="${y+.6}" r=".45" fill="#fff" opacity=".9"/></g><path d="${up}" stroke="#2C201C" stroke-width="${p.female?1.3:1.05}" fill="none" stroke-linecap="round"/></g><g class="bw" style="transform-origin:${x}px ${y-eo-4.4}px;--s:${sd}">`)}
    const by=y-eo-4.4+(sd>0?p.browAs:0)-(p.browY||0), th=p.browTh, ar=p.browAr, ix=x-sd*(a+1.4), ox=x+sd*(a+2);
    o.push(`<path d="M${ix},${by-th*.45} Q${x},${by-th*.5-ar} ${ox},${by+p.browTail} Q${x},${by+th*.5-ar*.7} ${ix},${by+th*.55}Z" fill="${p.brow}" opacity=".88"/>`);
    if(rx)o.push('</g>');
  }
  // 鼻（線なし・影で）
  o.push(`<path d="M${cx+.9},${ye+1.5} L${cx+p.nw*.95+.8},${yn-2.6} L${cx+.5},${yn-2}Z" fill="${SD}" opacity="${R(Math.min(.8,.44*dp))}" filter="url(#${u}b1)"/><path d="M${cx+.6},${ye-2} L${cx+p.nw*.5+.8},${yn-3} L${cx+.2},${yn-3}Z" fill="${SD}" opacity=".2"/><ellipse cx="${cx-.7}" cy="${yn-2.7}" rx="1.3" ry="1.9" fill="#fff" opacity=".2" filter="url(#${u}b1)"/><path d="M${cx-p.nw-.6},${yn+.2} Q${cx},${yn+3.6} ${cx+p.nw+.9},${yn+.2} Q${cx},${yn+1.6} ${cx-p.nw-.6},${yn+.2}Z" fill="${SD}" opacity=".3" filter="url(#${u}b1)"/>`);
  o.push(`<ellipse cx="${cx-p.nw-.5}" cy="${yn-1.3}" rx="1.1" ry="1.9" fill="${SD}" opacity=".3" filter="url(#${u}b1)"/><ellipse cx="${cx+p.nw+.5}" cy="${yn-1.3}" rx="1.3" ry="2" fill="${SD}" opacity=".4" filter="url(#${u}b1)"/>`);
  o.push(`<path d="M${cx-p.nw},${yn-.5} Q${cx},${yn+2.5} ${cx+p.nw},${yn-.5} Q${cx},${yn+.7} ${cx-p.nw},${yn-.5}Z" fill="${SD}" opacity=".55"/><ellipse cx="${cx-p.nw*.55}" cy="${yn+.25}" rx=".95" ry=".5" fill="#4A2C24" opacity=".6"/><ellipse cx="${cx+p.nw*.55}" cy="${yn+.25}" rx=".95" ry=".5" fill="#4A2C24" opacity=".6"/>`);
  // 口（ふだんは閉じている）
  const lipU=p.female?mixc(S,'#B45A5E',.62):mixc(S,'#9A5A50',.5), lipL=sh(lipU,.14), lipD=mixc(lipU,'#3A1C1C',.6), mw=p.mw, lf=p.lf, cA=p.cA, cB=p.cB;
  const lipTop=(dy)=>`M${cx-mw},${ym+cA+dy} Q${cx-mw*.45},${ym-1.5*lf+dy} ${cx-.9},${ym-1.15*lf+dy} Q${cx},${ym-.7*lf+dy} ${cx+.9},${ym-1.15*lf+dy} Q${cx+mw*.45},${ym-1.5*lf+dy} ${cx+mw},${ym+cB+dy}`;
  o.push(`<ellipse cx="${cx}" cy="${ym+3.4*lf+1.6}" rx="${mw*.62}" ry="1.5" fill="${SD}" opacity=".46" filter="url(#${u}b1)"/>`);
  o.push(`<g class="ms"><path d="M${cx-mw*.86},${ym+.5} Q${cx},${ym+1.1} ${cx+mw*.86},${ym+.5} Q${cx},${ym+3.5*lf} ${cx-mw*.86},${ym+.5}Z" fill="${lipL}"/><path d="${lipTop(0)} Q${cx},${ym+1} ${cx-mw},${ym+cA}Z" fill="${lipU}"/><path d="M${cx-mw},${ym+cA} Q${cx},${ym+1.1} ${cx+mw},${ym+cB}" stroke="${lipD}" stroke-opacity=".6" stroke-width=".5" fill="none" stroke-linecap="round"/><ellipse cx="${cx-mw-.3}" cy="${ym+cA+.3}" rx="1.1" ry=".9" fill="${SD}" opacity=".4" filter="url(#${u}b1)"/><ellipse cx="${cx+mw+.3}" cy="${ym+cB+.3}" rx="1.1" ry=".9" fill="${SD}" opacity=".45" filter="url(#${u}b1)"/></g>`);
  if(p.grin)o.push(`<g class="ms"><path d="M${cx-mw-.8},${ym+cA+.2} Q${cx},${ym+1.4} ${cx+mw+.8},${ym+cB+.2} Q${cx},${ym+8.4} ${cx-mw-.8},${ym+cA+.2}Z" fill="#54202A"/><path d="M${cx-mw*.88},${ym+cA*.5+.4} Q${cx},${ym+1.5} ${cx+mw*.88},${ym+cB*.5+.4} Q${cx},${ym+4.6} ${cx-mw*.88},${ym+cA*.5+.4}Z" fill="#F0EBE4"/><path d="M${cx-mw*.72},${ym+3.4} Q${cx},${ym+6.6} ${cx+mw*.72},${ym+3.4} Q${cx},${ym+8.8} ${cx-mw*.72},${ym+3.4}Z" fill="${lipL}"/><path d="${lipTop(0)} Q${cx},${ym+1.5} ${cx-mw},${ym+cA}Z" fill="${lipU}"/></g>`);
  if(rx){const w=Math.max(mw*1.22,7),v=Math.max(mw*.95,5.6);
    // 返しの後の口（うれしい・会釈・しょんぼり）と 染まった頬。話している間（on）は 話す口だけを出す
    o.push(`<g class="bl" clip-path="url(#${u}f)">${[-1,1].map(q=>`<ellipse cx="${cx+q*cw*.6}" cy="${yn+1}" rx="5.6" ry="3.4" fill="#F0606E" opacity=".72" filter="url(#${u}b2)"/>`).join('')}</g>`);
    o.push(`<path class="as" d="M${cx-cw-2},${ye-25} q7.5,10 0,14.500 q-7.5,-4.500 0,-14.500z" fill="#5DB4EC" stroke="#fff" stroke-width="1.2"/>`);
    o.push(`<g class="mr mg"><path d="M${cx-w},${ym-1.9} Q${cx},${ym+.9} ${cx+w},${ym-1.9} Q${cx+w*.74},${ym+6.6} ${cx},${ym+6.9} Q${cx-w*.74},${ym+6.6} ${cx-w},${ym-1.9}Z" fill="#54202A" stroke="${lipU}" stroke-width="1.1" stroke-linejoin="round"/><path d="M${cx-w*.86},${ym-1.2} Q${cx},${ym+1.2} ${cx+w*.86},${ym-1.2} Q${cx+w*.6},${ym+2.5} ${cx},${ym+2.8} Q${cx-w*.6},${ym+2.5} ${cx-w*.86},${ym-1.2}Z" fill="#F6F1EA"/><ellipse cx="${cx}" cy="${ym+5.5}" rx="${w*.4}" ry="1.2" fill="#C8656F"/></g>`);
    o.push(`<g class="mr mm"><path d="M${cx-v},${ym-1.5} Q${cx},${ym+5.4} ${cx+v},${ym-1.5} Q${cx},${ym+2.4} ${cx-v},${ym-1.5}Z" fill="${lipU}"/><path d="M${cx-v-.5},${ym-1.8} Q${cx},${ym+3} ${cx+v+.5},${ym-1.8}" stroke="${lipD}" stroke-width=".8" fill="none" stroke-linecap="round"/></g>`);
    o.push(`<g class="mr mb"><path d="M${cx-v*.8},${ym+2.3} Q${cx},${ym-2.4} ${cx+v*.8},${ym+2.3} Q${cx},${ym+1.6} ${cx-v*.8},${ym+2.3}Z" fill="${lipU}"/><path d="M${cx-v*.86},${ym+2.6} Q${cx},${ym-1.2} ${cx+v*.86},${ym+2.6}" stroke="${lipD}" stroke-width=".8" fill="none" stroke-linecap="round"/></g>`)}
  if(p.exp==='smile'||p.grin)o.push(`<g clip-path="url(#${u}f)"><path d="M${cx-p.nw-2},${yn} Q${cx-mw-3.4},${ym-2.5} ${cx-mw-2},${ym+2.4} M${cx+p.nw+2},${yn} Q${cx+mw+3.4},${ym-2.5} ${cx+mw+2},${ym+2.4}" stroke="${SD}" stroke-opacity=".34" stroke-width="1.3" fill="none" stroke-linecap="round" filter="url(#${u}b1)"/><ellipse cx="${cx-cw*.5}" cy="${yn+1}" rx="5" ry="3.4" fill="#E08A78" opacity=".16" filter="url(#${u}b2)"/><ellipse cx="${cx+cw*.5}" cy="${yn+1}" rx="5" ry="3.4" fill="#E08A78" opacity=".16" filter="url(#${u}b2)"/></g>`);
  if(p.cheekB)o.push(`<g clip-path="url(#${u}f)"><path d="M${cx-cw+1},${yn-3} Q${cx-cw*.62},${yn+1} ${cx-cw*.7},${ym+2} M${cx+cw-1},${yn-3} Q${cx+cw*.62},${yn+1} ${cx+cw*.7},${ym+2}" stroke="${SD}" stroke-opacity=".38" stroke-width="2.6" fill="none" stroke-linecap="round" filter="url(#${u}b2)"/><ellipse cx="${cx-cw*.6}" cy="${yn-3.5}" rx="4" ry="2" fill="#fff" opacity=".16" filter="url(#${u}b1)"/><ellipse cx="${cx+cw*.55}" cy="${yn-3.5}" rx="3.6" ry="2" fill="#fff" opacity=".1" filter="url(#${u}b1)"/></g>`);
  if(p.mole)o.push(`<circle cx="${R(cx+p.moleX*cw*.7)}" cy="${R(ye+2+p.moleY*(ch-ye-5))}" r=".55" fill="#4A3028" opacity=".75"/>`);
  if(p.nose==='bulb')o.push(`<ellipse cx="${cx}" cy="${yn-1.4}" rx="${p.nw*.8}" ry="2.2" fill="${SD}" opacity=".16" filter="url(#${u}b1)"/><ellipse cx="${cx-.5}" cy="${yn-2}" rx="${p.nw*.42}" ry="1.4" fill="#fff" opacity=".2" filter="url(#${u}b1)"/>`);
  if(p.nose==='long')o.push(`<path d="M${cx+1.2},${ye-3} L${cx+p.nw*.9+1.2},${yn-1.6} L${cx+.9},${yn-1.2}Z" fill="${SD}" opacity=".22" filter="url(#${u}b1)"/>`);
  o.push(`<g class="mo"><path d="M${cx-mw*.9},${ym-.2} Q${cx},${ym-.9} ${cx+mw*.9},${ym-.2} Q${cx+mw*.72},${ym+6.4} ${cx},${ym+6.9} Q${cx-mw*.72},${ym+6.4} ${cx-mw*.9},${ym-.2}Z" fill="#54202A"/><path d="M${cx-mw*.72},${ym-.1} Q${cx},${ym-.7} ${cx+mw*.72},${ym-.1} L${cx+mw*.62},${ym+1.7} Q${cx},${ym+2.1} ${cx-mw*.62},${ym+1.7}Z" fill="#F0EBE4"/><ellipse cx="${cx}" cy="${ym+5.2}" rx="${mw*.42}" ry="1.4" fill="#B5606A"/><path d="M${cx-mw*.8},${ym+4.6} Q${cx},${ym+8.2} ${cx+mw*.8},${ym+4.6} Q${cx},${ym+10.2*lf} ${cx-mw*.8},${ym+4.6}Z" fill="${lipL}"/><path d="${lipTop(-.3)} Q${cx},${ym-.4} ${cx-mw},${ym+cA-.3}Z" fill="${lipU}"/></g>`);
  if(p.flip)o.push(`<g transform="translate(${2*cx},0) scale(-1,1)">`);
  // 髪（ひとかたまりの形＋額に落ちる影＋毛流れ＋つや）
  const hf=`fill="url(#${u}gh)"`;
  const hairOut=(d,dark,light,gloss,locks=[])=>{
    o.push(`<defs><clipPath id="${u}h"><path d="${d}"/></clipPath></defs>`);
    o.push(`<g clip-path="url(#${u}f)"><path d="${d}" transform="translate(0,2)" fill="${SD}" opacity=".55" filter="url(#${u}b1)"/>${locks.map(l=>`<path d="${l}" transform="translate(.6,1.8)" fill="${SD}" opacity=".5" filter="url(#${u}b1)"/>`).join('')}</g>`);
    o.push(`<path d="${d}" ${hf}/>`);
    o.push(`<g clip-path="url(#${u}h)"><ellipse cx="${cx-cw-1}" cy="${ye-8}" rx="5" ry="17" fill="${HD}" opacity=".5" filter="url(#${u}b2)"/><ellipse cx="${cx+cw+1}" cy="${ye-8}" rx="6" ry="17" fill="${HD}" opacity=".62" filter="url(#${u}b2)"/><path d="M${cx-cw-2},${ye-20} Q${cx},${top+8} ${cx+cw+2},${ye-20}" stroke="${HD}" stroke-opacity=".3" stroke-width="5" fill="none" filter="url(#${u}b2)"/>${gloss}<path d="M${cx-cw*.72},${top+2.5} Q${cx-2},${top-6.5} ${cx+cw*.55},${top+3}" stroke="${sh(Hc,.5)}" stroke-opacity=".34" stroke-width="2.4" fill="none" stroke-linecap="round" filter="url(#${u}b1)"/><path d="${dark}" stroke="${HD}" stroke-opacity=".62" stroke-width=".6" fill="none" stroke-linecap="round"/><path d="${light}" stroke="${HL}" stroke-opacity=".55" stroke-width=".5" fill="none" stroke-linecap="round"/></g>`);
    locks.forEach((l,i)=>o.push(`<path d="${l}" fill="${i%2?Hc:mixc(Hc,HD,.45)}"/>`));
  };
  if(p.hairT==='short'){
    const d=`M${cx-cw+.9},${ye+3.5} L${cx-cw-.8},${ye+1} C${cx-cw-2.4},${ye-6} ${cx-cw-3.6},${ye-15} ${cx-cw-1.6},${ye-23} C${cx-cw+1.5},${top-6.5} ${cx-12},${top-11.6} ${cx-2},${top-11.6} C${cx+9},${top-11.6} ${cx+cw-2},${top-7.5} ${cx+cw+1.4},${ye-23} C${cx+cw+3.6},${ye-15} ${cx+cw+2.4},${ye-6} ${cx+cw+.8},${ye+1} L${cx+cw-.9},${ye+3.5} C${cx+cw-.5},${ye-3} ${cx+cw-1.1},${ye-8} ${cx+cw-2.6},${ye-12.5} C${cx+cw-7},${ye-13} ${cx+4},${ye-15.5} ${cx-9},${ye-21.5} C${cx-13},${ye-20.5} ${cx-cw+5},${ye-17} ${cx-cw+2.6},${ye-12.5} C${cx-cw+1.1},${ye-8} ${cx-cw+.5},${ye-3} ${cx-cw+.9},${ye+3.5}Z`;
    // 束: 根元(分け目あたり)から額へ、先細りで流れる
    const lock=(x0,y0,x1,y1,w,bend)=>{const mx=(x0+x1)/2+bend, my=(y0+y1)/2-Math.abs(bend)*.4;return`M${R(x0-w)},${R(y0)} Q${R(mx-w*.75)},${R(my+1.2)} ${R(x1)},${R(y1)} Q${R(mx+w*.75)},${R(my-1.2)} ${R(x0+w)},${R(y0)}Z`};
    const rx0=cx-8, ry0=ye-24;
    const locks=[lock(cx-1,ye-23,cx+6.5,ye-14.3,2.6,1.6),lock(cx+7,ye-22,cx+14.5,ye-12.3,2.6,1.4)];
    let dk='',lt='';
    for(let i=-8;i<=10;i++){const x0=rx0+i*.9+rnd()*.6, y0=top-9.5+Math.abs(i)*.3, x1=cx+i*2.6+rnd(), y1=ye-21-rnd(), t=`M${R(x0)},${R(y0)} Q${R(x0+i*1.3)},${R((y0+y1)/2-1.5)} ${R(x1)},${R(y1)} `;if((i+9)%3===0)lt+=t;else dk+=t}
    for(const sd of[-1,1])for(let k=0;k<5;k++){const x=cx+sd*(cw-1.4+k*1);dk+=`M${R(x)},${R(ye-19+k*1.4+rnd())} Q${R(x+sd*1.2)},${R(ye-10)} ${R(x+sd*.1)},${R(ye-.5-k*.5)} `}
    hairOut(d,dk,lt,`<ellipse cx="${cx-2}" cy="${top-2}" rx="14" ry="3.6" fill="${sh(Hc,.4)}" opacity=".33" filter="url(#${u}b2)"/>`,locks);
  }else if(p.hairT==='gen'){
    const hv=p.hv, hs=p.hs, lg=p.hl!=='ear', yb=p.hl==='chin'?ye+22.5:ye+27, Tx=lg?cw-3:cw-2.6, Ty=lg?ye-6:ye-12.5, px=cx-6, hy=top+10, eb=ye-9.2+(p.fb||0);
    let fr;
    if(p.fr==='sweep')fr=`C${cx+Tx-4.4},${Ty-.5} ${cx+4},${ye-15.5} ${cx-9},${ye-21.5} C${cx-13},${ye-20.5} ${cx-Tx+2.4},${Ty-4.5} ${cx-Tx},${Ty}`;
    else if(p.fr==='arch')fr=`C${cx+cw-6},${Ty-7} ${cx+6},${ye-19} ${px+1.5},${hy} C${cx-12},${ye-19.5} ${cx-cw+4},${Ty-8} ${cx-Tx},${Ty}`;
    else if(p.fr==='up')fr=`C${cx+Tx-2},${ye-20} ${cx+11},${ye-23.6} ${cx},${ye-23.6} C${cx-11},${ye-23.6} ${cx-Tx+2},${ye-20} ${cx-Tx},${Ty}`;
    else if(p.fr==='center')fr=`C${cx+Tx-2},${Ty-6} ${cx+5},${ye-17} ${cx},${top+9} C${cx-5},${ye-17} ${cx-Tx+2},${Ty-6} ${cx-Tx},${Ty}`;
    else{const sl=(rnd()-.5)*2.6, bx=Tx-(lg?2.5:5.5), n=3+Math.floor(rnd()*3);let q=`C${cx+Tx-.8},${R(Ty+2)} ${cx+bx+1.6},${R(eb-1.5+sl)} ${R(cx+bx-1)},${R(eb+.4+sl)}`, x0=bx-1;for(let i=0;i<n;i++){const x1=bx-1-(2*bx-2)*(i+1)/n+(i<n-1?(rnd()-.5)*2.4:0), yl=eb+sl*(1-2*(i+1)/n), dip=.9+rnd()*1.5, up=i<n-1?1+rnd()*2.2:0;q+=` Q${R(cx+(x0+x1)/2)},${R(yl+dip+sl*.3)} ${R(cx+x1)},${R(yl-up)}`;x0=x1}fr=q+` C${cx-bx-1.6},${R(eb-2-sl)} ${cx-Tx+.8},${R(Ty+2)} ${cx-Tx},${Ty}`}
    let d;
    if(!lg)d=`M${cx-cw+.9},${ye+3.5} L${cx-cw-.8},${ye+1} C${cx-cw-.8-hs*.45},${ye-6} ${cx-cw-.8-hs*.8},${ye-15} ${cx-cw-hs*.45},${ye-23} C${cx-cw+1.5},${top-hv*.55} ${cx-12},${R(top-hv+rnd()*1.6-.8)} ${cx-2},${top-hv} C${cx+9},${R(top-hv+rnd()*1.6-.8)} ${cx+cw-2},${top-hv*.65} ${cx+cw+hs*.4},${ye-23} C${cx+cw+.8+hs*.8},${ye-15} ${cx+cw+.8+hs*.45},${ye-6} ${cx+cw+.8},${ye+1} L${cx+cw-.9},${ye+3.5} C${cx+cw-.5},${ye-3} ${cx+cw-1.1},${ye-8} ${cx+Tx},${Ty} ${fr} C${cx-cw+1.1},${ye-8} ${cx-cw+.5},${ye-3} ${cx-cw+.9},${ye+3.5}Z`;
    else d=`M${cx-cw+.2},${yb-2} L${cx-cw-3.4},${yb} C${cx-cw-5},${yb-8} ${cx-cw-5.6},${ye+9} ${cx-cw-5.4},${ye-2} C${cx-cw-5.6},${ye-23} ${cx-13},${top-hv} ${cx-1},${top-hv} C${cx+11},${top-hv} ${cx+cw+5.5},${ye-24} ${cx+cw+5.6},${ye-2} C${cx+cw+5.8},${ye+9} ${cx+cw+5},${yb-8} ${cx+cw+3.6},${yb} L${cx+cw-.4},${yb-2} C${cx+cw-1.2},${ye+14} ${cx+cw-1.4},${ye+2} ${cx+Tx},${Ty} ${fr} C${cx-cw+1.4},${ye+2} ${cx-cw+1.2},${ye+14} ${cx-cw+.2},${yb-2}Z`;
    const lock=(x0,y0,x1,y1,w,bend)=>{const mx=(x0+x1)/2+bend, my=(y0+y1)/2-Math.abs(bend)*.4;return`M${R(x0-w)},${R(y0)} Q${R(mx-w*.75)},${R(my+1.2)} ${R(x1)},${R(y1)} Q${R(mx+w*.75)},${R(my-1.2)} ${R(x0+w)},${R(y0)}Z`};
    const locks=[];
    if(p.fr==='sweep'&&!lg)locks.push(lock(cx-1,ye-23,cx+6.5,ye-14.3,2.6,1.6),lock(cx+7,ye-22,cx+14.5,ye-12.3,2.6,1.4));
    let dk='',lt='';
    const ox=p.fr==='center'||p.fr==='up'?cx:p.fr==='bangs'?cx-4:cx-8, endY=p.fr==='bangs'?eb:ye-17;
    if(!p.buzz){
      for(let i=-8;i<=9;i++){const x0=ox+i*.9+rnd()*.6, y0=top-hv+1.6+Math.abs(i)*.3, x1=cx+i*(lg?3.3:2.6)+rnd(), y1=endY-rnd()*2+Math.abs(i)*(lg?1.6:.3), t=`M${R(x0)},${R(y0)} Q${R(x0+i*1.3)},${R((y0+y1)/2-1.5)} ${R(x1)},${R(y1)} `;if((i+9)%3===0)lt+=t;else dk+=t}
      for(const sd of[-1,1])for(let k=0;k<5;k++){const x=cx+sd*(cw-1.4+k*(lg?1.3:1));dk+=`M${R(x)},${R(ye-19+k*1.4+rnd())} Q${R(x+sd*1.2)},${R(ye-6)} ${R(x+sd*.1)},${R((lg?yb-1:ye-.5)-k*.5)} `}
    }
    if(p.bun)o.push(`<ellipse cx="${cx+1}" cy="${top-hv-1.4}" rx="10" ry="6.8" fill="${mixc(Hc,HD,.5)}"/><path d="M${cx-6},${top-hv-3.6} q7,-3.6 13,.6" stroke="${HL}" stroke-opacity=".4" stroke-width=".6" fill="none"/>`);
    hairOut(d,dk,lt,p.buzz?'':`<ellipse cx="${cx-2}" cy="${top-hv+9}" rx="15" ry="3.4" fill="${sh(Hc,.4)}" opacity=".46" filter="url(#${u}b2)"/>`,locks);
    if(p.wisp)for(const sd of[-1,1])o.push(`<path d="M${cx+sd*(cw-2.2)},${ye-11} C${cx+sd*(cw-.2)},${ye-2} ${cx+sd*(cw-1.6)},${ye+8} ${cx+sd*(cw-.4)},${R(ye+15+rnd()*4)}" stroke="${Hc}" stroke-width=".8" fill="none" stroke-linecap="round" opacity=".85"/>`);
  }else if(p.hairT==='thin'){
    let d='';
    for(const sd of[-1,1]){const X=k=>R(cx+sd*k);d+=`M${X(cw-1.2)},${ye+3} L${X(cw+.8)},${ye+1} C${X(cw+1.1)},${ye-3} ${X(cw+1.4)},${ye-8} ${X(cw+1.2)},${ye-11.5} C${X(cw+1)},${ye-14.5} ${X(cw+.2)},${ye-16.6} ${X(cw-2)},${ye-17.2} C${X(cw-3.2)},${ye-17.4} ${X(cw-3.9)},${ye-16.6} ${X(cw-3.8)},${ye-15.4} C${X(cw-3.2)},${ye-15} ${X(cw-2.2)},${ye-8} ${X(cw-1.2)},${ye+3}Z `}
    let dk='',lt='';
    for(const sd of[-1,1])for(let k=0;k<6;k++){const x=cx+sd*(cw-3+k*.9), t=`M${R(x)},${R(ye-20+k*1.3+rnd()*2)} Q${R(x+sd*(.8+rnd()*.6))},${R(ye-11)} ${R(x+sd*rnd()*.6)},${R(ye-1-k*.6)} `;if(k%3===1)lt+=t;else dk+=t}
    hairOut(d,dk,lt,'');
    let st='';for(let i=0;i<(p.bald?0:13);i++){const x0=cx-cw+4+rnd()*2, y0=ye-21+i*.15+rnd(), x1=cx+cw-5-rnd()*5, y1=top+1.5+i*.75+rnd();st+=`M${R(x0)},${R(y0)} Q${R(cx-4+rnd()*4)},${R(top-3.5+i*1)} ${R(x1)},${R(y1)} `}
    o.push(`<g clip-path="url(#${u}f)"><path d="M${cx-cw-1},${ye-18} Q${cx},${top-12} ${cx+cw+1},${ye-18} L${cx+cw-5},${top+7} Q${cx},${top+13} ${cx-cw+5},${top+7}Z" fill="${Hc}" opacity="${p.bald?.08:.3}" filter="url(#${u}b2)"/><path d="${st}" stroke="${Hc}" stroke-opacity=".7" stroke-width=".45" fill="none" stroke-linecap="round"/><ellipse cx="${cx-4}" cy="${top+6}" rx="8" ry="2.6" fill="#fff" opacity=".22" filter="url(#${u}b2)"/></g>`);
  }else if(p.hairT==='medium'){
    const px=cx-6, hy=top+10;
    const d=`M${px},${top-8.5} C${cx+10},${top-9} ${cx+cw+5.5},${ye-24} ${cx+cw+5.6},${ye-2} C${cx+cw+5.8},${ye+9} ${cx+cw+5},${ye+19} ${cx+cw+3.6},${ye+27} L${cx+cw-.4},${ye+25} C${cx+cw-1.2},${ye+14} ${cx+cw-1.4},${ye+2} ${cx+cw-3},${ye-6} C${cx+cw-6},${ye-13} ${cx+6},${ye-19} ${px+1.5},${hy} C${cx-12},${ye-19.5} ${cx-cw+4},${ye-14} ${cx-cw+2.6},${ye-5} C${cx-cw+1.4},${ye+3} ${cx-cw+1},${ye+14} ${cx-cw+.2},${ye+25} L${cx-cw-3.4},${ye+27} C${cx-cw-5},${ye+19} ${cx-cw-5.6},${ye+9} ${cx-cw-5.4},${ye-2} C${cx-cw-5.6},${ye-23} ${cx-13},${top-9} ${px},${top-8.5}Z`;
    let dk=`M${px},${top-8} Q${px+.4},${top} ${px+1.5},${hy} `,lt='';
    for(let i=0;i<9;i++){const y0=top-7.5+i*1.9, x0=px+.4+i*.12, x1=cx+cw+5-i*.55, y1=ye-16+i*5+rnd()*2, t=`M${R(x0)},${R(y0)} C${R(cx+8-i*.3)},${R(y0+1+i*.6)} ${R(x1-1)},${R(y1-16)} ${R(x1)},${R(y1)} `;if(i%3===1)lt+=t;else dk+=t}
    for(let i=0;i<7;i++){const y0=top-7.5+i*2.3, x1=cx-cw-5+i*.6, y1=ye-14+i*5.5+rnd()*2, t=`M${R(px-.4)},${R(y0)} C${R(cx-13)},${R(y0+1+i*.5)} ${R(x1+1)},${R(y1-15)} ${R(x1)},${R(y1)} `;if(i%3===1)lt+=t;else dk+=t}
    for(const sd of[-1,1])for(let k=0;k<4;k++){const x=cx+sd*(cw+.4+k*1.3);dk+=`M${R(x)},${R(ye+2+k*2+rnd()*2)} Q${R(x+sd*.8)},${R(ye+14)} ${R(x-sd*.2)},${R(ye+26)} `}
    hairOut(d,dk,lt,`<ellipse cx="${cx+4}" cy="${top+3}" rx="19" ry="3.2" fill="${sh(Hc,.45)}" opacity=".32" filter="url(#${u}b2)" transform="rotate(14 ${cx+4} ${top+3})"/>`);
  }else{
    const cyh=ye-9, rx=cw+5.2, ry=cyh-(top-8.5), N=11, a0=208, a1=-28;
    const pt=(a,k)=>{const r=a*Math.PI/180;return[R(cx+rx*k*Math.cos(r)),R(cyh-ry*k*Math.sin(r))]};
    let d=`M${pt(a0,1)}`;
    for(let i=0;i<N;i++){const A=a0+(a1-a0)*(i+1)/N, M=a0+(a1-a0)*(i+.5)/N;d+=` Q${pt(M,1.045+rnd()*.035)} ${pt(A,1)}`}
    d+=` L${cx+cw-.5},${ye+2} C${cx+cw-1.5},${ye-6} ${cx+cw-3.5},${ye-13} ${cx+cw-7.5},${ye-17.5} C${cx+cw-10},${ye-20.5} ${cx+9},${ye-21.6} ${cx+5},${ye-22.6} C${cx-1},${ye-19.6} ${cx-9},${ye-18.4} ${cx-cw+7},${ye-17} C${cx-cw+3.5},${ye-13} ${cx-cw+1.5},${ye-6} ${cx-cw+.5},${ye+2}Z`;
    let dk='',lt='';
    for(let k=0;k<34;k++){const a=(200-rnd()*220)*Math.PI/180, f=.55+rnd()*.42, x=cx+rx*f*Math.cos(a), y=cyh-ry*f*Math.sin(a), w=1.5+rnd()*1.7, up=(rnd()<.5?-1:1)*(1.1+rnd()*1.2), t=`M${R(x-w)},${R(y)} q${R(w)},${R(up)} ${R(w*2)},${R(rnd()-.5)} `;if(k%3===0)lt+=t;else dk+=t}
    hairOut(d,dk,lt,`<ellipse cx="${cx-6}" cy="${top-1}" rx="15" ry="4" fill="${sh(Hc,.5)}" opacity=".4" filter="url(#${u}b2)" transform="rotate(-10 ${cx-6} ${top-1})"/>`);
  }
  if(p.flip)o.push(`</g>`);
  if(p.glasses){const gy=ye+.3, gw=p.ea*2+5.2;o.push(`<g fill="#fff" fill-opacity=".1" stroke="#2E2E36" stroke-width="${p.gsw||.95}"><rect x="${cx-p.ex-gw/2}" y="${gy-4.6}" width="${gw}" height="9" rx="${p.grx||3.4}"/><rect x="${cx+p.ex-gw/2}" y="${gy-4.6+p.asym}" width="${gw}" height="9" rx="${p.grx||3.4}"/><path d="M${cx-p.ex+gw/2},${gy-1.4} q${p.ex-gw/2},-1.6 ${2*p.ex-gw},${p.asym} M${cx-p.ex-gw/2},${gy-2} L${cx-cw-.6},${gy-2.8} M${cx+p.ex+gw/2},${gy-2+p.asym} L${cx+cw+.6},${gy-2.8}" fill="none"/></g>`)}
  // 帽子（p.hat: cap=キャップ / beanie=ニット帽）と 小物（p.acc: h=髪留め / e=イヤリング / b=帽子のバッジ。1人に1つ）。小物の色は p.accC（無ければ推し色）。暗い髪や帽子の上でも沈まないよう 白いふちを付ける
  if(p.hat||p.acc){const k=2.3,A=p.accC||MC,AD=sh(A,-.32),AL=sh(A,.45),ey2=(ye+yn)/2+.5;
    const dot=(x,y)=>`<circle cx="${R(x)}" cy="${R(y)}" r="${R(1.5*k+.55)}" fill="#fff" opacity=".92"/><circle cx="${R(x)}" cy="${R(y)}" r="${R(1.5*k)}" fill="${A}" stroke="${AD}" stroke-width=".45"/><circle cx="${R(x-.45*k)}" cy="${R(y-.5*k)}" r="${R(.42*k)}" fill="${AL}"/>`;
    if(p.hat==='cap'){const HC=p.hatC||'#2F3A56',HD2=sh(HC,-.3),HL2=sh(HC,.14),yb=ye-18.5,V=`M${cx-cw*.98},${yb+.4} Q${cx},${yb-6.5} ${cx+cw*.98},${yb+.4} Q${cx+cw*.86},${yb+7} ${cx},${yb+7.6} Q${cx-cw*.86},${yb+7} ${cx-cw*.98},${yb+.4}Z`;
      o.push(`<path d="M${cx-cw-2.6},${yb} C${cx-cw-3.4},${top-15} ${cx-cw*.5},${top-17} ${cx},${top-17} C${cx+cw*.5},${top-17} ${cx+cw+3.4},${top-15} ${cx+cw+2.6},${yb}Z" fill="${HC}"/><path d="M${cx},${top-17} V${yb}" stroke="${HD2}" stroke-opacity=".5" stroke-width=".6"/><path d="M${cx-cw*.55},${top-15} Q${cx-cw*.62},${top} ${cx-cw*.6},${yb} M${cx+cw*.55},${top-15} Q${cx+cw*.62},${top} ${cx+cw*.6},${yb}" stroke="${HD2}" stroke-opacity=".35" stroke-width=".5" fill="none"/><ellipse cx="${cx-cw*.3}" cy="${top-9}" rx="9" ry="4" fill="${HL2}" opacity=".5" filter="url(#${u}b2)"/>`);
      o.push(`<path d="${V}" fill="#000" opacity=".28" transform="translate(0,2.2)" filter="url(#${u}b1)"/><path d="${V}" fill="${sh(HC,-.14)}"/><path d="M${cx-cw*.98},${yb+.4} Q${cx},${yb-6.5} ${cx+cw*.98},${yb+.4}" stroke="${HD2}" stroke-opacity=".6" stroke-width=".6" fill="none"/>`);
      if(p.acc==='b')o.push(dot(cx-cw*.46,top-3.5))}
    if(p.hat==='beanie'){const HC=p.hatC||'#8A8F96',HD2=sh(HC,-.3),yb=ye-15.5;let rib='';for(let x=-cw;x<=cw;x+=3.4)rib+=`M${R(cx+x)},${R(top-17+Math.abs(x)*.18)} L${R(cx+x*1.06)},${R(yb-8)} `;
      o.push(`<path d="M${cx-cw-3.2},${yb} C${cx-cw-4.6},${top-15} ${cx-cw*.5},${top-18.5} ${cx},${top-18.5} C${cx+cw*.5},${top-18.5} ${cx+cw+4.6},${top-15} ${cx+cw+3.2},${yb} Q${cx},${yb-5.5} ${cx-cw-3.2},${yb}Z" fill="${HC}"/><defs><clipPath id="${u}hb"><path d="M${cx-cw-3.2},${yb} C${cx-cw-4.6},${top-15} ${cx-cw*.5},${top-18.5} ${cx},${top-18.5} C${cx+cw*.5},${top-18.5} ${cx+cw+4.6},${top-15} ${cx+cw+3.2},${yb}Z"/></clipPath></defs><path d="${rib}" stroke="${HD2}" stroke-opacity=".28" stroke-width=".7" fill="none" clip-path="url(#${u}hb)"/>`);
      o.push(`<path d="M${cx-cw-3.6},${yb+.4} Q${cx},${yb-5.2} ${cx+cw+3.6},${yb+.4} L${cx+cw+3.4},${yb-8} Q${cx},${yb-13.6} ${cx-cw-3.4},${yb-8}Z" fill="${sh(HC,-.1)}"/><path d="M${cx-cw-3.4},${yb-8} Q${cx},${yb-13.6} ${cx+cw+3.4},${yb-8}" stroke="${HD2}" stroke-opacity=".5" stroke-width=".6" fill="none"/>`);
      if(p.acc==='b')o.push(dot(cx-cw*.5,yb-7.2))}
    if(p.acc==='e')for(const sd of[-1,1])o.push(dot(cx+sd*(cw+1.2),ey2+5.6+1.5*k));
    if(p.acc==='h'){const hx=R(cx-cw*.80),hy=R(ye-12.5);o.push(`<g transform="rotate(-62 ${hx} ${hy})"><rect x="${R(hx-3.4*k-.55)}" y="${R(hy-k-.55)}" width="${R(6.8*k+1.1)}" height="${R(2*k+1.1)}" rx="${R(k+.55)}" fill="#fff" opacity=".92"/><rect x="${R(hx-3.4*k)}" y="${R(hy-k)}" width="${R(6.8*k)}" height="${R(2*k)}" rx="${R(k)}" fill="${A}" stroke="${AD}" stroke-width=".45"/><rect x="${R(hx-2.4*k)}" y="${R(hy-.6*k)}" width="${R(3*k)}" height="${R(.5*k)}" rx="${R(.25*k)}" fill="${AL}"/></g>`)}}
  // 後ろ姿（3部の終わりで 主人公と同じ列に並んでいる人だけ）：顔の上に 後ろ髪をかぶせる
  if(p.back){const lg=p.hairT==='wavy'||p.style==='long',y1=lg?ys+30:p.female?ch+4:ye+19,w=cw+6,w1=lg?cw+6:p.female?cw+3:cw*.72;let t='';for(let i=-5;i<=5;i++){const x=cx+i*w/5.6;t+=`M${R(cx+i*1.2)},${R(top-6)} C${R(x)},${R(top+6)} ${R(x+i*.3)},${R(ye)} ${R(cx+i*w1/5.6)},${R(y1-3-Math.abs(i)*.8)} `}
    o.push(`<path d="${FACE}" fill="${S}"/><path d="M${cx},${top-10} C${cx+w*.75},${top-10} ${cx+w},${ye-20} ${cx+w},${ye+2} C${cx+w},${ye+12} ${cx+w1},${y1-10} ${cx+w1*.86},${y1-3} Q${cx},${y1+5} ${cx-w1*.86},${y1-3} C${cx-w1},${y1-10} ${cx-w},${ye+12} ${cx-w},${ye+2} C${cx-w},${ye-20} ${cx-w*.75},${top-10} ${cx},${top-10}Z" fill="url(#${u}gh)"/><path d="${t}" stroke="${HD}" stroke-opacity=".45" stroke-width=".8" fill="none"/>`);
    if(p.hairT==='thin')o.push(`<ellipse cx="${cx}" cy="${top+9}" rx="${R(cw*.55)}" ry="13" fill="${S}" opacity=".85" filter="url(#${u}b1)"/>`)}
  o.push(`</g>`);
  o.push(`</g></g>`);
  return o.join('');
}
const mul=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lum=h=>{const n=parseInt(h.slice(1),16);return(.299*(n>>16)+.587*(n>>8&255)+.114*(n&255))/255};
const SK=['#F1D3BC','#EFD0B8','#EBC9AE','#E7C7AE','#E2BA98','#DDB28F','#CFA588','#C4987A'];
const HB=['#1E1A19','#241D1B','#2A211D','#1B1B1F'], HBR=['#3A2924','#4A342A','#5B3F2E'], HDY=['#7A5A3C','#8A6A4A','#9A7B55','#6B4A3A'], HG=['#57534F','#6F6A66','#8C8782','#A7A09A','#C4BFB9'];
const CB=['#2B2B30','#F1EEE8','#5E7C9B','#3D4B63','#6C6A5C','#8A8F96','#7A5C48','#56705A','#B9A98C','#8C3F45','#33383F','#D8D4CC'];
const CV=['#E2536A','#F08A2C','#F2C83A','#57B56B','#3FA7D6','#4A63C8','#9A5BC4','#F29CB7','#E84545','#69C9B9','#B7D94C','#7FD3F2'];
const CP=['#E4C1C9','#C9D6E8','#EADCC4','#CFE0D0','#D9CCE6','#F1EEE8','#F3D9C2','#BFD5D2'];
const LINES=['今日すっごく楽しかったです！','大阪から来ました。また来ます','娘に教えてもらって来ました','今日もよかったよ、また来るわ','初めて来ました、最高でした','ダンスかっこよかった！','歌、泣きそうになりました','ずっと応援してます','次のツアーも行きます','今日の衣装かわいかった','MC笑いました','明日も来ます','遠征してきたかいがありました','体に気をつけてね','また会いに来ます','新曲めっちゃ好きです','友達を連れてきました','誕生日おめでとう！','今日が一番よかった','ありがとう、元気出ました'];
function gen(i,fam){
  const r=mul(i*7919+101), U=(a,b)=>a+(b-a)*r(), pick=a=>a[Math.floor(r()*a.length)], W=ps=>{let t=0;for(const q of ps)t+=q[1];let x=r()*t;for(const q of ps){if((x-=q[1])<0)return q[0]}return ps[0][0]}, nrm=()=>(r()+r()+r()+r()-2)/.58;
  const female=r()<.4, age=W(female?[['y',45],['m',38],['o',17]]:[['y',30],['m',42],['o',28]]), old=age==='o';
  const h=female?clamp(158+nrm()*5.5,145,173):clamp(171+nrm()*6,157,189);
  const fat=clamp(nrm()*.7+(age==='y'?-.15:.25),-1,1.9), f=Math.max(0,fat);
  const p={female:female?1:0,old:old?1:0,h,age};
  p.skin=pick(SK);p.iris=pick(['#3A261E','#2E1F18','#40302A','#33251F']);
  if(female){Object.assign(p,{cw:U(19.6,22.2)+f*1.1,len:U(.9,1.02),jw:U(14,18)+f*1.8,chin:U(6,8.5)+f*1.2,neck:U(.54,.62)+f*.03,sw:Math.max(45,U(45.5,50)+fat*2.4),ex:U(8.3,9.9),ea:U(3.7,4.7),eo:U(1.15,2.05),eti:U(-.8,.6),browTh:U(1,1.6),browAr:U(.4,1.4),browTail:U(.3,1.5),nw:U(2.7,3.9),mw:U(5.3,7.2),lf:U(.7,1.2),sl:U(1.5,8)})}
  else{Object.assign(p,{cw:U(21.4,24.6)+f*1.2,len:U(.97,1.1),jw:U(17,22)+f*1.6,chin:U(8.5,11)+f*1,neck:U(.6,.72)+f*.03,sw:Math.max(50,U(51,57)+fat*3),ex:U(9,10.8),ea:U(3.5,4.5),eo:U(.95,1.6),eti:U(-.5,.5),browTh:U(1.4,2.5),browAr:U(0,1),browTail:U(.5,1.6),nw:U(3.3,4.9),mw:U(6.2,8),lf:U(.6,.95),sl:U(0,6.5)})}
  p.jw=Math.min(p.jw,p.cw-1.6);p.chin=Math.min(p.chin,p.jw-5);p.neck=Math.min(p.neck,.78);
  Object.assign(p,{eyeY:U(-.6,.6),shL:U(0,2.6),asym:U(-.35,.35),browAs:U(-.5,.5),tilt:U(-.9,.9),d:-U(0,3)});
  p.ear=U(0,1.2);p.eyeT=W([['single',35],['dbl',30],['hooded',15],['droopy',10],['up',10]]);p.dbl=p.eyeT==='dbl'||p.eyeT==='hooded'||(p.eyeT!=='single'&&r()<.5)?1:0;p.sock=p.eyeT==='hooded'?.44:U(.24,.34);if(p.eyeT==='single')p.eo*=.8;if(p.eyeT==='hooded')p.eo*=.9;if(p.eyeT==='droopy')p.eti=U(.5,1.1);if(p.eyeT==='up')p.eti=U(-1.2,-.6);
  p.mw*=U(1,1.22);if(p.exp==='neutral'||p.exp==='shy'){const sm=U(-.5,.9);p.cA=sm+U(-.2,.2);p.cB=sm+U(-.2,.2)}
  // 顔の骨格の型
  p.k1=U(.52,.68);p.k2=U(.68,.9);p.cA=0;p.cB=0;
  p.fam=fam||W([['flat',35],['round',25],['long',18],['bony',14],['deep',8]]);
  p.shape=p.fam==='round'?'round':p.fam==='long'?'long':p.fam==='bony'?W([['square',60],['heart',40]]):p.fam==='deep'?W([['base',50],['long',25],['square',25]]):W([['base',60],['round',20],['square',20]]);
  if(p.shape==='round'){p.len*=.9;p.cw+=1.6;p.jw=p.cw-1.8;p.k1=.74;p.k2=.96;p.chin+=1.5}
  if(p.shape==='long'){p.len*=1.12;p.cw-=1.5;p.jw-=1.2;p.k1=.6;p.k2=.74}
  if(p.shape==='square'){p.jw=p.cw-1.1;p.k1=.76;p.k2=.99;p.chin+=2.6;p.len*=.98}
  if(p.shape==='heart'){p.jw-=3.2;p.k1=.46;p.k2=.54;p.chin-=1.6;p.len*=1.03}
  p.jw=Math.min(p.jw,p.cw-1);p.chin=clamp(p.chin,4.5,p.jw-4);
  {const q=p.shape==='heart'?U(.52,.58):p.shape==='long'?U(.57,.65):p.shape==='round'?U(.7,.77):p.shape==='square'?U(.73,.79):U(.6,.71);p.k2=q*p.cw/p.jw;p.k1=p.shape==='heart'?U(.52,.58):p.shape==='square'?U(.66,.72):p.shape==='round'?U(.64,.7):U(.56,.66)}
  {const lim=p.shape==='long'?[1.38,1.47]:p.shape==='round'?[1.13,1.24]:[1.24,1.4];const raw=60*p.len/(2*p.cw), rt=p.shape==='long'?1.36+(clamp(raw,1.36,1.75)-1.36)/.39*.09:clamp(raw,lim[0],lim[1]);p.len=rt*2*p.cw/60}
  {const wj=.352*p.cw+.432*p.jw*p.k2;p.neck=clamp(wj*(female?U(.7,.84):U(.8,.94))*(1+f*.03),p.cw*.42,p.cw*.8)/p.cw}
  p.nY=U(.42,.58);p.mY=clamp(U(.66,.78),p.nY+.17,.8);
  p.ea*=U(.8,1.24);p.ex*=U(.9,1.12);p.eo*=U(.8,1.4);p.nw*=U(.78,1.32);p.mw*=U(.85,1.15);p.lf*=U(.7,1.45);
  p.browTh*=U(.6,1.5);p.browAr=U(.5,1.5);p.browTail=U(-.2,1.1);if(r()<.22){p.browTail=U(-1.2,-.3);p.browAr=U(.2,.9)}p.browY=U(-1.3,1.5);
  p.nose=W([['plain',50],['bulb',25],['long',25]]);
  // 顔の系統ごとの、部品と影のそろえ方
  p.dp=1;
  if(p.fam==='flat'){p.dp=.5;p.sock=.16;p.dbl=r()<.2?1:0;p.eo*=.82;p.nw*=.9;p.nose='plain';p.nY=U(.44,.5);p.browAr=U(.3,.8);p.browY=U(.2,1.5);p.ex*=1.04}
  if(p.fam==='round'){p.dp=.75;p.sock=.22;p.eo*=1.25;p.ea*=1.06;p.nose=W([['bulb',70],['plain',30]]);p.nY=U(.42,.48);p.mY=clamp(p.nY+U(.2,.24),.6,.74);p.lf*=1.15;p.browAr=U(.4,1.6)}
  if(p.fam==='long'){p.dp=1.05;p.nose='long';p.nY=U(.54,.6);p.mY=clamp(p.nY+U(.18,.21),.7,.8);p.ex*=.93;p.nw*=.92;p.mw*=.94;p.browAr=U(.4,1)}
  if(p.fam==='bony'){p.dp=1.4;p.sock=U(.3,.36);p.lf*=.7;p.nw*=1.08;p.nose=W([['long',50],['plain',50]]);p.eo*=.9;p.browTh*=1.1;p.cheekB=1}
  if(p.fam==='deep'){p.dp=1.6;p.sock=.4;p.bags=0;p.dbl=1;p.ea*=1.1;p.eo*=1.12;p.browY=U(-1.6,-.7);p.browTh*=1.3;p.nw*=1.15;p.nose='long';p.nY=U(.5,.57);p.mY=clamp(p.nY+U(.18,.22),.68,.8);p.lf*=1.1}
  // 表情
  p.exp=W([['neutral',32],['smile',38],['grin',23],['shy',7]]);
  if(p.exp==='smile'){const s2=U(-1.9,-1);p.cA=s2+U(-.2,.2);p.cB=s2+U(-.2,.2);p.eo*=.86}
  if(p.exp==='grin'){p.grin=1;p.cA=p.cB=-1.5;p.eo*=.72}
  if(p.exp==='shy'){p.browTail=U(1.3,1.7);p.tilt=U(1.2,2.4)*(r()<.5?-1:1)}
  if(r()<.14){p.mole=1;p.moleX=U(-.7,.7);p.moleY=U(.15,.85)}
  p.gsw=W([[.95,50],[1.7,34],[.6,16]]);
  if(old&&p.eo>1.3)p.eo=U(1.05,1.3);
  p.bags=(old?r()<.55:age==='m'?r()<.18:0)?1:0;
  p.stubble=(!female&&age!=='y'&&r()<.2)?1:0;
  // 髪の色
  const grey=old?r()<(female?.55:.8):age==='m'?r()<(female?.04:.14):false;
  p.hair=grey?pick(HG):W([[pick(HB),female?40:68],[pick(HBR),female?40:26],[pick(HDY),age==='y'?(female?22:8):(female?10:1)]]);
  p.brow=grey?mixc(p.hair,'#3B3633',.5):sh(p.hair,-.12);
  // 髪型
  let hs;
  if(female){
    hs=W(age==='y'?[['long',34],['shoulder',20],['bob',20],['pony',14],['bun',6],['shortf',6]]:age==='m'?[['bob',25],['shoulder',24],['pony',18],['long',10],['shortf',16],['wavy',7]]:[['wavy',40],['shortf',24],['bob',20],['pony',16]]);
  }else{
    hs=W(age==='y'?[['sweep',32],['heavy',28],['center',14],['up',16],['buzz',6],['messy',10]]:age==='m'?[['sweep',28],['up',24],['heavy',10],['buzz',10],['thin',15],['bald',5],['messy',8]]:[['thin',30],['bald',13],['up',24],['sweep',15],['buzz',10],['messy',8]]);
  }
  p.style=hs;p.flip=r()<.5?1:0;
  const G=o=>Object.assign(p,{hairT:'gen',hv:U(8.6,10.8),hs:U(2,4.4)},o);
  const ffr=()=>W([['arch',40],['bangs',34],['center',18],['sweep',8]]);
  if(hs==='long'){const fr=ffr();if(fr==='arch'&&r()<.6)Object.assign(p,{hairT:'medium',bl:U(13,24)});else G({hl:'long',fr,bl:U(13,26),hv:U(8.5,10)})}
  else if(hs==='shoulder'){const fr=ffr();if(fr==='arch'&&r()<.5)Object.assign(p,{hairT:'medium',bl:U(5,10)});else G({hl:'long',fr,bl:U(4,10),hv:U(8.5,10)})}
  else if(hs==='bob')G({hl:'chin',fr:W([['bangs',50],['center',25],['arch',25]]),hv:U(8.5,10.5)});
  else if(hs==='pony')G({hl:'ear',fr:W([['bangs',15],['up',35],['center',50]]),hv:U(8.2,9.8),hs:U(1.4,2.4),wisp:1});
  else if(hs==='bun')G({hl:'ear',fr:W([['bangs',45],['up',25],['center',30]]),hv:U(8,9.4),hs:U(1.4,2.4),bun:1,wisp:1});
  else if(hs==='shortf')G({hl:'ear',fr:W([['bangs',40],['sweep',40],['center',20]]),hv:U(9,10.8),hs:U(3,4.6)});
  else if(hs==='wavy')p.hairT='wavy';
  else if(hs==='sweep'){if(r()<.35)p.hairT='short';else G({hl:'ear',fr:'sweep'})}
  else if(hs==='heavy')G({hl:'ear',fr:'bangs',hv:U(9.2,11),hs:U(2.6,4.6),fb:U(0,1.6)});
  else if(hs==='center')G({hl:'ear',fr:'center'});
  else if(hs==='up')G({hl:'ear',fr:'up',hv:U(7.5,11),hs:U(1.2,3.4)});
  else if(hs==='buzz')G({hl:'ear',fr:'up',hv:U(2.8,4),hs:U(.3,.9),buzz:1});
  else if(hs==='messy')G({hl:'ear',fr:W([['bangs',50],['sweep',50]]),hv:U(9.6,11.2),hs:U(3.4,4.8),messy:1,fb:U(0,1.4)});
  else if(hs==='thin')p.hairT='thin';
  else if(hs==='bald'){p.hairT='thin';p.bald=1}
  // めがね
  if(r()<(female?.22:.42)){p.glasses=1;p.grx=W([[1.6,30],[3.4,45],[4.4,25]])}
  // 服
  const top=W(female?[['blouse',14],['cardigan',16],['knit',14],['teeP',13],['tee',7],['border',10],['hoodie',8],['shirt',7],['long',7],['blazer',4]]:[['teeP',23],['tee',13],['check',14],['hoodie',11],['long',8],['shirt',8],['polo',6],['border',5],['knit',5],['blazer',4],['cardigan',3]]);
  p.top=top==='teeP'?'tee':top;
  const tee=p.top==='tee';
  p.cloth=tee&&top==='teeP'?W([[pick(CV),55],[pick(CB),45]]):female&&['blouse','cardigan','knit','shirt'].includes(p.top)?W([[pick(CP),60],[pick(CB),40]]):p.top==='blazer'?pick(['#2B2B30','#3D4B63','#33383F','#6C6A5C','#B9A98C']):pick(CB);
  if(top==='teeP'){p.print=1+Math.floor(r()*6)}
  p.pc=lum(p.cloth)>.72?'#2B2B30':'#FFFFFF';
  p.short=(tee||p.top==='polo'||(p.top==='border'&&r()<.5)||(p.top==='shirt'&&r()<.3)||(p.top==='blouse'&&r()<.3))?1:0;
  if(p.top==='border'){p.bw=W([[2.2,40],[3.4,40],[5,20]]);p.c2=lum(p.cloth)>.6?pick(['#2B2B30','#3D4B63','#8C3F45']):'#F1EEE8'}
  if(p.top==='check'){p.cloth=pick(['#8C3F45','#3D4B63','#56705A','#5E7C9B','#7A5C48','#6C6A5C']);p.c2=pick(['#F1EEE8','#2B2B30','#F2C83A']);p.inn=pick(['#F1EEE8','#2B2B30','#8A8F96',pick(CV)])}
  if(p.top==='cardigan'){p.collarIn=female&&r()<.5?1:0;p.inn=p.collarIn?'#F4F0EA':pick(['#F1EEE8','#2B2B30','#D8D4CC',pick(CP)])}
  if(p.top==='blazer'){p.collarIn=r()<.5?1:0;p.inn=p.collarIn?'#F4F0EA':pick(['#F1EEE8','#2B2B30','#8A8F96'])}
  // 動きの癖
  p.mv=W([['calm',24],['nod',18],['bounce',14],['swayer',14],['fidget',12],['lean',9],['tilt',9]]);
  const m={'--bl':U(2.8,7).toFixed(2)+'s','--ts':U(.8,1.7).toFixed(2)+'s','--ha':'sway','--hd':U(5.5,9).toFixed(2)+'s'};
  const tk=W([['',50],['S',25],['L',25]]);m['--tk']='talk'+tk;m['--tj']='jaw'+tk;m['--hn']=W([['nod',55],['nodBig',25],['nodNo',20]]);
  if(p.mv==='nod'){m['--ha']='nodI';m['--hd']=U(2.6,4).toFixed(2)+'s'}
  if(p.mv==='bounce'){m['--wa']='whoBounce';m['--wd']=U(.7,1.1).toFixed(2)+'s'}
  if(p.mv==='swayer'){m['--wa']='whoSway';m['--wd']=U(2.6,4).toFixed(2)+'s'}
  if(p.mv==='fidget'){m['--ha']='fid';m['--hd']=U(1.8,2.8).toFixed(2)+'s';m['--ga']='look';m['--gd']=U(3,5).toFixed(2)+'s'}
  if(p.mv==='lean'){m['--wa']='whoLean';m['--wd']=U(3,5).toFixed(2)+'s'}
  if(p.mv==='tilt'){m['--ha']='tiltI';m['--hd']=U(3.5,5.5).toFixed(2)+'s'}
  if(p.exp==='shy'){m['--ga']='lookDown';m['--gd']=U(3.5,5.5).toFixed(2)+'s'}
  p.mvars=m;
  p.line=pick(LINES);
  return p;
}

// ===== ここからゲーム本体 =====
const $=s=>document.querySelector(s);
let TNRUN=false;  // 遊んでいる途中で設定を開いている間。遊びは止めるが、「ひと休み中」は出さず、BGM は流したままにする（バーを動かした時に 大きさがすぐ分かるように）
let PAUSED=false,PLIST=[],WL=null;
const sleep=ms=>new Promise(r=>{let left=ms,t=performance.now();const tick=()=>{if(PAUSED){t=performance.now();setTimeout(tick,150);return}const n=performance.now();left-=n-t;t=n;if(left<=0)r();else setTimeout(tick,Math.min(left,150))};setTimeout(tick,Math.min(ms,150))});
function phr(el,t){el.textContent='';const o=String(t||''),v=String(tr(o)||''),two=false;/* 【2026-12-01 Hop「訳だけにして」】ヲタクのセリフも、ほかの言葉では訳だけを出す（前は日本語＋下に訳の2段）。2段の作りは残してある */const a=(two?o:v).split(' ');a.forEach((w,i)=>{const s=document.createElement('span');s.className='ph';s.textContent=w;if(two&&s.firstChild)s.firstChild.__tr=w;el.appendChild(s);if(i<a.length-1)el.appendChild(document.createTextNode(' '))});if(two){const x=document.createElement('span');x.className='trl';x.textContent=v;el.appendChild(x)}}
// 数える：結果ページが出た・共有や保存のボタンと「このツールを応援する」が押された回数を、受付係（/api/oshiten-count）に知らせる。知らせるのは CNT_RATE 人に1人だけ（開いた時にくじで決める。受付係の1日の枠を使い切らないため。人が減ったら数字を小さくする。使える数字は 1・10・100・1000・10000 だけで、受付係と棚も同じ並び）。数字を変える時は、同じ日にプライバシーポリシーの「およそ十回に1回」と最終更新日も直す。送るのは「何が」と「割合」だけ。返事は待たず、届かなくても遊びは止めない
const CNT_RATE=10,CNT_ON=Math.random()<1/CNT_RATE;
function cnt(e){if(!CNT_ON)return;try{const u='/api/oshiten-count',b=JSON.stringify({e,r:CNT_RATE});let ok=false;try{ok=!!(navigator.sendBeacon&&navigator.sendBeacon(u,new Blob([b],{type:'application/json'})))}catch(_){}if(!ok)fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:b,keepalive:true}).catch(()=>{})}catch(_){}}
// どこでやめたかを見るため、途中の節目も数える（Hop 2026-12-02）：open＝ページを開いた／start＝お見送り会が始まった（次のお見送り会へ も含む）／tut＝練習を終えた／half＝列の半分まで来た。result との差が、その間でやめた回
// まとめて数える（Hop 決定 2026-12-25）：細かい物は 1回の遊びの始まりと終わりに 1通ずつ、名前と回数だけを送る。名前の一覧は functions/_shared/oshitenCountNames.ts と同じ並び。倉庫は「日付・名前・割合・回数」だけを残す
function cntMany(m){if(!CNT_ON||!Object.keys(m).length)return;try{const u='/api/oshiten-count',b=JSON.stringify({m,r:CNT_RATE});let ok=false;try{ok=!!(navigator.sendBeacon&&navigator.sendBeacon(u,new Blob([b],{type:'application/json'})))}catch(_){}if(!ok)fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:b,keepalive:true}).catch(()=>{})}catch(_){}}
// 始まった時：表示している言葉と、推しの色。最初の色はくじで決まるので、自分で選んだことがある人だけ色の名前で数え、ほかは auto。自分で作った色は own だけで、色の値は送らない。同じ訪問で結果まで見た後にまた始めたら again
let ENDED=false;
function countStart(){const h=MC.slice(1),m={['l_'+LANG]:1};m[store.get('oshiten_mcp')!=='1'?'c_auto':MCA.some(x=>x[1]===MC)?'c_'+h:'c_own']=1;if(ENDED)m.again=1;cntMany(m)}
// 話しかけの種類：聞いてくる人・口がすべった人・言い切れなかった人・推しの色の人・また来た人・初めての人・連れの人・いつもの人・重い話・ほか
const talkKind=(e,g)=>e.q||(e.hasMC?'mc':e.ann?'rep':e.kind==='new'||e.kind==='grp'?e.kind:g.per.layer==='cast'?'cast':e.tone==='深'?'deep':'n');
if(!window.__RELANG)cnt('open');// 言語を変えて開き直した時は 開いた回に数えない
// 訳がおかしい所を知らせる（訳の言葉の時だけ）。押した行の「言葉と行の印」だけを、くじ無し（割合1）で受付係へ送る。文や名前は送らない。押したことは端末に残さない。1回の読み込みで送れるのは30行まで
// 行の印は 見出しの日本語から作る短い印（FNV-1a）。表の並びを変えても同じ行は同じ印になる。受付係は 表にある印だけを数える（scripts/oshiten-tr-ids.mjs で作る一覧）
const trId=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(36)};let TRSENT=0;
function trFlag(id){if(TRSENT>=30)return false;TRSENT++;try{const u='/api/oshiten-count',b=JSON.stringify({e:'t'+LANG+'_'+trId(id),r:1});let ok=false;try{ok=!!(navigator.sendBeacon&&navigator.sendBeacon(u,new Blob([b],{type:'application/json'})))}catch(_){}if(!ok)fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:b,keepalive:true}).catch(()=>{})}catch(_){}return true}
function trFlagBox(){const old=document.getElementById('rtrf');if(old)old.remove();if(!DICT)return;if(DICT.__title)trSeen('__title','推しに転生（一時的）したので、ヲタク知識でお見送り会300枚を乗り切る',DICT.__title);if(DICT.__note)trSeen('__note','（訳についての断り書き）',DICT.__note);
  const keep=(e,t)=>{e.textContent=t;if(e.firstChild)e.firstChild.__tr=t;return e};/* keep＝画面の字を見張る仕組みに「訳し済み」と思わせて、並べた日本語をそのまま残す */
  const d=document.createElement('details');d.id='rtrf';const sm=document.createElement('summary');keep(sm,tr('訳がおかしい所を知らせる'));d.appendChild(sm);const p=document.createElement('p');keep(p,tr('おかしいと思った行を押すと 知らせます。書いた文や名前は送りません'));d.appendChild(p);
  for(const [id,x] of TRSEEN){const b=document.createElement('button');b.type='button';b.className='trf';const j=keep(document.createElement('small'),x.ja),v=keep(document.createElement('span'),x.v);b.appendChild(v);b.appendChild(j);
    b.onclick=()=>{if(b.disabled)return;if(trFlag(id)){b.disabled=true;b.classList.add('sent');const m=keep(document.createElement('em'),tr('知らせました'));b.appendChild(m)}};d.appendChild(b)}
  $('#rrev').after(d)}
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v);return localStorage.getItem(k)===String(v)}catch(e){return false}}};
// 自分のひとこと：題名の画面で入れた一言（100字まで）と、合う返し方（s/k/n/l）。この端末の中にだけ残す。両方そろっている時だけ使う
// 20字までは ほかの客と同じように一度に話す。それより長い時は 立ち止まって話し続け、聞ける時間を過ぎると途中で流される（LNMAX は貼り付けで何千字も入るのを防ぐための上限）
const LNMAX=100,LNSHORT=20;
// 字を1つずつに分ける（絵文字や濁点つきの字を半分に割らない）。見えない字と 字の向きを変える印は、行を逆さまにしたり 空なのに入っている扱いになったりするので取り除く
const chars=s=>{try{return [...new Intl.Segmenter('ja',{granularity:'grapheme'}).segment(s)].map(x=>x.segment)}catch(_){return Array.from(s)}};
// 絵文字をつなぐ印（U+200D）は残す（消すと 家族や旗の絵文字がばらばらになる）。見えない字だけでできたかたまりは捨てる
// 正しい形の絵文字（中に見えない印を含む）は残し、それ以外の見えない字と、重ねすぎた記号を取り除く。受付係（functions/api/oshiten-line.ts）の EMOJI・HIDDEN と同じ並び
const LNHID=/(\u{1F3F4}\u{E0067}\u{E0062}(?:\u{E0065}\u{E006E}\u{E0067}|\u{E0073}\u{E0063}\u{E0074}|\u{E0077}\u{E006C}\u{E0073})\u{E007F}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0E\uFE0F\u{1F3FB}-\u{1F3FF}]?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F\u{1F3FB}-\u{1F3FF}]?)*)|[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\p{Variation_Selector}\u034F\u115F\u1160\u3164\uFFA0\u2800]|(\p{M}{4})\p{M}+/gu;
const lnClean=s=>chars(String(s||'').replace(/[\u0000-\u001F\u007F\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g,' ').replace(LNHID,(m,e,k)=>e||k||'').replace(/\s+/g,' ').trim()).filter(c=>!/^[\u200D\uFE0E\uFE0F\u115F\u1160\u3164\uFFA0\u2800]+$/.test(c)).slice(0,LNMAX).join('').trim();
const myLine=()=>{const t=lnClean(store.get('oshiten_line')),v=store.get('oshiten_linev');return t&&['s','k','n','l'].includes(v)?{t,v}:null};
async function awake(on){try{if(on){if(!WL&&navigator.wakeLock)WL=await navigator.wakeLock.request('screen')}else if(WL){await WL.release();WL=null}}catch(e){WL=null}}
function setPause(p){if(p===PAUSED)return;if(p&&(!window.__G||$('#main').hidden&&($('#edsc').hidden||$('#edsc').className!=='meet')))return;/* 終わりの場面は、本人の前を通る間だけ止める。ほかは押すまで進まない */PAUSED=p;
  if(p){PLIST=document.getAnimations().filter(a=>a.playState==='running');PLIST.forEach(a=>{try{a.pause()}catch(e){}})}
  else{PLIST.forEach(a=>{try{a.play()}catch(e){}});PLIST=[];awake(true)}
  p&&!TNRUN?OTO.rest():OTO.wake();
  $('#pause').classList.toggle('show',p&&!TNRUN)}
const MCS=[['ピンク','#E84C7A'],['赤','#E0353B'],['オレンジ','#F0862C'],['黄','#EBBE22'],['緑','#2BAE66'],['水色','#35B4E6'],['青','#3A6BDD'],['紫','#9457E0']];
// 最初の画面に並べる15色と、「＋」の窓の24色（Hop 決定 2026-12-24 見本C。中身は CC が選んだ）。MCS の8色は 周りの客の服の色と、初めて開いた時のくじ引きに使う
const MCP=[['薄いピンク','#F7A8C4'],MCS[0],MCS[1],MCS[2],MCS[3],['黄緑','#9CCB3B'],MCS[4],['ミント','#5CCFB8'],MCS[5],MCS[6],MCS[7],['ラベンダー','#C3A6EE'],['茶','#8A5A3C'],['白','#FFFFFF'],['黒','#26262B']];
const MCA=[MCP[0],MCS[0],['濃いピンク','#D6248C'],MCS[1],['ワインレッド','#9B2335'],['コーラル','#F58A73'],MCS[2],MCS[3],['レモン色','#EBDC3A'],MCP[5],MCS[4],['深緑','#1E6B45'],MCP[7],['青緑','#1AA3A3'],MCS[5],['淡い水色','#A5D8F3'],MCS[6],['紺','#23346E'],MCS[7],MCP[11],MCP[12],MCP[13],['グレー','#A9ADB5'],MCP[14]];
let MC='#E84C7A';
// 推し色の上にのせる字の色（明るい色には濃い字）
const wlum=c=>{const n=parseInt(c.slice(1),16);return(.2126*(n>>16)+.7152*(n>>8&255)+.0722*(n&255))/255},inkOf=c=>wlum(c)>(MCS.some(x=>x[1]===c)?.66:.56)?'#2B2540':'#FFFFFF';
const lab=c=>{const n=parseInt(c.slice(1),16),f=v=>{v/=255;return v>.04045?((v+.055)/1.055)**2.4:v/12.92},g=v=>v>.008856?Math.cbrt(v):7.787*v+16/116,a=f(n>>16),b=f(n>>8&255),d=f(n&255),x=g((.4124*a+.3576*b+.1805*d)/.9505),y=g(.2126*a+.7152*b+.0722*d),z=g((.0193*a+.1192*b+.9505*d)/1.089);return[116*y-16,500*(x-y),200*(y-z)]};
function hsl(hex){const n=parseInt(hex.slice(1),16),r=(n>>16)/255,gg=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,gg,b),mn=Math.min(r,gg,b),d=mx-mn,l=(mx+mn)/2;let h=0;if(d){h=mx===r?((gg-b)/d)%6:mx===gg?(b-r)/d+2:(r-gg)/d+4;h*=60;if(h<0)h+=360}return[h,d?d/(1-Math.abs(2*l-1)):0,l]}
const nearMC=c=>{if(!/^#[0-9a-f]{6}$/i.test(c||''))return false;const a=hsl(c),b=hsl(MC);/* 白・黒・グレーのように色みの無い色や、上の8色に無い色は 見た目の近さでも比べる */if(!MCS.some(x=>x[1]===MC)){const p=lab(c),q=lab(MC);if(Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<26)return true;if(Math.hypot(q[1],q[2])<14)return false}const dh=Math.min(Math.abs(a[0]-b[0]),360-Math.abs(a[0]-b[0]));return a[1]>.3&&a[2]>.25&&a[2]<.85&&dh<34};
// 推し色に近い服は 落ち着いた色に着せ替える（c が推し色に近い時は 次の候補）
const calm=c=>[c,'#8FA3B8','#C9B89A','#2F3A56'].find(x=>!nearMC(x));
// ほかのメンバーの色：題名の画面の8色のうち 選んでいない色（推し色に近い色は見分けにくいので除く）
const otherMC=rnd=>{const O=MCS.map(x=>x[1]).filter(c=>c!==MC&&!nearMC(c));return O.length?O[Math.floor(rnd()*O.length)]:null};
const otherTee=(p,rnd)=>{if(p.print&&CV.includes(p.cloth)){const c=otherMC(rnd);if(c){p.cloth=c;p.pc=lum(c)>.72?'#2B2B30':'#FFFFFF'}}if(CV.includes(p.inn)){const c=otherMC(rnd);if(c)p.inn=c}};
// 推し色でない人のうち ほかの色の小物を付ける割合（acc）と バッジ無しの帽子をかぶる男性の割合（hat）。少なめ・中・多めの3通りから 回ごとにくじ引きで決める
const DECS=[{acc:.04,hat:.05},{acc:.08,hat:.10},{acc:.14,hat:.18}];
function setMC(c){c=c.toUpperCase();MC=c;const [h,s,l]=hsl(c),R=document.documentElement.style,w=wlum(c);R.setProperty('--mc',c);R.setProperty('--mc2',`hsl(${h} ${Math.round(s*85)}% 90%)`);R.setProperty('--mct',inkOf(c));R.setProperty('--mcd',w>.5?`hsl(${Math.round(h)} ${Math.round(s*100)}% 34%)`:c);
  /* 線や星の色：とても明るい推し色は 白い地に溶けるので、同じ色みの濃い線にする */R.setProperty('--mce',w>.86?`hsl(${Math.round(h)} ${Math.round(Math.min(s,.5)*100)}% 58%)`:c);R.setProperty('--mcs',w>.86?'1.2px':'0');
  /* 結果の点の字：足した色のうち 明るい色は 地に溶けるので濃くする（前からの8色はそのまま） */R.setProperty('--mcn',w>.5&&!MCS.some(x=>x[1]===c)?`hsl(${Math.round(h)} ${Math.round(s*100)}% 34%)`:c);
  document.querySelectorAll('#hands path[data-mc]').forEach(p=>p.setAttribute('fill',c));store.set('oshiten_mc',c);
  document.querySelectorAll('#mcpick button[data-c],#mcall button').forEach(b=>{const on=b.dataset.c===c;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  {const m=$('#mcmore'),o=!MCP.some(x=>x[1]===c);if(m){m.classList.toggle('on',o);m.style.background=o?c:''}const k=$('#mcown');if(k){k.classList.toggle('on',!MCA.some(x=>x[1]===c));$('#mcin').value=c.toLowerCase()}}}
// ---- タイトル演出（前のチャットでHopが「めっちゃいい」と言った15秒の演出をそのまま使う。変えたのは 700→300 と、はめ込みのための名前だけ）
const TM=(()=>{const $=s=>document.querySelector(s);
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const P=(t,a,b)=>clamp((t-a)/(b-a));
const oC=p=>1-Math.pow(1-p,3);
const iC=p=>p*p*p;
const oB=(p,s=1.9)=>{p=p-1;return p*p*((s+1)*p+s)+1};
const sm=p=>p*p*(3-2*p);
const oE=p=>p===0||p===1?p:Math.pow(2,-9*p)*Math.sin((p*10-.75)*(2*Math.PI)/3)+1;
const END=15;
const SEG=window.Intl&&Intl.Segmenter?new Intl.Segmenter(LANG,{granularity:'grapheme'}):null;/* 1字ずつ切る。タイ語の上下の記号は字から離さない */
const chars=t=>SEG?[...SEG.segment(t)].map(x=>x.segment):(t.match(/[\s\S][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*/g)||[]);
function fill(id,txt){const el=$(id);chars(txt).forEach(c=>{const s=document.createElement('span');s.textContent=c===' '?'\u00A0':c;/* 1字ずつの箱だと 空白が消えるので 消えない空白にする */el.appendChild(s)});return [...el.children]}
const TT=DICT&&DICT.__tm;/* 題名を訳の言葉で動かす時の 段ごとの字（8段。順番と動きは日本語と同じ） */
if(TT){const st=$('#tstage');st.classList.add('tmx');st.style.setProperty('--tmf',TT.font);st.style.setProperty('--tmw',TT.w||900);const pl=$('#pill'),mi=$('#mai');pl.__tr=1;mi.__tr=1;pl.textContent=TT.l[2];mi.textContent=TT.l[6]}
const L1=fill('#l1',TT?TT.l[0]:'推しに'), L2=fill('#l2',TT?TT.l[1]:'転生'), L4=fill('#l4',TT?TT.l[3]:'したので、'),
      L5=fill('#l5',TT?TT.l[4]:'ヲタク知識で'), L6=fill('#l6',TT?TT.l[5]:'お見送り会'), L8=fill('#l8',TT?TT.l[7]:'を乗り切る');
/* 訳の段が絵の幅(390)からはみ出す時は、その段だけ字を小さくする */
const LNS=['#l1','#l2','#l4','#l5','#l6','#l8'].map(id=>{const e=$(id);return [e,parseFloat(getComputedStyle(e).fontSize)]});
/* 1・2段目は 右上の設定のボタンと顔を出す人に かからない所（右端290）まで。ほかは右端370まで */
const DG=$('#digits'),MI=$('#mai'),DG0=parseFloat(getComputedStyle(DG).fontSize),MI0=parseFloat(getComputedStyle(MI).fontSize);
function fitLn(){if(!TT)return;LNS.forEach(([e,f0])=>{e.style.fontSize=f0+'px';const cs=getComputedStyle(e),side=e.id==='l8'?parseFloat(cs.right):parseFloat(cs.left),mx=(e.id==='l1'||e.id==='l2'?290:370)-side,w=[...e.children].reduce((t,c)=>t+c.offsetWidth,0);/* 動きの途中の位置は数えず 字そのものの幅で測る */if(w>mx)e.style.fontSize=Math.floor(f0*mx/w)+'px'});
  /* 7段目: 300 と単位を合わせた幅が収まらない時は 先に単位の字を小さくし（元の0.6倍まで）、それでも入らない時だけ 300 も同じ割合で小さくする（300 の幅は 日本語の画面で測った 字の大きさの1.92倍） */
  DG.style.fontSize=DG0+'px';MI.style.fontSize=MI0+'px';const mx7=370-22,room=mx7-DG0*1.92-6,mw=MI.offsetWidth;let mf=MI0;if(mw>room)mf=Math.max(Math.floor(MI0*.6),Math.floor(MI0*room/mw));MI.style.fontSize=mf+'px';const w7=DG0*1.92+6+mw*mf/MI0;if(w7>mx7){const k=mx7/w7;DG.style.fontSize=Math.floor(DG0*k)+'px';MI.style.fontSize=Math.floor(mf*k)+'px'}}
if(TT&&document.fonts){fitLn();document.fonts.load(`${TT.w||900} 60px ${TT.font}`,TT.l.join('')).then(fitLn,()=>{});document.fonts.ready.then(fitLn)}
const rnd=(i,k)=>{const x=Math.sin(i*127.1+k*311.7)*43758.5453;return x-Math.floor(x)};
const cols=['var(--magenta)','var(--lavender)','var(--cyan)','var(--lemon)'];
const stripes=$('#stripes');
for(let i=0;i<34;i++){const e=document.createElement('i');e.style.left=(i*90-60)+'px';e.style.background=cols[i%4];stripes.appendChild(e)}
const night=$('#night'); const beams=[];
for(let i=0;i<64;i++){const e=document.createElement('i');e.style.left=(900-560+i*24+rnd(i,1)*10)+'px';e.style.background=cols[i%4];night.appendChild(e);beams.push(e)}
const q=$('#queue'); const dots=[];
for(let i=0;i<30;i++){const b=document.createElement('b');q.appendChild(b);dots.push(b)}
const NS='http://www.w3.org/2000/svg';
const rings=[...Array(4)].map((_,i)=>{const c=document.createElementNS(NS,'circle');c.setAttribute('cx',150);c.setAttribute('cy',228);c.setAttribute('stroke',i%2?'var(--lavender)':'var(--magenta)');$('#rings').appendChild(c);return c});
const rays=[...Array(18)].map((_,i)=>{const l=document.createElementNS(NS,'line');l.setAttribute('stroke',cols[i%4]);l.setAttribute('stroke-width',i%3?4:7);$('#burst').appendChild(l);return l});
const camKeys=[[0,1.5,140,150],[1.4,1.36,158,228],[3.4,1.28,200,280],[4.6,1.24,190,355],[6.0,1.2,192,450],[7.7,1.24,178,580],[10.4,1.3,176,592],[11.2,1.1,190,560],[12.4,1,195,390],[99,1,195,390]];
function cam(t){for(let i=0;i<camKeys.length-1;i++){const[a,s0,x0,y0]=camKeys[i],[b,s1,x1,y1]=camKeys[i+1];if(t<=b){const p=sm(P(t,a,b));return[s0+(s1-s0)*p,x0+(x1-x0)*p,y0+(y1-y0)*p]}}return[1,195,390]}
function shake(t,s,d,amp){if(t<s||t>s+d)return[0,0];const k=amp*(1-(t-s)/d);return[k*Math.sin(t*93),k*Math.cos(t*71)]}
function set(el,op,tf){el.style.opacity=op;el.style.transform=tf}
const stage=$('#tstage'), camEl=$('#cam'), flash=$('#flash'), pill=$('#pill'),
      digits=$('#digits'), dgs=[...digits.children], mai=$('#mai');
// d＝数字（0から300まで）と判子だけの時刻。短い版では 題名は出来上がった形のまま、ここだけを動かす
function render(t,d=t){
  const dark=t<1.4;
  stage.classList.toggle('tdark',dark);
  night.style.opacity=dark?1:0;
  beams.forEach((b,i)=>{const sp=(0.7+rnd(i,2))*420;b.style.transform=`translateY(${-((t*sp+rnd(i,3)*600)%900)}px)`});
  flash.style.opacity=t<1.4?0:(1-P(t,1.4,1.95))*.95;
  stripes.style.transform=`translateX(${-(t*14)%90}px)`;
  let[s,fx,fy]=cam(t);
  const sh=[shake(t,1.4,.5,13),shake(t,3.25,.3,6),shake(d,10.4,.55,15),shake(t,11.45,.3,7)].reduce((a,b)=>[a[0]+b[0],a[1]+b[1]],[0,0]);
  const rot=(1-sm(P(t,0,12.4)))*-3;
  camEl.style.transform=`translate(${sh[0]}px,${sh[1]}px) rotate(${rot}deg) scale(${s}) translate(${195-fx}px,${390-fy}px)`;
  L1.forEach((e,i)=>{const a=.25+i*.16,p=P(t,a,a+.5);set(e,p>0?1:0,`translateY(${(1-oB(p))*-110}px)`)});
  const p2=P(t,1.4,1.72), jig=t>3.25?Math.sin((t-3.25)*38)*Math.exp(-(t-3.25)*6)*5:0;
  L2.forEach((e,i)=>{set(e,p2>0?1:0,`scale(${3.2-2.2*oC(p2)}) rotate(${(i?1:-1)*(1-oC(p2))*12+jig*(i?1:.4)}deg)`)});
  rings.forEach((c,i)=>{let r,o;
    if(t<1.4){const p=P(t,.9+i*.05,1.4);r=260-240*iC(p);o=p>0?p*.8:0}
    else{const p=P(t,1.4+i*.14,2.6+i*.14);r=40+300*oC(p);o=(1-p)*.9}
    c.setAttribute('r',Math.max(1,r));c.setAttribute('opacity',o);c.setAttribute('stroke-width',3+ (1-P(t,1.4,2.6))*5)});
  let px,prot,psx=1;
  if(t<2.55){px=440}
  else if(t<3.25){const p=P(t,2.55,3.25);px=440-470*oC(p);psx=1+.35*(1-p)}
  else{const p=P(t,3.25,3.9);px=-30*(1-oE(p));}
  prot=t<3.25?-2:-7-Math.sin((t-3.25)*20)*Math.exp(-(t-3.25)*5)*10;
  set(pill,t>2.55?1:0,`translateX(${px}px) rotate(${prot}deg) scaleX(${psx}) skewX(${(psx-1)*-40}deg)`);
  L4.forEach((e,i)=>{const a=3.65+i*.09,p=P(t,a,a+.22);set(e,p>0?1:0,`scale(${oB(p,2.6)})`)});
  L5.forEach((e,i)=>{const a=4.55+i*.1,p=P(t,a,a+.38),r=(rnd(i,5)-.5)*80;
    set(e,p>0?1:0,`translateY(${(1-oB(p))*40}px) rotate(${r*(1-oB(p))}deg) scale(${.4+.6*oB(p)})`)});
  L6.forEach((e,i)=>{const a=5.8+i*.17,p=P(t,a,a+.75);
    set(e,p>0?1:0,`translateX(${(1-oC(p))*470}px) translateY(${-Math.abs(Math.sin(p*Math.PI*3))*14*(1-p)}px)`)});
  const qo=P(t,5.6,6.1)*(1-P(t,7.9,8.5));q.style.opacity=qo*.55;
  dots.forEach((d,i)=>{d.style.left=((i*22 - t*150)%660+660)%660-100+'px'});
  const pd=P(d,7.6,7.95);
  let n=Math.floor(300*Math.pow(P(d,7.9,10.4),2.4)); if(d>=10.4)n=300;
  const str=String(n).padStart(3,'0');
  dgs.forEach((d,i)=>{d.textContent=str[i];const lead=str.slice(0,i+1).replace(/0/g,'')==='' && i<2;d.classList.toggle('dim',lead);
    const jit=(d>7.9&&d<10.4)?(rnd(Math.floor(d*30),i)-.5)*6:0;d.style.transform=`translateY(${jit}px)`});
  const punch=d>10.4?1+.28*(1-oC(P(d,10.4,10.75))):1;
  set(digits,pd>0?1:0,`scale(${oB(pd)*punch})`);
  digits.style.transformOrigin='50% 80%';
  const pm=P(d,10.55,10.85);
  set(mai,pm>0?1:0,`scale(${2.4-1.4*oB(pm)}) rotate(${-24+18*oB(pm)}deg)`);
  rays.forEach((l,i)=>{const p=P(d,10.4,11.1),ang=i/rays.length*Math.PI*2,r0=90+30*oC(p),r1=r0+(70+rnd(i,7)*60)*oC(p)*(1-p*.6);
    const cx=150,cy=592;
    l.setAttribute('x1',cx+Math.cos(ang)*r0);l.setAttribute('y1',cy+Math.sin(ang)*r0*.7);
    l.setAttribute('x2',cx+Math.cos(ang)*r1);l.setAttribute('y2',cy+Math.sin(ang)*r1*.7);
    l.setAttribute('opacity',p>0&&p<1?1-p:0)});
  L8.forEach((e,i)=>{const last=i===L8.length-1,a=last?11.35:11.0+i*.07,p=P(t,a,a+(last?.3:.35));
    set(e,p>0?1:0,last?`scale(${2.6-1.6*oB(p,2.2)}) rotate(${(1-oB(p))*-30}deg)`:`translateY(${(1-oB(p))*70}px)`)});
}
let t0=null, raf=0, onEnd=null, ended=false;
function fit(){const app=$('#app'),w=app.clientWidth,h=app.clientHeight,ttr=document.getElementById('ttr'),bh=228+(ttr?ttr.offsetHeight+8:0)+(document.getElementById('redo').hidden||innerHeight<=480?0:40);/* ほかの言葉の時は 題名の下の訳の分だけ 題名の絵を小さくして 重ならないようにする *//* 【設定 2026-11-29】題名の画面の箱が 推しの色だけになって 46px 低くなった分、題名を大きく出せる */const s=Math.min((w-92)/390,(h-bh)/664);const box=$('#fitbox');const T=((h-bh)-664*s)/2-78*s;box.style.width=390*s+'px';box.style.height=780*s+'px';box.style.marginLeft=-195*s+'px';box.style.top=T+'px';$('#fit').style.transform=`scale(${s})`;
  const X=u=>w/2+(u-195)*s,Y=v=>T+v*s,bt=h-bh,sb=$('#stbtn');
  // [中心x, 上端y, 幅] を画面の寸法で決めて、絵の座標に直す。文字の裏・色えらびの板の裏から顔を出す
  const P=[TT?[Math.min(w-46,X(290)+58),Math.max(Y(112),sb.offsetTop+sb.offsetHeight-22),100]:[Math.min(w-46,X(215)+62),Y(52),108],/* 訳の題名は1段目が長いので 右上の人は 2段目の右へ。「設定」のボタンに頭が隠れない高さまで下げる（顔の3割以上が隠れたら直す。Hop 2026-12-23） */[Math.max(46,X(26)-54),Y(196),100],[Math.max(48,X(30)-58),Y(380),110],[Math.min(w-44,X(352)+52),Y(452),96],[Math.max(46,TT?Math.min(X(84)-56,X(20)-24):X(84)-56),Y(604),104]];
  [...document.querySelectorAll('#scat i')].forEach((el,k)=>{const p=P[k];if(!p)return;const ww=p[2]/s;el.style.width=ww+'px';el.style.height=ww*136/126+'px';el.style.left=((p[0]-w/2)/s+195-ww/2)+'px';el.style.top=((p[1]-T)/s)+'px'})}
window.__placeScat=()=>fit();
addEventListener('resize',fit);
const TMS=2;// タイトルムービーの速さ（倍）
function loop(now){if(t0===null)t0=now;const t=Math.min(END+60,(now-t0)/1000*TMS);render(t);if(t>=12.6&&!ended){ended=true;onEnd&&onEnd()}raf=requestAnimationFrame(loop)}
// 短い版（Hop 発案 2026-12-22）：題名は最初から出し、数字が300まで上がって「枚」の判子が付くところだけを 約2.4秒で見せる。長い版（15秒の演出）は「タイトルをもう一度見る」で見られる
function loopS(now){if(t0===null)t0=now;const d=Math.min(END,7.6+(now-t0)/1000*1.5);render(END,d);if(d>=11.15){render(END);if(!ended){ended=true;onEnd&&onEnd()}return}raf=requestAnimationFrame(loopS)}
return{play(cb,short){cancelAnimationFrame(raf);fit();t0=null;ended=false;onEnd=cb;if(matchMedia('(prefers-reduced-motion: reduce)').matches){render(END);ended=true;cb&&cb();return}raf=requestAnimationFrame(short?loopS:loop)},
  skip(){cancelAnimationFrame(raf);render(END);if(!ended){ended=true;onEnd&&onEnd()}},stop(){cancelAnimationFrame(raf)},playing:()=>!ended,END}})();

let G=null, runId=0, SPEED=1;
// 【設定 2026-11-29】設定：題名の画面の「設定」の行で開く画面で選ぶ。n＝お見送りする人数（50〜500、50枚きざみ）。sp＝全体の速さ（0.5〜1）／mv＝動きの量（0〜1。揺れの大きさに掛かり、1より小さい時は 後ろの列を横に滑らせない）。端末に2つの数字を残す
const TUNE={sp:1,mv:1,n:300},NS=[50,100,150,200,250,300,350,400,450,500];
function tuneLoad(){const a=parseFloat(store.get('oshiten_sp')),b=parseFloat(store.get('oshiten_mv'));TUNE.sp=a>=.5&&a<=1?Math.round(a*10)/10:1;TUNE.mv=b>=0&&b<=1?Math.round(b*10)/10:1;{const c=parseInt(store.get('oshiten_n'),10);TUNE.n=NS.includes(c)?c:300}startTx();document.documentElement.style.setProperty('--mv',String(TUNE.mv))}
tuneLoad();
// 「はじめる」の字：前の部まで終えた記録が端末にある時は その続きから。「1部から はじめる」を押しても、新しい1部を終えるまで 前の記録は消えない
function startTx(){const sb=document.getElementById('start'),rb=document.getElementById('redo'),n=DAY?DAY.next:1;if(sb)sb.textContent=n>1?n+'部から つづける':TUNE.n===300?'はじめる':TUNE.n+'枚で はじめる';if(rb)rb.hidden=n<2}
const show=id=>document.querySelectorAll('.scr').forEach(e=>e.hidden=e.id!==id);
const taps=new Map();
const nextTap=host=>new Promise(r=>taps.set(host,r));
const bindTap=host=>host.addEventListener('click',e=>{if(e.target.closest('button'))return;const r=taps.get(host);if(r){taps.delete(host);r()}});
async function say(host,dlg,who,t){dlg.querySelector('.who').textContent=who;const tx=dlg.querySelector('.tx');phr(tx,t);tx.classList.remove('pop');void tx.offsetWidth;tx.classList.add('pop');await sleep(180);await nextTap(host)}
function choose(box,opts){return new Promise(r=>{box.innerHTML='';for(const o of opts){const b=document.createElement('button');b.type='button';b.textContent=o.t;if(o.pri)b.className='pri';b.onclick=()=>{box.innerHTML='';r(o.v)};box.appendChild(b)}})}
async function story(lines,o={}){show('story');if(!Q.on||Q.cv!==$('#sq'))$('#sq').hidden=true;$('#sbg').className='bg '+(o.bg||'mall');const dlg=$('#sdlg'),host=$('#story');dlg.hidden=false;dlg.classList.toggle('night',!!o.night);$('#schoices').innerHTML='';$('#demo').classList.remove('show');$('#mcchip').classList.remove('show');const id=runId;
  for(const L of lines){if(id!==runId)return false;if(L.bg)$('#sbg').className='bg '+L.bg;if(L.demo)$('#demo').classList.add('show');if(L.chip)$('#mcchip').classList.add('show');await say(host,dlg,L.who||'',L.t)}
  return id===runId}
// ---- タイトル
function prep(){try{const s=(Date.now()^Math.floor(Math.random()*1e9))>>>0,r=(DAY=null,runOf(TUNE.n,s)),d=DAY;startTx();Q.ppl.clear();Q.spr.clear();setLine(r,-1);PRE={total:TUNE.n,day:d,run:r,ready:Promise.all(r.seq.map(x=>sprite(x.per)))};$('#scat').innerHTML=r.feat.map((x,k)=>`<i style="--hh:${[16,11,20,13,18][k]}px;animation-duration:${[.58,.71,.52,.66,.61][k]}s;animation-delay:${[-.1,-.45,-.27,-.62,-.38][k]}s"><svg viewBox="37 ${(4+Math.max(0,172-x.p.h)*.95).toFixed(1)} 126 136" aria-hidden="true">${person(x.p,1)}</svg></i>`).join('');window.__placeScat&&window.__placeScat()}catch(e){PRE=null}}
let stTok=0,stLate=0;function stShow(on){const b=$('#stbtn'),k=++stTok;if(!on){b.classList.remove('show');b.inert=true;return}const w=stLate?1200:600;stLate=0;setTimeout(()=>{if(k===stTok&&window.__tnWarm)window.__tnWarm()},120);setTimeout(()=>{if(k===stTok){b.inert=!$('#tndlg').hidden;b.classList.add('show')}},w)}  // 「とばす」を押して出た時は 長めに待つ（同じ場所を続けて押した指で開かないように）
// 遊びを止める時の片付け（題名へ戻る時・途中でやめて「ここまでのお見送り」を出す時）
function leaveRun(){++runId;taps.clear();$('#odlg').hidden=false;CLIP.tok++;clkStop();$("#hands").classList.remove("look");Q.cheerOK=false;$("#main").classList.remove("open");queueOff();awake(false);OTO.bgm('');OTO.zawa(false);OTO.rest();yoiOff();sideOff();{const b=$('#blog');if(b)b.remove()}$('#edsc').textContent='';PAUSED=false;$('#pause').classList.remove('show');$('#over').className='';
  guideOff();bubbleOff();inner('');memo('');{const b=$('#quit');delete b.dataset.arm;b.textContent='やめる'}$('#mgr').classList.remove('glare');$('#ochoices').innerHTML='';document.querySelectorAll('.qfing').forEach(x=>x.remove());/* 【2026-12-03】やめた回の声や札を 次の回に残さない */}
// 「はじめる」と「設定」は ムービーの途中から押せる（初めての人も。設定は 2026-12-25 から。前は 演出が終わるまで3秒ほど出なかった）。「とばす」は 長い版の時だけ出す
function title(){leaveRun();show('title');OTO.bgm('a');if(OTO.ac)OTO.wake();/* 入口でも BGM を流す（Hop 決定 2026-12-28）。設定で大きさを確かめられるように */$('#sq').hidden=true;prep();$('#scat').classList.remove('show');$('#tbtn').classList.add('show');stShow(false);
  const full=!!title.force,seen=!!store.get('oshiten_seen');title.force=false;$('#skip').hidden=!full;
  const done=()=>{$('#scat').classList.add('show');$('#tbtn').classList.add('show');if(window.__RELANG==='k'){const b=$('#lgbtn');if(b)b.focus()}window.__RELANG=0;stShow(true);$('#skip').hidden=true;store.set('oshiten_seen','1')};
  if(!full)stShow(true);TM.play(done,!full);if(seen&&!full)TM.skip();$('#skip').onclick=e=>{e.stopPropagation();stLate=1;TM.skip()}}
// ---- 効果音（Hop 決定 2026-12-26）：音のファイルは使わず、はじめて「はじめる」を押した時に5つの音を合成しておき、鳴らす時はそれを再生するだけにする。
// 音の式は 聞き比べのページで Hop が選んだ物と同じ。1つでも数字を変えると 選んだ音ではなくなる。音を出せない端末では 何も出さずに遊びを続ける
const OTO=(()=>{
  const nz=c=>{const b=c.createBuffer(1,c.sampleRate,c.sampleRate),d=b.getChannelData(0);let s=7;for(let i=0;i<d.length;i++){s=(s*16807)%2147483647;d[i]=s/1073741823.5-1}return b};
  const env=(c,o,t,g,a,d)=>{const e=c.createGain();e.gain.setValueAtTime(.0001,t);e.gain.exponentialRampToValueAtTime(g,t+a);e.gain.exponentialRampToValueAtTime(.0001,t+a+d);e.connect(o);return e};
  const tone=(c,o,t,f,d,g=.5,{type='sine',a=.004,to,by}={})=>{const s=c.createOscillator();s.type=type;s.frequency.setValueAtTime(f,t);if(to)s.frequency.exponentialRampToValueAtTime(to,t+(by||d));s.connect(env(c,o,t,g,a,d));s.start(t);s.stop(t+a+d+.02)};
  const air=(c,o,t,f,d,g=.5,{type='bandpass',q=1,a=.004}={})=>{const s=c.createBufferSource(),b=c.createBiquadFilter();s.buffer=nz(c);s.loop=true;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f,t);s.connect(b);b.connect(env(c,o,t,g,a,d));s.start(t);s.stop(t+a+d+.02)};
  const wood=(c,o,t,f,d,g)=>{tone(c,o,t,f,d,g);tone(c,o,t,f*3.95,d*.25,g*.35);air(c,o,t,2600,.02,g*.3)};
  const spring=(c,o,t,f,d,g)=>{const s=c.createOscillator(),w=c.createOscillator(),k=c.createGain();s.type='triangle';s.frequency.setValueAtTime(f,t);s.frequency.exponentialRampToValueAtTime(f*.55,t+d);w.frequency.value=13;k.gain.setValueAtTime(f*.16,t);k.gain.linearRampToValueAtTime(f*.03,t+d);w.connect(k);k.connect(s.frequency);s.connect(env(c,o,t,g,.006,d));s.start(t);w.start(t);s.stop(t+d+.05);w.stop(t+d+.05)};
  const C5=523.25,E5=659.25,G5=783.99,A5=880,C6=1046.5,E6=1318.5,G6=1568;
  const big=(c,o,t,g)=>{[C5,E5,G5,C6].forEach((f,i)=>{tone(c,o,t+i*.012,f,1.1,g*.5,{type:'triangle'});tone(c,o,t+i*.012,f*2,.5,g*.14)});air(c,o,t,5000,.5,g*.22,{type:'highpass'})};
  // [長さ（秒）, 大きさをそろえる倍率, 音の式]。end は 14回の「タタ」の後に「ドン」が来る。DON＝鳴り始めから「ドン」までの秒数
  let DON=0;for(let i=0;i<14;i++)DON+=.04+.004*i;DON+=.1;
  const V={good:[.6,1.13,(c,o,t)=>{[C6,E6,G6,2093,2637].forEach((f,i)=>tone(c,o,t+i*.04,f,.3,.3-i*.03));air(c,o,t+.05,7000,.3,.08,{type:'highpass'})}],
    mid:[.4,1.16,(c,o,t)=>{wood(c,o,t,E5,.12,.5);wood(c,o,t+.09,E5,.14,.45)}],
    bad:[.55,1.21,(c,o,t)=>spring(c,o,t,640,.42,.5)],
    btn:[.2,.98,(c,o,t)=>wood(c,o,t,A5,.08,.5)],
    end:[2.3,1.09,(c,o,t)=>{let x=0;for(let i=0;i<14;i++){tone(c,o,t+x,C5*Math.pow(2,i/14),.04,.22,{type:'triangle'});x+=.04+.004*i}x+=.1;big(c,o,t+x,.5);tone(c,o,t+x,330,.35,.45,{to:110});air(c,o,t+x,900,.12,.3)}]};
  let ac=null,out=null,ends=[],mk=null;const buf={},n={};
  // ---- 音の大きさ（Hop 決定 2026-12-27）：設定で BGM と SE を別々に 0〜5 で選ぶ。5＝選んだ時の大きさ、0＝鳴らさない。耳には割合の差で聞こえるので、段ごとの数は等間隔にしていない
  // now は 設定のバーを動かしている間だけの大きさ。保存していない大きさで 試しに鳴らすため
  const LV=[0,.1,.25,.45,.7,1],KEY={b:'oshiten_vb',s:'oshiten_vs',z:'oshiten_vz'},now={},bus={},lvl=k=>{if(now[k]!=null)return now[k];const v=store.get(KEY[k]);return /^[0-5]$/.test(v||'')?+v:5};
  const vols=()=>{for(const k in bus)bus[k].gain.setTargetAtTime(LV[lvl(k)],ac.currentTime,.02)};
  const make=async()=>{const O=window.OfflineAudioContext||window.webkitOfflineAudioContext,r=ac.sampleRate;for(const k in V){const [sec,g,f]=V[k],c=new O(1,Math.ceil(sec*r),r),m=c.createGain();m.gain.value=g;m.connect(c.destination);f(c,m,0);buf[k]=await c.startRendering()}};
  const wake=()=>{if(document.hidden||PAUSED&&!TNRUN)return;try{
    if(!ac){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;try{if(navigator.audioSession)navigator.audioSession.type='ambient'}catch(_){}/* 聞いている音楽を止めない */
      ac=new A();out=ac.createDynamicsCompressor();out.threshold.value=-6;out.ratio.value=12;out.attack.value=.002;out.release.value=.12;for(const k in KEY){bus[k]=ac.createGain();bus[k].gain.value=LV[lvl(k)];bus[k].connect(ac.destination)}out.connect(bus.s);mk=make().catch(()=>{})}
    vols();ac.resume().catch(()=>{});tune();if(zw)zawa(true)}catch(_){}};
  // 動かす・止めるは いつも頼む。今の状態を見て飛ばすと、続けて押した時に 前の頼みが後から効いて、消したのに鳴り続けることがある
  const rest=()=>{try{if(ac)ac.suspend().catch(()=>{})}catch(_){}};
  // ---- BGM（Hop 決定 2026-12-26 案11「たたみかける」）：CC が作って録った曲を流す。a＝ふつう、r＝最後のラッシュ。[ファイル, 1周の秒数]
  // 録った音の前後に0.5秒ずつ続きの音が入っていて、内側だけを回すので つなぎ目が切れない。効果音の鳴り方を変えないよう、効果音をそろえる部品（out）は通さない
  // VOL は聞き比べのページで選んだ時と同じ大きさ。取れない時や鳴らせない時は BGM なしで遊びを続ける
  const BG={a:['bgm.mp3',80],r:['bgm-rush.mp3',32],z:['zawa.mp3',24]},HEAD=.5,IN=.25,VOL=.2846,raw={},pcm={};let want='',cur='',node=null,seq=0,lost={};
  const load=k=>raw[k]=raw[k]||fetch('/oshiten/oto/'+BG[k][0]).then(x=>{if(!x.ok)throw 0;return x.arrayBuffer()}).catch(e=>{delete raw[k];throw e});
  const ready=k=>pcm[k]=pcm[k]||load(k).then(d=>ac.decodeAudioData(d.slice(0))).catch(e=>{delete pcm[k];lost[k]=1;throw e});
  const cut=f=>{const n=node;node=null;cur='';if(!n)return;try{if(f){n.g.gain.setTargetAtTime(0,ac.currentTime,f/4);n.s.stop(ac.currentTime+f*1.5)}else{n.g.disconnect();n.s.stop()}}catch(_){}};
  const tune=()=>{const k=want;if(!ac||!lvl('b')/* 設定で BGM だけを消している。曲も取りに行かない。SE は鳴る */||!k||lost[k])return;if(k===cur){pre();return}const my=++seq;ready(k).then(b=>{if(my!==seq||want!==k)return;cut(.1);
      const s=ac.createBufferSource(),g=ac.createGain(),t=ac.currentTime+.01;s.buffer=b;s.loop=true;s.loopStart=IN;s.loopEnd=IN+BG[k][1];g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(VOL,t+.02);s.connect(g);g.connect(bus.b);s.start(t,HEAD);node={s,g};cur=k;pre()}).catch(()=>{})};
  // ラッシュ用の曲は 始まりの重い時を避けて 遊びの間にだけ先に用意しておく（入口では取りに行かない）
  let pT=0;const pre=()=>{clearTimeout(pT);if(cur==='a')pT=setTimeout(()=>{if(want==='a'&&cur==='a'&&!$('#main').hidden)ready('r').catch(()=>{})},4000)};
  // bgm('a')・bgm('r')＝流す／bgm('',秒)＝その秒数で小さくして止める。秒が0なら すぐ止める。広げた音は 1分で約20MBあるので 止めたら手放す（受け取ったファイルは残す）
  const bgm=(k,f=0)=>{if(k){if(k!==want||lost[k]){want=k;lost={}}tune()}else{want='';seq++;cut(f);delete pcm.a;delete pcm.r}};
  // 雑踏（2027-01-01）：お見送り会の間だけ 列と隣の話し声を薄く流す。言葉には聞こえない、計算だけで作った音。大きさは BGM の下に敷くくらい【仮】
  let zn=null,zw=false,zq=0,zT=0;const ZV=.3,zawa=on=>{zw=!!on;const my=++zq;if(!on||!lvl('z')){const n=zn;zn=null;if(n)try{n.g.gain.setTargetAtTime(0,ac.currentTime,.25);n.s.stop(ac.currentTime+1.2)}catch(_){}return}if(zn||!ac)return;
    ready('z').then(b=>{if(my!==zq||!zw||zn)return;const s=ac.createBufferSource(),g=ac.createGain(),t=ac.currentTime+.01;s.buffer=b;s.loop=true;s.loopStart=IN;s.loopEnd=IN+BG.z[1];g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(ZV,t+1.2);s.connect(g);g.connect(bus.z);s.start(t,HEAD);zn={s,g}}).catch(()=>{})};
  // 鳴らせた時は true。返しの結果の音は ボタンの音の0.12秒後に鳴らす（聞き比べのページと同じ間）。まだ鳴っている音が5つある時は 足さない
  const play=(k,d=0)=>{try{if(!lvl('s')/* 設定で SE だけを消している */||!ac||ac.state!=='running'||!buf[k])return false;const t=ac.currentTime+d;ends=ends.filter(x=>x>ac.currentTime);if(ends.length>=5&&k!=='end')return false;const s=ac.createBufferSource();s.buffer=buf[k];s.connect(out);s.start(t);ends.push(t+V[k][0]);n[k]=(n[k]||0)+1;return true}catch(_){return false}};
  // 設定のバーを動かした時に、その大きさで試しに鳴らす。入口と遊びの途中は、流れている曲の大きさがその場で変わる。曲の流れていない結果の画面では、曲を鳴らして 最後に触ってから5秒で止める。SE は 返しが合った時の音を1回
  let tT=0,tried=0;const vol=(k,v)=>{now[k]=v;if(ac)vols()};
  const hear=k=>{wake();if(k==='s'){if(mk)mk.then(()=>ac.resume()).then(()=>{if(now.s!=null)play('good')}).catch(()=>{});return}if(k==='z'){/* お見送り会の外では 4秒だけ試しに鳴らす */if(!zw||zT){clearTimeout(zT);zawa(true);zT=setTimeout(()=>{zT=0;zawa(false)},4000)}return}if($('#result').hidden){tune();return}clearTimeout(tT);tried=1;tT=setTimeout(()=>{tT=0;want='';seq++;cut(.4)/* 広げた音は 窓を閉じるまで持っておく（また動かした時に すぐ鳴る） */},5000);if(lvl('b'))bgm('a')};
  const hush=()=>{delete now.b;delete now.s;delete now.z;if(zT){clearTimeout(zT);zT=0;zawa(false)}else if(zw)zawa(true);clearTimeout(tT);tT=0;if(tried){tried=0;bgm('',.2)}else if(node&&!lvl('b'))cut(.2);if(ac)vols()};
  // スマホは 指を離した時でないと音の装置が動き出さない。電話などで止まった後も、次に触った時に動かし直す。入口の BGM も、最初に触った時に ここから鳴り始める（触る前は ブラウザが音を出させない）
  ['pointerup','touchend','click'].forEach(e=>addEventListener(e,()=>{if(ac?ac.state!=='running':!$('#title').hidden)wake()},true));
  return{wake,rest,play,bgm,zawa,lvl,vol,hear,hush,bus,DON,n,V,buf,get cur(){return cur},get node(){return node},get ac(){return ac}}})();
window.__OTO=OTO;
// ---- 台本
let PRE=null;var DAY=null;
const VOICE=['（拍手 鳴り止まない …え 目線が高い）','（手が細い 衣装の袖 …これ 推しのあの子の手だ）','（何て言えばいい 「中身ヲタクです」って？ 言えるわけない）','（何が起きてるのか分からないけど ここで騒いで中止にでもなったら 売上に影響が出てしまう！？）','（………やるしかない）'];
const INTRO=[{t:'（拍手 鳴り止まない …え 目線が高い）'},{t:'（手が細い 衣装の袖 …これ あの子の手だ）'},{t:'（さっきまで客席の後ろの方で 叫んでたはずなのに）'},{t:'（夢か？ 夢だよな 昨日ほとんど寝てないし）'},{who:'メンバー',t:'（小声で）「…大丈夫？ ぼーっとしてる」'},{t:'（ウワーッ メンバーの顔がこんな近くに！？）'},{t:'「だ だいじょうぶ」'},{t:'（この声…この衣装…あの子だ！ リアルすぎる 夢じゃなくて 現実！？）'},{t:'（何て言えばいい 「中身ヲタクです」って？ 言えるわけない）'},{who:'スタッフ',t:'「このあとお見送り会を行います 参加券をお持ちの方はこちらにお並びくださーい！」'},{t:'（何が起きてるのか分からないけど ここで騒いで中止にでもなったら 売上に影響が出てしまう！？）'},{t:'（それに中止になったら TLで誕生日って言ってたあの人も 午後休の人も悲しんでしまう！）'},{t:'（………やるしかない）'}];
const QUEUE=[{t:'（並んだ もう始まる）'},{who:'スタッフ',t:'「お客様 止まらず歩きながらでお願いしまーす！」'},{t:'（止まらないのか 1人あたり何秒だこれ）'},{t:'（あの子のお見送り 行った人はみんな「一人一人にまっすぐありがとうって言ってくれる」って言ってた）'},{demo:1,t:'（だったら 笑顔で返す ちゃんと言葉で返す 話に乗る あとは手を振る このへんか）'},{t:'（他推しの人にも 手くらいは振るよな あの子なら）'},{t:'（そういえばTLで「リリイベでメンカラ気づいてくれた！」「私も！」って流れてたな）'},{t:'（俺もメンカラT着てきたのに …今はあの子の衣装だ）'},{chip:1,t:'（自分の色の服の人がいたら 気づいてあげよう）'},{t:'（…とりあえず これで乗り切ろう）'}];
const BUSTED=[{bg:'room',who:'マネージャー',t:'（控室のドアを閉めて）「…あの 今日 本当にご本人ですか？」'},{t:'（え いや その …言えるわけない）'},{who:'マネージャー',t:'「答えてください」'},{bg:'dark',t:'──ふっと 視界が揺れた'},{bg:'out',t:'（会場の外 …自分の手だ）'}];
// 客のセリフは lines.js の表から取る（index.html で先に読み込む）
const LNS0=window.__LINES,SAY=LNS0.SAY,NEWSAY=LNS0.NEW,GRPSAY=LNS0.GRP,REP=LNS0.REP;
const TBL={軽:{s:1,k:1,n:2,l:1},ネタ:{s:1,k:1,n:2,l:0},深:{s:1,k:1,n:0,l:2},静:{s:2,k:1,n:1,l:1},推し:{s:1,k:1,n:1,l:2},CD:{s:1,k:2,n:1,l:1},感謝:{s:1,k:1,n:1,l:2},遠征:{s:1,k:2,n:1,l:1},記念:{s:1,k:2,n:1,l:1}};
const TOPN={check:'チェックシャツ',hoodie:'パーカー',border:'ボーダー',blazer:'ジャケット',knit:'ニット',cardigan:'カーディガン',polo:'ポロシャツ',blouse:'ブラウス',shirt:'シャツ',long:'長袖',tee:'Tシャツ'};
const desc=p=>p.glasses?'メガネ':(TOPN[p.top]||'服');
// ---- 並びを作る（開演前に一括）。1日3部（2027-01-01）：人とセリフの予定表は day.js、セリフの表は day-lines.js
// 話しかけてくる人の割合【仮】：1部は はじめの3分の1が30%、次の半分が50%、最後の6分の1が100%（前のまま）。2部は 50%・70%・100%。3部は最初から全員（子ども連れと 隣のメンバーが目当ての人は除く）。人数に上限は無い（Hop「上限を勝手に設けるのはやめて」）
// hardAt＝最後の区間の始まり（ここからは 返せなくても減点しない）。3部は半分の所から【仮】
const X=window.__DAY,DL=window.__DAYLINES,SECP={1:[.3,.5],2:[.5,.7],3:[1,1]};
// いつもの5人は おじさん4人＋若い女の子1人（どの端末でも同じ顔になるよう、決まった順に探して決める）
let FEATF=null;const featFaces=()=>FEATF||(FEATF=[p=>!p.female&&p.age==='o'&&!p.glasses,p=>!p.female&&p.age==='m'&&p.glasses&&p.hairT!=='thin',p=>p.female&&p.age==='y'&&p.style==='long'&&!p.glasses,p=>!p.female&&p.age!=='y'&&p.hairT==='thin'&&!p.glasses,p=>!p.female&&p.age==='m'&&!p.glasses&&p.stubble&&p.hairT!=='thin'].map((w,i)=>{let f=5000+i;for(let k=1;k<400&&!w(gen(f));k++)f=5000+i+k*37;return f}));
const dayNew=()=>X.make((Date.now()^Math.floor(Math.random()*1e9))>>>0,gen,featFaces()),dayLoad=()=>{const s=store.get('oshiten_day');return s?X.read(s):null},daySave=d=>store.set('oshiten_day',d?JSON.stringify(d):'');
// 前の人・後ろの人のメンバーの色。推しの色と見分けのつく色から決める
const sideCol=i=>{const O=['#2BAE66','#3A6BDD','#F0862C','#9457E0','#35B4E6','#EBBE22','#E0353B','#E84C7A'].filter(c=>c!==MC&&!nearMC(c));return O[i%O.length]};
// 往復する人の言葉のうち、少ない回で使う物
const SHI={10:[0,1,2,3,4,5,6,7,8,9],1:{8:[0,1,2,3,5,7,8,9],6:[1,2,3,5,7,9]},2:{8:[0,1,2,3,4,6,7,9],6:[1,2,3,4,6,9]}};
// 端末に残った続きの記録で並びが作れない時は、その記録を捨てて 新しい1日を1部から始める
function runOf(total,seed){const d=DAY||(DAY=dayLoad()||dayNew());try{return buildRun(total,seed,d,d.next)}catch(e){daySave(null);DAY=dayNew();return buildRun(total,seed,DAY,1)}}
function buildRun(total,seed,day,part=1){
  day=day||X.make(seed,gen,featFaces());const r=mul(seed),U=(a,b)=>a+(b-a)*r(),pick=a=>a[Math.floor(r()*a.length)],shf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a},W=ps=>{let t=0;for(const q of ps)t+=q[1];let x=r()*t;for(const q of ps){if((x-=q[1])<0)return q[0]}return ps[0][0]};
  const k=total/300,S=X.size(total,part),nKid=S.kids+(S.kids6&&r()<.5?1:0),need=total-S.sh-nKid-(part===3?1:0);
  const mk=(x,layer)=>({id:x.id,k:x.k,part,x,layer,p:gen(x.face),tgt:x.tgt,first:!!x.first,heavy:x.heavy?1:0,cd10:x.cd10,laps:1,mem:{},said:new Set()}),people=[];
  day.ppl.slice(0,S.reg).forEach(x=>{const q=mk(x,x.feat?'cast':'regular');if(x.feat)q.feat=1;people.push(q)});
  [0,1].forEach(sd=>day.near.filter(x=>x.tgt===X.SIDE[part][sd]).slice(0,S.near).forEach(x=>{const q=mk(x,'near');q.side=sd;q.laps=S.nearLap;people.push(q)}));
  if(part===3)day.late.filter(x=>!x.suit).slice(0,S.late).forEach(x=>people.push(mk(x,'late')));
  const regs=people.filter(x=>x.layer==='cast'||x.layer==='regular'),heavy=regs.filter(x=>x.heavy&&!x.cd10),light=regs.filter(x=>!x.heavy&&!x.cd10);regs.forEach(x=>{if(x.cd10)x.laps=[4,3,3][part-1]});
  const fix=people.reduce((a,x)=>a+(x.cd10||x.layer==='near'?x.laps:x.layer==='late'?1:0),0),lo=x=>x.k==='friend'?2:1,base=fix+heavy.length*2+light.reduce((a,x)=>a+lo(x),0);
  const nNew=Math.max(8,Math.min(need-base,Math.round(U(48,60)*k)+(k<.5?6:0)));
  for(let i=0;i<nNew;i++){const f=100000+Math.floor(r()*890000);people.push({id:'o:'+part+':'+i,k:'one',layer:'new',p:gen(f),face:f,tgt:'me',first:r()<.6,laps:1,mem:{},said:new Set()})}
  const news=people.filter(x=>x.layer==='new');
  if(day.bd===part)news[0].tl='bd';
  if(part===1)news[1].tl='pm';
  // 周回の枚数
  const lapL=(x,L)=>Math.max(lo(x),Math.ceil(L/2)),sum=L=>fix+nNew+heavy.length*L+light.reduce((a,x)=>a+lapL(x,L),0);let L=2;while(sum(L+1)<=need&&L<40)L++;
  heavy.forEach(x=>x.laps=L);light.forEach(x=>x.laps=lapL(x,L));
  {let s=people.reduce((a,x)=>a+x.laps,0),g=0;const tw=shf(news.filter(x=>!x.tl)).slice(0,Math.round(12*k));for(const x of tw)if(s<need){x.laps=2;s++}while(s<need&&g++<4000){const x=pick(light.length&&g<2000?light:heavy);if(x.laps<L||g>=2000){x.laps++;s++}}}
  // 列の再現: 通ったら最後尾に並び直す
  const line=shf(people.slice());let seq=[];
  // 連れ：若い3〜4人を列の中で隣同士にしておく（先頭の1人が話しかけてきて 同年代の2〜3人がすぐ後ろに続く）。若い人が足りない時は 1回だけ来る人を若い人に替える
  {const nG=Math.max(1,Math.round(6*k)),c1=shf(line.filter(x=>x.layer==='new'&&x.laps===1&&!x.tl)),yn=c1.filter(x=>x.p.age==='y'),ot=c1.filter(x=>x.p.age!=='y'),keep=Math.max(3,Math.round(9*k));
   for(let q=0;q<nG&&yn.length+ot.length>=3+keep;q++){const n=Math.min(yn.length+ot.length-keep,r()<.5?4:3),m=[];
     while(m.length<n){let x=yn.shift();if(!x){x=ot.shift();let y,t=0;do{x.face=100000+Math.floor(r()*890000);y=gen(x.face)}while(y.age!=='y'&&t++<200);x.p=y}m.push(x)}
     m.forEach(x=>{x.pal=q+1;line.splice(line.indexOf(x),1)});let at,t2=0;do{at=Math.min(line.length,5+Math.floor(r()*Math.max(1,line.length-5)))}while(t2++<50&&line[at-1]&&line[at]&&line[at-1].pal&&line[at-1].pal===line[at].pal);line.splice(at,0,...m)}}
  while(seq.length<need&&line.length){const x=line.shift();x.done=(x.done||0)+1;seq.push({per:x,lap:x.done});if(x.done<x.laps)line.push(x)}
  const inPal=at=>seq[at-1]&&seq[at]&&seq[at-1].per.pal&&seq[at-1].per.pal===seq[at].per.pal;
  // 友達の組は 列の全体に散らす【2026-12-22 監査】：最初の区間には多くても1組、残りは真ん中から後ろへ
  {const gs=new Map();seq.forEach(g=>{const q=g.per.pal;if(q)gs.set(q,(gs.get(q)||[]).concat(g))});const G0=[...gs.values()],rg=mul(seed+5151),n0=seq.length;G0.forEach(m=>m.forEach(g=>seq.splice(seq.indexOf(g),1)));const two=G0.length>1;
    G0.map((m,q)=>[m,two&&q===0?.14+rg()*.14:two?.38+(q-1+rg()*.7)*(.42/(G0.length-1)):.4+rg()*.3]).sort((a,b)=>b[1]-a[1]).forEach(([m,f])=>{let at=Math.max(5,Math.min(seq.length,Math.round(f*n0)));while(at<seq.length&&inPal(at))at++;seq.splice(at,0,...m)})}
  // 立ち止まる人：来ない回もある【仮 2026-12-26】（Hop「毎回三人固定は要らない」）。来る所も 列の1〜8割で毎回変わる。1回だけ来る人を その場所へ動かす
  {const rs=mul(seed+3131),N=seq.length,nSt=Array.from({length:Math.ceil(3*k)},()=>rs()<.25).filter(Boolean).length,okS=g=>g&&g.per.layer==='new'&&g.per.laps===1&&!g.per.tl&&!g.per.pal&&!g.stall;
    for(let q=0;q<nSt;q++){const a=.1+q*.7/nSt,b=a+.63/nSt;let at=Math.max(6,Math.floor(N*(a+(b-a)*rs()))),from=-1;for(let d=0;d<N&&from<0;d++){if(okS(seq[at-d]))from=at-d;else if(okS(seq[at+d]))from=at+d}if(from<0)continue;
      const g=seq.splice(from,1)[0];while(at<N-2&&inPal(at))at++;seq.splice(at,0,g);g.stall=1;g.per.stall=1;g.per.first=false/* 去年の話をする人なので 初めての人ではない */}}
  // 「ギリ間に合った…」の人は 列の後ろの方に置く
  {const fr=seq.findIndex(g=>g.per.tl==='pm');if(fr>=0){const g=seq.splice(fr,1)[0];let at=Math.round(seq.length*(.78+r()*.14));while(at<seq.length&&inPal(at))at++;seq.splice(at,0,g)}}
  // 休憩：1部は 真ん中あたりで1回（マネージャーの追及とブログ）、2部は 水を飲むだけの1回、3部は無し（終わりの時間を動かせないため）【仮】。300枚より多い1部は 後半にもう1回
  const n0=seq.length,spot=(a,b)=>{let i;for(let t=0;t<200;t++){i=Math.floor(n0*U(a,b));if(!inPal(i)&&i>4)return i}while(inPal(i))i++;return i};
  const gBreak=part===1?seq[spot(.42,.58)]:null,gBreak2=part===2?seq[spot(.45,.6)]:part===1&&total>300?seq[spot(.72,.84)]:null;
  // 子ども連れ：5組か6組を 必ずひとかたまりで
  {let at;for(let t=0;t<200;t++){at=spot(.25,part===3?.68:.8);if([gBreak,gBreak2].every(g=>!g||Math.abs(seq.indexOf(g)-at)>n0*.06))break}
   const kq=mul((day.seed^0x5eed)>>>0),ks=DL.KIDS.slice();for(let i=ks.length-1;i>0;i--){const j=Math.floor(kq()*(i+1));[ks[i],ks[j]]=[ks[j],ks[i]]}/* 1日の並びを先に決め、部ごとに6組ずつ使う。同じやり取りは1日に1回だけ */
   const fam=shf(ks.slice((part-1)*6,part*6)).slice(0,nKid).map((d,j)=>{const off=Math.floor(r()*9000),wf=r()<.5;let mom,mf;for(let q=0;q<400;q++){mf=40000+off+q;mom=gen(mf);if(!!mom.female===wf&&mom.age!=='o'&&mom.hairT!=='wavy')break}
     const kid=boy=>{let c;for(let q=0;q<20;q++){c=child(r,50000+Math.floor(r()*9000),mom);if(!boy||!c.female)break}return c},kids=[kid(!!d.b)];if(d.c>1)kids.push(kid(true));if(nearMC(mom.cloth))mom.cloth=calm('#6B7280');if(nearMC(mom.inn))mom.inn=calm('#F4F0EA');
     return{per:{id:'k:'+part+':'+j,k:'kid',layer:'kid',p:mom,laps:1,tgt:'me'},lap:1,fam:d,kids}});seq.splice(at,0,...fam)}
  // 最後に1人で往復する人（3部では 推し本人が受ける）。3部は その前に、受付の終わり間際に滑り込んだスーツの人
  const suit=part===3?mk(day.late.find(x=>x.suit),'late'):null;if(suit){Object.assign(suit.p,{top:'blazer',cloth:'#33383F',collarIn:1,inn:'#F4F0EA',short:0,print:0});suit.suit=1;seq.push({per:suit,lap:1})}
  const sh=mk(day.sh,'shuttle');sh.laps=S.sh;{const ix=S.sh===10?SHI[10]:(SHI[part]||SHI[1])[S.sh];for(let j=0;j<S.sh;j++)seq.push({per:sh,lap:j+1,sh:j,si:ix[j]})}
  const N=seq.length,shAt=N-S.sh,snapAt=part===3?Math.min(Math.round(N*.9),shAt-4):-1,end=part===3?snapAt:shAt,s1=part===3?Math.min(12,Math.round(N*.06)):Math.round(N/(part===2?4:3)),s2=part===3?Math.round(N*.5):Math.min(Math.round(N*5/6),shAt-2);
  const breakAt=gBreak?seq.indexOf(gBreak):-1,break2At=gBreak2?seq.indexOf(gBreak2):-1,kidsAt=seq.findIndex(g=>g.fam);
  // 3部：帰る前の一言を言う人（続き物の常連）は、入れ替わりが解けた後の列には並ばせない。その分は 特徴のある常連に回す
  if(part===3){const ty=regs.filter(x=>x.k==='trait'&&!x.cd10&&!X.trait(x.x).s),own=new Map();if(!ty.length)ty.push(...people.filter(x=>x.k==='one'&&!x.tl&&!x.pal&&!x.stall));
    // 話し方に決まりのある常連は 自分の文の数（6つ）までしか来ない。多い分も 同じように回す
    for(let i=0;i<shAt;i++){const x=seq[i].per;if(x.k!=='trait'||!X.trait(x.x).s||x.id==='t:shizuka')continue;const c=(own.get(x)||0)+1;own.set(x,c);if(c<=6||!ty.length)continue;const a=ty.filter(y=>y!==seq[i-1].per&&(!seq[i+1]||y!==seq[i+1].per));if(!a.length)continue;const y=a[i%a.length];seq[i].per=y;y.laps++;x.laps--}
    const c=new Map();seq.forEach(g=>{const n=(c.get(g.per)||0)+1;c.set(g.per,n);g.lap=n})}
  // 人数が少ない回の列の終わりで、同じ人が続けて来ないように入れ替える
  {const fx=g=>!g||g.fam||g.sh!=null||g.stall||g.per.suit||g.per.pal||g.per.tl||g.per.layer==='near',P=i=>seq[i]&&seq[i].per;let mv=0;
    for(let i=1;i<shAt;i++){if(P(i)!==P(i-1))continue;const a=fx(seq[i])?i-1:i;if(fx(seq[a]))continue;for(let j=a-3;j>5;j--){if(fx(seq[j])||P(j)===P(a)||[j-1,j+1].some(q=>P(q)===P(a))||[a-1,a+1].some(q=>P(q)===P(j)))continue;const t=seq[j].per;seq[j].per=seq[a].per;seq[a].per=t;mv=1;break}}
    if(mv){const c=new Map();seq.forEach(g=>{const n=(c.get(g.per)||0)+1;c.set(g.per,n);g.lap=n})}}
  // 友達と来た組は 全員が話しかけてくる（Hop 決定 2026-12-22）。tight＝次の連れがすぐ後ろに続く
  const can=i=>{const g=seq[i];return g&&i<end&&!g.fam&&g.sh==null&&g.per.layer!=='near'},slots=new Set(),add=i=>{if(can(i))slots.add(i)};
  // 話の続き【2027-01-02 Hop「人間の短期記憶のこと考慮して」】：続き物の常連と友達同士の話は、同じ部の中で 3回で終わらせる。1回目から3回目までを近くに置き、開いている話は いつも1つだけ。
  // 間に挟まる人は 話しかける人が少ない所で4〜5人・全員が話しかけてくる所で3〜4人、間の返しは多くても4回【仮】。休憩・子ども連れ・友達の組・立ち止まる人をまたがない
  const thAt=new Map(),thW=[];
  {const rt=mul(seed+8181),sec=i=>SECP[part][0]<1&&i<s1||SECP[part][1]<1&&i>=s1&&i<s2?1:0,mv=g=>g&&!g.fam&&g.sh==null&&!g.stall&&!g.per.pal&&!g.per.tl&&!g.per.suit&&(g.per.k==='trait'||g.per.k==='one'&&g.per.laps===1),mv2=g=>mv(g)||g&&!g.fam&&g.sh==null&&!g.stall&&!g.per.pal&&!g.per.tl&&!g.per.suit&&g.per.layer!=='near'&&g.per.layer!=='late',clean=i=>{const g=seq[i];return g&&!g.fam&&!g.stall&&!g.per.pal};
   const mine=day.ppl.filter(x=>x.k==='story'),T=[],fr=[0,1,2].filter(q=>regs.filter(x=>x.k==='friend'&&x.x.pair===q).length===2),st=regs.filter(x=>x.k==='story'&&mine.indexOf(x.x)%3===part-1);
   fr.forEach((q,j)=>{const m=regs.filter(x=>x.k==='friend'&&x.x.pair===q),f=(X.hash('f'+day.seed+q)+part)%2/* 戻ってきて突っ込む人は 部ごとに替わる */;T.push({who:[m[f],m[1-f],m[f]],pair:q,at:fr.length<2?.5:[.12,.48,.86][j]+rt()*.06})});
   st.forEach((x,j)=>T.push({who:[x,x,x],at:(j+.2+rt()*.6)/st.length}));
   const swap=(i,j)=>{const t=seq[i].per;seq[i].per=seq[j].per;seq[j].per=t};
   for(const t of T){const need=new Map();t.who.forEach(x=>need.set(x,(need.get(x)||0)+1));
     // 枚数が足りない人には、特徴のある常連の分を回す
     for(const [x,n] of need)for(let c=seq.filter(g=>g.per===x).length;c<n;c++){const o=seq.map((g,i)=>i).filter(i=>i>4&&i<end&&mv(seq[i])&&!thAt.has(i)&&(seq[i].per.k==='one'||!seq[i].per.cd10&&seq[i].per.laps>1)&&seq[i-1].per!==x&&(!seq[i+1]||seq[i+1].per!==x)),p=o.filter(i=>seq[i].per.k==='trait'),b=p.length?p:o;if(!b.length)break;const i=b[Math.floor(rt()*b.length)];seq[i].per.laps--;seq[i].per=x;x.laps++}
     let done=0;for(const [dg,M,lo=3] of [[0,mv],[-1,mv],[0,mv2],[-1,mv2],[-2,mv2,2]]){if(done)break;const c=[];/* 人数が少ない回は 入れ替えてよい人を広げて探し直す */
       for(let a=5;a<end-4;a++){const w=sec(a)&&sec(a+11),g1=(w?5:4)+dg+Math.floor(rt()*2),g2=(w?5:4)+dg+Math.floor(rt()*2);if(g1<lo||g2<lo)continue;const p=[a,a+g1,a+g1+g2];if(p[2]>=end)continue;let ok=1;
         for(let i=a;i<=p[2]&&ok;i++)if(!clean(i)||i>a&&(i===breakAt||i===break2At)||thW.some(z=>i>=z[0]&&i<=z[1]))ok=0;
         if(ok&&a!==breakAt&&a!==break2At&&p.every(i=>can(i)&&(M(seq[i])||need.has(seq[i].per))))c.push(p)}
       c.sort((x,y)=>Math.abs(x[0]/end-t.at)-Math.abs(y[0]/end-t.at));
       for(const p of c.slice(0,40)){const keep=seq.map(g=>g.per);let ok=1;
         // 置きたい場所に その人を連れてくる。間に同じ人がほかにもいたら 外へ出す
         const out=i=>i<p[0]-3||i>p[2]+3;
         for(let j=0;j<3&&ok;j++){const x=t.who[j];if(seq[p[j]].per===x)continue;let s=-1;seq.forEach((g,i)=>{if(g.per===x&&g.sh==null&&!thAt.has(i)&&!p.slice(0,j).includes(i)&&!(p.includes(i)&&t.who[p.indexOf(i)]===x)&&(s<0||Math.abs(i-p[j])<Math.abs(s-p[j])))s=i});if(s<0||!M(seq[p[j]])&&!need.has(seq[p[j]].per))ok=0;else swap(s,p[j])}
         if(ok)for(let i=Math.max(0,p[0]-3);i<=Math.min(shAt-1,p[2]+3)&&ok;i++){if(p.includes(i)||!need.has(seq[i].per))continue;const x=seq[i].per,f=seq.map((g,k)=>k).filter(k=>k>4&&k<shAt&&out(k)&&M(seq[k])&&!thAt.has(k)&&seq[k-1].per!==x&&(!seq[k+1]||seq[k+1].per!==x));if(!f.length){ok=0;break}swap(i,f[Math.floor(rt()*f.length)])}
         if(ok)for(let i=1;i<shAt&&ok;i++)if(seq[i].per===seq[i-1].per&&keep[i]!==keep[i-1])ok=0;
         if(ok&&thW.some(z=>{const w=new Set();for(let i=z[0];i<=z[1];i++)if(thAt.has(i))w.add(seq[i].per);for(let i=z[0];i<=z[1];i++)if(!thAt.has(i)&&w.has(seq[i].per))return true}))ok=0;
         if(!ok){seq.forEach((g,i)=>{g.per=keep[i]});continue}
         const q=thW.length;thW.push([p[0],p[2]]);p.forEach((i,j)=>{seq[i].th={q,step:j,pair:t.pair};thAt.set(i,q);add(i)});done=1;break}}}
   // 3部：往復する人が 入れ替わりが解ける少し前に1回だけ来て、パンの話をする。終わりの場面で この話の続きが出る
   if(part===3){let b=-1;for(let d=9;d<40&&b<0;d++){const i=end-d;if(i>4&&mv(seq[i])&&!thAt.has(i)&&seq[i].per.k==='one')b=i}for(let d=7;d<60&&b<0;d++){const i=end-d;if(i>4&&mv(seq[i])&&!thAt.has(i))b=i}
     if(b>=0){const o=seq[b].per;o.laps--;if(!o.laps)people.splice(people.indexOf(o),1);seq[b].per=sh;seq[b].pq=1;sh.laps++;add(b)}}
   const c=new Map();seq.forEach(g=>{const n=(c.get(g.per)||0)+1;c.set(g.per,n);g.lap=n})}
  const inW=i=>thW.find(z=>i>z[0]&&i<z[1]),roomy=i=>{const z=inW(i);if(!z||thAt.has(i))return true;let a=i,b=i,n=0;while(!thAt.has(--a))if(slots.has(a))n++;while(!thAt.has(++b))if(slots.has(b))n++;return n<3};
  seq.forEach((x,i)=>{const q=x.per.pal;if(x.stall)add(i);if(!q)return;x.pm=1;x.grp=1;add(i);const nx=seq[i+1];if(nx&&nx.per.pal===q)x.tight=1});
  for(let i=3;i<end;i++)if(can(i)){add(i);break}
  const feat=people.filter(x=>x.feat);
  // 常連は 必ず1回、友達同士の人は 2回 話しかけてくる
  const vis=x=>seq.map((q,i)=>q.per===x?i:-1).filter(i=>i>4&&can(i)&&i!==breakAt&&i!==break2At);
  regs.forEach(x=>{const nV=x.k==='friend'?2:1,m=shf(vis(x).filter(i=>!slots.has(i)&&!inW(i)));let h=vis(x).filter(i=>slots.has(i)).length;while(h<nV&&m.length){add(m.pop());h++}});
  for(const [a,b,pc] of [[0,s1,SECP[part][0]],[s1,s2,SECP[part][1]],[s2,end,1]]){const all=[];for(let i=a;i<b;i++)if(can(i))all.push(i);if(pc===1){all.forEach(add);continue}
    const want=Math.round(all.length*pc),rest=shf(all.filter(i=>!slots.has(i)&&i>3));let have=all.length-all.filter(i=>!slots.has(i)).length;while(have<want&&rest.length){const i=rest.pop();if(roomy(i)){add(i);have++}}}
  const nE0=slots.size;
  // 始まる前に手を振りまくった分だけ 前半に話しかけてくる人が増える。その候補（実際に話しかけるかは始まった時に決める）。予定表に話がある人は選ばない
  if(part<3){const nB=Math.max(6,Math.round(20*k)),c=shf([...Array(Math.max(1,Math.floor(N*.35)-4)).keys()].map(i=>i+4).filter(i=>can(i)&&!slots.has(i)&&!inW(i)&&seq[i].per.k==='one'&&!seq[i].per.tl&&!seq[i].per.pal)).slice(0,nB).sort((a,b)=>a-b);c.forEach((i,j)=>{add(i);seq[i].bonus=j+1})}
  // ---- 服の色。常連は 部が変わっても同じ服になるよう、その人の姿の種で決める
  const fc=x=>x.x?x.x.face:x.face||1,all=[...people,sh];
  {const safe=['#6B7280','#2F3A56','#F4F1EC','#C9B89A','#33383F','#8FA3B8'].filter(c=>!nearMC(c));all.forEach(x=>{if(nearMC(x.p.cloth))x.p.cloth=safe[fc(x)%safe.length];if(nearMC(x.p.inn))x.p.inn=calm('#F4F0EA')})}
  // 推し色を着るのは 若い人とおじさん。おばさんは着ない。上着の前を開けて 中に着ている人もいる。小物の人は 服は推し色にせず、小物を1つだけ付ける（女性は髪留めかイヤリング、男性は帽子にバッジ）
  {const HATC=['#2F3A56','#33383F','#8A8F96','#C9B89A'].filter(c=>!nearMC(c)),dress=(x,acc)=>{const q=mul(fc(x)+4242),p=x.p,pk=a=>a[Math.floor(q()*a.length)],open=['cardigan','blazer','check'].includes(p.top);x.mc=1;
     if(acc){if(p.female){p.acc=q()<.5?'e':'h';x.ak=p.acc}else{p.hat=q()<.5?'cap':'beanie';p.acc='b';p.hatC=pk(HATC);x.ak='b'}return}
     if(open?q()<.75:(p.age!=='y'&&q()<.35)){if(!open)Object.assign(p,p.female?{top:'cardigan',cloth:pk(['#F1EEE8','#D8D4CC','#6B7280','#2F3A56'].filter(c=>!nearMC(c)))}:{top:'check',cloth:pk(['#3D4B63','#56705A','#5E7C9B','#7A5C48','#6C6A5C'].filter(c=>!nearMC(c)).concat('#6C6A5C')),c2:pk(['#F1EEE8','#2B2B30'])});Object.assign(p,{inn:MC,collarIn:0});x.mcIn=1}
     else Object.assign(p,{top:'tee',cloth:MC,pc:inkOf(MC),print:1+Math.floor(q()*6),short:1})};
   const fx=regs.filter(x=>x.x.mc);fx.forEach(x=>dress(x,x.x.mc==='acc'));
   const eng=new Set([...slots].map(i=>seq[i].per)),wMC=x=>{const p=x.p;return p.female&&p.age!=='y'?0:(p.age==='y'?3:1)*(x.laps>=2?2.5:1)},cand=news.filter(x=>eng.has(x)&&!x.tl&&!x.stall&&wMC(x)>0);let left=Math.max(1,Math.round(5*k))-fx.length,hasA=fx.some(x=>x.ak);
   while(left-->0&&cand.length){let t=0;cand.forEach(x=>t+=wMC(x));let v=r()*t,j=0;for(;j<cand.length-1;j++){if((v-=wMC(cand[j]))<0)break}const a=!hasA&&left<1&&k>.3||r()<.4;hasA=hasA||a;dress(cand.splice(j,1)[0],a)}}
  // 隣のメンバーが目当ての人は そのメンバーの色の服。推し色でない人にも ほかのメンバーの色を混ぜる（帽子や小物だけでは 推し色の人と分からないようにする）。いつもの5人・往復する人・特別な人には小物を付けない
  {const DEC=DECS[X.hash(day.seed)%DECS.length],HATC=['#2F3A56','#33383F','#8A8F96','#C9B89A'].filter(c=>!nearMC(c));
   all.forEach(x=>{const p=x.p;if(x.layer==='near'){const c=sideCol(x.tgt);Object.assign(p,{top:'tee',cloth:c,pc:inkOf(c),print:1+fc(x)%6,short:1,inn:0,collarIn:0});return}if(x.mc)return;const rb=mul(fc(x)+9191),hc=()=>HATC[Math.floor(rb()*HATC.length)],hat=()=>rb()<.5?'cap':'beanie';otherTee(p,rb);if(x.feat||x.tl||x===sh)return;const v=rb(),c=otherMC(rb);
     if(p.female){if(p.age==='y'&&c&&v<DEC.acc){p.acc=rb()<.5?'e':'h';p.accC=c}}
     else if(c&&v<DEC.acc){p.hat=hat();p.hatC=hc();p.acc='b';p.accC=c}
     else if(v<DEC.acc+DEC.hat){p.hat=hat();p.hatC=hc()}})}
  // ---- セリフ：同じ回でなるべく同じ物を言わせない。予定表に合わない物・その人がもう言った物は選ばない
  const bags=new Map(),bag=(key,a)=>{let b=bags.get(key);if(!b||!b.length){b=shf(a.slice());bags.set(key,b)}return b.pop()};
  const take=(key,a,per,lap,f=t=>t)=>{let b=bags.get(key)||[];const ok=t=>X.ok(per,f(t),lap)&&!per.said.has(f(t));let i=b.findLastIndex?b.findLastIndex(ok):b.map(ok).lastIndexOf(true);if(i<0){b=shf(a.slice()).filter(t=>!b.includes(t)).concat(b);i=b.map(ok).lastIndexOf(true)}bags.set(key,b);if(i<0)return null;return b.splice(i,1)[0]};
  const was=x=>(day.rg||[]).slice(0,part-1).every(n=>day.ppl.indexOf(x.x)<n),frL=(x,i)=>{const q=x.x.pair,pos=j=>seq.some((y,n)=>y.per.k==='friend'&&y.per.x.pair===q&&y.per.x.side!==x.x.side&&(j>0?n>i:n<i));return DL.FRIEND[q].l.slice(part-1,part<3?part:4).find(t=>!x.said.has(t)&&(!DL.FRIENDPOS[t]||pos(DL.FRIENDPOS[t])))};
  let firstE=true;
  seq.forEach((g,i)=>{g.i=i;const per=g.per,p=per.p;
    if(g.lap>=3&&['cardigan','blazer','check'].includes(p.top)&&!per.mc&&!per.tl&&r()<.08){if(!per.alt)per.alt=Object.assign({},p,{top:'tee',cloth:p.inn&&p.inn!=='#F4F0EA'?p.inn:calm('#D8D4CC'),print:0,short:1,collarIn:0});g.alt=1}
    if(!slots.has(i))return;
    const e={last:false};g.eng=e;const rep=g.lap>=2,lap=g.lap,ap=!g.bonus/* 手を振った分だけ増える人は 話しかけないことがあるので、来た回数に数えない */;if(ap)per.vc=(per.vc||0)+1;const vc=ap?per.vc:0;
    if(g.bonus)e.first=false;else{e.first=firstE;firstE=false}e.repeat=rep;
    e.tone=W([['軽',3],['ネタ',2],['深',1.5],['静',part===3?0:2],['推し',2],['CD',4],['感謝',4],['遠征',1.5],['記念',1.5]]);e.pace=W([['normal',80],['fast',15],['slow',5]]);e.staller=!!g.stall;e.inner='';
    const put=(t,say)=>{e.tone=t;e.say=say;e.fix=1};
    if(per.tl==='bd'&&!rep)put('記念','今日ちょっと特別な日で');
    else if(per.tl==='pm'&&!rep)put('軽','ギリ間に合った…');
    else if(e.staller){const w=bag('stall',LNS0.STALL);put('深',w.a);e.say2=w.b}
    else if(g.grp){put('ネタ',bag('grp',GRPSAY));e.kind='grp';e.pace='normal'}
    else if(per.k==='late')put('軽',DL.LATE.l[per.x.n]);
    else if(g.pq)Object.assign(e,{q:'ask',w:DL.PANQ,say:DL.PANQ.q,tone:'ask',fix:1,nosc:1,pace:'normal',pq:1});
    else if(g.th&&per.k==='story'){const s=X.story(per.x),j=g.th.step;put(s.t[j],s.l[j]);if(j)e.inner='（さっきの話の 続きだ）'}
    else if(g.th){const q=g.th.pair,sd=per.x.side,t=X.topicOf(q,part),T=DL.TOPIC[t];if(g.th.step<2)Object.assign(e,{q:'ask',w:{q:T.q[sd],a:T.a[sd]},say:T.q[sd],tone:'ask',fix:1,nosc:1,pace:'normal',tp:[q,sd]});
      else{const l=frL(per,i);if(l)put('軽',l);e.fix=1;e.dyn=[q,sd,t]}/* 2人への答えが食い違ったかは 遊んでみないと分からないので、言葉は 来た時に決める（friendSay） */}
    else if(per.k==='trait'&&vc&&was(per)&&(vc===1||part===3&&(vc<=3||X.trait(per.x).s))&&X.trait(per.x).l[part-2+vc])put(X.trait(per.x).t,X.trait(per.x).l[part-2+vc]);
    else if(per.k==='friend'&&vc&&vc<=2){const l=frL(per,i);if(l)put('軽',l)}
    if(!e.say&&per.k==='trait'&&X.trait(per.x).s){const t=X.trait(per.x),c=[...(t.id==='shizuka'?t.l:[]),...SAY.静],w=part===3&&t.id!=='shizuka'&&t.l.slice(2).find(s=>!per.said.has(s));e.fix=1;e.tone=w?t.t:'静';e.say=w||c.map((s,j)=>c[(j+part)%c.length]).find(s=>!per.said.has(s))||c[(vc+part)%c.length]}
    if(!e.say){const go=(t,a)=>{const s=take(t,a,per,lap);if(s==null)return false;e.tone=t;e.say=s;X.take(per,s);return true};
      if(per.k==='one'&&per.first&&!rep){if(e.tone==='静')e.say='（緊張した顔で 小さく会釈）';else{const w=bag('new',[...NEWSAY.map(t=>['軽',t]),...Object.entries(SAY).flatMap(([t,a])=>a.filter(s=>X.F[s]&&X.F[s].first).map(s=>[t,s]))]);e.tone=w[0];e.say=w[1];X.take(per,e.say)}e.kind='new'}
      else if(rep&&e.tone!=='静'&&r()<.4&&(e.say=take('rep',REP,per,lap)))e.ann=1;
      else if(!go(e.tone,SAY[e.tone]))['軽','ネタ','感謝','CD',...(part===3?['推し','深','遠征','記念']:[]),'静'].some(t=>go(t,SAY[t]))||(e.tone='静',e.say=SAY.静[0])}
    per.said.add(e.say);
    e.kind=e.first||e.staller?null:e.kind||(per.feat&&vc===1&&e.tone!=='静'?'cast':null);
    if(e.kind==='cast'&&e.tone==='深')e.tone='ネタ';
    e.silent=e.tone==='静';
    e.windowMs=e.first?2200:e.q?2300:e.pace==='fast'?1300:e.silent?1700:rep?1800:2000+(e.pace==='slow'?400:0);
    e.approach=e.pace==='fast'?750:950;
    e.hasMC=!!per.mc;
    if(e.first)e.inner='';
    else if(per.feat&&vc===1)e.inner='（いつもの人だ！）';
    else if(e.ann&&r()<.5)e.inner=`（さっきの${desc(p)}の人だ ${g.lap}周目…！）`;
    if(e.kind==='grp')e.windowMs=2600});
  // ask＝聞いてくる人／slip＝口がすべった人／drift＝何回も来ていて 足が勝手に進む人（3周目から）【仮：割合】。区間ごとに混ぜ、区間ごとに1人ずつは入れる
  {const rq=mul(seed+6161),free=g=>{const e=g.eng;return e&&!e.q&&!e.fix&&!g.bonus&&!g.grp&&!g.stall&&!e.first&&!(g.per.tl&&!e.repeat)&&!e.silent},mix=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rq()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
   const slipBag=()=>{const l=mix(LNS0.SLIP.filter(x=>!x.r)),q=mix(LNS0.SLIP.filter(x=>x.r));q.forEach(x=>{if(rq()<.2)l.splice(Math.floor(rq()*3),0,x)});return l},bagsQ={};
   const put=(g,q)=>{const e=g.eng,per=g.per,tx=w=>w.q||w.b,ok=w=>X.ok(per,tx(w),g.lap)&&!per.said.has(tx(w))&&!X.TOPICAL.has(tx(w))&&(tx(w)!=='前にも来たの 覚えてる？'||e.repeat);let l=bagsQ[q]||[];
     let i=l.map(ok).lastIndexOf(true);if(i<0){l=(q==='slip'?slipBag():mix(LNS0[q==='ask'?'ASK':'DRIFT'].slice())).concat(l);i=l.map(ok).lastIndexOf(true)}bagsQ[q]=l;if(i<0)return false;const w=l.splice(i,1)[0];
     per.said.add(tx(w));X.take(per,tx(w));Object.assign(e,{q,w,say:tx(w),kind:null,ann:0,tone:q,silent:false,inner:'',pace:'normal',windowMs:q==='ask'?2300:2100,approach:950});return true};
   for(const [a,b] of [[0,s1],[s1,s2],[s2,end]]){const n=seq.slice(a,b).filter(free).length;if(!n)continue;const d=mix(seq.slice(a,b).filter(g=>free(g)&&g.lap>=3));
     d.slice(0,Math.round(d.length*.18)).forEach(g=>put(g,'drift'));
     const rest=mix(seq.slice(a,b).filter(free));let nA=Math.max(1,Math.round(n*.13)),nS=Math.max(1,Math.round(n*.06));for(const g of rest){if(nA>0){if(put(g,'ask'))nA--}else if(nS>0){if(put(g,'slip'))nS--}else break}}}
  // 始まってすぐの人は 少し長く待ってくれる【仮】：1部だけ。列の始めの3割（多くても30人）で 1.2秒 → 0秒
  if(part===1){const sp=Math.min(30,N*.3);seq.forEach((g,i)=>{if(g.eng&&i<sp)g.eng.windowMs+=Math.round(1200*(1-i/sp))})}
  // 自分のひとことを話す人の枠を 1回の遊びに1つ決める（一言を入れていない時は ふつうの客のまま）。まず1回だけ来るふつうの客から選び、いなければ ほかの人からも選ぶ。予定表に話がある人・立ち止まる人・手を振った分だけ増える人には当てない
  {const rm=mul(seed+7373),ok=(g,w)=>{const e=g.eng,q=g.per;if(!e||g.bonus||e.first||e.staller||e.kind==='grp'||q.tl||e.fix)return false;if(w<2&&(e.q||e.hasMC||q.feat||g.i>=s2))return false;return w||(!e.kind&&!e.ann&&!e.repeat)};
   let c=[];for(let w=0;w<3&&!c.length;w++)c=seq.filter(g=>ok(g,w));if(!c.length)c=seq.filter(g=>g.eng&&!g.bonus&&!g.eng.first&&!g.eng.staller&&!g.eng.q);
   if(c.length)c[Math.floor(rm()*c.length)].eng.mineSlot=1}
  return{seq,N,part,day,breakAt,kidsAt,kidsN:nKid,break2At,hardAt:s2,midAt:s1,shAt,snapAt,end,suit,lateAt:part===3?Math.max(8,snapAt-Math.round(N*.1)):-1,nReal:new Set(seq.map(g=>g.per)).size,nE:nE0,L,feat,regN:S.reg,thN:thW.length}}
window.__buildRun=buildRun;window.__gen=gen;window.__feat=featFaces;
// ---- 列（背景）: いま実際に並んでいる人を、蛇腹の列として奥まで描く
const Q={spr:new Map(),ppl:new Map(),order:[],cv:null,on:false,t0:0};
// 列に並ぶ人の絵は 1人ずつ順番に作る。まとめて作ると 遅い端末で画面が何十秒も固まり はじめるボタンが効かなくなる
const SPQ=[];let spBusy=false,spWait=false;  // spWait＝次の人の絵を作るのを待つ（設定を開いてから 見本の人が描かれるまで）
function spNext(){if(spBusy||spWait)return;const j=SPQ.shift();if(!j)return;spBusy=true;j()}
function sprite(per){let o=Q.spr.get(per);if(o)return o.ready;o={img:null};Q.spr.set(per,o);
  o.ready=new Promise(res=>{SPQ.push(()=>{const fin=()=>{res();spBusy=false;setTimeout(spNext,16)};if(Q.spr.get(per)!==o){res();spBusy=false;spNext();return}
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="37 4 126 180" width="200" height="286"><style>${$('#pcss').textContent}</style>${person(per.p)}</svg>`;
    const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas'),k=Q.spr.size&&[...Q.spr.keys()].indexOf(per)<10?2:1;/* 先頭の10人は 設定の見本で大きく出すので 細かく作る */c.width=200*k;c.height=286*k;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0,200*k,286*k);
      // その場で塗り終える。ふつうの作り方だと 塗るのが後回しになって約90人分がたまり、次に画面を描く時に まとめて止まる（実機の Android で4〜6秒）
      x.getImageData(0,0,1,1);o.img=c;if(window.createImageBitmap){createImageBitmap(c).then(b=>{o.img=b},()=>{}).then(fin);return}}catch(e){}fin()};im.onerror=fin;im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)})});
  spNext();return o.ready}
function lineAt(run,i){const out=[],seen=new Set(),cur=i>=0?run.seq[i].per:null,lastP=run.seq[run.N-1].per;let dup=false;
  for(let j=i+1;j<run.N;j++){const p=run.seq[j].per;if(seen.has(p)){dup=true;continue}seen.add(p);if(p!==cur)out.push(p)}
  if(dup||(cur&&run.seq.slice(i+1).some(g=>g.per===cur))){const k=out.indexOf(lastP);if(k>=0)out.splice(k,1)}
  return out}
const QR={hor:.13,y0:.9,h0:.36,k:.81};
function rows(W,Hs){const a=[];let n=0;for(let r=0;r<16;r++){const s=Math.pow(QR.k,r),h=QR.h0*Hs*s,w=h*126/180,cap=Math.max(3,Math.floor(W*1.06/(w*.84)));a.push({r,s,h,w,y:(QR.hor+(QR.y0-QR.hor)*s)*Hs,cap,from:n});n+=cap}return a}
function slot(R,k,W){let row=R[R.length-1];for(const x of R){if(k<x.from+x.cap){row=x;break}}
  const j=Math.min(k-row.from,row.cap-1),t=(j+.5)/row.cap,x=(row.r%2?t:1-t)*W*1.06-W*.03;return{x,row}}
function setLine(run,i){const order=lineAt(run,i);Q.order=order;const keep=new Set(order);
  for(const [p,o] of Q.ppl){if(!keep.has(p))Q.ppl.delete(p)}
  // 【動きを下げた時】席は人ごとに持たせ、詰め直しの時だけ全員の席を振り直す。間は 抜けた人を消すだけで、新しく入る人は次の詰め直しまで描かない
  if(TUNE.mv<1&&i>=0&&Q.calmRun===run){order.forEach(p=>sprite(p));if(!Q.reseat){let front=false;const c0=calmCap();for(const o of Q.ppl.values())if(o.k<c0){front=true;break}if(!front)calmReseat()}return}
  Q.calmRun=run;Q.reseat=0;Q.reseatDone=0;
  order.forEach((p,k)=>{let o=Q.ppl.get(p);if(!o){o={k,x:null,y:0,h:0,ph:(p.p.seed||k)*1.7%6.28,jx:((k*7919)%13-6)/100};Q.ppl.set(p,o)}o.k=k;sprite(p)})}
// 【動きを下げた時】一番手前の段に入る人数（画面の幅で変わる）
function calmCap(){const cv=Q.cv,W=cv&&cv.clientWidth,H=cv&&cv.clientHeight;if(!W||!H)return 4;return rows(W,cv.dataset.full?H*.6:H)[0].cap}
// 【動きを下げた時】詰め直しを始める（絵をいったん薄くし、薄い間に席を振り直して、また濃くする。横には滑らせない）
function calmReseat(){if(TUNE.mv>=1||Q.reseat)return;Q.reseat=performance.now();Q.reseatDone=0}
function calmSeat(){const keep=new Set(Q.order);for(const [p] of Q.ppl){if(!keep.has(p))Q.ppl.delete(p)}Q.order.forEach((p,k)=>{let o=Q.ppl.get(p);if(!o){o={k,x:null,y:0,h:0,ph:(p.p.seed||k)*1.7%6.28,jx:((k*7919)%13-6)/100};Q.ppl.set(p,o)}o.k=k;o.x=null});Q.fresh=true}
// 【待機列 2026-12-02 Hop】押した所の近くの人だけが跳ねる（前は どこを押しても列全体が跳ねていた）。o.cj＝その人が跳ね始める時刻
function cheerY(now,o,h){const c=o.cj;if(!c)return 0;const e=(now-c)/1000;return e>0&&e<.42?Math.sin(e/.42*Math.PI)*h*.09:0}
// 押した所（列の絵の上の点）から近い人。体の箱からの離れ具合で選ぶ
function qNear(cx,cy){const out=[];for(const o of Q.ppl.values()){if(o.x==null||!o.h)continue;const w=o.h*.7,dx=Math.abs(o.x-cx)/w,dy=cy<o.y-o.h?(o.y-o.h-cy)/o.h:cy>o.y?(cy-o.y)/o.h:0,d=Math.hypot(dx,dy*1.4);if(d<.75)out.push([o,d])}return out.sort((a,b)=>a[1]-b[1]).slice(0,4)}
// 押した所が狭い所に固まっていたら、推しの声で注意する（6回続けて 画面の幅の2割以内。1回の遊びで2回まで・10秒あける）
function qFocus(xn,n){if(!G)return;G.qHitN=(G.qHitN||0)+1;if(G.qHitN>=2)G.guided.qtap=1;G.qx=(G.qx||[]).concat(xn).slice(-6);
  if(G.qx.length>=6&&Math.max(...G.qx)-Math.min(...G.qx)<.2&&(G.qWarn||0)<2&&n>(G.qWarnT||0)){G.qWarn=(G.qWarn||0)+1;G.qWarnT=n+10000;G.qx=[];guide('qf'+G.qWarn,'一人の人だけ見ないでみんなを見てね')}}
function drawQ(now){if(!Q.on)return;Q.raf=requestAnimationFrame(drawQ);const cv=Q.cv;if(!cv||!cv.offsetParent)return;
  const dpr=Math.min(2,window.devicePixelRatio||1),W=cv.clientWidth,H=cv.clientHeight;if(!W)return;
  if(cv.width!==Math.round(W*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  const Hs=cv.dataset.full?H*.6:H,c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
  const dt=Math.min(.1,(now-(Q.t0||now))/1000);Q.t0=now;const a=1-Math.exp(-dt*3.2*TUNE.sp),R=rows(W,Hs),t=Q.hold||now/1000;
  // 床
  const fy=QR.hor*Hs+6;const g=c.createLinearGradient(0,fy,0,Hs);g.addColorStop(0,'#E3DCD3');g.addColorStop(1,'#F1EAE0');c.fillStyle=g;c.fillRect(0,fy,W,Hs-fy);
  let fa=1;if(Q.reseat){const e=now-Q.reseat;if(e<200)fa=Math.max(0,1-e/200);else{if(!Q.reseatDone){calmSeat();Q.reseatDone=1}if(e<400)fa=Math.min(1,(e-200)/200);else{Q.reseat=0;Q.reseatDone=0}}}
  const byRow=R.map(()=>[]);
  for(const [p,o] of Q.ppl){const s=slot(R,o.k,W),tx=s.x+o.jx*s.row.w,ty=s.row.y,th=s.row.h;
    if(o.x===null){o.x=s.row.r%2?W*1.2:-W*.2;o.y=ty;o.h=th;if(Q.fresh){o.x=tx}}
    o.x+=(tx-o.x)*a;o.y+=(ty-o.y)*a;o.h+=(th-o.h)*a;
    let ri=0,best=1e9;for(const x of R){const d=Math.abs(x.h-o.h);if(d<best){best=d;ri=x.r}}byRow[ri].push([p,o])}
  Q.fresh=false;
  for(let r=R.length-1;r>=0;r--){const row=R[r],list=byRow[r];if(!list.length&&r>0&&!byRow.slice(0,r).some(x=>x.length))continue;
    list.sort((A,B)=>A[1].x-B[1].x);
    for(const [p,o] of list){const im=Q.spr.get(p)&&Q.spr.get(p).img;if(!im)continue;const h=o.h,w=h*200/286,bob=Math.sin(t*1.1+o.ph)*h*.006*TUNE.mv-cheerY(now,o,h),look=TUNE.mv>0&&p.layer==='new'&&!p.passed&&!p.tl&&o.ph%1<.55;c.globalAlpha=fa;if(look){const a=Math.sin(t*2.4+o.ph*3)*.06*TUNE.mv;c.save();c.translate(o.x+Math.sin(t*2.4+o.ph*3)*h*.03*TUNE.mv,o.y+bob);c.rotate(a);c.drawImage(im,-w/2,-h,w,h);c.restore()}else c.drawImage(im,o.x-w/2,o.y-h+bob,w,h);c.globalAlpha=1}
    if(list.length){const by=row.y-row.h*.3,th=Math.max(1.6,row.h*.042);c.fillStyle='rgba(44,40,66,.92)';c.fillRect(0,by,W,th);
      const step=row.w*1.9;for(let x=(r%2?step*.3:step*.8);x<W;x+=step){c.fillStyle='#8E8AA0';c.fillRect(x-th*.7,by-th*1.4,th*1.4,row.h*.34);c.fillStyle='#C9C6D6';c.fillRect(x-th*.9,by-th*1.9,th*1.8,th*.9)}}
    c.globalCompositeOperation='source-atop';c.fillStyle='rgba(236,238,244,.075)';c.fillRect(0,0,W,row.y);c.globalCompositeOperation='source-over'}
  c.globalCompositeOperation='source-atop';c.fillStyle='rgba(240,238,244,.16)';c.fillRect(0,0,W,Hs);c.globalCompositeOperation='source-over';
  if(cv.dataset.full){c.fillStyle='#F4EEE6';c.fillRect(0,Hs*.88,W,H);const tg=c.createLinearGradient(0,Hs*.88,0,Hs);tg.addColorStop(0,'#fff');tg.addColorStop(1,'#EDE6F0');c.fillStyle=tg;c.fillRect(0,Hs*.88,W,Hs*.12);c.fillStyle='#E84C7A';c.fillRect(0,Hs*.88,W,4)}}
function queueOn(cv){Q.cv=cv;Q.fresh=true;for(const o of Q.ppl.values())o.x=null;if(!Q.on){Q.on=true;Q.t0=0;cancelAnimationFrame(Q.raf);Q.raf=requestAnimationFrame(drawQ)}}
function queueOff(){Q.on=false}
window.__Q=Q;window.__setLine=setLine;
// ---- 本編の部品
const stage=()=>$('#stage');
// 歩く順番：先に来た人を 後ろの人は追い越さない。それぞれの歩き（move）はそのままにして、前の人に近づきすぎた分だけ 後ろへずらす。友達の組は 体が重ならない間、ほかの人は 顔が隠れない間を空ける
const WALK=[];let walkOn=0,walkT=0;
function walkIn(el,pal){WALK.push({el,pal,off:0});if(!walkOn){walkOn=1;walkT=performance.now();requestAnimationFrame(walkStep)}}
function walkStep(now){const dt=Math.min(.1,(now-walkT)/1000);walkT=now;let pre=null;
  for(let i=0;i<WALK.length;i++){const w=WALK[i],el=w.el;if(!el.isConnected){WALK.splice(i--,1);continue}
    if(!w.w){w.w=el.offsetWidth;w.W=el.parentElement.clientWidth}
    const a=el._a,k=a&&a.effect?a.effect.getComputedTiming().progress:null,base=(k!=null&&el._mv?el._mv[0]+(el._mv[1]-el._mv[0])*k:parseFloat(el.style.left)||0)/100*w.W;
    const need=pre?pre.x+pre.w*(w.pal&&w.pal===pre.pal?.82:.5)-base:0;
    if(!PAUSED)w.off=Math.max(0,need,w.off-w.W*1.1*dt*SPEED);
    const o=w.off.toFixed(1);if(o!==w.o){w.o=o;el.style.translate=o==='0.0'?'':o+'px 0'}
    w.x=base+w.off;pre=w}
  if(WALK.length)requestAnimationFrame(walkStep);else walkOn=0}
// 後ろへずれている人は、本当に画面の外へ出るまで消さない
async function walkOut(el){const w=WALK.find(x=>x.el===el);if(!w)return;while(el.isConnected&&w.x>-w.w*.5)await sleep(50)}
function curX(el){return parseFloat(getComputedStyle(el).left)/el.parentElement.clientWidth*100}
function move(el,from,to,ms,ease){if(from==null)from=curX(el);if(el._a)el._a.cancel();el._mv=[from,to];el.style.left=from+'%';const a=el.animate([{left:from+'%'},{left:to+'%'}],{duration:Math.max(1,ms/SPEED),easing:ease||'linear',fill:'forwards'});el._a=a;return a.finished.then(()=>{el.style.left=to+'%'},()=>{})}
function spawn(g,cls){const el=document.createElement('div');el.className='fan vis '+(cls||'');const p=g.alt&&g.per.alt&&!g.per.mc?g.per.alt:g.per.p;for(const q in p.mvars)el.style.setProperty(q,p.mvars[q]);
  if(g.per.mc&&g.per.ak)el.classList.add('acc');  // 小物の人は光らせない（探す遊びにするため）。最初の「ここを押す」の輪は頭に出す
  if(g.per.mc&&!g.per.ak){el.classList.add('mcp');const late=G&&g.i>G.run.N*.8;el.style.setProperty('--pulse',isEng(g)?(G&&G.mcSeen?(late?.45:.75):1.7):(late?.3:.5))}
  el.innerHTML=`<div class="stp" style="--sp:${((.46+Math.random()*.16)/TUNE.sp).toFixed(2)}s;animation-delay:-${Math.random().toFixed(2)}s"><svg viewBox="37 4 126 180" aria-hidden="true">${person(p,1)}</svg></div>`;if(g.per&&g.per.layer){const per=g.per;
    if(g.grp||g.tight||g.pm)el.classList.add('pal');
    else if(per.layer==='new'&&g.lap===1&&!per.tl)el.classList.add('shy');
    else if(g.lap>=2||per.layer==='cast')el.classList.add('easy')}
  stage().insertBefore(el,$('#table'));return el}
function hands(k){const h=$('#hands');h.className='';void h.offsetWidth;h.className=k;clearTimeout(h._t);h._t=setTimeout(()=>{h.className='';h.style.translate=''},620)}
function aim(el){const h=$('#hands'),st=stage();if(!el||!st)return;const b=el.getBoundingClientRect(),sb=st.getBoundingClientRect();const dx=clamp((b.left+b.width/2-(sb.left+sb.width/2))*.45,-sb.width*.22,sb.width*.22);h.style.translate=dx.toFixed(1)+'px 0'}
// 返しの後の表情と動き：good＝目を見開き 口角が上がり 頬が染まり 跳ねる／mid＝にこっとする／bad＝眉が下がり 口がへの字になり うつむく／oh＝目を見開いて固まる
function react(el,k,hop){el.classList.remove('r-good','r-mid','r-bad','r-oh');el.classList.add('r-'+k);
  const sv=hop&&el.querySelector('svg'),m=TUNE.mv;if(!sv||!m||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const f=(y,x,s,o)=>({transform:`translateY(${(y*m).toFixed(1)}%) scale(${1+x*m},${1+s*m})`,offset:o});
  sv.style.transformOrigin='50% 100%';sv.animate([f(0,0,0,0),f(1,.03,-.05,.1),f(-13,-.02,.03,.34),f(0,.03,-.04,.58),f(-6,0,.01,.78),f(0,0,0,1)],{duration:640,easing:'ease-out'})}
// 苦笑で返した時：困ったように笑う自分の顔を 手元に出す（笑顔の時の星と同じ役目）
function wry(){const w=$('#wry');if(!w.firstChild)w.innerHTML=WRY.match(/<svg.*<\/svg>/)[0];w.classList.remove('go');void w.offsetWidth;w.classList.add('go')}
function stars(){const s=$('#stars');s.classList.remove('go');void s.offsetWidth;s.classList.add('go')}
// 心の声と客の様子は 出してから数秒で薄れて消える（ずっと残さない）
const lineOf=(sel,ms)=>{let tok=0;return t=>{const el=$(sel),k=++tok;el.classList.remove('fade');phr(el,t||'');if(t)sleep(ms/SPEED).then(()=>{if(k!==tok)return;el.classList.add('fade');sleep(520).then(()=>{if(k===tok){phr(el,'');el.classList.remove('fade')}})})}};
const inner=lineOf('#inner',4200),memo=lineOf('#memo',3200);
// 吹き出しは 話しかけてきた人ごとに1つ。1つ目は頭の上に付いて行く。先の吹き出しが頭の上に残っている間に次の人が話し始めたら、胸より下の空いている所に出す（顔を隠さない）。やめると音のボタンには重ねない
const BUB_OVER=10;
function headXY(el,S){const k=S?S.k:1,st=(S?S.st:stage()).getBoundingClientRect(),svg=el.querySelector('svg');if(!svg)return null;
  if(el._headY==null){try{const bb=svg.getBBox();el._headY=bb.y;el._headX=bb.x+bb.width/2}catch(e){return null}}
  const m=svg.getScreenCTM();return m?{x:(m.a*el._headX+m.c*el._headY+m.e-st.left)/k,y:(m.b*el._headX+m.d*el._headY+m.f-st.top)/k,W:st.width/k,st,k}:null}
function bubPlace(b,el,S){const h0=headXY(el,S);if(!h0)return;const {x:hx,y:hy,W,st,k}=h0;
  const w=b.offsetWidth,h=b.offsetHeight,qe=S?S.q:$('#quit'),q=qe&&qe.getBoundingClientRect();
  let top=Math.max(8,hy+BUB_OVER-h),left=Math.min(Math.max(12,hx-w/2),W-12-w);if(b.classList.contains('kd'))left=Math.max(12,Math.min(left,W*.62-w));/* 子どもの吹き出しは、右に立つ親御さんの顔にかけない */
  if(q&&top<(q.bottom-st.top)/k+4)left=Math.max(left,Math.min((q.right-st.left)/k+8,W-12-w));
  // 右上の設定のボタンにも重ねない。言葉が長くて よけられない間は、言葉の方を手前に出す
  if(!S){const g=$('#stbtnr'),gl=W-48;let un=false;if(top<44&&left+w>gl){const l2=gl-w,lo=q&&top<(q.bottom-st.top)/k+4?(q.right-st.left)/k+8:12;if(l2>=lo)left=l2;else un=true}if(un)b._un=1;else delete b._un;g.classList.toggle('un',TALK.some(t=>t.b&&t.b._un&&t.b.classList.contains('show')))}
  b.style.left=left.toFixed(1)+'px';b.style.top=top.toFixed(1)+'px'}
// ---- いま話しかけてきている人たち。札は「一番先に来て まだ返していない人」に効く（その人の吹き出しに推し色の縁を付ける）。ほかの人を押すと その人に切り替わる
const TALK=[];let talkSel=null;
const CBTN=[...document.querySelectorAll('#cards button')],CBTN0=CBTN.map(b=>b.innerHTML);
const WRY='<i class="ci"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8.500 12.500q3 -2.500 6 0M17.500 12.500q3 -2.500 6 0" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/><path d="M10.500 21q3 -2 5.500 0t5.500 -1" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/><path d="M26 1.500q5.500 7 0 10q-5.500 -3 0 -10z" fill="#3A9BDC" stroke="#fff" stroke-width="1"/></svg></i>苦笑<small>困ったように笑う</small>';
// 札の中身：聞いてくる人の時は答えの3つ、口がすべった人の時は「笑顔」が「苦笑」に替わる
function cardsFor(e){const q=e&&(e.q==='ask'||e.q==='slip')?e.q:'',key=q==='ask'?'ask:'+e.w.q:q,c=$('#cards');if((c.dataset.k||'')===key)return false;c.dataset.k=key;c.classList.toggle('ask',q==='ask');c.classList.toggle('slip',q==='slip');c.classList.toggle('two',q==='ask'&&e.w.a.length<3);
  CBTN.forEach((b,i)=>{if(q==='ask'){b.textContent='';if(i<e.w.a.length){const s=document.createElement('span');s.className='an';phr(s,e.w.a[i]);b.appendChild(s)}}else b.innerHTML=q==='slip'&&i===0?WRY:CBTN0[i]});return true}
const talkOpen=()=>TALK.filter(t=>t.b&&!t.done),talkCur=()=>{const o=talkOpen();return o.includes(talkSel)?talkSel:o[0]||null};
function talkSync(tap){const c=talkCur(),cd=$('#cards'),many=talkOpen().length>1;TALK.forEach(t=>t.b&&t.b.classList.toggle('cur',many&&t===c));
  if(many&&!G.tut&&!gStick&&!$('#guide').classList.contains('show'))guide('sw','待ってる人がいるよ ほかの人にも返してあげて');
  if(!c){cd.classList.remove('show');cd._cur=null;return}
  const fresh=!cd.classList.contains('show');cardsFor(c.e);cd.classList.add('show');
  // 札の持ち主が替わった直後は 前の人のつもりで押した指を受けない（はじめて出た時 0.3秒・返して替わった時 0.16秒・前の人が時間切れで行ってしまって替わった時 0.35秒）
  if(cd._cur!==c){cd._cur=c;if(!tap){const k=cd._arm=(cd._arm||0)+1;cd.classList.add('arm');sleep(fresh?300:cd._late?350:160).then(()=>{if(cd._arm===k)cd.classList.remove('arm')})}else{cd._arm=(cd._arm||0)+1;cd.classList.remove('arm')}}}
function talkClear(){TALK.length=0;talkSel=null;document.querySelectorAll('#stage .bub').forEach(x=>x.remove());const cd=$('#cards');cd.classList.remove('show','arm');cd._cur=null;cardsFor(null)}
// t＝その人の言葉を出す。slow＝歩きながら少しずつ言う（足が勝手に進む人）。長いひとことは long
function talkSay(T,t,o={}){let b=T.b;if(!b){b=T.b=document.createElement('div');b.className='bub'+(o.long?' lng':'')+(T.e.kid?' kd':'');stage().insertBefore(b,$('#guide'))}
  const id=T.sid=(T.sid||0)+1,full=String(tr(t));b.classList.toggle('sm',!o.long&&TALK.length>1);phr(b,t);
  if(T.lane==null){const oth=TALK.filter(x=>x!==T&&x.b&&x.b.isConnected&&x.lane!=null);if(!oth.some(x=>x.lane===0))T.lane=0;else{T.lane=1;const H=stage().clientHeight,h=b.offsetHeight,z=H*.88-5;let y=H*.62;for(const u of oth.filter(x=>x.lane===1).sort((p,q)=>p.y-q.y)){if(y+h+4<=u.y)break;y=Math.max(y,u.y+u.b.offsetHeight+4)}T.y=Math.min(y,z-h)}
    const f=()=>{if(!b.isConnected||!T.el.isConnected)return;if(T.up2){/* きょうだいの2人目：下の段に出すと2人目の顔が隠れるので、1人目の吹き出しの上に積む */const o=T.up2.b;if(o&&o.isConnected){const W=stage().clientWidth,w=b.offsetWidth;b.style.left=Math.max(12,Math.min(W*.66-w,W*.42-w/2)).toFixed(1)+'px';b.style.top=Math.max(4,o.offsetTop-b.offsetHeight-6)+'px'}else bubPlace(b,T.el)}else if(T.lane===0)bubPlace(b,T.el);else{const p=headXY(T.el);if(p){const w=b.offsetWidth;const lf=Math.min(Math.max(12,p.x-w/2),p.W-12-w);b.style.left=lf.toFixed(1)+'px';b.style.setProperty('--tx',Math.max(16,Math.min(w-16,p.x-lf)).toFixed(1)+'px');b.classList.add('dn');/* 声の枠が出ている間は、枠に隠れないように下の段の吹き出しを全部いっしょに上げる */const gd=$('#guide'),lw=Math.max(...TALK.filter(x=>x.lane===1&&x.b&&x.b.isConnected).map(x=>x.y+x.b.offsetHeight),0),up=gd.classList.contains('show')?Math.max(0,lw+8-gd.offsetTop):0;T.up=(T.up||0)+(up-(T.up||0))*.25;b.style.top=(T.y-T.up).toFixed(1)+'px'}}requestAnimationFrame(f)};f()}
  b.classList.remove('pop');void b.offsetWidth;b.classList.add('show','pop');
  const talk=!t.startsWith('（');if(talk)T.el.classList.add('on');
  if(o.slow){const cs=chars(full);b.style.minWidth='';let k=0;const put=()=>{b.textContent=cs.slice(0,k).join('');if(b.firstChild)b.firstChild.__tr=b.textContent};(async()=>{while(k<cs.length&&T.sid===id&&b.isConnected){k++;put();await sleep(o.slow/cs.length/SPEED)}})()}
  else if(!o.long)sleep(Math.min(1600,300+t.length*70)/SPEED).then(()=>{if(T.sid===id)T.el.classList.remove('on')})}
function talkHush(T){T.sid=(T.sid||0)+1;T.el.classList.remove('on');const b=T.b;if(b){b.classList.remove('show');b.remove()}}
const bubbleOff=()=>talkClear();
// むやみな連打：誰もいない所・振り終えた人・推し色でない人を続けて叩くと 挙動不審で少し怪しまれる
const STRAY={t:[],cool:0};
// 指の印の絵（来た人の肩と、待機列の人の肩に付ける。.rp は触れた所に広がる輪）
const FING='<svg viewBox="0 0 60 72"><path d="M18 8a6 6 0 0 1 12 0v22l2-1a6 6 0 0 1 8 3l2-1a6 6 0 0 1 8 3l1 0a6 6 0 0 1 7 6v12c0 10-8 18-18 18h-6c-6 0-10-3-13-8L9 50a6 6 0 0 1 9-7V8z" fill="#fff" stroke="#2B2540" stroke-width="3" stroke-linejoin="round"/></svg><b class="rp"></b>';
// 【待機列 2026-12-02 Hop】待機列の人も押せば反応することを、指の印で見せる。列の左→真ん中→右と、1人の肩に2回触れては次の人へ移る。触れられた人は跳ねる（見本なので数には入れない）。
// 遊ぶ人が待機列の人を2回押したら消える。動きを減らす人には、真ん中の人に触れたままの止まった絵で見せる
async function qHint(id){await sleep(700);/* 推しの声の吹き出しが出きって、列の人が並び終わってから選ぶ */if(!G||G.id!==id||G.guided.qtap||!Q.cv||!Q.cheerOK)return;const st=$('#stage'),el=document.createElement('i'),still=TUNE.mv<.5||matchMedia('(prefers-reduced-motion: reduce)').matches;el.className='qfing'+(still?' still':'');el.setAttribute('aria-hidden','true');el.innerHTML='<span class="rot">'+FING+'</span>';st.appendChild(el);
  const alive=()=>id===runId&&Q.cheerOK&&G&&!G.guided.qtap,W=()=>Q.cv.clientWidth||1;
  // 指先が見える人だけ: 指先が推しの声の吹き出しより上（指の印は吹き出しより手前に描くので、手はかかってもよい）で、画面の上の方すぎない人。その中で一番手前（大きい）の人
  const lim=()=>{const g=$('#guide'),cr=Q.cv.getBoundingClientRect(),gr=g&&g.getBoundingClientRect();return gr&&gr.height?gr.top-cr.top+10:Q.cv.clientHeight*.55};/* 吹き出しが消えている間も、吹き出しの出る位置を下の目安にする */
  // 候補は 指先と手が見える人のうち、手前の段の人だけ（一番大きい人の88%以上。2段目は約8割の大きさなので入らない）。直前に触れた人は続けて選ばない。左から順に3つの組に分け、z番目の組の真ん中の人
  const pick=z=>{const yl=lim(),c=[];for(const o of Q.ppl.values()){if(o.x==null||!o.h)continue;const fwo=Math.max(28,Math.min(64,o.h*.3)),ty=o.y-o.h*.34;const m=o.x>W()*.55;if((m?o.x-o.h*.22-fwo*1.3<4:o.x+o.h*.22+fwo*1.3>W()-4)||ty-fwo*2.1<0||ty>yl||o.h<36)continue;c.push(o)}if(!c.length)return null;const mh=Math.max(...c.map(o=>o.h)),f=c.filter(o=>o.h>=mh*.88&&o!==last).sort((a,b)=>a.x-b.x),n=f.length;if(!n)return null;const g=f.slice(Math.floor(n*z/3),Math.max(Math.floor(n*z/3)+1,Math.floor(n*(z+1)/3)));return g[Math.floor(g.length/2)]||f[f.length-1]};
  const mir=o=>o.x>W()*.55,tip=o=>({x:o.x+(mir(o)?-1:1)*o.h*.2,y:o.y-o.h*.34})/* 右肩（顔を突かない）。一番手前に見えている段の人だけを選ぶ（後ろの段の肩は、手前の段の頭に隠れている） */,fw=o=>Math.max(28,Math.min(64,o.h*.3)),ez=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
  let o=null,from=null,cur=null,t0=0,last=null;
  const put=(p,w,m)=>{el.classList.toggle('mir',!!m);el.style.width=w+'px';el.style.left=(p.x-(m?.946:-.246)*w)+'px';el.style.top=(p.y-2.073*w)+'px'};/* 指先を下に向けた時の指先の位置（傾けた後）。右側の人には左右反対の指で左上から押す */
  (function lp(){if(!el.isConnected)return;if(!alive()){el.classList.add('gone');setTimeout(()=>el.remove(),260);return}if(o){const tp=tip(o),w=fw(o),k=from?Math.min(1,(performance.now()-t0)/420):1,e=ez(k);const p=from?{x:from.x+(tp.x-from.x)*e,y:from.y+(tp.y-from.y)*e}:tp,ww=from?from.w+(w-from.w)*e:w;put(p,ww,mir(o));cur={x:p.x,y:p.y,w:ww}}requestAnimationFrame(lp)})();
  const sync=()=>{for(const x of [el,...el.querySelectorAll('svg,.rp')])for(const a of x.getAnimations())if(a.animationName!=='qfin')a.currentTime=0};
  for(let k=0;alive();k++){const nx=pick(still?1:[0,1,2][k%3]);if(!nx){await sleep(300);continue}from=cur;o=nx;last=nx;t0=performance.now();if(still){while(alive())await sleep(300);break}
    sync();for(const at of [600,1900])sleep(at).then(()=>{if(alive()&&o===nx)nx.cj=performance.now()});await sleep(2600)}}
function stray(){if(!G||G.tut||G.soft||PAUSED||Q.cheerOK||$('#main').hidden||$('#over').classList.contains('show')||!$('#story').hidden)return;const n=performance.now();STRAY.t=STRAY.t.filter(x=>n-x<1200);STRAY.t.push(n);
  if(STRAY.t.length>=3&&n>STRAY.cool){STRAY.cool=n+2000;STRAY.t=[];addSus(3,'flail');if(!G.toldFlail){G.toldFlail=1;inner('（やみくもに振ると 変に見られる）')}}}
function addSus(d,why){if(G.tut&&d>0)return;const s=G.sus;G.sus=Math.max(0,Math.min(100,G.sus+d));G.susMax=Math.max(G.susMax,G.sus);G.log.push({seq:G.i+1,delta:d,why});if(G.sus>s){const m=$('#mgr');m.classList.add('glare');clearTimeout(m._t);m._t=setTimeout(()=>m.classList.remove('glare'),1300)}}
const FLOW=[];
const faceSvg=p=>`<svg viewBox="37 4 126 180" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${person(p)}</svg>`;
let gq=Promise.resolve();
let gTok=0,gCur=null,gStick=0;
function guide(key,t,card,stick){if(!G||G.guided[key])return;const el=$('#guide'),id=G.id,now=performance.now();
  if(gCur&&now-gCur.t<1300/SPEED&&G.guided)G.guided[gCur.key]=0;  // 読む間もなく次が来たものは、次の機会にもう一度出す
  G.guided[key]=1;const tok=++gTok;gCur={key,t:now};
  document.querySelectorAll('#cards .tip').forEach(x=>x.classList.remove('tip'));$('#cards').classList.remove('tipall');
  phr(el.querySelector('.tx'),t);el.classList.remove('show');void el.offsetWidth;el.classList.add('show');
  const cb=card&&document.querySelector(`#cards button[data-v="${card}"]`);if(cb)cb.classList.add('tip');if(card==='all')$('#cards').classList.add('tipall');
  if(!stick&&!gStick)sleep(Math.max(2600,t.length*150)/SPEED).then(()=>{if(tok!==gTok)return;el.classList.remove('show');if(cb)cb.classList.remove('tip');$('#cards').classList.remove('tipall');gCur=null})}
// 聞き覚えのある声の人酔い【仮 2026-12-26】：列の3分の1から枠がゆっくり揺れ、6割からもっと揺れる。言葉は 誰とも話していない時に出し、操作の案内を押しのけない。結末の「人が多いと酔っちゃうの」につながる
// 揺れは枠だけで、画面は揺らさない。設定の「動き」を半分より下げた人と 動きを減らす設定の人には、揺らさず言葉だけ出す
const YOI=[1/3,.6],YOT={1:['人 増えてきたね …ちょっと ふわふわする','ごめんね …なんか 目が回ってきちゃった'],2:DL.PART[2].yoi,3:DL.PART[3].yoi},YIN={1:'（あの声 なんか ふらふらしてないか…？）',2:DL.PART[2].yin,3:DL.PART[3].yin};
function yoiOff(){$('#guide').classList.remove('y1','y2')}
function yoi(i,N){let l=0;YOI.forEach((y,k)=>{if(i>=N*y)l=k+1});if(!l||!G)return;const el=$('#guide');if(TUNE.mv>=.5){el.classList.toggle('y1',l===1);el.classList.toggle('y2',l===2)}
  // 1つ目を言えないまま進んだ時も 必ず順に言う。2つの間は8秒あける
  const q=(G.yoi||0)+1,t=performance.now();if(q>l||TALK.length||gCur||$('#over').classList.contains('show')||t-(G.yoiT||0)<8000/SPEED)return;G.yoi=q;G.yoiT=t;const R=G,key='yoi'+q;G.guided[key]=0;guide(key,YOT[G.part][q-1]);if(q===2)sleep(1500/SPEED).then(()=>{if(G===R&&R.id===runId)inner(YIN[R.part])})}
const guideOff=()=>{gTok++;gCur=null;$('#guide').classList.remove('show');document.querySelectorAll('#cards .tip').forEach(x=>x.classList.remove('tip'));$('#cards').classList.remove('tipall')};
window.__wave=()=>waveTap();
function waveTap(e){if(Q.cheerOK){const n=performance.now();if(e&&Q.cv){const r=Q.cv.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top,near=qNear(cx,cy);for(const [o,d] of near){if(!o.cj||n-o.cj>420)o.cj=n+d*90}if(near.length)qFocus(cx/r.width,n)}if(G&&(!G.lastCheer||n-G.lastCheer>180)){G.lastCheer=n;G.cheerN=(G.cheerN||0)+1}}const f=FLOW.find(x=>!x.tapped);hands('two');if(f)f.wave();else if(!Q.cheerOK)stray()}
// 満遍なく手を振る【仮 2026-12-22】：1人の見逃しは許す。続けて4人 振らずに通すと +6。推し色の人には振るのに ほかの人には4割も振っていない時は +8。1回の遊びで合わせて40まで
function evenOut(R,mc,hit){if(R!==G||G.tut)return;const v=R.even||(R.even={run:0,n:[],m:[],sum:0});if(mc){v.m.push(hit?1:0);if(v.m.length>4)v.m.shift()}else{v.n.push(hit?1:0);if(v.n.length>10)v.n.shift();v.run=hit?0:v.run+1}
  const add=(d,why,t)=>{d=Math.min(d,40-v.sum);if(d<=0)return;v.sum+=d;addSus(d,why);if(!v[why]){v[why]=1;inner(t)}};
  if(v.run>=4){v.run=0;add(6,'skip','（振らずに通した人が続くと 変に思われる）');guide('ev1','みんなのこと 見てあげてね')}
  else if(mc&&hit&&v.n.length>=8&&v.n.reduce((a,b)=>a+b,0)<v.n.length*.4&&v.m.reduce((a,b)=>a+b,0)>=2){v.n=[];v.m=[];add(8,'bias','（同じ人ばかり見てると 変に思われる）');guide('ev2','一人の人だけ見ないでみんなを見てね')}}
function doFlow(g){const el=spawn(g),R=G;walkIn(el,g.per.pal);if(!R.tut)went(g);else R.tw.push(g.per);const mc=!!g.per.mc,ak=akOf(g);G.st.flowTotal++;if(mc){G.st.mcTotal++;if(ak)G.st.acTotal++}
  const f={el,tapped:false,seen:false};FLOW.push(f);
  if(G.st.flowTotal===1){guide('tapP1','来てくれたよ！ 手を振ってあげて！')}else if(FLOW.length>=3)guide('one','一人ずつ振ってあげてね');
  f.wave=()=>{aim(el);if(G.tut&&gCur&&gCur.key==='tapP1')guideOff();if(!f.tapped){f.tapped=true;G.st.flowTap++;el.classList.add('waved');react(el,'mid');const sv=el.querySelector('svg');if(sv)sv.animate([{transform:'translateY(0)'},{transform:'translateY(-9px)'},{transform:'translateY(0)'}],{duration:340,easing:'ease-out'})}};
  el.style.cursor='pointer';
  // 客を押す操作を教える：押すまで 最初の3人まで 客の上に指の印を出す
  if(!G.guided.tapP&&(G.fingN||0)<3&&!mc){G.fingN=(G.fingN||0)+1;el.insertAdjacentHTML('beforeend','<i class="fing'+(TUNE.mv<.5?' still':'')+'" aria-hidden="true">'+FING+'</i>')}/* 【指の印 2026-12-02】設定の「動き」を半分より下げた人には、指先が触れたままの止まった絵で見せる */
  if(mc&&!G.mcRing){G.mcRing=1;el.classList.add('tapme')}
  el._mcTap=mc;el._tap=()=>{if(!G.guided.tapP){G.guided.tapP=1;document.querySelectorAll('.fan .fing').forEach(x=>x.remove())}if(f.tapped&&(!mc||f.seen))stray();hands('two');f.wave();if(mc&&!f.seen){f.seen=true;if(G.tut)guideOff();el._mcTap=false;G.st.mcHit++;if(ak)G.st.acHit++;G.mcSeen=1;stars();el.classList.add('glad');react(el,'good');el.querySelector('svg').animate([{transform:'translateY(0)'},{transform:'translateY(-14px)'},{transform:'translateY(0)'},{transform:'translateY(-8px)'},{transform:'translateY(0)'}],{duration:520,easing:'ease-out'});memo(`（${mcThing(ak)}を見たのに気づいて その場で小さく跳ねた）`)}};
  if(mc)guide('mc'+ak,mcVoice(ak));
  if(g.per.layer==='near')nearBy(g,el,f);else if(!R.tut&&Math.random()<.1)nb(Math.random()<.5?0:1,1600);
  return move(el,112,-42,g.walk||1900).then(()=>walkOut(el)).then(()=>{const k=FLOW.indexOf(f);if(k>=0)FLOW.splice(k,1);if(!f.tapped)R.st.flowMiss++;/* 誰かと話している間に通った人も、振れなかった人に数える（点の分母には前から入っている） */if(!f.ex||f.tapped)evenOut(R,mc,mc?f.seen:f.tapped);el.remove()})}
const went=g=>G.went.push(g.per);
// 列の間隔：等間隔にしない。数人が詰まって来る／ふっと空く／ふつう、を混ぜる
function gapMaker(seed){const r=mul(seed+991);let left=0,kind='n';return late=>{if(left<=0){const x=r();kind=x<.38?'b':x<.6?'l':'n';left=kind==='b'?2+Math.floor(r()*4):kind==='l'?1:1+Math.floor(r()*3)}left--;
  const v=kind==='b'?560+r()*220:kind==='l'?1700+r()*900:820+r()*420;return v*(late?.85:1)}}
// 始まる前の手振り：3回までは何も起きず、そこから2回ごとに 前半の話しかけてくる人が1人増える
function setExtra(){if(G)G.extra=Math.max(0,Math.floor(((G.cheerN||0)-3)/2))}
const isEng=g=>!!g.eng&&!(g.bonus>((G&&G.extra)||0));
function doEngage(g){let decided;const dp=new Promise(r=>decided=r);const done=engageBody(g,decided).then(decided,decided);return{dp,done}}
const solo=g=>!!g.eng&&(g.eng.staller||g.eng.first||g.eng.last||!!(g.eng.mineSlot&&myLine()));
const hear=(R,t,g)=>{if(window.__kiroku)window.__kiroku(R,t,g);if(!R.tut&&!String(t).startsWith('（')&&!R.heard.includes(t))R.heard.push(t)};
const VAL={ask:{s:2,k:2,n:2},slip:{s:1,k:0,n:2,l:0},drift:{s:1,k:1,n:1,l:2},cast:{s:1,k:1,n:2,l:1},new:{s:2,k:0,n:1,l:1},grp:{s:1,k:0,n:2,l:0}};
const valOf=e=>e.tsu?{s:2,k:0,n:0}:e.q?VAL[e.q]:e.kind?VAL[e.kind]:TBL[e.tone];
async function engageBody(g,decided){const e=g.eng,el=spawn(g),R=G,_w=walkIn(el,g.per.pal),hard=!R.tut&&g.i>=R.run.hardAt,gone=()=>G!==R||R.id!==runId||R.snap;/* gone＝やめる（または次の回）に切り替わった。前の回の続きが 新しい回の画面や数えを書き換えないよう ここで止める */
  const T={g,e,el,b:null,done:false};const alone=!TALK.length;TALK.push(T);if(!R.tut)went(g);else R.tw.push(g.per);
  const drop=late=>{T.done=true;if(talkSel===T)talkSel=null;$('#cards')._late=late;talkSync();$('#cards')._late=false},leave=()=>{const k=TALK.indexOf(T);if(k>=0)TALK.splice(k,1);talkHush(T);el.remove()};
  // 自分のひとこと：選んだ返し方が一番合い、ほかの返し方でも外れにはしない【仮】
  if(e.mineSlot&&!e.mine&&!G.tut){const m=myLine();if(m){e.mine=1;e.q='';e.long=chars(m.t).length>LNSHORT;e.tone='自分';e.say=m.t;e.kind=null;e.ann=0;e.silent=false;e.inner='';TBL['自分']=Object.assign({s:1,k:1,n:1,l:1},{[m.v]:2});e.windowMs=Math.max(e.windowMs,2000)}}
  // 話しかけられた時の声は、返し方を選ぶまで出したままにする（客が話し始めても引っ込めない）。何人も重なっている時は 出さない（読む間がないので、次の機会に出す）
  const g0=gTok;if(alone){gStick=1;
  if(e.tg){G.guided[e.tg[0]]=0;guide(e.tg[0],e.tg[1],e.tg[2],1)}
  else if(e.first)guide('eng','話しかけられたら 返してあげて！','all');
  else if(e.tsu)guide('tsu',DL.TSUJI.guide);
  else if(e.q==='ask')guide('ask','聞いてくれてるよ 答えてあげて！','all');
  else if(e.q==='slip')guide('slip','口がすべっちゃったみたい 明るく拾ってあげて','n');
  else if(e.q==='drift')guide('drift','何回も来てくれる人は 足が勝手に進んじゃうんだ 最後まで聞いてあげて','l');
  else if(e.hasMC)guide('mc'+akOf(g),mcVoice(akOf(g)));
  else if(e.staller)guide('stall','止まる人は スタッフさんに任せてね');
  else if(e.ann)guide('rep','また来てくれた人だよ 覚えてるって伝えて','k');
  else if(e.kind==='grp')guide('grp','連れの子たちとは 一緒に盛り上がって！','n');
  else if(e.kind==='new')guide('new','初めての人には にっこりしてあげて','s');
  else if(e.kind==='cast')guide('cast','いつも来てくれる人だよ ノリよく返してね','n');
  else if(e.tone==='深')guide('deep','大事な話だよ 最後まで聞いてあげて','l');
  else if(e.silent)guide('sil','緊張してる人には にっこりしてあげて','s');
  else if(e.tone==='感謝'||e.tone==='推し')guide('listen','気持ちは 最後まで聞いてあげて','l');
  else if(e.tone==='CD'||e.tone==='遠征'||e.tone==='記念')guide('info','教えてくれたことに 言葉で返してあげて','k');
  gStick=0}const gNew=gTok!==g0;/* 友達同士が聞いてくる話題と その突っ込みは 点に入れない【仮】：数えを写しの方に付けて捨てる */const S=e.nosc?JSON.parse(JSON.stringify(R.st)):R.st;S.engTotal++;const quick=e.q==='ask'||e.q==='slip';
  if(alone){memo('');inner('')}
  const pickP=new Promise(r=>T.res=r);el.style.cursor='pointer';let seenMC=false;
  let mv=null;if(e.staller||e.long)await move(el,112,62,e.approach,'ease-out');else{mv=move(el,112,-6,e.approach+e.windowMs).then(()=>null);el.classList.add('cling');await sleep(230/SPEED)}
  if(gone())return;
  talkSay(T,e.long?chars(e.say)[0]:e.say,{long:e.long,slow:e.q==='drift'?e.approach+e.windowMs-700:0});if(!e.mine)hear(R,e.say,g);
  if(e.q==='slip'){react(el,'oh');el.classList.add('ase')}/* 口がすべった人は「しまった」の顔で汗をかく */
  if(alone){if(!gNew)$('#guide').classList.remove('show');inner(e.inner)}
  $('#wave .hint').classList.remove('show');talkSync();FLOW.forEach(f=>f.ex=1);
  if(e.hasMC&&!G.mcRing2){G.mcRing2=1;el.classList.add('tapme')}el._mcTap=!!e.hasMC;
  // 話している人を押すと 札がその人に切り替わる。推し色の服を押しても その人は流れていかない。喜ぶ間だけ足が止まり、そのあと返し方も選べる
  el._tap=()=>{const sw=!T.done&&talkCur()!==T;if(sw){talkSel=T;talkSync(1)}if(!e.hasMC||seenMC){if(!sw&&TALK.length<2)stray();return}seenMC=true;el._mcTap=false;el.classList.remove('tapme');G.mcSeen=1;hands('two');aim(el);stars();el.classList.add('glad');react(el,'good');evenOut(R,1,1);
    const sv=el.querySelector('svg');if(sv)sv.animate([{transform:'translateY(0)'},{transform:'translateY(-14px)'},{transform:'translateY(0)'},{transform:'translateY(-8px)'},{transform:'translateY(0)'}],{duration:520,easing:'ease-out'});
    memo(`（${mcThing(akOf(g))}を見たら 口を覆って喜んだ）`);const a=el._a;if(a&&mv){try{a.pause()}catch(_){}sleep(1000/SPEED).then(()=>{if(el._a===a&&a.playState==='paused'&&!PAUSED)try{a.play()}catch(_){}})}};
  let choice=null;
  // 自分のひとことが長い時：字は ほかの客の口の動きと同じ速さ（1字0.07秒）で出る。聞ける時間は 約3.8秒で、過ぎると途中でスタッフさんに流される。
  // 流される前に返せば その返し方で数える。話し終えた後は少し待ち、返さなければ ほかの客と同じ「返せなかった」。
  // 返す前に流された時は 話しかけてきた人の数から外す（外れにも 返せなかったにも数えない）。吹き出しには 話した所までを省かずに全部出す（Hop 決定 2026-11-28）
  // 話している間は口を動かし続ける。立ち止まる人の教えの一言（こうやって流されるんだ）は、自分のひとことの人には使わない（返してよい相手なので）
  if(e.long){const L=chars(e.say),bb=T.b,cap=Math.round(3840/70),show=k=>phr(bb,L.slice(0,k).join(''));let k=1,v=null;const talk=!e.say.startsWith('（');if(talk)el.classList.add('on');
    while(v===null&&k<Math.min(L.length,cap)){v=await Promise.race([pickP,sleep(70/SPEED).then(()=>null)]);if(gone())return;if(v===null){k++;show(k);if(talk)el.classList.add('on')}}
    el.classList.remove('on');
    if(v===null&&k>=L.length){v=await Promise.race([pickP,sleep(1200/SPEED).then(()=>null)]);if(gone())return}
    if(v===null&&k<L.length){el._tap=null;el._mcTap=false;drop();if(gNew)guideOff();decided();
      phr(bb,L.slice(0,k).join('')+'──');S.engTotal=Math.max(0,S.engTotal-1);
      await sleep(260/SPEED);if(gone())return;el.style.transform='translateX(-50%) rotate(-7deg)';S.pushed++;memo('（後ろから押し出された）');
      await sleep(500/SPEED);if(gone())return;talkHush(T);await move(el,null,-46,480,'ease-in');await walkOut(el);leave();return}
    choice=v}
  if(e.staller){let told=false;
    for(let kk=0;kk<Math.round(20/SPEED);kk++){const v=told?await sleep(120):await Promise.race([pickP,sleep(120).then(()=>null)]);if(gone())return;if(v&&!told){told=true;const s2=e.say2||'──それでね 去年の秋のあの現場が最後で──';talkSay(T,s2);hear(R,s2,g)}}
    S.engTotal=Math.max(0,S.engTotal-1);/* 立ち止まる人は 何を返しても流される。返し方の当たり外れには数えない（2026-12-22） */
    drop();if(gNew)guideOff();decided();
    await sleep(260/SPEED);if(gone())return;el.style.transform='translateX(-50%) rotate(-7deg)';S.pushed++;memo('（後ろから押し出された）');if(!G.pushSeen){G.pushSeen=1;inner('（立ち止まる人は こうやって流されるんだ）')}
    G.sc.push({k:'stall',p:fp(g),say:e.say,v:null,end:'（後ろから押し出された）'});
    talkHush(T);await move(el,null,-46,480,'ease-in');await walkOut(el);leave();return}
  if(!e.long)choice=await Promise.race([pickP,mv]);if(gone())return;el.classList.remove('cling');
  el._tap=null;el._mcTap=false;const lab=e.q==='ask'?e.w.a.slice():null;drop(choice===null);if(gNew)guideOff();decided();
  const cast=g.per.layer==='cast';let out,txt,fol='';
  if(e.hasMC)G.mcSeen=1;
  // 最後の100%の区間では、返せなかった人を減点しない。返せなかった人の数にだけ入れて、点の分母（推し色・また来た人を含む）と振り返りには入れない（Hop 決定 2026-12-22）
  const cntIt=!(hard&&choice===null&&!seenMC);
  const kp=!hard||!!R.tut;/* 最後の区間は 数えを分ける */if(cntIt){if(e.ann&&(kp||choice==='k'))S.repeatTotal++;if(e.hasMC&&(kp||seenMC)){S.mcTotal++;if(akOf(g))S.acTotal++}if(g.per.feat&&!e.q)S.omaiTotal++}
  if(seenMC){S.mcHit++;if(akOf(g))S.acHit++}
  if(choice===null&&seenMC){S.good++;out='good';txt=`（${mcThing(akOf(g))}を見たら 口を覆って喜んだ）`}
  else if(choice===null){S.pass++;txt=e.q==='drift'?'（首だけこっちを向いたまま 流れていった）':'（目が合わないまま行っちゃった）';out='pass'}
  else{const v=valOf(e)[choice];
    if(choice==='l')stage().animate([{transform:'translateY(0)'},{transform:'translateY(6px)'},{transform:'translateY(0)'},{transform:'translateY(4px)'},{transform:'translateY(0)'}],{duration:560,easing:'ease-in-out'});else if(choice==='n'){if(talkOpen().length)stars();else hands('one')}/* 次の人が待っている時は 手で札を隠さない */else if(choice==='s'){if(e.q==='slip')wry();else stars()}
    if(!e.q&&e.tone==='深'&&choice==='n'&&kp)addSus(6*R.sk,'deep-accident');/* 最後の区間は 返して外しても怪しまれ度を上げない（黙っている方が得、にならないように） */
    if(cast&&e.ann&&choice!=='k'&&!g.per.caught){g.per.caught=1;if(kp)addSus(12*R.sk,'cast-contradiction')}
    if(e.ann&&choice==='k'){out='good';S.good++;S.repeatHit++;txt=G.toldRep?'（ぱっと明るい顔で出ていった）':'（「覚えて…？」って顔で出ていった）';G.toldRep=1}
    else if(v===2){out='good';S.good++;txt=e.q==='ask'?['（答えを聞いて ぱっと笑った）','（うれしそうに 何度もうなずいた）','（「答えてくれた…！」って顔で出ていった）'][S.good%3]:e.q==='slip'?'（大笑いしながら出ていった）':e.q==='drift'?'（うなずきながら 足だけ先に進んでいった）':e.last?'（今日いちばんの顔だった）':e.silent?'（小さく振り返してくれた）':'（ぱっと明るい顔で出ていった）';
      if(!R.tut){if(e.q==='slip')fol=e.w.f;else if(!e.q&&choice==='n'&&LNS0.MORE[e.say]&&Math.random()<.4)fol=LNS0.MORE[e.say]}}
    else if(v===1){out='neutral';S.neutral++;txt=e.q==='slip'?'（「すみません…」って笑いながら出ていった）':e.q==='drift'?'（首だけこっちを向いたまま 流れていった）':'（にこにこ会釈して行った）'}
    else{out='bad';S.mismatch++;txt=e.q==='slip'?'（しょんぼりして帰っていった）':'（一瞬 間があった）';if(e.q==='slip')el.classList.add('sad');
      if(e.kind==='new'&&choice==='k'){txt='（「誰かと間違えてる…？」って顔をした）';if(kp)addSus(5*R.sk,'new-individual');if(!G.toldNew){G.toldNew=1;setTimeout(()=>gone()||inner('（初めての人に 知ってる風は変か…）'),600)}}
      if(e.kind==='grp'&&choice==='k'){txt='（連れの子たちが 後ろで待たされていた）';if(!G.toldGrp){G.toldGrp=1;setTimeout(()=>gone()||inner('（連れの子には 軽く返すのがいいのか）'),600)}}}
    if(e.pq&&choice==='s'){R.pan=1;R.guided.panq=0;sleep(500/SPEED).then(()=>gone()||guide('panq',DL.PANQ.v))}
    if(e.tp){const a=R.ans[e.tp[0]]=R.ans[e.tp[0]]||[null,null];a[e.tp[1]]={s:0,k:1,n:2}[choice]}
    if(e.tsu){const J=DL.TSUJI;fol=out==='good'?R.part>2?J.ok3:J.ok:R.part>2?J.ng3:J.ng;txt=out==='good'?J.okm:J.ngm;if(out!=='good'){addSus(4,'clash');sleep(700).then(()=>gone()||inner(J.sus))}}
    if(out==='good'&&e.kind==='grp')txt='（みんなで笑いながら出ていった）';
    if(g.per.feat&&!e.q&&choice==='k'){if(out==='bad')S.mismatch--;else if(out==='neutral')S.neutral--;if(out!=='good')S.good++;out='good';S.omai++;stars();txt='（「覚えてくれてる…！？」って振り返った）';if(!G.toldOmai){G.toldOmai=1;setTimeout(()=>gone()||inner('（顔を覚えててよかった）'),500)}}
    if(out==='good'){G.streak++;if(G.streak%3===0)addSus(-2*R.sk,'good-streak')}else G.streak=0;
    if(g.per.tl&&choice==='k'&&!e.repeat&&!e.q){txt='（「え なんで知って…」と固まった）'}}
  // 表情と動きは 結果が決まった後に ここだけで付ける。返せなかった人の顔は変えない
  if(out==='good')el.classList.remove('ase');
  if(choice!==null){OTO.play(out==='good'?'good':out==='neutral'?'mid':'bad',.12);if(g.per.tl&&choice==='k'&&!e.repeat&&!e.q)react(el,'oh');else react(el,out==='good'?'good':out==='neutral'?'mid':'bad',out==='good')}
  // 点に使う数え：[合った, まあまあ, 合わない, 返せなかった] を、とっさの返し（聞いてくる人・口がすべった人）と ふつうの返し、最後の区間かどうかで分けて数える
  S.cn[(quick?'q':'t')+(kp?'':'l')][out==='good'?0:out==='neutral'?1:out==='bad'?2:3]++;
  // 種類ごとの返しの結果（練習と自分のひとことは入れない）。最後の区間で返せなかった人は h に分ける（わざと間に合わなくなる所なので）
  if(!R.tut&&!e.mine&&!e.nosc){const k='k_'+talkKind(e,g)+'_'+(out==='good'?'g':out==='neutral'?'n':out==='bad'?'b':cntIt?'p':'h');G.kd=G.kd||{};G.kd[k]=(G.kd[k]||0)+1}
  if(!R.tut&&!e.mine&&G.sc.length<400)G.sc.push({oth:TALK.filter(t=>t!==T&&t.b&&!t.done&&!t.e.mine&&!t.e.staller).slice(0,2).map(t=>({p:fp(t.g),say:t.e.say})),k:choice===null&&!seenMC?'pass':seenMC?'mc':g.per.feat&&choice==='k'&&!e.q?'omai':e.ann&&choice==='k'?'rep':e.q||'n',p:fp(g),say:e.say,v:choice,lab,q:e.q||'',fol:fol||(e.q==='drift'?e.w.t:''),end:txt,ok:out});
  {const b=bestOf(seenMC?Object.assign({},e,{hasMC:false}):e,g);const miss=out==='bad'||out==='pass'||(e.hasMC&&!seenMC)||(e.ann&&choice!=='k'&&choice!==null);
   if(miss&&cntIt&&!G.tut&&!e.nosc)G.rev.push({p:fp(g),seq:g.i+1,say:e.say,choice,q:e.q||'',best:b.best,why:b.why})}
  memo(txt);if(e.first&&!G.tutDone)inner('（今ので合ってた？ 顔を見るしかない）');
  if(e.q==='drift')fol=e.w.t;
  if(fol){talkSay(T,fol);hear(R,fol,g);await move(el,null,-46,e.q==='drift'?1000:1250,'ease-in')}
  else{talkHush(T);await move(el,null,-46,out==='pass'?600:e.pace==='fast'?550:850,'ease-in')}
  await walkOut(el);if(gone())return;leave()}
// ---- 壁の時計：14:44:00 から本物の速さで進む。一時停止の間は止まる
const CLK={on:false,acc:0,last:0,w:[],tk:0};
{const g=$("#cticks");if(g){let h="";for(let k=0;k<60;k++){const a=k*6*Math.PI/180,big=k%5===0,r0=big?36:40;h+=`<line x1="${(50+Math.sin(a)*r0).toFixed(2)}" y1="${(50-Math.cos(a)*r0).toFixed(2)}" x2="${(50+Math.sin(a)*43).toFixed(2)}" y2="${(50-Math.cos(a)*43).toFixed(2)}" stroke="#4A4460" stroke-width="${big?3:1}"/>`}g.innerHTML=h}}
function clkDraw(){const s=CLK.acc,f=s-Math.floor(s),sec=Math.floor(s)+Math.min(1,f*7),m=44+s/60,hr=2+2*((G&&G.part||1)-1)+m/60;
  const R=(id,d)=>{const e=$(id);if(e)e.setAttribute("transform",`rotate(${d.toFixed(2)} 50 50)`)};R("#csh",sec*6);R("#cmh",m*6);R("#chh",hr*30)}
function clkLoop(now){if(!CLK.on)return;if(!PAUSED)CLK.acc+=Math.min(.25,(now-CLK.last)/1000)*(CLK.rate||1);if(CLK.rate&&CLK.acc>=60){CLK.acc=60;CLK.rate=0}CLK.last=now;clkDraw();
  CLK.w=CLK.w.filter(x=>{if(CLK.acc>=x.t){x.r();return false}return true});requestAnimationFrame(clkLoop)}
function clkStart(at){CLK.acc=at;CLK.rate=0;{const c=$("#clock");if(c)c.classList.remove("ring","gone")}CLK.w=[];CLK.last=performance.now();clkDraw();if(!CLK.on){CLK.on=true;requestAnimationFrame(clkLoop)}}
function goSignal(){const c=$("#clock");if(!c)return;c.classList.remove("ring");void c.offsetWidth;c.classList.add("ring");sleep(1000).then(()=>c.classList.add("gone"))}
function clkStop(){CLK.on=false;CLK.w=[]}
const clkAt=t=>new Promise(r=>{if(CLK.acc>=t)r();else CLK.w.push({t,r})});
const OPEN=[{who:"スタッフ",t:"「このあとお見送り会を行います 参加券をお持ちの方はこちらにお並びくださーい！」"},{who:"スタッフ",t:"「お客様 止まらず歩きながらでお願いしまーす！」"}];
// 始まる前の推しの声は1つだけ。スタッフの2行を読み終えた時か 14:44:50 の早い方で出す
// 始まる前の声：読み終えたら（遅くても 14:44:40 に）1つ目、そのあと時刻ごとに。読んでいる途中には重ねない【仮：文】
const OSHI=[[39,"手を振ると みんな喜ぶよ"],[45,"振ったら みんな返してくれるよ"],[51,"来てくれた人の顔 ちゃんと見てあげてね"],[56,"話しかけてくれたら 返してあげてね"]];
async function oshiTalk(id,early,part){const ok=()=>id===runId&&CLK.acc<60&&!CLK.rate;await Promise.race([early,clkAt(part>1?46:40)]);if(part>1){const V=DL.PART[part].voice;for(let k=0;k<V.length;k++){await Promise.all([clkAt([46,51,56][k]),early]);if(!ok())return;guide("o"+part+k,V[k])}return}if(!ok())return;guide("wave","列のみんなに 手を振ってあげて！");qHint(id);
  for(const[t,x]of OSHI){await Promise.all([clkAt(t),early]);if(!ok())return;guide("o"+t,x)}}
// 14:45:00 になったら 読んでいる途中でも打ち切って始める。読み終えたら 14:45 まで待つ
async function doOpen(id,part){const o=$("#over"),dlg=$("#odlg"),at=clkAt(60);let cut=false;at.then(()=>{cut=true});
  o.className="show soft";$("#ochoices").innerHTML="";dlg.hidden=false;inner("");memo("");$("#main").classList.add("open");Q.cheerOK=true;// 始まった時から 並んでいる客の顔を押せば手を振れる。読み進めるのはスタッフの話の枠を押した時だけ
  let readDone;oshiTalk(id,new Promise(r=>readDone=r),part);
  for(const L of part>1?DL.PART[part].open.map(t=>({who:"スタッフ",t})):OPEN){if(cut||id!==runId)break;dlg.querySelector(".who").textContent=L.who||"";const tx=dlg.querySelector(".tx");phr(tx,L.t);tx.classList.remove("pop");void tx.offsetWidth;tx.classList.add("pop");
    await Promise.race([sleep(180),at]);if(cut)break;await Promise.race([nextTap(o),at]);taps.delete(o)}
  taps.delete(o);o.className="";readDone();if(!cut&&id===runId){$("#wave .hint").classList.add("show");Q.cheerOK=true}
  // 初めての回は 読み終えて少ししたら 時計を早回しして始める（14:45 まで待たせない）
  if(G&&G.tut&&!cut&&id===runId){await Promise.race([at,sleep(3000/SPEED)]);if(id===runId&&CLK.acc<60)CLK.rate=(60-CLK.acc)/.8}
  await at;Q.cheerOK=false;setExtra();$("#main").classList.remove("open");if(id!==runId)return;inner("");goSignal()}
async function overSay(who,t){const o=$('#over');await say(o,$('#odlg'),who,t)}
// やめた回の休憩・子連れの場面は、次の回の枠を使わず ここで止まったままにする（次の回の「押して進む」を横取りしないため）
const stuck=()=>new Promise(()=>{}),osay=(R,w,t)=>R===G&&R.id===runId?overSay(w,t):stuck();
async function doBreak(){const o=$('#over'),R=G;o.className='show';$('#ochoices').innerHTML='';inner('');memo('');
  await osay(R,'スタッフ','「一度止めまーす！」');
  const hot=G.sus>=40;$('#mgr').classList.add('glare');
  await osay(R,'マネージャー',hot?'「…あの さっきから何回か いつもと違う返しをしていますよね」':'「あの …今日 何かいつもと違いませんか？」');
  $('#odlg').hidden=true;const c=await choose($('#ochoices'),[{t:'ごまかす',v:'excuse'},{t:'黙る',v:'silence'}]);if(R!==G||R.id!==runId)return stuck();$('#odlg').hidden=false;G.breakChoice=c;
  if(c==='silence'){addSus(10,'break');await osay(R,'マネージャー','「…黙るんですね。分かりました」')}else await osay(R,'マネージャー',hot?'「…そうですか。お水 置いておきますね あとで少し話しましょう」':'「そうですか …お水 置いておきますね」');
  $('#mgr').classList.remove('glare');
  await osay(R,'','（冷たい …生き返る） 列は止まったままこっちを見てる');
  hands('two');await osay(R,'','（列の前の方の人たちが いっせいに手を振り返してくれた）');
  await osay(R,'スタッフ','「再開しまーす！」');o.className=''}
// 【設定 2026-11-29】2回目の休憩：マネージャーの追及は無く、水を飲んで列に手を振り返されるだけ。文は1回目の休憩にある物だけを使う
async function doBreak2(){const o=$('#over'),R=G;o.className='show';$('#ochoices').innerHTML='';inner('');memo('');
  await osay(R,'スタッフ','「一度止めまーす！」');
  await osay(R,'','（冷たい …生き返る） 列は止まったままこっちを見てる');
  hands('two');await osay(R,'','（列の前の方の人たちが いっせいに手を振り返してくれた）');
  await osay(R,'スタッフ','「再開しまーす！」');o.className=''}
// 子ども：未就学の男の子／未就学の女の子／小学校低学年 のどれか。大人を縮めるのでなく 顔の形と部品の大きさから描き分ける
function child(r,base,mom){const v=r()<.34?'a':r()<.5?'b':'c',girl=v==='b'||(v==='c'&&r()<.5),pre=v!=='c';let kid;
  for(let k=0;k<400;k++){kid=gen(base+k,'round');if(!!kid.female===girl&&kid.age==='y'&&kid.hairT==='gen'&&!kid.buzz)break}
  const P=pre?{cw:25.5,len:.8,eyeY:4.8,ea:6.1,eo:3.1,lo:3.8,ir:.6,nw:2.0,mw:4.0,sw:36,nl:4,h:102}:{cw:24.5,len:.86,eyeY:3.4,ea:5.6,eo:2.7,lo:3.2,ir:.55,nw:2.4,mw:4.6,sw:40,nl:6,h:112};
  Object.assign(kid,P,{jw:P.cw-1.6,chin:5,k1:.68,k2:.97,neck:.42,browTh:.5,browY:-1.6,old:0,bags:0,stubble:0,glasses:0,grin:0,exp:'smile',cA:-1.2,cB:-1.2,dp:.5,sock:.14,mole:0,
    top:'tee',cloth:['#F2B33D','#6FC3E8','#F28AA8','#8BD17C','#F59A5B'][Math.floor(r()*5)],print:0,short:1,inn:0,collarIn:0},girl?{hl:'chin',fr:'bangs'}:{hl:'ear',fr:'bangs'});
  // 親子に見えるよう 肌・目の色・髪の色・目元と眉と鼻の形は保護者から受け継ぐ（白髪と染めた色は受け継がない）
  if(HDY.includes(kid.hair)){kid.hair=HB[0];kid.brow=sh(kid.hair,-.12)}
  if(mom){Object.assign(kid,{skin:mom.skin,iris:mom.iris,dbl:mom.dbl,eti:mom.eti,browAr:mom.browAr,browTail:mom.browTail,nose:mom.nose});if(!HG.includes(mom.hair)&&!HDY.includes(mom.hair)){kid.hair=mom.hair;kid.brow=sh(mom.hair,-.12)}}
  return kid}
async function doKids(run){const o=$('#over'),R=G,K=DL.KIDSAY,gone=()=>R!==G||R.id!==runId;R.soft=1;/* 1組ずつゆっくり来る間は、続けて手を振っても怪しまれない */inner('');memo('');
  o.className='show soft';$('#ochoices').innerHTML='';await osay(R,'スタッフ',K.in);await osay(R,'',K.slow);o.className='';
  for(let j=0;j<run.kidsN;j++){const i=run.kidsAt+j,g=run.seq[i],F=g.fam;R.i=i;setLine(run,i);went(g);
    const a=spawn({per:{p:g.per.p},i}),bs=g.kids.map(p=>spawn({per:{p},i},'kid'));a.style.zIndex=1;if(F.h){a.style.zIndex=2;bs[0].style.zIndex=1}/* 親御さんの後ろに隠れる子 */
    await Promise.all([sleep(700/SPEED).then(()=>move(a,112,76,1500,'ease-out')),...bs.map((b,q)=>sleep(q*260/SPEED).then(()=>move(b,125,(bs.length>1?[24,54]:[F.h?53:38])[q],1700,'ease-out')))]);if(gone())return stuck();
    if(!j)guide('kid',K.guide);
    if(F.d){bs[0].classList.add('dance')}
    // 返し方はどれでもよく、時間切れも無い。子どもを急かさない
    const T={g,e:{q:'',say:F.q[0],kid:1},el:bs[0],b:null,done:false};TALK.push(T);const pk=new Promise(r=>T.res=r);let T2=null;
    talkSay(T,F.q[0]);hear(R,F.q[0],g);if(F.q[1]){T2={g,e:{say:F.q[1],kid:1},el:bs[1],b:null,done:true,up2:T};TALK.push(T2);await sleep(420/SPEED);if(gone())return stuck();talkSay(T2,F.q[1]);hear(R,F.q[1],g)}
    await sleep((F.d?1900:900)/SPEED);if(gone())return stuck();talkSync();const v=await pk;if(gone())return stuck();
    T.done=true;talkSync();hands(v==='n'?'one':'two');if(v==='s')stars();OTO.play('good',.12);bs.forEach(b=>{b.classList.remove('dance');react(b,'good',true)});react(a,'mid');memo(F.r);if(F.h)move(bs[0],null,44,500,'ease-out');
    await sleep(1900/SPEED);if(gone())return stuck();
    for(const t of [T,T2])if(t){const k=TALK.indexOf(t);if(k>=0)TALK.splice(k,1);talkHush(t)}
    // 親御さんも話そうとする組は、親御さんが スタッフに肩を叩かれる。全組が同じ終わり方にならないよう、話そうとするのは部ごとに2組だけ
    const ts=[run.kidsAt%run.kidsN,(run.kidsAt+2)%run.kidsN].indexOf(j);if(ts<0){memo(K.bye[j%3]);react(a,'mid');await sleep(700/SPEED);if(gone())return stuck()}else{const P={g,e:{say:F.p},el:a,b:null,done:true};TALK.push(P);talkSay(P,F.p);await sleep(1300/SPEED);if(gone())return stuck();
    a.insertAdjacentHTML('beforeend','<i class="tap" aria-hidden="true"></i>');a.style.transform='translateX(-50%) rotate(-3deg)';memo(K.tap[ts]);await sleep(800/SPEED);if(gone())return stuck();{const k=TALK.indexOf(P);if(k>=0)TALK.splice(k,1)}talkHush(P);react(a,'mid')}
    const out=Promise.all([move(a,null,-46,2300,'ease-in'),...bs.map(b=>move(b,null,-34,2100,'ease-in'))]).then(()=>{a.remove();bs.forEach(b=>b.remove())});await(j<run.kidsN-1?sleep(1300/SPEED):out);if(gone())return stuck()}
  R.soft=0;inner(K.out);await sleep(700/SPEED);if(gone())return stuck()}
// ---- 前の人・後ろの人のメンバー（2027-01-01）：人は右から来て左へ抜けるので、前の人は画面の右端、後ろの人は左端。手だけが少し見切れる。服の色は部ごとの並びで替わる
function sideOn(run){sideOff();const st=stage(),h=$('#hands .hl').innerHTML;[0,1].forEach(k=>{const i=X.SIDE[run.part][k],e=document.createElement('div');e.className='sd '+(k?'sn':'sp');e.setAttribute('aria-hidden','true');e.innerHTML=`<svg viewBox="0 0 100 140">${h}</svg>`;e.querySelectorAll('path[data-mc]').forEach(p=>{p.removeAttribute('data-mc');p.setAttribute('fill',sideCol(i))});e.style.setProperty('--dl',-k*1.3+'s');st.insertBefore(e,$('#table'))})}
function sideOff(){document.querySelectorAll('#stage .sd,#stage .nb,#stage .lc').forEach(x=>x.remove())}
// 隣の吹き出し。t が無い時は、画面の端で見切れて 中身は読めない。t がある時（最後の人の往復の時だけ）は読める
function nb(k,ms,t){const st=stage(),e=document.createElement('div');e.className='nb '+(k?'nn':'np')+(t?' rd':'');if(t){phr(e,t);/* 両方が話す時は 段をずらす */}else e.innerHTML='<i></i><i></i><i></i>';document.querySelectorAll('#stage .nb.'+(k?'nn':'np')).forEach(x=>x.remove());st.insertBefore(e,$('#guide'));const s=document.querySelector('#stage .sd.'+(k?'sn':'sp'));if(s)s.classList.add('wv');sleep(ms/SPEED).then(()=>{e.remove();if(s)s.classList.remove('wv')});return e}
// 隣のメンバーが目当ての人：隣では話し、自分の目の前では無言で通る。手を振れば 笑顔で会釈してくれる
function nearBy(g,el,f){const k=g.per.side,R=G;if(k===0)nb(0,1100);else sleep(1150/SPEED).then(()=>{if(G===R&&R.id===runId&&!R.snap)nb(1,1500)});
  guide('next',DL.NEXT.guide);if(!TALK.length)memo(DL.NEXT[k?'next':'prev'][g.lap%2]);const w=f.wave;f.wave=()=>{const was=f.tapped;w();if(!was){react(el,'good');memo('')}}}
// 受付の終わり間際に 券を持って滑り込む人。列の奥で起きる。知らせは出さず、気づいた人だけが気づく
async function lateCall(run){const R=G,st=stage(),ok=()=>G===R&&R.id===runId&&!R.snap,mk=(c,t)=>{const e=document.createElement('div');e.className='lc '+c;if(t)phr(e,t);st.insertBefore(e,$('#table'));return e};
  const a=mk('ls',DL.LATE.staff);await sleep(1900);a.remove();if(!ok())return;
  const p=mk('lp'),p1=run.suit.p;p.innerHTML=`<svg viewBox="37 4 126 180">${person(p1)}</svg>`;const mv=p.animate([{left:'104%'},{left:'66%'}],{duration:1300,easing:'ease-out',fill:'forwards'});await sleep(350);if(!ok())return p.remove();const b=mk('lt',DL.LATE.suit);p.appendChild(b);await sleep(1500);b.remove();if(!ok())return p.remove();
  const c=mk('ls',DL.LATE.staffok);await sleep(1300);c.remove();p.remove()}
// 推しのブログ（端末の中の作り話）。押すと閉じる
async function blog(B){const d=document.createElement('div');d.id='blog';d.setAttribute('role','dialog');d.setAttribute('aria-label',tr('推しのブログ'));const mk=(t,x,c)=>{const e=document.createElement(t);if(c)e.className=c;if(x)phr(e,x);return e},bx=mk('div','','bx'),h=mk('div','','hd');h.append(mk('i'),mk('span','推しのブログ'));bx.append(h,mk('h3',B.h));B.p.forEach(t=>bx.append(mk('p',t)));const b=mk('button','読み終えた');b.type='button';bx.append(b);d.append(bx);$('#app').appendChild(d);b.focus({preventScroll:true});await new Promise(r=>{const f=()=>{d.remove();r()};b.onclick=f;d.onclick=e=>{if(e.target===d)f()}})}
// 入れ替わりが解ける一瞬
async function snapFx(){const st=$('#main'),e=document.createElement('div');e.className='snapfx';st.appendChild(e);await sleep(700);bubbleOff();guideOff();inner('');memo('');queueOff();stage().querySelectorAll('.fan').forEach(x=>x.remove());e.remove()}
// ---- 最後の1人の往復（1部と2部）：列がいなくなった後に 同じ人が枚数分 何度も来て、会話が続いていく。答えは3つ。点には入れない
// a の種類：b＝ブログに書いてあった話／o＝中身のヲタクの話／x＝ふつうの返事／h＝言い淀む（流れていきそうになった頃に、聞き覚えのある声が助けてくれる）
async function doShuttle(run){const R=G,gone=()=>G!==R||R.id!==runId,S=DL.SHUTTLE,IX={s:0,k:1,n:2};R.soft=1;OTO.bgm('a');yoiOff();
  /* ブログは 往復が始まるすぐ前に見せる。往復する人が この話を聞いてくるので、覚えていられる近さに置く */{const o=$('#over');o.className='show';$('#ochoices').innerHTML='';inner('');memo('');await osay(R,'','（あの子のスマホに ブログの画面が出てる）');if(gone())return;o.className='';await blog(DL.BLOG[run.part===1?'mid':'b12']);if(gone())return}
  inner('（列が もういない …ひとりだけ 走って戻ってきた）');await sleep(1100/SPEED);
  for(let j=0;j<run.N-run.shAt;j++){if(gone())return;const i=run.shAt+j,g=run.seq[i];R.i=i;setLine(run,i);went(g);
    let it=S[run.part][g.si];if(it.chigau){const t=X.anyClash({ans:{[run.part]:R.ans}});if(t)it=Object.assign({},it,it.chigau[t],{pan:null})}if(it.pan&&R.pan)it=Object.assign({},it,it.pan);
    const el=spawn(g),e={q:'ask',w:{q:'sh'+run.part+j,a:it.a.map(x=>x[1])},say:it.q,tone:'ask'},T={g,e,el,b:null,done:false};TALK.push(T);walkIn(el);let pk=new Promise(r=>T.res=r);
    await move(el,125,66,620,'ease-out');if(gone())return;el.classList.add('cling');const mv=move(el,66,-6,4600).then(()=>null);talkSay(T,it.q);hear(R,it.q,g);talkSync();
    let c=await Promise.race([pk,mv]),a=c==null?null:it.a[IX[c]];if(gone())return;
    if(a&&a[0]==='h'){R.shH=1;memo('（言い淀んでいる間に 流れていきそうになってる）');hands('one');await sleep(650/SPEED);if(gone())return;
      guide('sh'+run.part+i,R.shHint?it.hint:tr(S.hint)+' '+tr(it.hint),null,0);R.shHint=1;e.w={q:'sh2'+run.part+j,a:it.h.map(x=>x[1])};pk=new Promise(r=>T.res=r);T.done=false;talkSync();
      const late=(async()=>{if(curX(el)<14)await move(el,null,10,300);return mv})();c=await Promise.race([pk,Promise.all([late,sleep(3000/SPEED)]).then(()=>null)]);if(gone())return;a=c==null?null:it.h[IX[c]]}
    T.done=true;talkSync();const kd=a?a[0]:'n';R.sh=(R.sh||[]).concat(kd);if(kd==='o'&&/パン|47個|焼き/.test(a[1]))R.pan=1;
    {const c0=curX(el),x=Math.max(20,Math.min(66,c0));(async()=>{if(Math.abs(x-c0)>1)await move(el,c0,x,320,'ease-out');if(!gone()&&!T.out)move(el,null,x-9,1900)})()}
    {const rp=it.r[kd]||it.r.n;talkSay(T,rp);if(window.__kiroku)window.__kiroku(R,rp,g)}react(el,a?'good':'mid',!!a);if(a){stars();OTO.play('good',.12)}
    const ms=it.m&&it.m[kd];if(ms){guideOff();await sleep(500/SPEED);if(gone())return;nb(0,2600,ms[0]);sleep(700/SPEED).then(()=>gone()||nb(1,2300,ms[1]))}
    const vo=it.v&&it.v[kd];if(vo){await sleep((ms?2300:350)/SPEED);if(gone())return;guide('shv'+run.part+i,vo)}
    await sleep((ms||vo?2300:1500)/SPEED);if(gone())return;{const k=TALK.indexOf(T);if(k>=0)TALK.splice(k,1)}talkHush(T);T.out=1;el.classList.remove('cling');await move(el,null,-46,620,'ease-in');el.remove();await sleep((it.end?300:420)/SPEED)}
  if(!gone())inner('（今度こそ 誰もいなくなった）')}
// ---- 初めて遊ぶ回だけの 最初の並び（補助輪）
// 操作を1つずつ覚える：手を振る → 笑顔 → 聞く → ノリ → 個別 → 推し色の服。返し方のボタンは 覚えた分だけ出る。
// 客は止めない。できなかったら 同じ種類の人がもう一度来る。この間は 怪しまれ度が上がらず、点数・名場面・振り返りにも入れない
function setBtn(v){const c=$('#cards');if(v)c.dataset.has=v;else delete c.dataset.has}
async function tutorial(id){const ok=()=>id===runId,st0=JSON.stringify(G.st),r=mul(G.seed+555),pick=a=>a[Math.floor(r()*a.length)];let n=Math.floor(r()*9000);
  const P=(want)=>{let p;for(let k=0;k<200;k++){p=gen(70000+(n++));if(!want||want(p))break}if(nearMC(p.cloth))p.cloth=calm('#6B7280');if(nearMC(p.inn))p.inn=calm('#F4F0EA');otherTee(p,r);return p};
  const flow=o=>{o=o||{};const g={per:{p:P(o.mc&&(p=>!(p.female&&p.age!=='y'))),layer:'new',mc:o.mc?1:0},lap:1,i:0,walk:o.walk};
    if(o.mc){Object.assign(g.per.p,{top:'tee',cloth:MC,pc:inkOf(MC),print:1,short:1,inn:0,collarIn:0})}return doFlow(g)};
  const rest=async()=>{flow();await sleep(1500/SPEED);if(!ok())return;flow();await sleep(1700/SPEED)};
  // 話しかけてくる人。返しが合ったら true・合わなかったら false・返せなかったら null
  const talk=async(e,per)=>{const g={per:per||{p:P(),layer:'new'},lap:1,i:0,eng:Object.assign({first:false,last:false,repeat:false,pace:'normal',staller:false,kind:null,silent:false,windowMs:6000,approach:950,hasMC:false,inner:'',tut:1},e)};
    const a=G.st.good,b=G.st.pass;await doEngage(g).done;return G.st.pass>b?null:G.st.good>a};
  const learn=async(has,mk)=>{setBtn(has);for(let miss=0,t=0;ok()&&miss<2;t++){const v=await talk(...mk(t));if(v)break;if(v===false)miss++;if(ok())await sleep(500/SPEED)}};
  // 手を振る
  for(;ok();){G.fingN=0;G.guided.tapP1=0;guide('tapP1','来てくれたよ！ 手を振ってあげて！',null,1);const a=G.st.flowTap;await flow({walk:3400});if(G.st.flowTap>a)break}
  guideOff();if(!ok())return;cnt('tut1');await rest();if(!ok())return;
  // 笑顔
  await learn('s',()=>[{tone:'軽',kind:'new',say:pick(NEWSAY),tg:['eng','話しかけられたら 返してあげて！','s']}]);if(!ok())return;cnt('tut2');await rest();if(!ok())return;
  // 聞く
  await learn('sl',()=>[{tone:'深',say:pick(SAY['深']),tg:['deep','大事な話だよ 最後まで聞いてあげて','l']}]);if(!ok())return;cnt('tut3');await rest();if(!ok())return;
  // ノリ（いつも来てくれる人。推し色の服はまだ教えていないので 着ていない人から選ぶ）
  const nori=G.run.feat.filter(x=>!x.mc).concat(G.run.feat).slice(0,5);
  await learn('sln',t=>[{tone:'軽',kind:'cast',say:pick(SAY['軽']),inner:'（いつもの人だ！）',tg:['cast','いつも来てくれる人だよ ノリよく返してね','n']},nori[t%nori.length]]);if(!ok())return;cnt('tut4');await rest();if(!ok())return;
  // 個別
  await learn(null,()=>[{tone:'CD',say:pick(SAY['CD']),tg:['info','教えてくれたことに 言葉で返してあげて','k']}]);if(!ok())return;cnt('tut5');await rest();if(!ok())return;
  // 推し色の服
  for(let t=0;ok()&&t<3;t++){G.mcRing=0;G.guided.mc=0;guide('mc','私の色の服を着てくれてる！',null,1);const a=G.st.mcHit;await flow({mc:1,walk:3000});if(G.st.mcHit>a)break}
  guideOff();if(!ok())return;
  G.st=JSON.parse(st0);G.streak=0;G.tut=0;G.sc=[];G.tutDone=1;setBtn(null);store.set('oshiten_tut','1');await sleep(900/SPEED)}
// ---- 1回の流れ
// 部ごとの速さ【仮】：3部は 終わりの時間を動かせないのに人が多いので、足早に流れる
const PSP={1:1,2:1.04,3:1.12};
// 友達同士の人が戻ってきた時の言葉。この部で 2人に違う答えをしていたら突っ込み、同じ答えなら そう言う。どちらとも言っていない時は 元の一言のまま
function friendSay(R,g){const e=g.eng,[q,sd,t]=e.dyn,c=X.clash({ans:{1:R.ans}},1,q);if(c==='xy'||c==='yx'){const w=DL.TSUKKOMI[t][sd?(c==='xy'?'yx':'xy'):c];Object.assign(e,{q:'ask',w,say:w.q,tone:'ask',nosc:1,tsu:t,kind:null,silent:false,ann:0,pace:'normal',windowMs:2300,approach:950,inner:''})}
  else if(c==='same')Object.assign(e,{say:DL.ATTA[t],tone:'軽',kind:null,silent:false,ann:0})}
async function runGame(total,o={}){const id=++runId;CLIP.tok++;TM.stop();yoiOff();if(!DAY)DAY=dayLoad()||dayNew();const day=DAY,part=day.next;SPEED=(window.__speed||1)*TUNE.sp*PSP[part];
  const seed=(Date.now()^Math.floor(Math.random()*1e9))>>>0;
  let run0,ready;if(PRE&&PRE.total===total&&PRE.day===day){run0=PRE.run;ready=PRE.ready;PRE=null}else{run0=buildRun(total,seed,day,part);Q.ppl.clear();Q.spr.clear();setLine(run0,-1);ready=Promise.all(run0.seq.map(x=>sprite(x.per)))}
  G={id,seed,total,part,day,ans:{},pan:0,sc:[],went:[],tw:[],heard:[],sk:Math.min(1,43*total/300/run0.nE),/* 話しかけてくる人が前より増えた分、返し方の外れ1回で上がる怪しまれ度を小さくして、1回の遊びの合計を前と同じくらいにする【仮】 */guided:o.skipIntro&&G&&G.guided?{...G.guided}:{},rev:[],run:run0,i:0,sus:0,susMax:0,log:[],recent:[],streak:0,mcSeen:0,st:{good:0,neutral:0,mismatch:0,pass:0,pushed:0,omai:0,omaiTotal:0,mcHit:0,mcTotal:0,acHit:0,acTotal:0,flowTap:0,flowMiss:0,flowTotal:0,repeatHit:0,repeatTotal:0,engTotal:0,cn:{t:[0,0,0,0],q:[0,0,0,0],tl:[0,0,0,0],ql:[0,0,0,0]}}};
  window.__G=G;cnt('start');countStart();FLOW.length=0;awake(true);histPush();G.tut=part===1&&!o.skipIntro&&(window.__tut!=null?!!window.__tut:!store.get('oshiten_tut'))?1:0;setBtn(G.tut?'s':null);store.set('oshiten_seen','1');
  setLine(run0,-1);queueOn($('#qcv'));
  sideOn(run0);OTO.zawa(true);
  OTO.bgm('a');  // BGM は 最後の人を見送るまで【仮】。入口から始めた時は、流れている曲をそのまま続ける
  show('main');stage().querySelectorAll('.fan').forEach(e=>e.remove());bubbleOff();inner('');memo('');$('#cards').classList.remove('show');$('#over').className='';$("#wave .hint").classList.toggle("show",!!o.skipIntro&&part===1);clkStart(part>1?40:o.skipIntro?50:30);
  // 開いたらすぐ列。事情は最初の数人のあいだ、心の声として流す【仮：どの行を残すか】
    if(!o.skipIntro||part>1){await doOpen(id,part);if(id!==runId)return;$('#wave .hint').classList.add('show');await Promise.race([ready,sleep(2500)]);await sleep(1200/SPEED)}
  else{Q.cheerOK=true;qHint(id);await clkAt(60);Q.cheerOK=false;setExtra();if(id!==runId)return;goSignal();await Promise.race([ready,sleep(2500)]);await sleep(1200/SPEED)}
  if(id!==runId)return;
  if(G.tut){await tutorial(id);if(id!==runId)return;cnt('tut')}
  const run=G.run;const full=()=>TALK.length>=3,solow=async()=>{while(TALK.length&&id===runId)await sleep(60)};let lateSaid=false,hardSaid=false,half=false;const gap=gapMaker(seed),pend=new Set();const clear=()=>Promise.all([...pend]);
  let flowing=true;(async()=>{while(flowing&&id===runId){yoi(G.i,run.N);await sleep(120)}})();// 人が途切れた時を待って言う
  for(let i=0;i<run.end;i++){if(id!==runId)return;const g=run.seq[i];if(!half&&i>=(run.N>>1)){half=true;cnt('half')}
    if(i===run.breakAt){await clear();if(id!==runId)return;G.i=i;calmReseat();await doBreak();if(id!==runId)return}
    if(i===run.break2At){await clear();if(id!==runId)return;G.i=i;calmReseat();await doBreak2();if(id!==runId)return}
    if(i===run.kidsAt){await clear();if(id!==runId)return;G.i=i;calmReseat();await doKids(run);if(id!==runId)return;i+=run.kidsN-1;continue}
    if(i===run.lateAt)lateCall(run);
    if(part===3&&!hardSaid&&i===1)guide('go3',DL.PART[3].go);
    $('#mgr').classList.toggle('peek',i%14<3);
    if(!lateSaid&&i>run.N*.8&&!isEng(g)){lateSaid=true;inner('（後半 知ってる顔ばっかりだ）')}
    if(isEng(g)){
      // 話しかけてくる人の間隔【仮】：最初の区間は1人ずつ。次の区間は 返し終わる前に次の人が来る。最後の区間は 約1秒ごとに来て、3人前後が重なる。立ち止まる人・最初と最後の人・自分のひとことの人は いつも1人だけで来る
      if(solo(g)||i<run.midAt&&!(i&&run.seq[i-1].tight))await solow();while((full()||g.th&&TALK.some(t=>t.g.th&&t.g.th.q===g.th.q))&&id===runId)await sleep(60);if(id!==runId)return;if(g.eng.dyn)friendSay(G,g);/* 前の話が済んでから 続きの人が来る */
      G.i=i;setLine(run,i);g.per.passed=1;if(!hardSaid&&i>=run.hardAt){hardSaid=true;OTO.bgm('r');if(part<3)guide('hard','ここからは みんな話しかけてくるよ！')}
      const E=doEngage(g);pend.add(E.done);E.done.then(()=>pend.delete(E.done));
      if(solo(g)||i<run.midAt&&!g.tight){await E.dp;if(id!==runId)return;await sleep((240+Math.random()*460)/SPEED)}
      else await Promise.race([sleep((g.tight?1300:i<run.hardAt?1700+Math.random()*400:900+Math.random()*250)/SPEED),E.dp.then(()=>sleep((g.tight?450:380)/SPEED))]);
      if(id!==runId)return}
    else{G.i=i;setLine(run,i);g.per.passed=1;if(G.st.flowTotal===6)$('#wave .hint').classList.remove('show');const p=doFlow(g);pend.add(p);p.then(()=>pend.delete(p));const gp=gap(i>run.N*.8);await sleep((g.tight?330:i<3&&!o.skipIntro?1500:gp)/SPEED)}}
  // 3部は 隠し通せている時、ラッシュの途中で急に入れ替わりが解ける。いま目の前にいる人からは 推し本人が見送る
  const over3=part===3&&G.sus>=75;/* 判定は この1回だけ。この後に怪しまれ度が下がっても変えない */
  if(part===3&&!over3){flowing=false;const on=[...FLOW.filter(f=>!f.tapped),...TALK.filter(t=>!t.done)].length;G.snap=1;G.went.length=Math.max(0,G.went.length-on);OTO.bgm('',.25);
    await snapFx();if(id!==runId)return;sideOff();$('#edsc').hidden=false;
    const ok=await window.__ENDING({$,D:DL,story:(l,o)=>id===runId?story(l,o):Promise.resolve(false),choose,sleep,person,gen,phr,show,react,blog,run,pan:G.pan,MC,speed:SPEED,live:()=>id===runId});$('#edsc').hidden=true;if(!ok||id!==runId)return;OTO.zawa(false);dayDone();return result('yes')}
  await clear();if(id!==runId)return;
  flowing=false;if(part<3){await doShuttle(run);if(id!==runId)return}
  // 終幕
  OTO.bgm('',1);OTO.zawa(false);await sleep(500);if(id!==runId)return;queueOff();sideOff();const busted=part===3?over3:G.sus>=75;G.busted=busted;
  if(busted){if(!await story(BUSTED))return;return result(null)}
  const line=G.sus>=40?'「おつかれさまでした。…今日は少しいつもと違った気がしますが もしかして体調が悪いですか？ 気づけなくてすみません」':'「おつかれさまでした！ 今日すごく良かったです」';
  if(!await story([{bg:'room',who:'マネージャー',t:line},{t:'（…バレてないよな）'},...DL.PART['end'+part]]))return;
  dayDone();/* ここで閉じても 次は続きの部から始められる */
  $('#sdlg .nx').hidden=true;const ans=await choose($('#schoices'),[{t:'引き受ける',v:'yes',pri:1},{t:'少し考えさせて',v:'later'}]);$('#sdlg .nx').hidden=false;if(id!==runId)return;
  if(!await story([{bg:'out',who:'推しの声',t:ans==='yes'?'「…ありがとう 次も お願いね」':'「…うん 待ってるね」'}])||id!==runId)return;
  result(ans)}
// 部を隠し通した時だけ、次の部と顔ぶれを端末に残す。3部まで終えたら 記録を消す
function dayDone(){const d=G.day,p=G.part;delete d.ans;delete d.pan;/* 答えた事は その部の中だけで使い、端末に残さない */d.rg=(d.rg||[]).slice(0,p-1).concat(G.run.regN);if(p<3){d.next=p+1;G.kept=daySave(d)}else{daySave(null);DAY=null}}
const CARD={s:'笑顔',k:'個別',n:'ノリ',l:'聞く',mc:'服をタップ',mch:'髪留めをタップ',mce:'イヤリングをタップ',mcb:'バッジをタップ',any:'どれを選んでも正解'};
// 推し色の小物：服の文の「服」を その人が付けている物の名前に入れ替える（ak: ''=服 / h=髪留め / e=イヤリング / b=バッジ）
const ACN={h:'髪留め',e:'イヤリング',b:'バッジ'},akOf=g=>(g&&g.per&&g.per.ak)||'',mcThing=k=>ACN[k]||'服';
const mcVoice=k=>k==='h'?'私の色の髪留めをしてくれてる！':k==='e'?'私の色のイヤリングをしてくれてる！':k==='b'?'私の色のバッジを付けてくれてる！':'私の色の服を着てくれてる！';
const mcWhy=k=>k==='h'?'推しの色の髪留めをしていた':k==='e'?'推しの色のイヤリングをしていた':k==='b'?'推しの色のバッジを付けていた':'推しの色の服を着ていた';
window.__best=T=>{const e=T.e;if(e.kid||!T.g.eng)return['s','k','n'];const t=valOf(e),m=Math.max(...Object.values(t));return e.ann?['k']:Object.keys(t).filter(c=>t[c]===m)};// 確かめの台本が 合う返しを知るため
function bestOf(e,g){if(e.q&&!e.hasMC)return e.q==='ask'?{best:['any'],why:'質問してくれた人'}:e.q==='slip'?{best:['n'],why:'口がすべった人'}:{best:['l'],why:'さっきも来てくれた人'};if(e.hasMC)return{best:['mc'+akOf(g)],why:mcWhy(akOf(g))};if(e.ann)return{best:['k'],why:'さっきも来てくれた人'};
  const K={cast:[{s:1,k:1,n:2,l:1},'いつも来てくれる人（おまいつ）'],new:[{s:2,k:0,n:1,l:1},'初めて来た人'],grp:[{s:1,k:0,n:2,l:0},'連れで来ていた子']};
  const W={軽:'軽いあいさつ',ネタ:'ふざけた一言',深:'重い話',静:'何も言えなかった人',推し:'気持ちを伝えてくれた',CD:'近況を教えてくれた',感謝:'気持ちを伝えてくれた',遠征:'近況を教えてくれた',記念:'近況を教えてくれた',自分:'あなたのひとこと'};
  const t=e.kind?K[e.kind][0]:TBL[e.tone],why=e.kind?K[e.kind][1]:W[e.tone];const mx=Math.max(...Object.values(t));const best=Object.keys(t).filter(c=>t[c]===mx);return{best,why}}
// ---- 点：計算は受付係（/api/oshiten-score）がする。ここには計算のしかたも配点も書かない（Hop 決定 2026-12-24）
// 送るのは この回の数だけ。ひとこと・名前・端末の印は送らない
async function askScore(g){const s=g.st,c=s.cn,ac=new AbortController(),t=setTimeout(()=>ac.abort(),6000);
  try{const x=await fetch('/api/oshiten-score',{method:'POST',headers:{'Content-Type':'application/json'},signal:ac.signal,body:JSON.stringify({flow:[s.flowTap,s.flowTotal],talk:c.t,quick:c.q,talkLast:c.tl,quickLast:c.ql,repeat:[s.repeatHit,s.repeatTotal],mc:[s.mcHit,s.mcTotal],remember:s.omai,busted:!!g.busted})});
    const v=x.ok?(await x.json()).score:null;return Number.isInteger(v)&&v>=0&&v<=100?v:null}catch(e){return null}finally{clearTimeout(t)}}
// 点の所だけを書き替える。取れなければ1回だけ自動で聞き直し、それでもだめなら「もう一度」を出す。電波が戻った時も自動で聞き直す。次の回が始まっていたら 遅れて来た返事は捨てる
async function showScore(g){if(g.asking||g.pt!=null)return;g.asking=1;const b=$('#rscore'),here=()=>G===g&&!$('#result').hidden;b.classList.add('wt');b.textContent='点を計算しています';
  let v=await askScore(g);if(v===null&&here()){await sleep(1200);if(here())v=await askScore(g)}g.asking=0;if(!here())return;if(v!==null){g.pt=v;cnt('p_'+Math.floor(v/10)*10);if(OTO.play('end')){await sleep(OTO.DON*1000);if(!here())return}/* 「ドン」と同時に点を出す */b.classList.remove('wt');b.innerHTML=`${v}<small>点</small>`;if(CLIP.P&&CLIP.P.g===g&&CLIP.P.miss)makeClip();/* 点なしで動画を作り終えていたら 点を入れて作り直す */return}
  const re=document.createElement('button');re.type='button';re.className='sub';re.textContent='もう一度 点を出す';re.onclick=()=>showScore(g);b.textContent='点を出せませんでした';b.appendChild(re)}
addEventListener('online',()=>{if(G&&!G.quit&&$('#rscore').querySelector('button')&&!$('#result').hidden)showScore(G)});
// ---- 聞けたひと言：この端末の中にだけ残す（文ではなく 行の印だけ。サーバーには送らない）
const DAYSAY=()=>[...DL.STORY.flatMap(x=>x.l),...DL.TRAIT.flatMap(x=>x.l),...DL.FRIEND.flatMap(x=>x.l),...Object.values(DL.TOPIC).flatMap(x=>x.q),...Object.values(DL.TSUKKOMI).flatMap(x=>[x.xy.q,x.yx.q]),...Object.values(DL.ATTA),...DL.LATE.l,DL.PANQ.q,...DL.KIDS.flatMap(x=>x.q),...[1,2].flatMap(p=>DL.SHUTTLE[p].flatMap(x=>[x.q,...(x.pan?[x.pan.q]:[]),...Object.values(x.chigau||{}).map(y=>y.q)]))];
function heardBox(){const box=$('#rheard'),old=new Set((()=>{try{const a=JSON.parse(store.get('oshiten_heard')||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string'):[]}catch(e){return []}})()),L=LNS0,all=[...Object.values(L.SAY).flat(),...L.NEW,...L.GRP,...L.REP,...L.ASK.map(x=>x.q),...L.DRIFT.flatMap(x=>[x.b,x.t]),...L.SLIP.flatMap(x=>[x.q,x.f]),...Object.values(L.MORE),...L.STALL.flatMap(x=>[x.a,x.b]),'今日ちょっと特別な日で','ギリ間に合った…','今日 来てよかったです',...DAYSAY()].filter(x=>!x.startsWith('（')),known=new Set(all.map(trId));
  const now=G.heard.filter(t=>known.has(trId(t))),nw=now.filter(t=>!old.has(trId(t)));nw.forEach(t=>old.add(trId(t)));const have=[...old].filter(x=>known.has(x));store.set('oshiten_heard',JSON.stringify(have));
  // 珍しい物から並べる：めったに出ない失言 → ノリで拾えた時だけの続き → 口がすべった人 → 言い切れなかった人 → 聞いてくる人 → ほか
  const rare=new Set(L.SLIP.filter(x=>x.r).map(x=>x.q)),fol=new Set([...L.SLIP.map(x=>x.f),...Object.values(L.MORE)]),sl=new Set(L.SLIP.map(x=>x.q)),dr=new Set(L.DRIFT.flatMap(x=>[x.b,x.t])),as=new Set(L.ASK.map(x=>x.q)),rk=t=>rare.has(t)?0:fol.has(t)?1:sl.has(t)?2:dr.has(t)?3:as.has(t)?4:5;nw.sort((a,b)=>rk(a)-rk(b));
  box.hidden=!now.length;box.textContent='';if(!now.length)return;const mk=(tag,t,c)=>{const e=document.createElement(tag);e.textContent=t;if(c)e.className=c;return e},li=a=>{const u=document.createElement('ul');a.forEach(t=>{const l=document.createElement('li');phr(l,t);u.appendChild(l)});return u};
  if(nw.length){box.appendChild(mk('h3','今日はじめて聞けたひと言'));box.appendChild(li(nw.slice(0,6)));if(nw.length>6){const d=document.createElement('details');d.appendChild(mk('summary','ほかのひと言も見る'));d.appendChild(li(nw.slice(6)));box.appendChild(d)}}
  const p=document.createElement('p');p.className='hc';p.appendChild(mk('span','今までに聞けたひと言'));p.appendChild(mk('b',have.length+'種類'));box.appendChild(p)}
// quit＝途中でやめた時の「ここまでのお見送り」（点と振り返りは出さない）
function result(ans,quit){awake(false);show('result');$('#result').scrollTop=0;if(!quit){ENDED=true;cnt('result');cntMany(G.kd||{});if(myLine())cnt('line');if(TUNE.sp<1)cnt('slow');if(TUNE.mv<1)cnt('calm');if(G.total!==300)cnt('num')}/* 結果まで来た回のうち、設定をふつうから変えていた回も数える（line＝ひとこと入り／slow＝剥がしを下げた／calm＝動きを下げた／num＝人数が300以外）。変えていたかどうかだけで、ひとことの中身や数字は送らない（Hop 決定 2026-11-29） */G.quit=!!quit;G.seen=quit||G.part===3?G.went.length:G.run.N;const s=G.st,rows=quit&&G.onlyTut?[['見送った人数',G.seen]]:quit?[['見送った人数',G.seen],['言葉を返せた人',s.good+s.neutral],['返し方が合わなかった人',s.mismatch],['返せなかった人',s.pass]]:[...(G.snap?[['あなたが見送った人数',G.went.length],['推し本人が見送った人数',G.run.N-G.went.length]]:[['見送った人数',G.run.N]]),['手を振って見送った人',s.flowTap],['話しかけてきて 笑顔で帰った人',s.good],['話しかけてきて ふつうに帰った人',s.neutral],['返し方が合わなかった人',s.mismatch],['返せなかった人',s.pass],['手を振れなかった人',s.flowMiss],['推しの色の服に気づけた人',`${s.mcHit-s.acHit} / ${s.mcTotal-s.acTotal}`],['推しの色の小物に気づけた人',`${s.acHit} / ${s.acTotal}`],['また来た人を覚えていた回数',`${s.repeatHit} / ${s.repeatTotal}`],['スタッフに押し出された人',s.pushed]];if(s.omai>0&&!quit)rows.push(['顔を覚えていた いつもの人',`${s.omai}回`]);
  $('#rlist').innerHTML=rows.map(r=>`<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
  $('#result h2').textContent=quit?'ここまでのお見送り':G.part+'部のお見送り';$('#rscore').hidden=!!quit;$('#rscore').classList.remove('wt');$('#rlead').hidden=!!quit;
  if(!quit)showScore(G);
  heardBox();
  {const R=G.rev,box=$('#rrev');box.innerHTML=quit?'':R.length?'<h3>振り返り</h3>'+R.slice(0,30).map(x=>`<div class="rv"><div class="fc">${faceSvg(x.p)}</div><div class="bd"><b>${x.seq}人目 「${String(x.say).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))}」</b><span>${x.why}</span><span class="ch">選んだ：<i class="ng">${x.choice?(x.q==='slip'&&x.choice==='s'?'苦笑':CARD[x.choice]):'返せなかった'}</i>　合うのは：<i class="ok">${x.best.map(c=>CARD[c]).join(' か ')}</i></span></div></div>`).join('')+(R.length>30?`<p class="more">ほか ${R.length-30}人</p>`:''):'<h3>振り返り</h3><p class="more">返し方を外した人はいなかった</p>'}
  trFlagBox();
  $('#rlead').textContent=leadOf();
  const row=$('#rrow');row.innerHTML='';const mk=(t,f,c)=>{const b=document.createElement('button');b.type='button';b.className=c;b.textContent=t;b.onclick=f;row.appendChild(b)};
  // 隠し通せた時は 次の部へ。隠し通せなかった時と 途中でやめた時は 同じ部をもう一度。3部まで終えた時は 新しい1日を1部から
  const nx=()=>{OTO.wake();runGame(TUNE.n,{skipIntro:!!store.get('oshiten_tut')})},won=!quit&&!G.busted;mk(!won?'この部を もう一度':G.part<3?(G.part+1)+'部へ':'もう一度 1部から',nx,'big');
  mk('タイトルへ',()=>title(),'sub');$('#rnext').hidden=!won||G.part>2||!G.kept;/* 端末に残せなかった時は 別の日に続けられないので出さない */shareSetup()}
// 途中でやめた時：そこまでに見送った人（練習の途中なら 練習で来た人）で「ここまでのお見送り」と動画を出す。まだ1人も見送っていなければ 題名へ戻る
function quitRun(){const on=[...FLOW.filter(f=>!f.tapped),...TALK.filter(t=>!t.done)].length;if(!G||G.id!==runId)return title();G.went=(G.tut?G.tw:G.went).slice();G.went.length=Math.max(0,G.went.length-on);if(!G.tut&&!G.went.length&&G.tw.length){G.went=G.tw.slice();G.onlyTut=1}/* 練習を終えてすぐ、まだ1人も見送っていない時は 練習で来た人で出す */leaveRun();stage().querySelectorAll('.fan').forEach(e=>e.remove());if(!G.went.length)return title();result(null,true)}
// ---- 見どころ動画（その回の名場面から描き直す・縦 720x1280）と 共有
const fp=g=>g.alt&&g.per.alt&&!g.per.mc?g.per.alt:g.per.p;
function faceImg(p){const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="37 4 126 180" width="504" height="720"><style>${$('#pcss').textContent}</style>${person(p)}</svg>`;
  return new Promise(res=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=504;c.height=720;c.getContext('2d').drawImage(im,0,0,504,720);res(c)}catch(e){res(null)}};im.onerror=()=>res(null);im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)})}
function wrapT(c,t,maxW){const out=[];let cur='';for(const w of (c.measureText(String(t)).width<=maxW?String(t):String(t).replace(/([」』])(って)(?=[^ ]{3})/g,'$1\u200b$2')).split(/[ \u200b]/)){/* 「…」って は かぎかっこの後ろで折る */const tryS=cur?cur+' '+w:w;if(c.measureText(tryS).width<=maxW){cur=tryS;continue}if(cur)out.push(cur);cur='';if(c.measureText(w).width<=maxW){cur=w;continue}let ws;try{ws=[...new Intl.Segmenter(LANG,{granularity:'word'}).segment(w)].map(x=>x.segment)}catch(e){ws=chars(w)}ws=ws.flatMap(x=>c.measureText(x).width>maxW?chars(x):[x]).reduce((a,x)=>{if(a.length&&(/^[」』）)！？!?…。、，,.ーっゃゅょッャュョ〜～]/.test(x)||/^(って|た|て|で|に|を|が|は|も|の|と|てる|れる|ます|です|ました|でした|ない|ながら|まま)$/.test(x)||/[「『（(]$/.test(a[a.length-1])))a[a.length-1]+=x;else a.push(x);return a},[]);const half=c.measureText(w).width/2,two=half*2<=maxW*1.9;let br=0;for(const x of ws){const wd=c.measureText(cur+x).width;if(cur&&(wd>maxW||two&&!br&&c.measureText(cur).width>=half*.86)){out.push(cur);cur=x;br=1}else cur+=x}}if(cur)out.push(cur);return out}
const eo=p=>1-Math.pow(1-Math.max(0,Math.min(1,p)),3);
function rrect(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
const cl01=x=>Math.max(0,Math.min(1,x));
const spr=(t,k=7,w=14)=>t<=0?0:1-Math.exp(-k*t)*Math.cos(w*t);
const hsh=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const eio=x=>{x=cl01(x);return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2};
const HANDP=['M22,140 L26,74 Q50,60 74,74 L78,140Z','M22,82 q7,-9 14,0 q7,-9 14,0 q7,-9 14,0 q7,-9 14,0 v10 h-56z','M34,76 Q30,40 36,22 Q40,14 44,22 L45,44 L47,14 Q51,6 55,14 L55,44 L59,18 Q63,10 66,19 L64,48 L70,30 Q75,25 76,33 L68,76Z'];
let HP2=null;
function drawHand(c,x,y,s,rot,mc,flip){HP2=HP2||HANDP.map(d=>new Path2D(d));c.save();c.translate(x,y);c.rotate(rot);c.scale(s*(flip?-1:1),s);c.translate(-50,-140);[mc,'#fff','#F1D3BC'].forEach((col,i)=>{c.fillStyle=col;c.fill(HP2[i]);if(i<2&&wlum(MC)>.86){c.strokeStyle='#A9A3B8';c.lineWidth=1.2;c.stroke(HP2[i])}});c.restore()}
// 縁取りと影のついた文字（シール風）
function stk(c,txt,x,y,o){c.lineJoin='round';c.miterLimit=2;const lw=o.lw||10;if(o.sh){c.fillStyle=o.sh;c.strokeStyle=o.sh;c.lineWidth=lw;c.strokeText(txt,x+(o.sx||5),y+(o.sy||7));c.fillText(txt,x+(o.sx||5),y+(o.sy||7))}if(o.line){c.strokeStyle=o.line;c.lineWidth=lw;c.strokeText(txt,x,y)}c.fillStyle=o.fill;c.fillText(txt,x,y)}
function rays(c,cx,cy,R,n,rot,col,a){if(a<=0)return;c.save();c.globalAlpha=a;c.translate(cx,cy);c.rotate(rot);c.fillStyle=col;c.beginPath();for(let i=0;i<n;i++){const a0=i*2*Math.PI/n,a1=a0+Math.PI/n;c.moveTo(0,0);c.lineTo(Math.cos(a0)*R,Math.sin(a0)*R);c.lineTo(Math.cos(a1)*R,Math.sin(a1)*R);c.closePath()}c.fill();c.restore()}
function confetti(c,ox,oy,tt,seed,cols,n){if(tt<0||tt>2)return;for(let i=0;i<n;i++){const a=hsh(seed+i)*Math.PI*2,sp=700+hsh(seed+i+.5)*1100,d=(1-Math.exp(-3.2*tt))/3.2;
  const x=ox+Math.cos(a)*sp*d,y=oy+(Math.sin(a)*sp-500)*d+420*tt*tt,w=12+hsh(seed+i+.7)*14;c.save();c.globalAlpha=cl01(1.9-tt);c.translate(x,y);c.rotate(tt*(5+hsh(seed+i+.3)*12));c.scale(1,Math.cos(tt*(8+hsh(seed+i+.9)*8)));c.fillStyle=cols[i%cols.length];c.fillRect(-w/2,-w*.32,w,w*.64);c.restore()}}
// 斜めに横切る幕（場面の切り替え）。u: 0→1で覆い、1→2で抜ける
function wipe(c,u,a,b){if(u<=0||u>=2)return;const W=720,H=1280,k=320,S=W+k+20;let x0,x1;if(u<1){x0=-k-10;x1=-k-10+S*eio(u)}else{x0=-k-10+S*eio(u-1);x1=W+10}
  const band=(p,q,col)=>{c.fillStyle=col;c.beginPath();c.moveTo(p+k,0);c.lineTo(q+k,0);c.lineTo(q,H);c.lineTo(p,H);c.closePath();c.fill()};
  band(x0,x1,a);if(u<1)band(x1-26,x1,b);else band(x0,x0+26,b)}
// 吹き出しの文: 1行に収まるなら字を少し小さくしてでも1行、無理なら行の長さをそろえて折る
function sayFs(c,sl,F2){if(sl.length===1){for(let fs=50;fs>=40;fs-=2){c.font=`900 ${fs}px ${F2}`;if(c.measureText(sl[0]).width<=560)return fs}}return 46}
function sayLines(c,t,F2){for(let fs=50;fs>=40;fs-=2){c.font=`900 ${fs}px ${F2}`;if(c.measureText(t).width<=560)return[t]}
  c.font=`900 46px ${F2}`;const ch=[...t],n=Math.ceil(c.measureText(t).width/540),per=Math.ceil(ch.length/n),out=[];for(let i=0;i<ch.length;i+=per)out.push(ch.slice(i,i+per).join(''));return out}
// 結果の動画（2026-12-22 に作り直し）：遊んでいる画面そのままに近い形で、話しかけられる→札を押す→相手の反応 を3つ。そのあと 見送った人が来た順に全員流れて、最後に「○人 お見送りしました」と 検索の言葉。
// 途中でやめて場面が少ない時は、そのぶん短くなる
const CW='推しに転生';/* 検索で見つけてもらう言葉（Hop 決定 2026-12-25） */
function pickSC(list){const out=[],good=list.filter(x=>x.ok==='good'),nw=y=>!out.some(z=>z.p===y.p),/* 並び直した同じ人を 2つの場面の主役にしない */ord=['slip','ask','omai','drift','rep','mc','stall','n'],many=x=>x.oth&&x.oth.length&&!x.oth.some(o=>out.some(y=>y!==x&&y.p===o.p));for(const src of [good,list])for(const k of ord){if(out.length>=3)break;if(out.some(y=>y.k===k))continue;const x=src.find(y=>y.k===k&&nw(y));if(x)out.push(x)}
  for(const x of [...good.filter(nw),...list.filter(nw),...list]){if(out.length>=3)break;if(!out.includes(x)&&(nw(x)||!list.some(y=>nw(y))))out.push(x)}
  // 何人も同時に話しかけてきた場面を 1つは入れる（大変さが伝わるように）
  if(!out.some(many)){if(out.length>=3)out.pop();const mn=many,many2=y=>mn(y)&&nw(y);const x=good.find(y=>many2(y)&&y.oth.length>1)||good.find(many2)||list.find(many2)||[...good,...list].find(y=>!out.includes(y)&&nw(y));if(x)out.push(x)}
  // ほかの場面で もう出ている人は、連れの方から外す（同じ人が2回出ないように）
  const seen=new Set(out.map(x=>x.p));return out.sort((a,b)=>list.indexOf(a)-list.indexOf(b)).map(x=>({...x,oth:(x.oth||[]).filter(o=>!seen.has(o.p)&&seen.add(o.p))}))}
function clipPlan(){const sc=pickSC(G.sc),n=G.went.length,SC=3.1,TF=Math.min(3.3,1.7+n*.02),sco=!G.quit,TE=sco?3.1:2.7,im=p=>{const o=Q.spr.get(p);return o&&o.img};
  const uniq=[...new Set(G.went)],back=uniq.filter((x,i)=>i%Math.max(1,Math.floor(uniq.length/14))===0).slice(0,14).map(im).filter(Boolean);
  return{sc,SC,TF,TE,T:SC*sc.length+TF+TE,N:n,g:G,sco,back,went:G.went.slice(),flow:G.went.map(im)}}
// 「300人 お見送りしました」を 数字の前・数字・後ろ に分ける（どの言葉でも 数字を同じ場所に大きく出す）
// 札の印は 遊びの画面の物をそのまま絵にして使う。色も遊びの画面と同じ
const CKC={s:['#FFF1BF','#5C4300','#B07A00'],k:['#DCE9FF','#14305E','#2C5DB8'],n:['#FFDCCB','#5E2108','#C4501F'],l:['#D3F1DD','#0F4627','#24804B']},ICI={};
function iconImgs(){return Promise.all(['s','k','n','l','w'].map(k=>new Promise(res=>{if(ICI[k])return res();const v=k==='w'?'s':k,h=(k==='w'?WRY:CBTN0['skn l'.replace(' ','').indexOf(v)]).match(/<svg[\s\S]*?<\/svg>/)[0].replace('<svg','<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" color="'+CKC[v][2]+'"'),im=new Image();im.onload=()=>{ICI[k]=im;res()};im.onerror=()=>res();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(h)})))}
function endParts(P){const s=String(tr(`${P.N}人 お見送りしました`)),n=String(P.N),i=s.indexOf(n);if(i<0)return['',n,s,''];const af=s.slice(i+n.length),m=af.match(/^(\S+)(.*)$/);return[s.slice(0,i).trim(),n,(m?m[2]:af).trim(),m?m[1]:'']}/* 4つ目＝数字にすぐ続く「人」など。数字の横に小さく置く */
function fitT(c,t,w,fs,min,fam,wt){for(;fs>min;fs-=2){c.font=`${wt} ${fs}px ${fam}`;if(c.measureText(t).width<=w)break}c.font=`${wt} ${fs}px ${fam}`;return fs}
function drawClip(c,P,faces,t){t=Math.max(0,t);/* 描く合図の時刻は 測り始めより少し前になることがある */const W=720,H=1280,SH=768,mc=getComputedStyle(document.documentElement).getPropertyValue('--mc').trim()||'#E84C7A',mct=inkOf(mc),mce=getComputedStyle(document.documentElement).getPropertyValue('--mce').trim()||mc,mcn=getComputedStyle(document.documentElement).getPropertyValue('--mcn').trim()||mc;
  const fitA=(ls,w,fs,min,wt)=>Math.min(...ls.map(a=>fitT(c,a,w,fs,min,FT,wt)));const ink='#2B2540',F1='"Dela Gothic One","Zen Kaku Gothic New",sans-serif',F2='"Zen Kaku Gothic New","Hiragino Sans",sans-serif',FT=(DICT&&window.__FAM?window.__FAM+',':'')+F2,mcL=mixc(mc,'#ffffff',.72);
  const nS=P.sc.length,t1=P.SC*nS,t2=t1+P.TF;c.save();c.textAlign='center';c.textBaseline='middle';
  const hall=h=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#DCEBF7');g.addColorStop(.46,'#F4EEE6');g.addColorStop(.461,'#E9DFD2');g.addColorStop(1,'#F6F0E8');c.fillStyle=g;c.fillRect(0,0,W,h);c.fillStyle='rgba(255,255,255,.75)';for(let x=0;x<W;x+=144)c.fillRect(x,h*.12,130,h*.2)};
  const table=(y,h)=>{const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,'#fff');g.addColorStop(1,'#EDE6F0');c.fillStyle=g;c.fillRect(0,y,W,h);c.fillStyle=mce;c.fillRect(0,y,W,7)};
  if(t<t1){// ---- 遊んでいる画面
    const k=Math.floor(t/P.SC),x=P.sc[k],lt=t-k*P.SC,fc=faces[k],pr=1.45,hit=x.v&&lt>=pr;
    hall(SH);
    // 後ろの列
    for(let r=2;r>=0;r--){const h=[300,230,176][r],w=h*.7,y=[560,500,455][r],n=[5,6,8][r];for(let i=0;i<n;i++){const im=P.back[(i+r*5+k*3)%Math.max(1,P.back.length)];if(im)c.drawImage(im,(i+.5)*W/n-w/2+(r%2?20:-14),y-h+Math.sin(t*2+i*1.9+r)*3,w,h)}c.fillStyle='rgba(44,40,66,.92)';c.fillRect(0,y-h*.3,W,Math.max(4,h*.03));c.globalAlpha=.16;c.fillStyle='#F0EEF4';c.fillRect(0,0,W,y);c.globalAlpha=1}
    // 来た人
    const sad=hit&&x.ok==='bad',push=x.k==='stall'&&lt>1.7,out=eio((lt-2.45)/.6),ent=eo((lt+(k?.12:.6))/.5),fw=430,fh=614,px=W*(1.35-.8*ent)-Math.min(lt,2.4)*28-out*W*.95,hop=hit&&!sad?Math.abs(Math.sin(cl01((lt-pr-.1)/.5)*Math.PI*2))*34:0,step=Math.sin(lt*11)*4;
    const ox=j=>W*(1.35-.8*ent)+(j+1)*250-Math.min(lt,2.4)*28-out*330;if(x.oth)for(let j=x.oth.length-1;j>=0;j--){const o=x.oth[j];if(o.im)c.drawImage(o.im,ox(j)-fw/2*.94,716-fh*.94+Math.sin(lt*11+j*2+1)*4,fw*.94,fh*.94)}
    if(fc){c.save();c.translate(px,716-hop+step);c.rotate(sad?-.05:push?-.12*eo((lt-1.7)/.25):Math.sin(lt*5.5)*.015);c.drawImage(fc,-fw/2,-fh,fw,fh);c.restore()}
    table(676,92);
    // 吹き出し
    {const say2=hit&&x.fol&&lt>pr+.35,s=String(tr(say2?x.fol:x.say)),a=say2?lt-pr-.35:lt+(k?-.22:.5);if(a>0&&lt<2.62){c.font=`900 42px ${FT}`;const L=wrapT(c,s,560).slice(0,3),w=Math.max(...L.map(l=>c.measureText(l).width))+60,bh=L.length*56+34,p=.86+.14*eo(a/.18),bx=Math.max(24+w/2,Math.min(W-24-w/2,px)),by=Math.max(22,212-bh);c.save();c.globalAlpha=cl01(a/.08);c.translate(bx,by+bh);c.scale(p,p);c.fillStyle='rgba(43,37,64,.16)';rrect(c,-w/2+4,-bh+8,w,bh,30);c.fill();c.fillStyle='#fff';rrect(c,-w/2,-bh,w,bh,30);c.fill();c.fillStyle=ink;L.forEach((l,i)=>c.fillText(l,0,-bh+45+i*56));c.restore()}}
    // 推しの両手（返した瞬間に上がる）
    if(hit){const u=eo((lt-pr)/.16)*(1-eio((lt-pr-.75)/.25)),wv=Math.sin((lt-pr)*22)*.16;if(u>0){drawHand(c,120,SH+230-u*190,2.6,.05+wv,mc,0);drawHand(c,W-120,SH+230-u*190,2.6,-.05-wv,mc,1)}}
    // いっしょに話しかけてきている人の吹き出し（胸の高さに積む）
    if(x.oth&&lt<2.9)x.oth.forEach((o,j)=>{const a=lt-(k?.5:.1)-j*.28;if(a<=0)return;const s=String(tr(o.say));c.font=`900 34px ${FT}`;const l=wrapT(c,s,430)[0]===s?[s]:wrapT(c,s,430).slice(0,2),w=Math.max(...l.map(z=>c.measureText(z).width))+44,h=l.length*44+26,p=.86+.14*eo(a/.18),bx=Math.max(24+w/2,Math.min(W-20-w/2,ox(j))),by=466+j*92;c.save();c.globalAlpha=cl01(a/.08);c.translate(bx,by+h/2);c.scale(p,p);c.fillStyle='rgba(43,37,64,.16)';rrect(c,-w/2+3,-h/2+6,w,h,24);c.fill();c.fillStyle='#fff';rrect(c,-w/2,-h/2,w,h,24);c.fill();c.fillStyle=ink;l.forEach((z,i)=>c.fillText(z,0,(i-(l.length-1)/2)*44+1));c.restore()});
    // 下の枠
    c.fillStyle='#F6EEF4';c.fillRect(0,SH,W,H-SH);
    const lb=x.lab?x.lab.map(s=>[String(tr(s)),'']):[[x.q==='slip'?'苦笑':'笑顔',x.q==='slip'?'困ったように笑う':'にっこり返す'],['個別','その人だけへの言葉'],['ノリ','明るくノリよく返す'],['聞く','最後までうなずく']].map(a=>a.map(s=>String(tr(s)))),VI=['s','k','n','l'],sel=x.v?VI.indexOf(x.v):-1;
    const gone=x.v?eio((lt-pr-.3)/.18):eio((lt-1.7)/.18),cardA=(k?cl01((lt-.05)/.12):1)*(1-gone);
    const cell=i=>x.lab&&i===2?[22,1030,676,216]:[i%2?369:22,i<2?798:1030,329,216];
    if(cardA>0){c.globalAlpha=cardA;const fa=fitA(lb.map((l,i)=>i===2&&x.lab?'':l[0]),329-36,x.lab?50:48,26,900),fb=x.lab?0:fitA(lb.map(l=>l[1]),329-30,26,16,700);lb.forEach(([a,b],i)=>{const [cx,cy,cw,ch]=cell(i),on=i===sel&&lt>=pr,dy=on?6:0;c.fillStyle='rgba(40,30,60,.16)';rrect(c,cx,cy+10,cw,ch,28);c.fill();const K=CKC[VI[i]],ic=!x.lab&&ICI[x.q==='slip'&&i===0?'w':VI[i]];c.fillStyle=on?mixc(K[0],K[2],.3):K[0];rrect(c,cx,cy+dy,cw,ch,28);c.fill();if(ic)c.drawImage(ic,cx+cw/2-32,cy+dy+18,64,64);c.fillStyle=K[1];c.font=`900 ${fa}px ${FT}`;c.fillText(a,cx+cw/2,cy+dy+ch/2+(b?6:0));if(b){c.font=`700 ${fb}px ${FT}`;c.fillText(b,cx+cw/2,cy+dy+ch/2+58)}});c.globalAlpha=1}
    // 指（白い丸が寄って 押し込んで 輪が広がる）
    if(sel>=0&&lt>.95&&lt<pr+.42){const [cx,cy,cw,ch]=cell(sel),u=eo((lt-.95)/.38),fx=cx+cw/2+(1-u)*160,fy=cy+ch*.72+(1-u)*200,pq=lt>=pr?Math.max(0,1-(lt-pr)/.12):0,r=34-8*pq;c.globalAlpha=lt>pr+.25?cl01(1-(lt-pr-.25)/.15):1;if(lt>=pr){const q=cl01((lt-pr)/.38);c.strokeStyle=mce;c.lineWidth=8*(1-q)+1;c.beginPath();c.arc(fx,fy,34+80*eo(q),0,7);c.stroke()}c.fillStyle='rgba(43,37,64,.28)';c.beginPath();c.arc(fx+5,fy+8,r,0,7);c.fill();c.fillStyle='#fff';c.strokeStyle=ink;c.lineWidth=5;c.beginPath();c.arc(fx,fy,r,0,7);c.fill();c.stroke();c.globalAlpha=1}
    // 相手の反応（様子の文）
    {const a=cl01((lt-(x.v?pr+.45:1.9))/.12);if(a>0&&x.end){c.globalAlpha=a;c.fillStyle='#4A4460';c.font=`900 44px ${FT}`;const L=wrapT(c,String(tr(x.end)),620).slice(0,4);L.forEach((l,i)=>c.fillText(l,W/2,1020+(i-(L.length-1)/2)*66));c.globalAlpha=1}}
  }else{// ---- 来た順に全員が流れる → 締め
    const lt=t-t1,u=cl01(lt/P.TF),n=P.N,R=n<=8?1:n<=40?2:n<=120?3:5,per=Math.ceil(n/R),gap=n<=8?210:150,span=W*.62+(per-1)*gap+((n-1)%R)*30,ease=u*u*(3-2*u),fin=t>=t2;/* 点は 締めに入った瞬間に届いている物を出す。まだなら点なしで締め、届いた時に作り直す（showScore） */if(!fin)P.pl=0;else if(!P.pl){P.pl=1;P.pt=P.sco&&P.g.pt!=null?P.g.pt:null;P.miss=P.sco&&P.pt==null}
    let pass=0;const pos=i=>{const r=i%R,j=Math.floor(i/R);return[W*.86+j*gap+r*30-span*ease,r]};for(let i=0;i<n;i++)if(pos(i)[0]<W*.5)pass=i+1;if(fin)pass=n;
    const parts=endParts(P),et=t-t2;
    c.fillStyle=mc;c.fillRect(0,0,W,H);
    if(!fin){hall(H);for(let r=R-1;r>=0;r--){const h=n<=8?620:430-r*46,w=h*.7,y=1190-r*(n<=40?120:92);for(let i=r;i<n;i+=R){const [x]=pos(i);if(x<-w||x>W+w)continue;const im=P.flow[i];if(im)c.drawImage(im,x-w/2,y-h-Math.abs(Math.sin(lt*11+i*1.3))*12,w,h)}}table(1160,120)}
    // 数字は 流れている間から締めまで 同じ場所に置く。最後の人で弾む
    {const pu=fin?1+.2*Math.exp(-et*7)*Math.cos(et*16)*(et<.7?1:0):1,col=fin?mct:mcn;c.save();c.translate(W/2,400);c.scale(pu,pu);const uf=DICT?FT:F1,uw=DICT?900:400,un=parts[3];c.font=`${uw} 84px ${uf}`;const w2=un?c.measureText(un).width+14:0;fitT(c,String(pass),640-w2,230,120,F1,400);const w1=c.measureText(String(pass)).width,x0=-w2/2;const put=(s,x,y)=>{if(!fin){c.lineJoin='round';c.lineWidth=22;c.strokeStyle='#fff';c.strokeText(s,x,y)}c.fillStyle=col;c.fillText(s,x,y)};put(String(pass),x0,0);if(un){c.font=`${uw} 84px ${uf}`;put(un,x0+w1/2+w2/2+4,56)}c.restore();
      if(fin){const a=eo((et-.12)/.25);c.globalAlpha=cl01((et-.12)/.1);c.fillStyle=mct;if(parts[0]){fitT(c,parts[0],620,60,34,DICT?FT:F1,DICT?900:400);c.fillText(parts[0],W/2,215)}c.font=`${DICT?900:400} 58px ${DICT?FT:F1}`;fitT(c,parts[2],640,58,34,DICT?FT:F1,DICT?900:400);c.fillText(parts[2],W/2,590+(1-a)*30);c.globalAlpha=1}}
    // 点（人数の下に、人数より小さく）
    if(fin&&P.pt!=null&&et>.32){const a=eo((et-.32)/.25),uf=DICT?FT:F1,uw=DICT?900:400,n=String(P.pt),un=String(tr('点'));c.save();c.globalAlpha=cl01((et-.32)/.1);c.translate(W/2,722+(1-a)*30);c.fillStyle=mct;c.font=`${uw} 56px ${uf}`;const w2=c.measureText(un).width+10;c.font=`400 118px ${F1}`;const w1=c.measureText(n).width;c.fillText(n,-w2/2,0);c.font=`${uw} 56px ${uf}`;c.fillText(un,w1/2+5,26);c.restore()}
    // 見送る両手（振ってから止まる）
    if(fin&&et>.2){const hd=P.pt!=null?385:330/* 点を出す時は 札を下げる分だけ手も下げる */,u=eo((et-.2)/.35),wv=Math.sin(et*15)*.2*cl01((1.35-et)/.5);drawHand(c,175,H+hd-u*215,3.3,-.08+wv,mixc(mc,'#ffffff',.45),0);drawHand(c,W-175,H+hd-u*215,3.3,.08-wv,mixc(mc,'#ffffff',.45),1)}
    // 検索の言葉
    if(fin&&et>.55){const a=eo((et-.55)/.3),w=640,s=String(tr(CW));let L=[s],sf=fitT(c,s,w-150,48,24,FT,900);if(sf<40){c.font=`900 42px ${FT}`;L=wrapT(c,s,w-150);sf=42;if(L.length>2){sf=fitT(c,s,(w-150)*1.7,42,24,FT,900);L=wrapT(c,s,w-150).slice(0,3)}}const ph=L.length>1?34+L.length*29:62;/* 長い言葉は 字を小さくせず 2段にする */c.save();c.translate(W/2,(P.pt!=null?888+(ph-62)*.85:860-(ph-62))+(1-a)*60);c.globalAlpha=cl01((et-.55)/.1);c.fillStyle='#fff';rrect(c,-w/2,-ph,w,ph*2,62);c.fill();c.strokeStyle=ink;c.lineWidth=6;rrect(c,-w/2,-ph,w,ph*2,62);c.stroke();c.lineWidth=9;c.lineCap='round';c.beginPath();c.arc(-w/2+62,-5,19,0,7);c.moveTo(-w/2+77,11);c.lineTo(-w/2+91,25);c.stroke();c.fillStyle=ink;c.textAlign='left';c.font=`900 ${sf}px ${FT}`;L.forEach((l,i)=>c.fillText(l,-w/2+112,2+(i-(L.length-1)/2)*56));c.restore()}
  }
  c.restore()}
const CLIP={blob:null,type:'',busy:false,tok:0};
// 動画をつくれない端末：動画のボタンを引っ込めて、そう書く
function noClip(){CLIP.none=true;const st=$('#shst');st.textContent='この端末では動画をつくれません';st.hidden=false;shBtns()}
async function makeClip(){CLIP.none=false;const tok=++CLIP.tok,cv=$('#shcv'),st=$('#shst');CLIP.blob=null;shBtns();
  const types=['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'];
  const mt=window.MediaRecorder&&cv.captureStream?types.find(x=>MediaRecorder.isTypeSupported(x)):null;
  const P=clipPlan();const c=cv.getContext('2d');
  try{await Promise.all([document.fonts.load('400 54px "Dela Gothic One"','人 お見送りしました点0123456789'),...['900 40px','700 28px'].flatMap(w=>{const s=[CW,'笑顔苦笑個別ノリ聞くにっこり返す困ったように笑うその人だけへの言葉明るくノリよく返す最後までうなずく',...P.sc.flatMap(x=>[x.say,x.fol,x.end,...(x.lab||[])])],T=[...s,'笑顔','苦笑','個別','ノリ','聞く','にっこり返す','困ったように笑う','その人だけへの言葉','明るくノリよく返す','最後までうなずく'];return[document.fonts.load(w+' "Zen Kaku Gothic New"',s.join('')),...(DICT&&window.__FAM?[document.fonts.load(w+' '+window.__FAM,T.map(x=>String(tr(x||''))).join('')+endParts(P).join('')+tr('点'))]:[])]})])}catch(e){}
  const faces=await Promise.all([...P.sc.map(x=>faceImg(x.p)),iconImgs()]);
  await Promise.all(P.sc.flatMap(x=>[...(x.oth||[]).map(async o=>{o.im=await faceImg(o.p)})]));
  // 列の控えに絵が無い人（練習で来た人など）は ここで描く
  {const ms=[...new Set(P.went.filter((g,i)=>!P.flow[i]))],m=new Map();await Promise.all(ms.map(async g=>m.set(g,await faceImg(g.p))));P.flow=P.flow.map((im,i)=>im||m.get(P.went[i]));if(!P.back.length)P.back=[...m.values()].filter(Boolean)}if(tok!==CLIP.tok)return;CLIP.P=P;CLIP.faces=faces;
  const loop=t0=>new Promise(res=>{const f=now=>{if(tok!==CLIP.tok)return res(false);if(document.hidden)return res(false);const t=(now-t0)/1000;drawClip(c,P,faces,Math.min(t,P.T));if(t<P.T)requestAnimationFrame(f);else res(true)};requestAnimationFrame(f)});
  if(!mt){noClip();for(;;){if(!await loop(performance.now()))return}}
  st.hidden=true;CLIP.type=mt.split(';')[0];shBtns();const sbt=$('#share .shb');$('#shshare').style.removeProperty('--pg');$('#shsave').style.removeProperty('--pg');sbt.style.setProperty('--pg','0%');const pgT=performance.now(),pgI=setInterval(()=>{if(tok!==CLIP.tok||CLIP.blob||document.hidden){clearInterval(pgI);return}sbt.style.setProperty('--pg',Math.min(100,(performance.now()-pgT)/10/P.T).toFixed(0)+'%')},200);
  let rec,chunks=[],stream;try{stream=cv.captureStream(30);rec=new MediaRecorder(stream,{mimeType:mt,videoBitsPerSecond:5e6})}catch(e){noClip();return}
  rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};let recErr=false;rec.onerror=()=>{recErr=true};const stopped=new Promise(r=>rec.onstop=r);
  rec.start(250);const ok=await loop(performance.now());rec.stop();await stopped;stream.getTracks().forEach(x=>x.stop());
  if(tok!==CLIP.tok)return;if(!ok){st.hidden=true;CLIP.retry=true;return}
  const bl=new Blob(chunks,{type:mt.split(';')[0]});if(recErr||bl.size<1000){noClip();for(;;){if(!await loop(performance.now()))return}}
  CLIP.type=mt.split(';')[0];CLIP.blob=bl;st.hidden=true;shBtns();
  for(;;){if(!await loop(performance.now()))return}}
function clipFile(){return new File([CLIP.blob],'oshiten.'+(CLIP.type.includes('mp4')?'mp4':'webm'),{type:CLIP.type})}
const leadOf=()=>G.busted?'この部は 最後まで隠し通せなかった':['1部を バレずに やりきった','2部を バレずに やりきった','推し本人に 無事に体を返せた'][G.part-1];
function shareText(){if(G.quit){const l=String(tr(`${G.seen}人 お見送りしました`));return `${DICT&&DICT.__title?DICT.__title:document.title}\n${l}`}const ld=leadOf();/* ほかの言葉では 題名・結びの文・点を訳だけで書く（日本語の時は今までどおり） */const pt=G.pt==null?'':` ${G.pt}${tr('点')}`;/* 点がまだ無い時は 点を書かない */if(DICT&&DICT.__title)return `${DICT.__title}\n${tr(ld)}${pt}`;return `${document.title}\n${ld}${pt}`}
/* 訳の言葉では 札だけに効く印（?c=th など）を付ける。開いた人の画面の言葉は変えない */const shareURL=()=>(location.origin==='https://hop-up-tools.pages.dev'||location.origin==='https://hop-up.dev'?'https://hop-up-tools.pages.dev':location.origin)+'/oshiten/'+(['th','ko','tw','en'].includes(window.__LANG)?'?c='+window.__LANG:'');
// この端末で 動画を共有の画面に渡せるか。できない端末（PC など）では「動画を保存」を主役にして、つくっている間の進み具合もそこに出す
function canSh(){try{const t=(CLIP.type||'video/mp4');return !!(navigator.canShare&&navigator.canShare({files:[new File(['x'],'oshiten.'+(t.includes('mp4')?'mp4':'webm'),{type:t})]}))}catch(e){return false}}
function shBtns(){const has=!!CLIP.blob,can=canSh(),sv=$('#shsave');sv.classList.toggle('mn',!can&&!CLIP.none);sv.textContent=can||has||CLIP.none?'動画を保存':'動画をつくっています';$('#shshare').hidden=!can||CLIP.none;$('#shshare').disabled=!has;$('#shsave').disabled=!has;
  const sb=$('#shshare');sb.textContent=has||CLIP.none?'動画つきで投稿':'動画をつくっています';if(has){sb.style.setProperty('--pg','100%');sv.style.setProperty('--pg','100%')}}
function shareSetup(){$('#shshare').onclick=async()=>{if(!CLIP.blob)return;cnt('share');try{await navigator.share({files:[clipFile()],text:shareText()+'\n'+shareURL()})}catch(e){if(e&&e.name==='AbortError')return;const st=$('#shst');st.textContent='うまく開けませんでした 動画を保存して 投稿してください';st.hidden=false}};
  $('#shsave').onclick=()=>{if(!CLIP.blob)return;cnt('save');const u=URL.createObjectURL(CLIP.blob),a=document.createElement('a');a.href=u;a.download=clipFile().name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
  $('#shx').onclick=()=>{cnt('x');window.open('https://x.com/intent/tweet?text='+encodeURIComponent(shareText())+'&url='+encodeURIComponent(shareURL()),'_blank','noopener')};
  CLIP.retry=false;makeClip()}
function previewLoop(){const tok=++CLIP.tok,c=$('#shcv').getContext('2d');let t0=performance.now();const f=now=>{if(tok!==CLIP.tok||document.hidden)return;let t=(now-t0)/1000;if(t>CLIP.P.T){t0=now;t=0}drawClip(c,CLIP.P,CLIP.faces,t);requestAnimationFrame(f)};requestAnimationFrame(f)}
document.addEventListener('visibilitychange',()=>{if(document.hidden||$('#result').hidden)return;if(CLIP.retry){CLIP.retry=false;makeClip()}else if(CLIP.blob&&CLIP.P)previewLoop()});
// ---- 起動
bindTap($('#story'));bindTap($('#over'));
// 下の枠は返し方のボタンを出す場所だけにする。手を振るのは客の顔を押した時だけ（下の枠を押しても何も起きない）
// 指を置いたまま なぞっても 通った客に手を振れる（1回のなぞりで 同じ人には1回だけ）。誰にも当たらずに指を離した時だけ 空振りに数える
{const fanAt=e=>[...new Set(document.elementsFromPoint(e.clientX,e.clientY).map(x=>x.closest&&x.closest('.fan')).filter(Boolean))][0];let sw=null;
  const touch=e=>{const t=fanAt(e);if(t&&t._tap&&!sw.seen.has(t)){sw.seen.add(t);t._tap()}};
  $('#stage').addEventListener('pointerdown',e=>{if(PAUSED||!G||e.target.closest('button'))return;if(Q.cheerOK){waveTap(e);return}// 始まる前は 並んでいる客を押しても手を振れる
    sw={id:e.pointerId,seen:new Set()};touch(e)});
  addEventListener('pointermove',e=>{if(!sw||sw.id!==e.pointerId||PAUSED||!G||Q.cheerOK)return;touch(e)});
  const end=e=>{if(!sw||sw.id!==e.pointerId)return;const n=sw.seen.size;sw=null;if(!n)stray()};addEventListener('pointerup',end);addEventListener('pointercancel',end)}
// ボタンと話の枠は 指を離すまでに少し動いても 長く押しても 押したことにする（なぞる・長押しをする人でも進めるように）。結果の画面はスクロールするので除く
{let pd=null,clicked=0,eat=null;const tgt=e=>{const x=e.target.closest&&e.target.closest('button,#over,#story,#title');return x&&!x.closest('#result,#cards')?x:null};
  // こちらで押したことにした直後に 端末の方のタップが遅れて届いたら 捨てる（1回の操作で2回進まないように）
  addEventListener('click',e=>{if(eat&&e.isTrusted&&performance.now()-eat.t<500&&(eat.x===e.target||eat.x.contains(e.target))){eat=null;e.stopPropagation();e.preventDefault();return}clicked=performance.now()},true);
  addEventListener('pointerdown',e=>{const x=tgt(e);pd=x?{id:e.pointerId,x}:null},true);
  addEventListener('pointerup',e=>{if(!pd||pd.id!==e.pointerId)return;const x=pd.x,t0=performance.now();pd=null;const u=document.elementFromPoint(e.clientX,e.clientY);if(!u||!(x===u||x.contains(u)))return;
    setTimeout(()=>{if(clicked>=t0-5||!x.isConnected||x.disabled)return;eat={x,t:performance.now()};x.click()},90)},true);
  addEventListener('pointercancel',()=>{pd=null},true)}
$('#cards').addEventListener('pointerdown',e=>{const b=e.target.closest('button');const c=b&&G&&!PAUSED&&!$('#cards').classList.contains('arm')&&talkCur();if(c){try{navigator.vibrate&&navigator.vibrate(12)}catch(_){}OTO.play('btn');c.res(b.dataset.v);if(!c.e.staller){c.done=true;if(talkSel===c)talkSel=null;talkSync()}}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){setPause(true);OTO.rest()}else if(OTO.ac)OTO.wake()});addEventListener('pagehide',()=>setPause(true));
$('#pause').onclick=()=>setPause(false);
document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('gesturestart',e=>e.preventDefault());
// iPhone で素早く続けて押すと画面が拡大されるのを止める（ボタンと入力欄はそのまま押せるようにする）
{let lastT=0;document.addEventListener('touchend',e=>{const n=e.timeStamp;if(n-lastT<350&&!(e.target.closest&&e.target.closest('button,a,input,select,textarea,label'))){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))}lastT=n},{passive:false});document.addEventListener('dblclick',e=>e.preventDefault())}
$('#quit').onclick=e=>{const b=e.currentTarget;if(b.dataset.arm){clearTimeout(b._t);quitRun()}else{b.dataset.arm='1';b.textContent='もう一度押すとやめる';clearTimeout(b._t);b._t=setTimeout(()=>{delete b.dataset.arm;b.textContent='やめる'},2200)}};
// 遊んでいる間に「戻る」をされても サイトを出ずに題名の画面へ戻る（履歴に目印を1つだけ置く。題名の画面でもう一度戻れば 前のページへ出られる）
let HIST=false;function histPush(){if(HIST)return;try{history.pushState({oshiten:1},'');HIST=true}catch(e){}}
addEventListener('popstate',()=>{HIST=false;if(!$('#tndlg').hidden&&$('#title').hidden){window.__tnClose();histPush();return}/* 途中や結果の画面で開いた設定は、戻るで閉じるだけにする */if($('#title').hidden)title()});
$('#start').onclick=()=>{OTO.wake();runGame(TUNE.n)};$('#redo').onclick=()=>{OTO.wake();DAY=dayNew();runGame(TUNE.n)};  // 【設定 2026-11-29】人数は設定で選ぶ（「短いほうで遊ぶ」のボタンは設定の中へ移した）
{const m=gen(777,'bony');Object.assign(m,{female:1,old:0,bags:0,stubble:0,glasses:1,grx:1.6,gsw:1.7,top:'blazer',cloth:'#33383F',collarIn:1,inn:'#F4F0EA',short:0,print:0,h:166,exp:'neutral',grin:0,cA:.4,cB:.4,browTail:-.9,browAr:.5,hairT:'gen',hl:'chin',fr:'center',hv:9.2,hs:3,flip:0});
 $('#mgr').innerHTML=`<svg viewBox="37 4 126 180" aria-hidden="true">${person(m)}</svg>`}
$('#title').addEventListener('click',e=>{if(e.target.closest('button'))return;if(TM.playing())TM.skip()});
// タイトルの5人は 押すと口角が上がり、たまに 目を見開いて 頬を染めて 飛び上がる（Hop 2026-12-26）。4回に1回くらい。3回続けて出なかったら 次は必ず出す
// 5人は題名の字の後ろに居るので、押した場所と体の場所を比べて当てる。click ではなく pointerdown で受けるのは、続けて押した時の click には 押した場所が入っていない事があるため
{let miss=0;$('#title').addEventListener('pointerdown',e=>{if(e.button>0||TM.playing()||!$('#scat').classList.contains('show')||e.target.closest('button,a,select,input,label'))return;
 let el=null,near=1,up=26;for(const i of document.querySelectorAll('#scat i')){const b=i.getBoundingClientRect(),d=Math.max(Math.abs(e.clientX-b.left-b.width/2)/(b.width/2),Math.abs(e.clientY-b.top-b.height/2)/(b.height/2));if(d<=near){near=d;el=i;up=clamp(b.top/b.height*100+11,8,26)}}
 if(!el||el.classList.contains('r-good'))return;const joy=miss>=3||Math.random()<.25;miss=joy?0:miss+1;react(el,joy?'good':'mid');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('r-good','r-mid'),joy?1500:1200);
 const m=TUNE.mv;if(!joy||!m||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 // 跳ねるのは体の箱ごと。中の絵だけを動かすと 頭が箱の上で切れる。画面の上の端に近い人は 頭が切れない高さまでにする（up）
 const f=(y,x,s,o)=>({translate:`0 ${(y*m).toFixed(1)}%`,scale:`${1+x*m} ${1+s*m}`,offset:o});el.animate([f(0,0,0,0),f(3,.05,-.08,.1),f(-up,-.03,.05,.34),f(0,.05,-.06,.58),f(-up*.42,0,.02,.78),f(0,0,0,1)],{duration:640,easing:'ease-out'})})}
{const box=$('#mcpick'),d=$('#mcdlg'),all=$('#mcall'),inp=$('#mcin'),mk=(n,c,f)=>{const b=document.createElement('button');b.type='button';b.dataset.c=c;b.style.background=c;b.setAttribute('aria-label',n);b.onclick=e=>{e.stopPropagation();f(c)};return b};
 const put=c=>{store.set('oshiten_mcp','1');/* 自分で色を選んだ印 */if(MC!==c.toUpperCase()){setMC(c);prep()}};let was='',own=0;
 MCP.forEach(([n,c])=>box.appendChild(mk(n,c,put)));
 const m=document.createElement('button');m.type='button';m.id='mcmore';m.setAttribute('aria-label','ほかの色');m.setAttribute('aria-haspopup','dialog');m.innerHTML='<i aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M6 2v8M2 6h8" stroke="#2B2540" stroke-width="2" stroke-linecap="round"/></svg></i>';box.appendChild(m);
 const shut=()=>{if(d.hidden)return;d.hidden=true;$('#title').inert=false;if(own){own=0;prep()}m.focus({preventScroll:true})};
 m.onclick=e=>{e.stopPropagation();$('#title').inert=true;d.hidden=false;(all.querySelector('.on')||$('#mcx')).focus({preventScroll:true})};
 MCA.forEach(([n,c])=>all.appendChild(mk(n,c,c=>{own=0;put(c);shut()})));
 // 自分で作る色：端末の色えらびを出す。動かしている間も見た目に反映し、列の作り直しは決まった時だけ
 inp.addEventListener('input',()=>{own=1;store.set('oshiten_mcp','1');setMC(inp.value)});inp.addEventListener('change',()=>{own=0;store.set('oshiten_mcp','1');setMC(inp.value);prep()});
 $('#mcx').onclick=shut;$('#mcok').onclick=shut;d.onclick=e=>{if(e.target===d)shut()};
 d.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();shut()}else if(e.key==='Tab'){const f=[...d.querySelectorAll('button,input')],i=f.indexOf(document.activeElement);if(e.shiftKey?i<=0:i===f.length-1){e.preventDefault();f[e.shiftKey?f.length-1:0].focus()}}});
 const sv=store.get('oshiten_mc');setMC(/^#[0-9a-f]{6}$/i.test(sv||'')?sv:MCS[Math.floor(Math.random()*MCS.length)][1])}
// 自分のひとこと：設定の画面の「人数とひとこと」のタブの中で入れる。返し方のボタンは 遊びの中のボタンと同じ絵と名前を使う。
// 一言と返し方の両方を入れるまでは決められない（Hop 決定 2026-11-28）。一言が空なら「ひとこと無し」で決められる
const LN=(()=>{const i=$('#myline'),pk=$('#lnpick');let cur=null,on=()=>{};
 // ほかの人のゲームでも使ってよいか聞く（Hop 決定 2026-12-25）：確認の窓で「同意して送信する」を押した時だけ、窓に見せた文・返し方・言葉を受付係（/api/oshiten-line）へ送る。
 // 「送信しました」は、預かれたという返事を見た時だけ出す。送った印は この画面を開いている間だけ覚える（同じ文がもう一度届いても 倉庫では1行にまとまる）
 const sb=$('#lsbtn'),sd=$('#lsdlg'),sq=$('#lsq'),se=$('#lse'),sy=$('#lsok'),sn=$('#lsno'),tn=$('#tndlg'),sent=new Set();let ask=null,busy=false;
 const share=()=>{const t=lnClean(i.value),done=!!t&&sent.has(t+'|'+cur);sb.textContent=done?'送信しました ありがとうございます':'ひとことを提供する';sb.classList.toggle('done',done);sb.setAttribute('aria-disabled',done||!t||!cur?'true':'false')};
 const asleep=b=>{busy=b;[sy,sn].forEach(x=>x.setAttribute('aria-disabled',b?'true':'false'));sy.textContent=b?'送信しています':'同意して送信する'};
 const shut=()=>{if(busy)return;sd.hidden=true;tn.inert=false;ask=null;share();sb.focus({preventScroll:true})};
 sb.onclick=()=>{const t=lnClean(i.value);if(!t){i.focus();return}if(!cur){first().focus();return}if(sent.has(t+'|'+cur))return;
  ask={t,v:cur,l:LANG};sq.textContent=t;if(sq.firstChild)sq.firstChild.__tr=t;/* 本人の文は訳さない */se.textContent='';asleep(false);sd.hidden=false;tn.inert=true;$('#lsm').scrollTop=0;sn.focus({preventScroll:true})};
 const LSE={contact:'URL・連絡先・アカウント名と思われる文字が含まれるため 送信できません。「やめる」を押して ひとことを修正してください',long:'絵文字などが多すぎるため 送信できません。「やめる」を押して 数を減らしてください',many:'続けて送信できる件数を超えました。1時間ほど経ってから もう一度送信してください',full:'本日の受付件数を超えました。明日 もう一度送信してください',closed:'現在 ひとことの受け付けを休止しています',preview:'確認用のページのため 送信していません'};
 sy.onclick=async()=>{if(busy||!ask)return;asleep(true);se.textContent='';let r=null;const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),10000);
  try{const x=await fetch('/api/oshiten-line',{method:'POST',headers:{'Content-Type':'application/json'},signal:ac.signal,body:JSON.stringify(ask)});r=await x.json()}catch(_){}clearTimeout(tm);asleep(false);
  if(r&&r.ok===true){sent.add(ask.t+'|'+ask.v);shut()}else se.textContent=!r?'送信の完了を確認できませんでした。もう一度送信しても 1件として扱われます':LSE[r.reason]||'送信できませんでした。時間をおいて もう一度送信してください'};
 if(DICT){sn.textContent=tr('送るのをやめる');sn.firstChild.__tr=sn.textContent}/* 遊びの「やめる」（終える）と訳が違うので分ける */sn.onclick=shut;sd.onclick=e=>{if(e.target===sd)shut()};
 sd.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();shut()}else if(e.key==='Tab'){const f=[$('#lst a'),sn,sy],k=f.indexOf(document.activeElement);if(e.shiftKey?k<=0:k===2){e.preventDefault();f[e.shiftKey?2:0].focus()}}});
 ['click','pointerdown','pointerup','touchstart','touchend','keydown'].forEach(t=>sd.addEventListener(t,e=>e.stopPropagation()));
 const sync=()=>{pk.querySelectorAll('button').forEach(n=>{const s=n.dataset.v===cur;n.classList.toggle('on',s);n.setAttribute('aria-checked',s?'true':'false')});share();on()};
 document.querySelectorAll('#cards button').forEach(b=>{const n=document.createElement('button');n.type='button';n.dataset.v=b.dataset.v;n.setAttribute('role','radio');n.innerHTML=b.querySelector('.ci').outerHTML;n.appendChild(document.createTextNode(b.childNodes[1].textContent));n.onclick=()=>{cur=n.dataset.v;sync()};pk.appendChild(n)});
 const first=()=>pk.querySelector('button.on')||pk.querySelector('button');
 // 改行は入れさせず、Enter で 返し方へ移る（居場所を見失わせない）
 i.oninput=()=>{if(/[\r\n]/.test(i.value))i.value=i.value.replace(/[\r\n]+/g,' ');sync()};i.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();first().focus()}};
 $('#lnclr').onclick=()=>{i.value='';cur=null;sync();i.focus()};
 return{load(){const m=myLine();i.value=m?m.t:'';cur=m?m.v:null;sync()},has:()=>!!i.value,ok:()=>!lnClean(i.value)||!!cur,state:()=>lnClean(i.value)+'|'+(cur||''),first,save(){const t=lnClean(i.value),g=!!(t&&cur);store.set('oshiten_line',g?t:'');store.set('oshiten_linev',g?cur:'')},watch(f){on=f}}})();
// 結果の画面の「このツールを応援する」が押された回数も数える（ページを開いた時に1度だけ仕掛ける。何度遊んでも二重に数えない）
{const a=document.querySelector('#result .sup a[href*="ofuse.me"]');if(a)a.addEventListener('click',()=>cnt('ofuse'))}
// 【設定 2026-11-29】設定の画面：題名の画面・遊びの画面・結果の画面の右上の「設定」を押すと開く。タブは3つ（剥がしと動き／人数とひとこと／音）。
// 出口は一番下の「閉じる」（保存しない）と「保存する」。何も変えていない時だけ 外の暗い所を押しても閉じる（変えた後に 指が端に触れて黙って消えるのを防ぐ）。
// 見本は、遊びの画面の舞台（人の大きさ・歩く道のり・後ろの列・やめるボタン・吹き出し）を そのままの寸法と部品で作り、窓の幅に合わせて丸ごと縮めて見せている。
// 吹き出しの位置は 遊びの画面と同じ関数（bubPlace）で決めるので、頭への付き方・端での止まり方が本番と同じになる。窓が低い時は舞台の下の方が切れる。
// 見本だけの違い（Hop 2026-11-29）: 「やめる」ボタンは出さない（何をやめるのか分からないため）。セリフは 顔が全部入って 吹き出しを頭のほぼ真上に置ける所まで来てから出す（本番は寄り始めて0.23秒後。顔は半分入った所で、吹き出しは右端に寄せられて頭の左にずれる）。
// 話しかけてきた人には 見本の中では 返したことにして、返した後の去り方（吹き出しが消えて 0.85秒で出ていく）を見せる。返すのは セリフを頭の真上に置けなくなる左端の手前（最短でもセリフが出て1.2秒後）。返さないまま左端まで流れる形だと セリフが置き去りに見えるため
// 見本は押すと止まり、もう一度押すと動く。スマホ本体が「動きを減らす」の時は 止めた状態で開く
{const d=$('#tndlg'),bx=d.querySelector('.bx'),sp=$('#tnsp'),mv=$('#tnmv'),so=$('#tnspo'),mo=$('#tnmvo'),tb=$('#stbtn'),nr=$('#tnnr'),no=$('#tnno'),pv=$('#tnpv'),pp=pv.querySelector('.pp'),st=$('#tnst'),cv=$('#tnq'),bub=$('#tnbub'),ok=$('#tnok'),hint=$('#tnhint'),why1=$('#tnwhy1'),why2=$('#tnwhy2'),why2w=$('#tnwhy2w'),clr=$('#lnclr'),tabs=[...d.querySelectorAll('[role=tab]')],pans=[...d.querySelectorAll('[role=tabpanel]')];
 let pvTok=0,pvRun=null,curN=300,pvK=1,bubT=0,curTab=0,snap='',pvP=false;const walks=new Set();
 let op=tb,keepQ=null;const inRun=()=>!$('#main').hidden,onT=()=>!$('#title').hidden,nap=ms=>new Promise(r=>setTimeout(r,ms));  // op＝開くのに押したボタン。nap＝見本の待ち（遊びを止めている間も 見本は動かすので sleep は使わない）
 const state=()=>[sp.value,mv.value,nr.value,LN.state(),...sws.map(([e])=>e.value)].join('/'),dirty=()=>state()!==snap;
 // 一言だけ入れて 返し方を選んでいない間は決められない。理由と 直す場所を「保存する」の上に出し、押すとそこへ連れて行く。タブにも印を付ける
 const can=$('#tncan'),sws=[[$('#tnbgm'),'b','oshiten_vb'],[$('#tnse'),'s','oshiten_vs'],[$('#tnzw'),'z','oshiten_vz']],swTx=()=>sws.forEach(([e])=>{$('#'+e.id+'o').textContent=e.value}),mark=()=>{const dz=dirty();can.textContent=dz?'保存せずに閉じる':'閉じる';can.classList.toggle('lg',dz)};
 const need=()=>{mark();const g=LN.ok();ok.setAttribute('aria-disabled',g?'false':'true');tabs[1].classList.toggle('need',!g);tabs[1].setAttribute('aria-label',g?'人数とひとこと':'人数とひとこと（返し方を選んでいません）');clr.hidden=!LN.has();hint.hidden=!g;why1.hidden=g;why2w.classList.toggle('on',!g);const t=g?'':'ひとことに合う返し方を選ぶと 保存できます';if(why2.textContent!==t)why2.textContent=t;why2.tabIndex=g?-1:0};
 const tab=k=>{curTab=k;tabs.forEach((t,i)=>{const on=i===k;t.setAttribute('aria-selected',on?'true':'false');t.tabIndex=on?0:-1;pans[i].classList.toggle('off',!on);pans[i].setAttribute('aria-hidden',on?'false':'true')});need()};
 tabs.forEach((t,i)=>{t.onclick=()=>tab(i);t.onkeydown=e=>{const n=tabs.length,j=e.key==='ArrowRight'?(i+1)%n:e.key==='ArrowLeft'?(i+n-1)%n:e.key==='Home'?0:e.key==='End'?n-1:-1;if(j>=0){e.preventDefault();tab(j);tabs[j].focus()}}});
 const fix=()=>{tab(1);LN.first().focus()};why1.onclick=fix;why2.onclick=fix;
 const syncN=()=>{curN=+nr.value;const t=curN+'枚'+(curN===300?'（ふつう）':'');no.textContent=t;nr.setAttribute('aria-valuetext',t);mark()};nr.oninput=syncN;
 LN.watch(need);
 // スライダーの今の値を 見本にすぐ映す（保存はまだしない）。歩いている途中の人の速さも変える
 const live=()=>{so.textContent=sp.value+'%';mo.textContent=mv.value+'%';sp.setAttribute('aria-valuetext',sp.value+'%');mv.setAttribute('aria-valuetext',mv.value+'%');
  TUNE.sp=sp.value/100;TUNE.mv=mv.value/100;document.documentElement.style.setProperty('--mv',String(TUNE.mv));
  for(const a of walks){try{a.playbackRate=TUNE.sp/a._sp0}catch(_){}}document.querySelectorAll('#tnst .stp').forEach(x=>x.style.setProperty('--sp',(x._sp0/TUNE.sp).toFixed(2)+'s'));mark()};
 const cad=el=>{const q=el.querySelector('.stp');if(q){q._sp0=parseFloat(q.style.getPropertyValue('--sp'))*TUNE.sp;q.style.setProperty('--sp',(q._sp0/TUNE.sp).toFixed(2)+'s')}};  // 足踏みの速さを 今の剥がしに合わせる
 const bubOn=(el,t)=>{const k=++bubT;bubDrop();phr(bub,t);bub.classList.remove('pop');void bub.offsetWidth;bub.classList.add('show','pop');const f=()=>{if(k!==bubT||!el.isConnected)return;bubPlace(bub,el,{st,q:null,k:pvK});requestAnimationFrame(f)};f()},bubOff=()=>{bubT++;bub.classList.remove('show')};
 // 見本を止める／動かす：歩いている人・足踏み・列の揺れを その場で止める
 const pause=p=>{pvP=p;pv.setAttribute('aria-label',p?'見本を動かす':'見本を止める');pp.textContent=p?'見本を動かす':'見本を止める';st.classList.toggle('held',p);Q.hold=p?performance.now()/1000:0;for(const a of walks){try{p?a.pause():a.play()}catch(_){}}};
 pv.onclick=()=>pause(!pvP);pv.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pause(!pvP)}};
 const idle=async tok=>{while(pvP&&tok===pvTok)await nap(150);const sd=st.querySelectorAll('.fan.seed');if(sd.length&&tok===pvTok){bubOff();sd.forEach(e=>e.remove())}},frame=()=>new Promise(r=>requestAnimationFrame(r));
 // 頭の位置（舞台の左端から px）。吹き出しは窓の端から12px内側に寄せられる。頭が端から42pxより内側にいれば、どんな長さのセリフでも 頭は吹き出しの真下にある。その間だけセリフを出す
 const headX=(a,hd)=>at(a)/100*st.offsetWidth+hd.dx;
 // 止めている間は数えない待ち方（返すまでの間合い）
 // 歩く動きは translate で動かす（left だと1コマごとに画面の計算し直しが要り、裏が忙しいと止まって見える）。位置は 舞台の幅に対する割合（%）で持つ
 const go=(el,from,to,ms,ease)=>{const W=st.offsetWidth;el.style.left='0';el.style.translate='';const a=el.animate([{translate:(from/100*W).toFixed(1)+'px 0'},{translate:(to/100*W).toFixed(1)+'px 0'}],{duration:ms,easing:ease||'linear',fill:'both'});a._f=from;a._t=to;a._sp0=TUNE.sp;walks.add(a);return a};
 const at=a=>{const p=a.effect.getComputedTiming().progress;return a._f+(a._t-a._f)*(p==null?1:p)};
 // 見本の人を出す。軽く動くと分かるまでは、先に作ってある列の人の絵を写して使う（部品から組み立てると 遅い端末で1人に0.5秒ほどかかる）。絵がまだ無い人と 服が替わった人は 部品から組み立てる
 const man=g=>{const o=Q.spr.get(g.per);let el;if(st.classList.contains('lite')&&o&&o.img&&!g.alt){el=document.createElement('div');el.className='fan pic';const b=document.createElement('div');b.className='stp';b.style.cssText=`--sp:${((.46+Math.random()*.16)/TUNE.sp).toFixed(2)}s;animation-delay:-${Math.random().toFixed(2)}s`;const c=document.createElement('canvas');c.width=o.img.width;c.height=o.img.height;c.getContext('2d').drawImage(o.img,0,0);b.appendChild(c);el.appendChild(b);el._pic=1}else{el=spawn(g);el.classList.remove('mcp','acc')}
  st.insertBefore(el,st.querySelector('.tb'));cad(el);return el};
 // 頭が 体の置き場所からどれだけずれているか（px）と 頭のてっぺんの高さ。1回だけ測る。絵を写した人は、小さく縮めた絵の一番上の点から出す
 const topOf=c=>{const W=25,H=60,q=document.createElement('canvas');q.width=W;q.height=H;const x=q.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0,W,H);const d=x.getImageData(0,0,W,H).data;for(let i=3;i<d.length;i+=4)if(d[i]>90)return Math.floor((i>>2)/W)/H;return .2};
 const headOf=(el,a)=>{if(el._pic){const c=el.querySelector('canvas');let y=0,e=c;while(e&&e!==st){y+=e.offsetTop;e=e.offsetParent}return{dx:0,y:y+c.offsetHeight*topOf(c)}}
  const h=headXY(el,{st,q:null,k:pvK});return h?{dx:h.x-at(a)/100*st.offsetWidth,y:h.y}:null};
 // 歩いている人の吹き出し：頭に付いて行く道のりを先に決めて、人と同じ時計で動かす
 let bubA=null;const bubDrop=()=>{if(bubA){walks.delete(bubA);bubA.cancel();bubA=null}};
 const bubRide=(a,hd,t)=>{++bubT;bubDrop();phr(bub,t);const W=st.offsetWidth,w=bub.offsetWidth,h=bub.offsetHeight,hi=W-12-w,x0=at(a)/100*W+hd.dx-w/2,x1=a._t/100*W+hd.dx-w/2,cl=x=>Math.min(Math.max(12,x),hi),ks=[0,1];
  for(const e of [hi,12]){const o=(x0-e)/(x0-x1);if(o>0&&o<1)ks.push(o)}ks.sort((x,y)=>x-y);
  bub.style.left='0';bub.style.top=Math.max(8,hd.y+BUB_OVER-h).toFixed(1)+'px';const tm=a.effect.getComputedTiming();
  bubA=bub.animate(ks.map(o=>({translate:cl(x0+(x1-x0)*o).toFixed(1)+'px 0',offset:o})),{duration:Math.max(1,tm.duration*(1-(tm.progress||0))),fill:'both'});bubA._sp0=a._sp0;bubA.playbackRate=a.playbackRate;walks.add(bubA);
  bub.classList.remove('pop');void bub.offsetWidth;bub.classList.add('show','pop')};
 const played=async(ms,tok)=>{let t=0,p=performance.now();while(t<ms&&tok===pvTok){await frame();const n=performance.now();if(!pvP)t+=Math.min(100,n-p);p=n}};
 // 設定を開いている間、後ろの題名の画面を触れなくする（quietBack）。画面ごと inert にすると 顔の絵の千個ほどの部品まで計算し直しになって遅いので、押せる物の塊にだけ掛ける
 const quietBack=on=>{if(!onT()){for(const e of [...$('#result').children,...['#tools','#stbtnr','#ctl','#over'].map(x=>$(x))])e.inert=on;return}for(const e of $('#title').children){if(e.id==='fitbox'){if(on)e.setAttribute('aria-hidden','true');else e.removeAttribute('aria-hidden')}else e.inert=on}};
 // 後ろの絵の動きと 列の人の絵づくりを休ませる。絵づくりは 見本の人が描かれたら すぐ再開する
 const quiet=on=>{$('#scat').getAnimations({subtree:true}).forEach(a=>{try{if(!a.effect.target.matches('#scat i'))return;on?a.pause():a.play()}catch(_){}});wake(on)},wake=on=>{spWait=on;if(!on)spNext()};
 // 見本の窓の大きさ：幅はタブの幅いっぱい。高さは 画面に収まる分だけ（足りない時は舞台の下が切れる）。2つのタブは同じ高さにそろえるので、もう片方のタブが高い分は見本に使える
 const pvSize=()=>{const app=$('#app'),W=app.clientWidth,H=app.clientHeight*.6;pv.style.height='0px';const k=pvK=pv.clientWidth/W,hh=p=>{const c=p.children;return c.length?c[c.length-1].getBoundingClientRect().bottom-p.getBoundingClientRect().top:0},h1=hh(pans[0]),h2=hh(pans[1]),room=d.clientHeight-parseFloat(getComputedStyle(d).paddingTop)-18-(bx.scrollHeight-Math.max(h1,h2))-h1;
  st.style.width=W+'px';st.style.height=H+'px';st.style.transform='scale('+k+')';pv.style.height=Math.round(Math.max(120,Math.min(H*k,room,280)))+'px'};
 const pvStart=()=>{const tok=++pvTok;
  const run=(PRE&&PRE.run)||(!onT()&&G&&G.run)||(pvRun=pvRun||buildRun(100,20261129));setLine(run,-1);queueOn(cv);
  if(pvP){const ge=run.seq.find(x=>isEng(x)&&!String(x.eng.say).startsWith('（')),gf=run.seq.find(x=>!x.eng);
   if(gf){const el=spawn(gf);el.classList.remove('mcp','acc');el.classList.add('seed');el.style.left='14%';st.insertBefore(el,st.querySelector('.tb'))}
   if(ge){const el=spawn(ge);el.classList.remove('mcp','acc');el.classList.add('cling','seed','on');el.style.left='58%';st.insertBefore(el,st.querySelector('.tb'));bubOn(el,ge.eng.say)}}
  const engs=run.seq.filter(x=>isEng(x)&&!x.eng.staller&&!x.eng.first);let ek=0;
  // 列を最初から並べ直す時は 滑らせずに その場に置く（全員が両端から流れ込む動きを見せない）
  const again=()=>{setLine(run,-1);for(const o of Q.ppl.values())o.x=null;Q.fresh=true};
  (async()=>{let i=0,since=9,first=true;const gap=gapMaker(7);await idle(tok);if(tok!==pvTok)return;
   // 開いた時に お客さんがもう歩いている途中の形で始める（右の外から入ってくるのを待たせない）。1人目は左寄りを通り過ぎる所、話しかけてくる人は右寄りから
   {const g=run.seq[i++],el=man(g);
    const a=go(el,112,-42,1900/TUNE.sp);a.currentTime=1900/TUNE.sp*.56;a.finished.then(()=>{walks.delete(a);el.remove()},()=>{walks.delete(a)})}
   while(tok===pvTok){await idle(tok);if(tok!==pvTok)break;
    // 見本では 話しかけてくる人を 3人に1人の割合で出す（本番は 始めの3分の1が3割、そのあと5割、最後は全員。セリフを読む参考になるように）。
    // 列は必ず1人ずつ進める（まとめて飛ばすと 後ろの列が数人ぶん一度に詰まって 大きく滑る）。話さない人が2人続いたら、次に列から出てきた人に 話しかけてくる人のセリフと歩き方を借りて言わせる
    const g=run.seq[i];setLine(run,i);
    const te=isEng(g)?g.eng:since>=2&&engs.length?engs[ek++%engs.length].eng:null;
    if(te){if(document.hidden){await nap(400);continue}since=0;
     const e=te,el=man(g);el.classList.add('cling');
     const a=go(el,112,-6,(e.approach+e.windowMs)/TUNE.sp);
     if(first){first=false;a.currentTime=(e.approach+e.windowMs)/TUNE.sp*.24}else await nap(230/TUNE.sp);await idle(tok);if(tok!==pvTok)break;const hd=headOf(el,a)||{dx:0,y:60};while(tok===pvTok&&el.isConnected&&headX(a,hd)>st.offsetWidth-42)await frame();if(tok!==pvTok)break;
     if(!String(e.say).startsWith('（'))el.classList.add('on');bubRide(a,hd,e.say);
     // セリフは 頭が吹き出しの真下にいる間（窓の右端の内側42px から 左端の内側42px まで）出しておく。読む時間の参考になるように。左端まで来たら 返したことにして消す
     await Promise.race([played(600,tok).then(async()=>{while(tok===pvTok&&el.isConnected&&headX(a,hd)>=42)await frame()}),a.finished.catch(()=>{})]);if(tok!==pvTok)break;
     bubOff();el.classList.remove('on','cling');const b=go(el,at(a),-46,(e.pace==='fast'?550:850)/TUNE.sp,'ease-in');walks.delete(a);try{a.cancel()}catch(_){}
     if(pvP)try{b.pause()}catch(_){}b.finished.then(()=>{walks.delete(b);el.remove()},()=>{walks.delete(b)});
     await nap(350/TUNE.sp);if(++i>=run.N-1){i=0;again()}continue}
    since++;if(!document.hidden&&st.querySelectorAll('.fan').length<6){const el=man(g);
     const a=go(el,112,-42,(g.walk||1900)/TUNE.sp);a.finished.then(()=>{walks.delete(a);el.remove()},()=>{walks.delete(a)})}
    await nap((g.tight?1300:gap(false))/TUNE.sp);if(++i>=run.N-1){i=0;again()}}})()};
 const pvStop=()=>{pvTok++;for(const a of walks){try{a.cancel()}catch(_){}}walks.clear();bubA=null;st.querySelectorAll('.fan').forEach(e=>e.remove());bubOff();Q.hold=0;st.classList.remove('held');queueOff();quiet(false);if(keepQ){const k=keepQ;keepQ=null;Object.assign(Q,k,{on:false});if(k.on)queueOn(k.cv)}};
 // 開いている間は 後ろの題名の画面を 触れない・読まれない状態にする（キーボードで後ろへ出て、設定が開いたまま遊びが始まるのを防ぐ）
 const close=()=>{d.hidden=true;OTO.hush();quietBack(false);pvStop();tuneLoad();if(TNRUN){SPEED=(window.__speed||1)*TUNE.sp*PSP[G.part||1];/* 剥がしの速さは 次に歩き出す人から */TNRUN=false;setPause(false)}op.focus()};window.__tnClose=()=>close();
 const save=()=>{if(!LN.ok()){fix();return}const chg=curN!==TUNE.n;store.set('oshiten_sp',String(sp.value/100));store.set('oshiten_mv',String(mv.value/100));store.set('oshiten_n',String(curN));sws.forEach(([e,,k])=>store.set(k,e.value));LN.save();const t=onT();close();if(chg&&t)prep()};  // 人数を変えたら 題名の画面の下ごしらえを作り直す
 // 続けて押している指（「とばす」の連打など）では開かない：直前の押しから0.45秒たっていない押しは無視する。キーボードで開く時は関係ない
 let pdA=0,pdB=0;addEventListener('pointerdown',()=>{pdA=pdB;pdB=performance.now()},true);
 // 途中で開いた時：遊びを止め、列の並びを取っておく（見本が同じ入れ物を使うため）。見本には 今の回の人を出す。手を振る連打のすぐ後でも開けるように、続けて押した時の見張りはタイトルだけ
 const opened=(ev,b)=>{if(onT()&&ev&&ev.detail&&pdB-pdA<450)return;op=b;if(inRun()){TNRUN=true;setPause(true)}if(!onT()){keepQ={...Q};Q.ppl=new Map();Q.order=[];Q.reseat=0}$('#tnnx').hidden=!inRun();tuneLoad();sp.value=Math.round(TUNE.sp*10)*10;mv.value=Math.round(TUNE.mv*10)*10;nr.value=TUNE.n;syncN();sws.forEach(([e,k])=>{e.value=OTO.lvl(k)});swTx();LN.load();tab(0);d.hidden=false;bx.scrollTop=0;live();snap=state();mark();pause(matchMedia('(prefers-reduced-motion: reduce)').matches);pvSize();quietBack(true);quiet(true);if(TM.playing())TM.skip();tabs[0].focus();
  // 窓を先に画面へ出し、重い準備（見本の人と列を並べる）はその次に回す。閉じた後や開き直した後は、前の分を始めない
  const k=++pvTok;requestAnimationFrame(()=>setTimeout(()=>{if(d.hidden||k!==pvTok)return;st.classList.add('lite');pvStart();const t=pvTok;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(t!==pvTok)return;wake(false);
    // 1秒に描けた枚数を数え、軽く動く端末でだけ まばたき・口・体の細かい動きを出す
    let n=0;const a=performance.now(),c=()=>{if(t!==pvTok)return;n++;if(performance.now()-a<1000)requestAnimationFrame(c);else if(n>=45)st.classList.remove('lite')};requestAnimationFrame(c)}))},0))};
 tb.onclick=ev=>opened(ev,tb);for(const [q,n] of [['#stbtnr',1],['#stbtne',2]]){const b=$(q);b.append(...[...tb.children].slice(0,n).map(x=>x.cloneNode(true)));b.onclick=ev=>opened(ev,b)}
 // 窓の組み立ては1回目だけ重い（遅い端末で0.2秒ほど）。設定ボタンが出る前に、見えない形で1回だけ組み立てておく
 window.__tnWarm=()=>{window.__tnWarm=null;if(!d.hidden)return;d.classList.add('warm');void d.offsetWidth;d.classList.remove('warm')};
 // 動かしている間は大きさだけを変え、指を離した時（キーなら1段ごと）に試しの音を鳴らす。スマホは指を離した時でないと音の装置が動き出さない
 sws.forEach(([e,k])=>{e.oninput=()=>{OTO.vol(k,+e.value);swTx();mark()};e.onchange=()=>OTO.hear(k)});
 sp.oninput=live;mv.oninput=live;ok.onclick=save;can.onclick=close;
 $('#tnclr').onclick=()=>{sp.value=100;mv.value=100;live()};  // 剥がしと動きを ふつうに戻す（閉じない。保存は「保存する」で）
 addEventListener('resize',()=>{if(!d.hidden)pvSize()});addEventListener('storage',()=>{if(d.hidden)tuneLoad()});
 d.addEventListener('click',e=>{if(e.target===d&&!dirty())close()});d.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229){if(dirty())can.focus();else close()}});  // 変換中の Esc では閉じない。変えた後の Esc は 黙って捨てずに「保存せずに閉じる」へ移る
 ['click','pointerdown','pointerup','touchstart','touchend','keydown'].forEach(t=>[tb,d].forEach(x=>x.addEventListener(t,e=>e.stopPropagation())))}
$('#again').onclick=()=>{title.force=true;title()};
trInit();
title();

})();

