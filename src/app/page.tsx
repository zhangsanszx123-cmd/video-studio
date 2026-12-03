"use client";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { defaultConfig,projectSteps,type Project } from "@/lib/projects";

type Trashed={id:string;name:string;meta?:{title?:string};shotCount:number;deletedAt:number};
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

export default function Projects(){
  const router=useRouter();const started=useRef(false);const [projects,setProjects]=useState<Project[]>([]),[loading,setLoading]=useState(true),[creating,setCreating]=useState(false),[query,setQuery]=useState(""),[error,setError]=useState(""),[trash,setTrash]=useState<Trashed[]>([]);
  const [hasLegacy,setHasLegacy]=useState(false);
  useEffect(()=>{if(started.current)return;started.current=true;(async()=>{
    try{
      const legacy=readLegacy();setHasLegacy(!!legacy);
      if(!localStorage.getItem("yingke-project-migration-v1")){
        if(legacy)await importLegacy(legacy);else localStorage.setItem("yingke-project-migration-v1","empty");
      }
      const r=await fetch("/api/projects",{cache:"no-store"});const data=await r.json();if(!r.ok)throw new Error(data.error||"读取项目失败。");setProjects(data.projects);
    }catch(e){setError(e instanceof Error?e.message:"读取项目失败。");}finally{setLoading(false);}
  })();},[]);
  async function reimport(){
    const legacy=readLegacy();if(!legacy)return;
    if(!window.confirm("把这个浏览器里保存的旧版草稿再导入一份，作为新项目“原有创作项目”？已有项目不受影响。"))return;
    setError("");
    try{const p=await importLegacy(legacy);setProjects(list=>[p,...list]);}catch(e){setError(e instanceof Error?e.message:"导入失败。");}
  }
  async function create(){if(creating)return;setCreating(true);setError("");try{const r=await fetch("/api/projects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:`新项目 ${projects.length+1}`})});const p=await r.json();if(!r.ok)throw new Error(p.error);router.push(`/projects/${p.id}/setup`);}catch(e){setError(e instanceof Error?e.message:"创建项目失败。");setCreating(false);}}
  const [trashTick,setTrashTick]=useState(0);const loadTrash=()=>setTrashTick(n=>n+1);
  useEffect(()=>{let cancelled=false;fetch("/api/projects/trash",{cache:"no-store"}).then(r=>r.json()).then(d=>{if(!cancelled)setTrash(d.projects||[]);}).catch(()=>{});return()=>{cancelled=true;};},[trashTick]);
  async function remove(p:Project){
    if(!window.confirm(`删除项目“${p.meta?.title||p.name}”？\n它会移到“最近删除”，30 天内可以恢复。`))return;
    setError("");
    try{const r=await fetch(`/api/projects/${p.id}`,{method:"DELETE"});if(!r.ok&&r.status!==404)throw new Error((await r.json().catch(()=>({}))).error||"删除失败。");try{localStorage.removeItem(`yingke-project-draft:${p.id}`);}catch{}setProjects(list=>list.filter(x=>x.id!==p.id));loadTrash();}
    catch(e){setError(e instanceof Error?e.message:"删除失败。");}
  }
  async function restore(id:string){
    setError("");
    try{const r=await fetch("/api/projects/trash",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});const p=await r.json();if(!r.ok)throw new Error(p.error||"恢复失败。");setProjects(list=>[p,...list]);setTrash(list=>list.filter(x=>x.id!==id));}
    catch(e){setError(e instanceof Error?e.message:"恢复失败。");}
  }
  const filtered=projects.filter(p=>`${p.name} ${p.text} ${p.meta?.title||""}`.includes(query.trim()));
  const href=(p:Project)=>`/projects/${p.id}/${projectSteps[(p.shots.length?p.step:1)-1].slug}`;
  return <div className="app-shell home">
    <header className="app-header"><Link className="brand" href="/"><span className="brand-mark" aria-hidden>映</span><span className="brand-name">映刻</span></Link><span className="header-divider" aria-hidden/><span className="header-project">文案成片工作台</span></header>
    <main className="app-main">
      <section className="home-hero">
        <div className="home-hero-copy">
          <h1>一段口播文案，<br/>剪成能留住人的短视频。</h1>
          <p>自动拆出有钩子、有反转的分镜，统一画风生图，按配音逐句卡点，加上关键词字幕、转场和背景音乐，导出成片与封面。</p>
          <div className="home-hero-actions"><button className="button primary large" disabled={creating} onClick={create}>{creating?"正在创建…":"新建视频项目"}</button><span className="hint">项目只保存在这台电脑上</span></div>
        </div>
        <ol className="home-flow" aria-label="制作流程">
          <li><strong>写文案</strong><span>选平台、内容类型和画风，看文案体检建议</span></li>
          <li><strong>做分镜</strong><span>编辑镜头、关键词与运镜，一键生图</span></li>
          <li><strong>出成片</strong><span>配音卡点、字幕样式、BGM、封面</span></li>
        </ol>
      </section>
      <div className="section-bar"><h2>我的项目 <span className="count">{projects.length}</span></h2><input className="input search" type="search" aria-label="搜索项目" placeholder="搜索名称、标题或文案" value={query} onChange={e=>setQuery(e.target.value)}/></div>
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
      </Link><button type="button" className="card-delete" aria-label={`删除项目 ${p.meta?.title||p.name}`} title="删除项目" onClick={()=>remove(p)}>删除</button></div>;})}</div>
      :<div className="empty-state"><h2>{query?"没有匹配的项目":"还没有项目"}</h2><p>{query?"换个关键词试试。":"新建一个项目，粘贴你的口播文案就能开始。"}</p>{!query&&<button className="button primary" disabled={creating} onClick={create}>新建视频项目</button>}</div>}
      {hasLegacy&&<p className="legacy-note muted">这个浏览器里还保存着旧版草稿。<button className="link-button" onClick={reimport}>重新导入旧版草稿</button></p>}
      {trash.length>0&&<details className="trash">
        <summary>最近删除 <span className="count">{trash.length}</span><span className="muted">30 天后自动清除</span></summary>
        <ul>{trash.map(t=><li key={t.id}><div><strong>{t.meta?.title||t.name}</strong><span className="muted">{t.shotCount?`${t.shotCount} 镜 · `:""}{dateFormat.format(t.deletedAt)} 删除</span></div><button className="button ghost" onClick={()=>restore(t.id)}>恢复</button></li>)}</ul>
      </details>}
    </main>
  </div>;
}
