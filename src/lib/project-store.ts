import "server-only";
import { randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { defaultConfig, defaultRender, emptyMeta, isEmptyProject, isProjectId, normalizeConfig, normalizeMeta, normalizeProject, normalizeRender, normalizeShot, type Project } from "./projects";
import { normalizeVisualStyle } from "./visual-styles";
const directory=path.join(process.cwd(),".local","projects");
function file(id:string){if(!isProjectId(id))throw new Error("项目ID无效。");return path.join(directory,`${id}.json`);}
export async function getProject(id:string):Promise<Project>{const p=normalizeProject(JSON.parse(await readFile(file(id),"utf8")));p.config.style=normalizeVisualStyle(p.config.style);return p;}
async function write(project:Project){await mkdir(directory,{recursive:true});const target=file(project.id);const temporary=`${target}.${randomUUID()}.tmp`;await writeFile(temporary,JSON.stringify(project));await rename(temporary,target);return project;}
const EMPTY_GRACE_MS=10*60_000;
export async function listProjects(){
  await mkdir(directory,{recursive:true});const files=await readdir(directory);
  const projects=(await Promise.all(files.filter(f=>isProjectId(f.replace(/\.json$/,""))).map(async f=>{try{return await getProject(f.slice(0,-5));}catch{return null;}}))).filter((p):p is Project=>!!p);
  // Projects created and abandoned without any content (e.g. tab closed) are purged once they go stale;
  // the grace period protects a project that is still open in another tab.
  const abandoned=projects.filter(p=>isEmptyProject(p)&&Date.now()-p.updatedAt>EMPTY_GRACE_MS);
  await Promise.all(abandoned.map(p=>unlink(file(p.id)).then(()=>logDeletion(p,"empty-purge")).catch(()=>{})));
  return projects.filter(p=>!abandoned.includes(p)).sort((a,b)=>b.updatedAt-a.updatedAt);
}
export async function createProject(input:unknown){const now=Date.now();const p:Project={id:randomUUID(),name:"未命名项目",text:"",config:{...defaultConfig},shots:[],tasks:{},step:1,createdAt:now,updatedAt:now,meta:{...emptyMeta},render:{...defaultRender}};return write(apply(p,input));}
function apply(project:Project,value:unknown):Project {
  if(!value || typeof value!=="object")return project;
  const input=value as Record<string,unknown>;const next={...project};
  if(typeof input.name==="string")next.name=input.name.trim().slice(0,80)||"未命名项目";
  if(typeof input.text==="string"){if(input.text.length>10000)throw new Error("文案不能超过10000字。");next.text=input.text;}
  if(input.config&&typeof input.config==="object"){
    const c=normalizeConfig(input.config);
    if(!["9:16","16:9"].includes(c.ratio)||!["紧凑","标准"].includes(c.pace)||typeof c.style!=="string"||c.style.length>500||!["1k","2k","4k"].includes(c.imageResolution||"1k")||!["精简","标准","细致"].includes(c.shotDensity||"精简"))throw new Error("项目设置无效。");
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
  if(Array.isArray(input.staleImages))next.staleImages=input.staleImages.filter(n=>Number.isInteger(n)).slice(0,40);
  if(typeof input.speechStale==="boolean")next.speechStale=input.speechStale;
  if([1,2,3].includes(Number(input.step)))next.step=Number(input.step) as Project["step"];
  for(const k of ["speechId","finalVideoId"] as const){if(input[k]===null||input[k]==="")delete next[k];else if(typeof input[k]==="string"&&isProjectId(input[k]))next[k]=input[k];}
  if(input.coverUrl===null||input.coverUrl==="")delete next.coverUrl;else if(typeof input.coverUrl==="string"&&/^(https:\/\/|\/api\/(assets|videos)\/)/.test(input.coverUrl))next.coverUrl=input.coverUrl;
  next.updatedAt=Date.now();return next;
}
// Deleted projects go to a recycle bin for 30 days; rendered videos, images and audio are never touched.
const trashDirectory=path.join(process.cwd(),".local","trash");
const TRASH_DAYS=30;
function trashFile(id:string){if(!isProjectId(id))throw new Error("项目ID无效。");return path.join(trashDirectory,`${id}.json`);}
async function logDeletion(p:Pick<Project,"id"|"name">,action:string){await mkdir(trashDirectory,{recursive:true});await appendFile(path.join(trashDirectory,"log.jsonl"),JSON.stringify({at:new Date().toISOString(),action,id:p.id,name:p.name})+"\n");}
export async function deleteProject(id:string){
  const project=await getProject(id);
  await mkdir(trashDirectory,{recursive:true});
  await writeFile(trashFile(id),JSON.stringify({...project,deletedAt:Date.now()}));
  await unlink(file(id));
  await logDeletion(project,"delete");
}
export async function discardEmptyProject(id:string){
  const project=await getProject(id);
  if(!isEmptyProject(project))return false;
  await unlink(file(id));await logDeletion(project,"discard-empty");
  return true;
}
export type TrashedProject=Pick<Project,"id"|"name"|"meta"|"text"|"config"|"coverUrl"|"updatedAt">&{shotCount:number;deletedAt:number};
export async function listTrash():Promise<TrashedProject[]>{
  const files=await readdir(trashDirectory).catch(()=>[] as string[]);
  const items=await Promise.all(files.filter(f=>isProjectId(f.replace(/\.json$/,""))).map(async (f):Promise<TrashedProject|null>=>{
    try{
      const p=JSON.parse(await readFile(path.join(trashDirectory,f),"utf8"));
      if(Date.now()-p.deletedAt>TRASH_DAYS*86400_000){await unlink(path.join(trashDirectory,f));await logDeletion(p,"trash-expired");return null;}
      const n=normalizeProject(p);
      return {id:n.id,name:n.name,meta:n.meta,text:n.text.slice(0,120),config:n.config,coverUrl:n.coverUrl,updatedAt:n.updatedAt,shotCount:n.shots.length,deletedAt:p.deletedAt};
    }catch{return null;}
  }));
  return items.filter((p):p is TrashedProject=>!!p).sort((a,b)=>b.deletedAt-a.deletedAt);
}
export async function restoreProject(id:string){
  const source=trashFile(id);
  const data=JSON.parse(await readFile(source,"utf8"));
  if(await readFile(file(id)).then(()=>true,()=>false))throw new Error("同 ID 的项目已存在。");
  delete data.deletedAt;
  const restored=await write(normalizeProject(data));
  await unlink(source);await logDeletion(restored,"restore");
  return restored;
}
export async function updateProject(id:string,input:unknown){return write(apply(await getProject(id),input));}
