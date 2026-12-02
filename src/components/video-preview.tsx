"use client";
import { Player } from "@remotion/player";
import { FinalVideo } from "@/remotion/FinalVideo";
import { FPS, type FinalVideoProps } from "@/lib/final-props";

export default function VideoPreview({ props, autoPlay = false, className = "" }: { props: FinalVideoProps; autoPlay?: boolean; className?: string }) {
  const vertical = props.ratio === "9:16";
  return <div className={`video-preview ${vertical ? "is-vertical" : "is-wide"} ${className}`}>
    <Player component={FinalVideo} inputProps={props} durationInFrames={Math.max(1, props.durationInFrames)} fps={FPS}
      compositionWidth={vertical ? 1080 : 1920} compositionHeight={vertical ? 1920 : 1080}
      style={{ width: "100%", aspectRatio: vertical ? "9 / 16" : "16 / 9" }} controls autoPlay={autoPlay} loop clickToPlay />
  </div>;
}
