"use client";
import Link from "next/link";
import SiteHeader from "./site-header";
import { useEffect,useRef,useState,type ReactNode } from "react";
import { defaultConfig,isProjectId,projectSteps,type Project } from "@/lib/projects";

const dateFormat=new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
function stageOf(p:Project){if(p.finalVideoId)return {label:"已成片",value:3};if(!p.shots.length)return {label:p.text.trim()?"待拆分镜":"待写文案",value:p.text.trim()?.5:0};const done=Object.keys(p.tasks).length/p.shots.length;return {label:p.step===3?"待合成":"制作分镜",value:1+Math.min(1,done)};}

type Legacy={board:{shots?:{narration:string}[];config?:object;tasks?:object}|null;draft:{text?:string}|null};
/** Pre-project drafts from the first version of the app; never deleted, so they can be re-imported. */
function readLegacy():Legacy|null{
  try{const board=JSON.parse(localStorage.getItem("yingke-board")||"null"),draft=JSON.parse(localStorage.getItem("yingke-draft")||"null");return board?.shots?.length||draft?.text?.trim()?{board,draft}:null;}catch{return null;}
}
async function importLegacy({board,draft}:Legacy):Promise<Project>{
  const text=draft?.text?.trim()||board?.shots?.map(s=>s.narration).join("")||"";
  const r=await fetch("/api/projects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"原有创作项目",text,config:{...defaultConfig,...board?.config},shots:board?.shots||[],tasks:board?.tasks||{},step:board?.shots?.length?2:1})});
  if(!r.ok)throw new Error("旧草稿导入失败，原数据仍保留，请刷新重试。");
  const migrated=await r.json();localStorage.setItem("yingke-project-migration-v1",migrated.id);
  return migrated;
}

export default function Projects({account,showcase}: {account: {legacyWorkspace: boolean} | null;showcase?:ReactNode}){
  const signedIn=account!==null;
  const legacyWorkspace=account?.legacyWorkspace??false;
  const started=useRef(false),createPending=useRef(false);const [projects,setProjects]=useState<Project[]>([]),[loading,setLoading]=useState(true),[creating,setCreating]=useState(false),[query,setQuery]=useState(""),[error,setError]=useState("");
  const [hasLegacy,setHasLegacy]=useState(false);
  const [sharing,setSharing]=useState<string|null>(null);
  useEffect(()=>{if(!signedIn||started.current)return;started.current=true;(async()=>{
    try{
      const legacy=legacyWorkspace?readLegacy():null;setHasLegacy(!!legacy);
      if(legacyWorkspace&&!localStorage.getItem("yingke-project-migration-v1")){
        if(legacy)await importLegacy(legacy);else localStorage.setItem("yingke-project-migration-v1","empty");
      }
      const r=await fetch("/api/projects",{cache:"no-store"});const data=await r.json();if(!r.ok)throw new Error(data.error||"读取项目失败。");setProjects(data.projects);
    }catch(e){setError(e instanceof Error?e.message:"读取项目失败。");}finally{setLoading(false);}
  })();},[signedIn,legacyWorkspace]);
  async function reimport(){
    const legacy=readLegacy();if(!legacy)return;
    if(!window.confirm("把这个浏览器里保存的旧版草稿再导入一份，作为新项目“原有创作项目”？已有项目不受影响。"))return;
    setError("");
    try{const p=await importLegacy(legacy);setProjects(list=>[p,...list]);}catch(e){setError(e instanceof Error?e.message:"导入失败。");}
  }
  async function create(){
    if(createPending.current)return;
    createPending.current=true;setCreating(true);setError("");
    try{
      const r=await fetch("/api/projects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:`新项目 ${projects.length+1}`}),signal:AbortSignal.timeout(30_000)});
      const p=await r.json();
      if(!r.ok)throw new Error(p.error||"创建项目失败。");
      if(typeof p.id!=="string"||!isProjectId(p.id))throw new Error("项目返回格式不正确，请刷新列表确认创建结果。");
      setProjects(list=>[p,...list]);
      // Start a full navigation: a stalled client router must not strand a saved project on the home page.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- intentionally reload after creation to recover from the observed stalled client router
      window.location.assign(`/projects/${p.id}/setup`);
    }catch(e){
      setError(e instanceof Error&&e.name==="TimeoutError"?"创建请求等待超时，项目可能已保存。请先刷新列表确认，避免重复创建。":e instanceof Error?e.message:"创建项目失败。");
    }finally{createPending.current=false;setCreating(false);}
  }
  async function remove(p:Project){
    if(!window.confirm(`永久删除项目“${p.meta?.title||p.name}”？\n将同时清理该项目独占的图片、配音、音乐、音效、成片、封面及渲染文件。\n其他项目仍引用的文件和生图计费保护记录会保留。\n删除后无法恢复。`))return;
    setError("");
    try{const r=await fetch(`/api/projects/${p.id}`,{method:"DELETE"});if(!r.ok&&r.status!==404)throw new Error((await r.json().catch(()=>({}))).error||"删除失败。");try{localStorage.removeItem(`yingke-project-draft:${p.id}`);}catch{}setProjects(list=>list.filter(x=>x.id!==p.id));}
    catch(e){setError(e instanceof Error?e.message:"删除失败。");}
  }
  async function share(p:Project){
    if(sharing)return;
    setSharing(p.id);setError("");
    try{
      const r=await fetch(`/api/projects/${p.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({isPublic:!p.isPublic,revision:p.revision??0})});
      const saved=await r.json();if(!r.ok)throw new Error(saved.error||"公开设置保存失败。");
      setProjects(list=>list.map(item=>item.id===p.id?saved:item));
    }catch(e){setError(e instanceof Error?e.message:"公开设置保存失败。");}
    finally{setSharing(null);}
  }
  const filtered=projects.filter(p=>`${p.name} ${p.text} ${p.meta?.title||""}`.includes(query.trim()));
  const href=(p:Project)=>`/projects/${p.id}/${projectSteps[(p.shots.length?p.step:1)-1].slug}`;
  return <div className="app-shell home">
    <SiteHeader signedIn={signedIn} />
    <main className="app-main">
      <section className="home-hero">
        <div className="home-hero-copy">
          <h1>一段口播文案，<br/>剪成能留住人的短视频。</h1>
          <p>自动拆出有钩子、有反转的分镜，统一画风生图，按配音逐句卡点，加上关键词字幕、转场和背景音乐，导出成片与封面。</p>
          <div className="home-hero-actions">
            {signedIn ? <button className="button primary large" disabled={creating} onClick={create}>{creating?"正在创建…":"新建视频项目"}</button>
              : <Link className="button primary large" href="/login">登录后新建项目</Link>}
            <Link href="/public/projects" className="button secondary large">逛逛创作广场</Link>
            {signedIn&&<span className="hint">项目保存在你的工作区</span>}
          </div>
        </div>
        <ol className="home-flow" aria-label="制作流程">
          <li><strong>写文案</strong><span>选平台、内容类型和画风，看文案体检建议</span></li>
          <li><strong>做分镜</strong><span>编辑镜头、关键词与运镜，一键生图</span></li>
          <li><strong>出成片</strong><span>配音卡点、字幕样式、BGM、封面</span></li>
        </ol>
      </section>
      {signedIn&&<>
      <div className="section-bar"><h2>我的项目 <span className="count">{projects.length}</span></h2><input className="input search" type="search" aria-label="搜索项目" placeholder="搜索名称、标题或文案" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      <p className="field-note">项目默认私有。选择“公开到广场”后，任何人都能查看文案、分镜提示词、图片、配音和成片，后续保存的修改同步展示。编辑和制作仍仅限作者。</p>
      {error&&<div className="banner is-error" role="alert">{error}</div>}
      {loading?<div className="project-grid" aria-busy>{[0,1,2].map(i=><div key={i} className="project-card skeleton"/>)}</div>
      :filtered.length?<div className="project-grid">{filtered.map(p=>{const stage=stageOf(p);return <div key={p.id} className="project-card-wrap"><Link className="project-card" href={href(p)}>
        <div className={`project-cover ratio-${p.config.ratio==="16:9"?"wide":"tall"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- local asset route, no optimisation needed */}
          {p.coverUrl?<img src={p.coverUrl} alt="" onError={e=>{e.currentTarget.style.display="none";}}/>:<span className="cover-empty" aria-hidden>{(p.meta?.coverText||p.name).slice(0,6)}</span>}
          <span className="chip on-media">{p.config.ratio}</span>
        </div>
        <div className="project-body">
          <h3>{p.meta?.title||p.name}</h3>
          <p>{p.text||"还没有文案，点开开始写。"}</p>
          <div className="project-progress" aria-label={`进度：${stage.label}`}><span style={{width:`${stage.value/3*100}%`}}/></div>
          <div className="project-foot"><span className={stage.value===3?"is-done":""}>{stage.label}</span><span>{p.shots.length?`${p.shots.length} 镜 · `:""}{dateFormat.format(p.updatedAt)}</span></div>
        </div>
      </Link><div className="project-sharing"><button type="button" className="link-button" disabled={sharing!==null} onClick={()=>share(p)}>{sharing===p.id?"保存中…":p.isPublic?"取消公开":"公开到广场"}</button>{p.isPublic?<Link href={`/public/projects/${p.id}`} className="link-button">查看广场作品 ↗</Link>:<span className="muted">仅自己可见</span>}</div><button type="button" className="card-delete" aria-label={`删除项目 ${p.meta?.title||p.name}`} title="删除项目" onClick={()=>remove(p)}>删除</button></div>;})}</div>
      :<div className="empty-state"><h2>{query?"没有匹配的项目":"还没有项目"}</h2><p>{query?"换个关键词试试。":"新建一个项目，粘贴你的口播文案就能开始。"}</p>{!query&&<button className="button primary" disabled={creating} onClick={create}>新建视频项目</button>}</div>}
      {hasLegacy&&<p className="legacy-note muted">这个浏览器里还保存着旧版草稿。<button className="link-button" onClick={reimport}>重新导入旧版草稿</button></p>}
      </>}
      {showcase}
    </main>
  </div>;
}
