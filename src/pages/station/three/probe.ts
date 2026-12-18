// 立体を描ける端末かどうかを、three.js を読む前に確かめる（読めない端末に約170KBを読ませて捨てないため）。
// 確かめに使った描画の文脈は、そのまま three.js に渡して使う（文脈を作るのは重いので、2回作らない）。
// three.js は WebGL2 が無いと動かない。描く部品（GPU）を使わず計算だけで描く仕組みは、1コマに0.4秒ほどかかり画面が固まるので使わない
let usable: boolean | null = null;

export const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** キャンバスに立体用の文脈を作る。描けない端末なら null（その後はもう試さない） */
export function createStageContext(canvas: HTMLCanvasElement, antialias: boolean): WebGL2RenderingContext | null {
  if (usable === false) return null;
  let gl: WebGL2RenderingContext | null = null;
  try {
    // three.js が自分で作る時と同じ設定（alpha は軽い段で描画面を写し取る時のため）。大きく遅くなる端末では作らない
    gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias,
      depth: true,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: true,
    });
    if (gl?.isContextLost()) gl = null;
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      if (SOFTWARE_RENDERER.test(name)) {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        gl = null;
      }
    }
  } catch {
    gl = null;
  }
  // 1回目で描けなかった端末は、2回目以降も試さない（作り直しの時に描けなかったのは、その時だけの失敗として扱う）
  if (usable === null) usable = !!gl;
  return gl;
}
