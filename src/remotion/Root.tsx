import React from "react";
import { Composition } from "remotion";
import { Poster, type PosterProps } from "./Poster";
import { PromoPoster, PromoSlide } from "./PromoPoster";
import { PromoReel, promoReelFrames } from "./PromoReel";
import { SAMPLE_POSTERS, SAMPLE_REEL } from "./samples/promo";
import { Reel, reelDurationInFrames, type ReelProps } from "./Reel";
import { StoryVideo, storyFrames, type StoryVideoProps } from "./StoryVideo";

const samplePoster: PosterProps = {
  headline: "Say it messy. Send it clean.",
  body: "Clean mode removes the ums and uhs from what you say.",
  nativeLine: null,
  index: 1,
  count: 1,
  footer: "Link in bio · App Store",
  pillarLabel: "Feature demo",
};

const sampleReel: ReelProps = {
  nativeLine: null,
  ctaFooter: "Link in bio · App Store",
  scenes: [
    { kind: "hook", onScreen: "Your voice notes, minus the ums", subtitle: "Watch this", durationSec: 3, spoken: null, written: null },
    { kind: "demo", onScreen: "Clean mode", subtitle: "Say it how you say it", durationSec: 8, spoken: "um so the deck is uh ready you know", written: "The deck is ready." },
    { kind: "cta", onScreen: "Try LemmeType", subtitle: "Link in bio", durationSec: 4, spoken: null, written: null },
  ],
};

export const Root: React.FC = () => (
  <>
    <Composition id="Poster" component={Poster} width={1080} height={1350} fps={30} durationInFrames={1} defaultProps={samplePoster} />
    <Composition id="PromoPoster" component={PromoPoster} width={1080} height={1350} fps={30} durationInFrames={1} defaultProps={SAMPLE_POSTERS.clean} />
    <Composition id="PromoSlide" component={PromoSlide} width={1080} height={1350} fps={30} durationInFrames={1} defaultProps={{ headline: "Set it once", body: "Settings, Action Button, pick LemmeType. Done.", index: 2, count: 3 }} />
    <Composition id="PromoReel" component={PromoReel} width={1080} height={1920} fps={30} durationInFrames={promoReelFrames(SAMPLE_REEL)} defaultProps={SAMPLE_REEL} calculateMetadata={({ props }) => ({ durationInFrames: promoReelFrames(props) })} />
    <Composition
      id="Reel"
      component={Reel}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={reelDurationInFrames(sampleReel.scenes)}
      defaultProps={sampleReel}
      calculateMetadata={({ props }) => ({ durationInFrames: reelDurationInFrames(props.scenes) })}
    />
      <Composition
      id="StoryVideo"
      component={StoryVideo}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={300}
      defaultProps={{ clips: [], hook: "", ctaNote: "Pro: 7-day free trial" } as StoryVideoProps}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(30, storyFrames(props as StoryVideoProps)) })}
    />
  </>
);
