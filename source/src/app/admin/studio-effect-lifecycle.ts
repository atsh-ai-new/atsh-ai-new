import type {Animation,AssetEffectSource,AudioSnapshot,Shot} from "./cartoon-plan";

export function reconcileShotEffect(shot:Shot,cast:Animation["cast"]):Shot{
 const source=shot.effect?.autoSource;
 if(!source)return shot; // Manual and old untagged decisions are opaque, even for a built-in clip ID.
 const visible=shot.artwork?.mode!=="full"&&(source.kind==="prop"
  ?shot.props?.some(p=>p.id===source.assetId)
  :shot.placements.some(p=>p.characterId===source.characterId)&&cast.some(c=>c.id===source.characterId&&c.artwork?.id===source.assetId));
 if(visible)return shot;
 const rest={...shot};delete rest.effect;return rest;
}

export function reconcileEffects(a:Animation):Animation{
 return {...a,shots:a.shots.map(s=>reconcileShotEffect(s,a.cast))};
}

export function attachAutomaticEffect(shot:Shot,cast:Animation["cast"],clip:AudioSnapshot|undefined,source:AssetEffectSource):Shot{
 const clean=reconcileShotEffect(shot,cast);
 if(clean.effect||!clip)return clean;
 return reconcileShotEffect({...clean,effect:{...clip,autoSource:source}},cast);
}
