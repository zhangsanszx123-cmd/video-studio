import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export type ShotVideoProps = { imageSrc: string; motion: string; seconds: number; ratio: string };

export function ShotVideo({ imageSrc, motion }: ShotVideoProps) {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  const t = interpolate(frame, [0, durationInFrames - 1], [0, 1], { extrapolateRight: "clamp" });
  let scale = 1.2, x = 0, y = 0, rotate = 0;
  if (motion === "push") scale = 1.04 + t * .24;
  if (motion === "pull") scale = 1.28 - t * .24;
  if (motion === "left") x = (0.5 - t) * width * .13;
  if (motion === "right") x = (t - .5) * width * .13;
  if (motion === "up") y = (0.5 - t) * height * .13;
  if (motion === "orbit") { scale = 1.2 + .08 * t; rotate = -2 + 4 * t; x = (.5 - t) * width * .06; }
  if (motion === "impact") scale = 1.03 + .3 * (1 - Math.pow(1 - t, 3));
  return <AbsoluteFill style={{ backgroundColor: "#10151f", overflow: "hidden" }}>
    <AbsoluteFill style={{ scale, translate: `${x}px ${y}px`, rotate: `${rotate}deg` }}>
      {imageSrc && <Img src={imageSrc} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
    </AbsoluteFill>
  </AbsoluteFill>;
}
