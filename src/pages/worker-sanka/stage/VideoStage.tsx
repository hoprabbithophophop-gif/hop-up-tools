/**
 * 動画を流す役（土台が持つ）。答える役とは別の部品にしてある。
 *
 * こちらの仕組みからは再生を始めない（公式の視聴回数に入る形を守るため）。
 * 動画を読み込んで曲の少し前に頭を合わせておくだけで、始めるのは遊ぶ人が押す YouTube の ▶。
 * 使うのは「読み込むだけ」（cue）と「止める」と「秒を読む」だけ。再生・頭出し再生・秒の移動は呼ばない。
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import YouTubePlayer, { type YouTubePlayerApi } from "../../hi-tension/components/YouTubePlayer";
import { PAUSE_PLAYERS_EVENT } from "../../../lib/pageWave";
import { VIDEO } from "./song";

export type VideoClock = {
  /** 今の動画の秒。読めない時は null */
  getSec: () => number | null;
  isPlaying: () => boolean;
  /** 曲の少し前に頭を合わせ直す（再生はしない。もう一度遊ぶ時に使う） */
  recue: () => void;
};

type Props = {
  /** YouTube のプレーヤーの状態が変わった時（1=再生中, 2=一時停止, 3=読み込み中, 0=終わり, 5=頭合わせ済み） */
  onStateChange?: (state: number) => void;
};

const VideoStage = forwardRef<VideoClock, Props>(function VideoStage({ onStateChange }, ref) {
  const playerRef = useRef<YouTubePlayerApi>(null);
  const readyRef = useRef(false);

  const cue = () => {
    playerRef.current?.cueVideo(VIDEO.videoId, { startSeconds: VIDEO.cueFromSec, endSeconds: VIDEO.songEndSec });
  };

  useImperativeHandle(ref, () => ({
    getSec: () => {
      if (!readyRef.current) return null;
      const t = playerRef.current?.getCurrentTime();
      return typeof t === "number" && Number.isFinite(t) ? t : null;
    },
    isPlaying: () => playerRef.current?.isPlaying() ?? false,
    recue: cue,
  }), []);

  // ページ移動の波でページが隠れる時は止める（見えないプレーヤーから音だけ鳴らさない）
  useEffect(() => {
    const pause = () => playerRef.current?.pause();
    window.addEventListener(PAUSE_PLAYERS_EVENT, pause);
    return () => window.removeEventListener(PAUSE_PLAYERS_EVENT, pause);
  }, []);

  return (
    <YouTubePlayer
      ref={playerRef}
      videoId={VIDEO.videoId}
      startCover={false}
      loadingCover={false}
      minHeight={200}
      onReady={() => {
        readyRef.current = true;
        cue();
      }}
      onEnded={() => {}}
      onPlayerStateChange={onStateChange}
    />
  );
});

export default VideoStage;
