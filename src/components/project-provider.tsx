"use client";
import Link from "next/link";
import { createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode } from "react";
import { usePathname,useRouter } from "next/navigation";
import { isEmptyProject,normalizeProject,projectSteps,type Project } from "@/lib/projects";
import { normalizeVisualStyle } from "@/lib/visual-styles";
import type { PublicWorkbench } from "@/lib/public-workbench-types";
type ContextValue={project:Project;readOnly:boolean;publicSnapshot?:PublicWorkbench;getCurrentProject:()=>Project;update:(patch:Partial<Project>|((project:Project)=>Partial<Project>))=>void;save:()=>Promise<void>;saveState:"saved"|"dirty"|"saving"|"failed";locked:boolean;setLocked:(locked:boolean)=>void};
const MAX_AUTOSAVE_RETRIES=3,AUTOSAVE_RETRY_MS=2000;
const Context=createContext<ContextValue|null>(null);
export function useProject(){const value=useContext(Context);if(!value)throw new Error("项目尚未加载。");return value;}

export default function ProjectProvider({id,children,readOnly=false,initialSnapshot}:{id:string;children:ReactNode;readOnly?:boolean;initialSnapshot?:PublicWorkbench}){
  const [project,setProject]=useState<Project|null>(initialSnapshot?.project??null);const [error,setError]=useState("");const [saveState,setSaveState]=useState<"saved"|"dirty"|"saving"|"failed">("saved");const [locked,setLocked]=useState(false);
  const current=useRef<Project|null>(initialSnapshot?.project??null),dirty=useRef(false),saveChain=useRef<Promise<void>>(Promise.resolve());
  const router=useRouter(),pathname=usePathname();
  const active=projectSteps.findIndex(s=>pathname.endsWith(`/${s.slug}`));
  const conflict=useRef(false),[conflicted,setConflicted]=useState(false);
  // Autosave backs off on transient failures and stops on rejections, instead of re-sending every 500ms forever.
  const failures=useRef(0),stopped=useRef(false);
  const save=useCallback(async()=>{
    if(readOnly||!current.current||!dirty.current)return;
    saveChain.current=saveChain.current.catch(()=>{}).then(async()=>{
      // Snapshot inside the chain so a queued save carries the revision returned by the one before it.
      const snapshot=current.current;if(!snapshot||!dirty.current)return;
      const snapshotText=JSON.stringify(snapshot);
      setSaveState("saving");
      let retryable=true;
      try{
        const r=await fetch(`/api/projects/${id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:snapshotText});
        retryable=r.status>=500;
        const data=await r.json().catch(()=>({}));
        if(r.status===409){conflict.current=true;setConflicted(true);throw new Error(data.error||"项目已在其他窗口被修改，请刷新页面。");}
        if(!r.ok)throw new Error(data.error||"保存项目失败。");
        const unchanged=JSON.stringify(current.current)===snapshotText;
        if(typeof data.revision==="number"&&current.current){current.current={...current.current,revision:data.revision};setProject(current.current);}
        try{if(unchanged){dirty.current=false;localStorage.removeItem(`yingke-project-draft:${id}`);}else localStorage.setItem(`yingke-project-draft:${id}`,JSON.stringify(current.current));}catch{}
        setError("");failures.current=0;stopped.current=false;
      }catch(e){
        failures.current++;stopped.current=!retryable||failures.current>=MAX_AUTOSAVE_RETRIES;
        setError(e instanceof Error?e.message:"保存失败。");throw e;
      }
      finally{setSaveState(!dirty.current?"saved":stopped.current?"failed":"dirty");}
    });
    return saveChain.current;
  },[id,readOnly]);
  const update=useCallback((input:Partial<Project>|((project:Project)=>Partial<Project>))=>{
    if(readOnly||!current.current)return;
    const patch=typeof input==="function"?input(current.current):input;
    const next={...current.current,...patch,id,updatedAt:Date.now()};current.current=next;dirty.current=true;
    // New edits get a fresh autosave attempt even after a failure.
    failures.current=0;stopped.current=false;setSaveState("dirty");setProject(next);
    try{localStorage.setItem(`yingke-project-draft:${id}`,JSON.stringify(next));}catch{}
  },[id,readOnly]);
  useEffect(()=>{
    if(readOnly)return;
    let cancelled=false;
    fetch(`/api/projects/${id}`,{cache:"no-store"}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error);return data;}).then((data:Project)=>{
      if(cancelled)return;
      try{const cached=JSON.parse(localStorage.getItem(`yingke-project-draft:${id}`)||"null");if(cached?.id===id&&cached.updatedAt>data.updatedAt){data=cached;dirty.current=true;setSaveState("dirty");}}catch{}
      data=normalizeProject(data);data.config.style=normalizeVisualStyle(data.config.style);current.current=data;setProject(data);
    }).catch(e=>{if(!cancelled)setError(e.message||"读取项目失败。");});
    return()=>{cancelled=true;};
  },[id,readOnly]);
  useEffect(()=>{
    if(!project||saveState!=="dirty"||conflict.current||stopped.current)return;
    const delay=failures.current?AUTOSAVE_RETRY_MS*2**(failures.current-1):500;
    const timer=setTimeout(()=>{save().catch(()=>{});},delay);return()=>clearTimeout(timer);
  },[project,saveState,save]);
  const loadedId=project?.id;
  useEffect(()=>{const loaded=current.current;if(loaded&&!loaded.generationMode&&active>=0&&loaded.step!==active+1)update({step:(active+1) as Project["step"]});},[active,loadedId,update]);
  useEffect(()=>{const before=(e:BeforeUnloadEvent)=>{if(locked){e.preventDefault();e.returnValue="";}};window.addEventListener("beforeunload",before);return()=>window.removeEventListener("beforeunload",before);},[locked]);
  async function navigate(step:number){if(locked)return;if(readOnly){router.push(`/projects/${id}/${projectSteps[step].slug}`);return;}if(step>0&&!project?.text.trim()){setError("请先填写文案。");return;}if(step>=2&&!project?.shots.length){setError("请先在第二步拆分分镜。");return;}try{update({step:(step+1) as Project["step"]});await save();router.push(`/projects/${id}/${projectSteps[step].slug}`);}catch{}}
  async function home(){
    if(readOnly){router.push("/public/projects");return;}
    if(locked)return;
    try{
      const p=current.current;
      // Leaving a project that was never used discards it instead of cluttering the list.
      if(p&&isEmptyProject(p)){dirty.current=false;try{localStorage.removeItem(`yingke-project-draft:${id}`);}catch{}await fetch(`/api/projects/${id}?discard=1`,{method:"DELETE"}).catch(()=>{});}
      else await save();
      router.push("/");
    }catch{}
  }
  if(!project)return <div className="app-loading"><span className="brand-mark" aria-hidden>映</span><p role="status">{error||"正在打开项目…"}</p>{error&&<Link className="button ghost" href="/">返回项目列表</Link>}</div>;
  const automatic=!readOnly&&project.generationMode==="automatic";
  const autoUrl=`/projects/${id}/auto`;
  return <Context.Provider value={{project,readOnly,publicSnapshot:initialSnapshot,getCurrentProject:()=>current.current!,update,save,saveState,locked,setLocked}}><div className={`app-shell${readOnly ? " project-viewer" : ""}`}>
    <header className="app-header">
      <button className="brand" disabled={locked} onClick={home} aria-label="返回项目列表"><span className="brand-mark" aria-hidden>映</span><span className="brand-name">映刻</span></button>
      <span className="header-divider" aria-hidden/>
      <strong className="header-project" title={project.name}>{project.name}</strong>
      {automatic ? <span className="stepper">全自动生成</span> : <nav className="stepper" aria-label="视频制作流程">{projectSteps.map((step,index)=><button key={step.slug} aria-current={active===index?"step":undefined} className={active===index?"is-current":index<active?"is-done":""} disabled={locked} onClick={()=>navigate(index)}><span aria-hidden>{index<active?"✓":index+1}</span>{step.title}</button>)}</nav>}
      <span className={`save-state is-${saveState}`} role="status">{readOnly?"公开项目 · 仅作者可编辑":saveState==="saving"?"保存中":saveState==="failed"?"保存失败":saveState==="dirty"?"有未保存的修改":"已保存"}</span>
    </header>
    {error&&<div className="banner is-error" role="alert"><span>{error}</span>{conflicted?<button className="link-button" onClick={()=>{dirty.current=false;try{localStorage.removeItem(`yingke-project-draft:${id}`);}catch{}window.location.reload();}}>放弃本窗口修改并载入最新版本</button>:<button className="link-button" onClick={()=>{failures.current=0;stopped.current=false;save().catch(()=>{});}}>重试保存</button>}</div>}
    <main className="app-main">{automatic&&pathname!==autoUrl?<div className="empty-state"><Link className="button primary" href={autoUrl}>打开全自动生成</Link></div>:children}</main>
  </div></Context.Provider>;
}
