import { Audio } from "@remotion/media";
import { AbsoluteFill, Img, Sequence, useVideoConfig } from "remotion";
import { TRANSITION_FRAMES, type FinalVideoProps } from "../lib/final-props";
import { Captions } from "./parts/Captions";
import { CutAccents, Finish } from "./parts/Overlay";
import { Emphasis } from "./parts/Emphasis";
import { Intro, Watermark } from "./parts/Intro";
import { resolveSrc } from "./parts/shared";
import { ShotLayer } from "./parts/ShotLayer";
import { EndCard, OpeningHook } from "./parts/Titles";
import { normalizeNarrationVolume } from "../lib/audio-volume";

/** BGM gain: full between lines, ducked under speech, with short ramps so it breathes rather than pumps. */
export function duckedVolume(t: number, speech: [number, number][], base: number, total: number) {
  let distance = Infinity;
  for (const [s, e] of speech) { if (t >= s && t <= e) { distance = 0; break; } distance = Math.min(distance, t < s ? s - t : t - e); }
  const duck = .4 + .6 * Math.min(1, distance / .35);
  const fade = Math.min(1, t / 1, Math.max(0, (total - t) / 1.5));
  return base * duck * fade;
}

export function FinalVideo(props: FinalVideoProps) {
  const { fps, durationInFrames } = useVideoConfig();
  const speechEnd = durationInFrames - props.endCardFrames;
  const pack = props.pack, transitionFrames = props.transitionFrames ?? TRANSITION_FRAMES;
  return <AbsoluteFill style={{ backgroundColor: "#07070b", overflow: "hidden" }}>
    {props.shots.map((shot, i) => {
      const next = props.shots[i + 1];
      const total = Math.min(durationInFrames - shot.from, shot.duration + (next && next.transition !== "cut" ? transitionFrames : 0));
      return <Sequence key={shot.id} from={shot.from} durationInFrames={Math.max(1, total)} layout="none"><ShotLayer shot={shot} total={total} intensity={props.intensity ?? 1} gentle={!!pack} transitionFrames={transitionFrames} /></Sequence>;
    })}
    <CutAccents shots={props.shots} />
    {/* Narration styles keep the picture clean: no grain, vignette or title strip. */}
    {(!pack || props.showProgress) && <Finish progressUntil={speechEnd} showProgress={props.showProgress} texture={!pack} />}
    {pack
      ? props.intro !== false && <Intro src={props.shots[0]?.src ?? ""} hook={props.hook} look={pack === "warm" ? "white" : "red"} seconds={props.hookSeconds ?? 2} />
      : <OpeningHook hook={props.hook} />}
    {pack && props.emphases?.length ? <Emphasis cues={props.emphases} /> : null}
    <Sequence from={0} durationInFrames={Math.max(1, speechEnd)} layout="none">
      <Captions captions={props.captions} style={props.captionStyle} size={props.captionSize} position={props.captionPosition} animated={!pack} font={props.captionFont} />
    </Sequence>
    {props.watermark && <Watermark text={props.watermark} side={pack === "warm" ? "right" : "left"} />}
    {props.endCardFrames > 0 && <EndCard text={props.coverText || props.title} from={speechEnd} />}
    {props.narrationSrc && <Audio src={resolveSrc(props.narrationSrc)} volume={normalizeNarrationVolume(props.narrationVolume)} />}
    {(props.sfx || []).map((cue, i) => <Sequence key={`${cue.name}-${i}`} from={cue.frame} durationInFrames={Math.round(fps * 1.5)} layout="none"><Audio src={resolveSrc(cue.src)} volume={props.sfxVolume * (cue.gain ?? 1)} /></Sequence>)}
    {props.bgmSrc && <Audio src={resolveSrc(props.bgmSrc)} loop loopVolumeCurveBehavior="extend" volume={f => duckedVolume(f / fps, props.speech, props.bgmVolume, durationInFrames / fps)} />}
  </AbsoluteFill>;
}

export type CoverRatio = "9:16" | "16:9" | "3:4" | "4:3";
export const coverSizes: Record<CoverRatio, { width: number; height: number }> = { "9:16": { width: 1080, height: 1920 }, "16:9": { width: 1920, height: 1080 }, "3:4": { width: 1080, height: 1440 }, "4:3": { width: 1440, height: 1080 } };
export type CoverProps = { src: string; coverText: string; title: string; ratio: CoverRatio };
export function Cover({ src }: CoverProps) {
  return <AbsoluteFill style={{ backgroundColor: "#07070b" }}>
    {src && <Img src={resolveSrc(src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
  </AbsoluteFill>;
}
