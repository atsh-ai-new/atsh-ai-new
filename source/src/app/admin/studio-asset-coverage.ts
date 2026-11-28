import type { ArtImage, RigLayer } from "./cartoon-plan";
import type { HandCycles, WalkCycles } from "./studio-walk-library";
import type { AngleImage } from "./studio-reference-pack";

const walkDirections = ["right", "left", "front", "back"] as const;
const walkPhases = ["contactA", "passA", "contactB", "passB"] as const;
const hands = ["right", "left"] as const;
const handPhases = ["rest", "lift", "gesture", "lower"] as const;
const coreRig = ["torso", "head", "left-arm", "right-arm", "left-leg", "right-leg", "mouth-open"] as const;

type CharacterVisuals = {
  images: ArtImage[];
  rig?: RigLayer[];
  referenceAngles?: AngleImage[];
  walkCycles?: WalkCycles;
  handCycles?: HandCycles;
};

export function characterAssetCoverage(asset: CharacterVisuals) {
  const validFrames = <K extends string>(keys: readonly K[], frames?: Partial<Record<K, string>>) =>
    new Set(keys.map(key => frames?.[key]).filter((v): v is string => Boolean(v))).size;
  const walk = walkDirections.map(direction => validFrames(walkPhases, asset.walkCycles?.[direction]));
  const hand = hands.map(direction => validFrames(handPhases, asset.handCycles?.[direction]));
  const rigParts = new Set((asset.rig || []).filter(layer => layer.image).map(layer => layer.part));
  return {
    angles: new Set((asset.referenceAngles || []).filter(i => i.image).map(i => i.angle)).size,
    poses: new Set(asset.images.filter(i => i.image).map(i => i.pose)).size,
    walking: walk.reduce((sum, count) => sum + count, 0),
    hands: hand.reduce((sum, count) => sum + count, 0),
    walkDirectionsComplete: walk.filter(n => n === walkPhases.length).length,
    handDirectionsComplete: hand.filter(n => n === handPhases.length).length,
    hasStand: asset.images.some(i => i.pose === "stand" && !!i.image),
    rigComplete: coreRig.every(part => rigParts.has(part)),
  };
}
