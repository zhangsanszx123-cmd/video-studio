import { NEW_PROJECT_SPEED, normalizeSpeed } from "./script-check";
import { normalizeCaptionFont } from "./caption-fonts";
import { normalizeNarrationVolume } from "./audio-volume";
import { normalizeStoryboardModel } from "./storyboard-models";
import { DEFAULT_IMAGE_MODEL, normalizeImageModel } from "./image-models";
import { DEFAULT_STYLE } from "./visual-styles";
import { resolveSfxEnabled,sfxSlots,type SfxSlot } from "./sfx";
import { normalizePublishCopy,type PublishCopy } from "./publish-copy";
import { captionStyles, genres, guessMotion, guessTransition, isKey, motionOptions, platforms, shotTypes, transitionOptions, type RenderSettings, type Shot, type StoryMeta, type StudioConfig } from "./contracts";
export const defaultConfig: StudioConfig = { imageModel:DEFAULT_IMAGE_MODEL,ratio:"16:9",pace:"紧凑",style:DEFAULT_STYLE,shotDensity:"标准",imageResolution:"1k",platform:"抖音",genre:"知识",speechSpeed:NEW_PROJECT_SPEED };
export const defaultRender: RenderSettings = { narrationVolume:1,captionFont:"sans",captionStyle:"douyin",captionSize:72,captionPosition:72,bgmVolume:.35,showHook:true,showEndCard:true,showProgress:true,sfx:true,sfxVolume:.6,sfxTransition:true,sfxKeyword:true,sfxOpening:true,sfxEnding:true,watermark:"" };
// New projects and explicit resets use these values; legacy normalization keeps its original defaults.
export const newProjectRenderDefaults = {
  captionFont: "smiley",
  captionSize: 81,
  captionPosition: 82,
  bgmVolume: .68,
  narrationVolume: 1.4,
  sfxEnabled: { whoosh: false },
} satisfies Partial<RenderSettings>;
export const emptyMeta: StoryMeta = { title:"",hook:"",coverText:"",visualBible:"" };
export type Project = {
  id:string;name:string;text:string;config:StudioConfig;shots:Shot[];tasks:Record<number,string>;
  step:1|2|3|4;createdAt:number;updatedAt:number;speechId?:string;finalVideoId?:string;coverUrl?:string;
  meta:StoryMeta;render:RenderSettings;
  /** Explicit owner opt-in. Legacy and new projects are private unless set to true. */
  isPublic?: boolean;
  /** Shot ids whose prompt changed after the image task was created. */
  staleImages?:number[];
  /** Narration changed since the speech asset was generated. */
  speechStale?:boolean;
  /** Incremented on every save; clients send it back so concurrent saves can be detected. */
  revision?:number;
  generationMode?:"automatic"|null;
  publish?:PublishCopy;
  /** Publish-page cover choices: selected shot, optional custom prompt, AI cover image tasks, and legacy render job. */
  covers?:{shotId?:number;jobId?:string;prompt?:string;tasks?:{"3:4"?:string;"4:3"?:string}};
};
/** A project the user opened but never worked on: default name, no script, no shots, no media. */
export function isEmptyProject(p:Pick<Project,"name"|"text"|"shots"|"speechId"|"finalVideoId">){
  return !p.text.trim()&&!p.shots.length&&!p.speechId&&!p.finalVideoId&&/^(新项目 \d+|未命名项目)$/.test(p.name.trim());
}
export function isProjectId(id: string){return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);}
export const projectSteps=[{slug:"setup",title:"文案设置"},{slug:"storyboard",title:"分镜制作"},{slug:"export",title:"合成导出"},{slug:"publish",title:"封面与发布"}] as const;

