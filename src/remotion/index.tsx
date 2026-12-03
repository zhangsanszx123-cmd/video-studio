import { Composition, registerRoot, Still } from "remotion";
import { ShotVideo } from "./Shot";
import { Cover, FinalVideo, type CoverProps } from "./FinalVideo";
import { defaultRender } from "../lib/projects";
import type { FinalVideoProps } from "../lib/final-props";

const size = (ratio: string) => ({ width: ratio === "16:9" ? 1920 : 1080, height: ratio === "16:9" ? 1080 : 1920 });
const finalDefaults: FinalVideoProps = { ratio: "9:16", durationInFrames: 90, shots: [], captions: [], bgmVolume: defaultRender.bgmVolume, speech: [], hook: "", title: "", coverText: "", endCardFrames: 0, captionStyle: defaultRender.captionStyle, captionSize: defaultRender.captionSize, captionPosition: defaultRender.captionPosition, showProgress: true, sfx: [], sfxVolume: defaultRender.sfxVolume };
const coverDefaults: CoverProps = { src: "", coverText: "", title: "", ratio: "9:16" };

function Root() {
  return <>
    <Composition id="ShotVideo" component={ShotVideo} fps={30} width={1080} height={1920} durationInFrames={120}
      defaultProps={{ imageSrc: "", motion: "push", seconds: 4, ratio: "9:16" }}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.seconds * 30), ...size(props.ratio) })} />
    <Composition id="FinalVideo" component={FinalVideo} fps={30} width={1080} height={1920} durationInFrames={90} defaultProps={finalDefaults}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, props.durationInFrames), ...size(props.ratio) })} />
    <Still id="Cover" component={Cover} width={1080} height={1920} defaultProps={coverDefaults} calculateMetadata={({ props }) => size(props.ratio)} />
  </>;
}
registerRoot(Root);
