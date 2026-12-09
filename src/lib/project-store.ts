import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { workspaceRoot } from "./studio-data";
import { defaultConfig, defaultRender, emptyMeta, isEmptyProject, isProjectId, newProjectRenderDefaults, normalizeConfig, normalizeMeta, normalizeProject, normalizeRender, normalizeShot, type Project } from "./projects";
import { defaultBgm } from "./bgm-preset";
import { normalizePublishCopy } from "./publish-copy";
import { withLock } from "./lock";
import { normalizeVisualStyle } from "./visual-styles";
import { cleanProjectMedia, forgetProjectMedia, rememberProjectMedia } from "./project-media";
import { withWorkspaceMutation } from "./workspace-mutation";
import { packOf, renderDefaults } from "./style-packs";
const directory=()=>path.join(workspaceRoot(),"projects");
function file(id:string){if(!isProjectId(id))throw new Error("项目ID无效。");return path.join(directory(),`${id}.json`);}
export async function getProject(id:string):Promise<Project>{const p=normalizeProject(JSON.parse(await readFile(file(id),"utf8")));p.config.style=normalizeVisualStyle(p.config.style);return p;}
async function write(project:Project){await rememberProjectMedia(project);await mkdir(directory(),{recursive:true});const target=file(project.id);const temporary=`${target}.${randomUUID()}.tmp`;await writeFile(temporary,JSON.stringify(project));await rename(temporary,target);return project;}
const EMPTY_GRACE_MS=10*60_000;
export async function listProjects({ purgeAbandoned = true } = {}){
  const files=await readdir(directory()).catch(error=>{if(error.code==="ENOENT")return [];throw error;});
  const projects=(await Promise.all(files.filter(f=>isProjectId(f.replace(/\.json$/,""))).map(async f=>{try{return await getProject(f.slice(0,-5));}catch{return null;}}))).filter((p):p is Project=>!!p);
  if(!purgeAbandoned)return projects.sort((a,b)=>b.updatedAt-a.updatedAt);
  // Projects created and abandoned without any content (e.g. tab closed) are purged once they go stale;
  // the grace period protects a project that is still open in another tab.
  const abandoned=projects.filter(p=>isEmptyProject(p)&&Date.now()-p.updatedAt>EMPTY_GRACE_MS);
  const removed=new Set<string>();
  for(const p of abandoned){try{if(await discardEmptyProject(p.id))removed.add(p.id);}catch{ /* Keep a project visible when cleanup cannot safely complete. */ }}
  return projects.filter(p=>!removed.has(p.id)).sort((a,b)=>b.updatedAt-a.updatedAt);
}
export function createProject(input:unknown){return withWorkspaceMutation(async()=>{
  const automatic=!!input&&typeof input==="object"&&"generationMode" in input&&input.generationMode==="automatic";
  if(automatic){
    const draft=input as {name?:unknown;text?:unknown};
    input={name:draft.name,text:draft.text};
  }
  const requested=(input&&typeof input==="object"?input:{}) as {config?:{style?:unknown};render?:Partial<Project["render"]>};
  const initialRender={...defaultRender,...renderDefaults(packOf(requested.config?.style??defaultConfig.style)),...newProjectRenderDefaults,bgmId:defaultBgm.id};
  const now=Date.now();
  const p:Project={id:randomUUID(),name:"未命名项目",text:"",config:{...defaultConfig},shots:[],tasks:{},step:1,createdAt:now,updatedAt:now,meta:{...emptyMeta},render:normalizeRender(initialRender),isPublic:false,revision:0};
  const project=apply(p,input&&typeof input==="object"?{...input,config:{...defaultConfig,...("config" in input&&input.config&&typeof input.config==="object"?input.config:{})}}:input);
  if(automatic)project.generationMode="automatic";
  if(requested.render&&typeof requested.render==="object"){
    const {sfxTransition,sfxEnabled}=requested.render;
    project.render=normalizeRender({...initialRender,...requested.render,sfxEnabled:{
      ...(typeof sfxTransition==="boolean"?{}:newProjectRenderDefaults.sfxEnabled),...sfxEnabled,
    }});
  }
  return write(project);
});}
function apply(project:Project,value:unknown):Project {
  if(!value || typeof value!=="object")return project;
  const input=value as Record<string,unknown>;const next={...project};
  if(typeof input.name==="string")next.name=input.name.trim().slice(0,80)||"未命名项目";
  if(typeof input.isPublic==="boolean")next.isPublic=input.isPublic;
  if(input.generationMode===null)delete next.generationMode;
  if(typeof input.text==="string"){if(input.text.length>10000)throw new Error("文案不能超过10000字。");next.text=input.text;}
  if(input.config&&typeof input.config==="object"){
    const c=normalizeConfig(input.config);
    if(!["9:16","16:9"].includes(c.ratio)||!["紧凑","标准"].includes(c.pace)||typeof c.style!=="string"||c.style.length>500||!["1k","2k","4k"].includes(c.imageResolution||"1k")||!["精简","标准","细致"].includes(c.shotDensity||"标准"))throw new Error("项目设置无效。");
    c.style=normalizeVisualStyle(c.style);
    next.config=c;
  }
  if(Array.isArray(input.shots)){
    if(input.shots.length>40||input.shots.some(s=>!s||!Number.isInteger(s.id)||["narration","imagePrompt"].some(k=>typeof s[k]!=="string")))throw new Error("分镜数据无效。");
    next.shots=input.shots.map(normalizeShot);
    if(new Set(next.shots.map(s=>s.id)).size!==next.shots.length)throw new Error("分镜编号重复。");
  }
  if(input.tasks&&typeof input.tasks==="object"&&!Array.isArray(input.tasks)){
    const tasks=input.tasks as Record<number,string>;
    if(Object.values(tasks).some(id=>typeof id!=="string"||! /^[a-zA-Z0-9_-]{1,200}$/.test(id)))throw new Error("图片任务数据无效。");
    next.tasks=tasks;
  }
  if(input.meta)next.meta=normalizeMeta(input.meta);
  if(input.render)next.render=normalizeRender(input.render);
  if(input.covers===null)delete next.covers;else if(input.covers&&typeof input.covers==="object"){const c=input.covers as Record<string,unknown>;const rawTasks=c.tasks&&typeof c.tasks==="object"?c.tasks as Record<string,unknown>:undefined;const validTask=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,200}$/.test(v);const tasks=rawTasks?{...(validTask(rawTasks["3:4"])?{"3:4":rawTasks["3:4"]}:{}),...(validTask(rawTasks["4:3"])?{"4:3":rawTasks["4:3"]}:{})}:undefined;next.covers={...(Number.isInteger(c.shotId)?{shotId:c.shotId as number}:{}),...(typeof c.jobId==="string"&&isProjectId(c.jobId)?{jobId:c.jobId}:{}),...(typeof c.prompt==="string"&&c.prompt.trim()?{prompt:c.prompt.slice(0,4000)}:{}),...(tasks&&Object.keys(tasks).length?{tasks}:{})};}
  if(input.publish===null)delete next.publish;else if(input.publish&&typeof input.publish==="object")next.publish=normalizePublishCopy(input.publish);
  if(Array.isArray(input.staleImages))next.staleImages=input.staleImages.filter(n=>Number.isInteger(n)).slice(0,40);
  if(typeof input.speechStale==="boolean")next.speechStale=input.speechStale;
  if([1,2,3,4].includes(Number(input.step)))next.step=Number(input.step) as Project["step"];
  for(const k of ["speechId","finalVideoId"] as const){if(input[k]===null||input[k]==="")delete next[k];else if(typeof input[k]==="string"&&isProjectId(input[k]))next[k]=input[k];}
  if(input.coverUrl===null||input.coverUrl==="")delete next.coverUrl;else if(typeof input.coverUrl==="string"&&/^(https:\/\/|\/api\/(assets|videos)\/)/.test(input.coverUrl))next.coverUrl=input.coverUrl;
  next.updatedAt=Date.now();return next;
}
async function removeProject(id:string){
  const project=await getProject(id);
  const others=(await listProjects({purgeAbandoned:false})).filter(p=>p.id!==id);
  // A malformed other project must not hide references from cleanup.
  const files=(await readdir(directory())).filter(f=>f.endsWith(".json")&&isProjectId(f.slice(0,-5)));
  if(files.length!==others.length+1)throw new Error("部分项目记录无法读取，已停止删除以保护共用素材。");
  await cleanProjectMedia(project,others);
  await forgetProjectMedia(id);
  await unlink(file(id));
}
export function deleteProject(id:string){return withWorkspaceMutation(()=>withLock(`project:${id}`,()=>removeProject(id)));}
export function discardEmptyProject(id:string){return withWorkspaceMutation(async()=>{
  const project=await getProject(id);
  if(!isEmptyProject(project))return false;
  await removeProject(id);
  return true;
});}
export class ConflictError extends Error{constructor(){super("项目已在其他窗口被修改，请刷新页面载入最新版本。");}}
/** Serialised per project; a client-sent `revision` that no longer matches means another save won the race. */
export function updateProject(id:string,input:unknown){
  return withWorkspaceMutation(()=>withLock(`project:${id}`,async()=>{
    const project=await getProject(id);
    const base=input&&typeof input==="object"?(input as {revision?:unknown}).revision:undefined;
    if(typeof base==="number"&&base!==(project.revision??0))throw new ConflictError();
    await rememberProjectMedia(project);
    const next=apply(project,input);next.revision=(project.revision??0)+1;
    return write(next);
  }));
}