const str=(v:unknown,max=2000)=>typeof v==="string"?v.slice(0,max):"";
export function normalizeShot(value:unknown,index:number):Shot{
  const s=(value&&typeof value==="object"?value:{}) as Record<string,unknown>;
  const camera=str(s.camera,200),narration=str(s.narration,10000),transitionText=str(s.transition,200);
  const emphasis=str(s.emphasis,80).trim().replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu,"");
  const keywords=Array.isArray(s.keywords)?s.keywords.filter((k):k is string=>typeof k==="string"&&!!k.trim()).map(k=>k.trim().slice(0,20)).filter(k=>narration.includes(k)).slice(0,3):[];
  return {
    id:Number.isInteger(s.id)&&(s.id as number)>0?s.id as number:index+1,
    narration,imagePrompt:str(s.imagePrompt,4000),camera,
    transition:isKey(transitionOptions,transitionText)?transitionText:guessTransition(transitionText),
    shotType:shotTypes.includes(s.shotType as never)?s.shotType as Shot["shotType"]:"中景",
    motion:isKey(motionOptions,s.motion)?s.motion:guessMotion(camera),
    keywords,emotion:str(s.emotion,40),
    ...(emphasis&&Array.from(emphasis).length<=24&&narration.includes(emphasis)?{emphasis}:{}),
  };
}
export function normalizeConfig(value:unknown):StudioConfig{
  const c={...defaultConfig,...(value&&typeof value==="object"?value:{})} as StudioConfig;
  if(!platforms.includes(c.platform as never))c.platform=defaultConfig.platform;
  if(!genres.includes(c.genre as never))c.genre=defaultConfig.genre;
  c.storyboardModel=normalizeStoryboardModel(c.storyboardModel);
  c.imageModel=normalizeImageModel((value as {imageModel?:unknown}|null)?.imageModel);
  // Discard retired local-provider settings without changing saved media references.
  Reflect.deleteProperty(c, "imageProvider");
  Reflect.deleteProperty(c, "flowpilotModel");
  // Read the stored value, not the merged default: projects saved before speed existed were voiced at 1.0x.
  c.speechSpeed=normalizeSpeed((value as {speechSpeed?:unknown}|null)?.speechSpeed);
  return c;
}
export function normalizeRender(value:unknown):RenderSettings{
  const r={...defaultRender,...(value&&typeof value==="object"?value:{})} as RenderSettings;
  r.captionFont=normalizeCaptionFont(r.captionFont);
  r.narrationVolume=normalizeNarrationVolume(r.narrationVolume);
  if(!isKey(captionStyles,r.captionStyle))r.captionStyle=defaultRender.captionStyle;
  if(!Number.isInteger(r.captionSize)||r.captionSize<32||r.captionSize>120)r.captionSize=defaultRender.captionSize;
  if(!Number.isFinite(r.captionPosition)||r.captionPosition<40||r.captionPosition>95)r.captionPosition=defaultRender.captionPosition;
  if(!Number.isFinite(r.bgmVolume)||r.bgmVolume<0||r.bgmVolume>1)r.bgmVolume=defaultRender.bgmVolume;
  if(!Number.isFinite(r.sfxVolume)||r.sfxVolume<0||r.sfxVolume>1)r.sfxVolume=defaultRender.sfxVolume;
  for(const k of ["showHook","showEndCard","showProgress","sfx","sfxTransition","sfxKeyword","sfxOpening","sfxEnding"] as const)if(typeof r[k]!=="boolean")r[k]=defaultRender[k];
  r.sfxEnabled=resolveSfxEnabled(r);
  if(r.sfxCustom!==undefined){const custom:Partial<Record<SfxSlot,string>>={};if(r.sfxCustom&&typeof r.sfxCustom==="object")for(const slot of sfxSlots){const id=(r.sfxCustom as Record<string,unknown>)[slot];if(typeof id==="string"&&isProjectId(id))custom[slot]=id;}if(Object.keys(custom).length)r.sfxCustom=custom;else delete r.sfxCustom;}
  r.watermark=typeof r.watermark==="string"?r.watermark.trim().slice(0,30):"";
  if(r.bgmId!==undefined&&(typeof r.bgmId!=="string"||!isProjectId(r.bgmId)))delete r.bgmId;
  return r;
}
export function normalizeMeta(value:unknown):StoryMeta{
  const m=(value&&typeof value==="object"?value:{}) as Record<string,unknown>;
  const coverSubtitle=str(m.coverSubtitle,40);
  return {title:str(m.title,60),hook:str(m.hook,40),coverText:str(m.coverText,40),...(coverSubtitle?{coverSubtitle}:{}),visualBible:str(m.visualBible,1500)};
}
/** Fills fields introduced after a project was first saved, so old projects keep working. */
export function normalizeProject(value:Project):Project{
  const shots=Array.isArray(value.shots)?value.shots.map(normalizeShot):[];
  return {...value,isPublic:value.isPublic===true,publish:value.publish?normalizePublishCopy(value.publish):undefined,config:normalizeConfig(value.config),shots,tasks:value.tasks&&typeof value.tasks==="object"?value.tasks:{},meta:normalizeMeta(value.meta),render:normalizeRender(value.render),staleImages:Array.isArray(value.staleImages)?value.staleImages.filter(n=>Number.isInteger(n)):[]};
}
