"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/components/project-provider";
import StylePicker from "@/components/style-picker";
import { genres,platforms,type StudioConfig } from "@/lib/contracts";
import { checkScript, normalizeSpeed, SPEECH_SPEED } from "@/lib/script-check";
import { applyStyle, packOf } from "@/lib/style-packs";
const example="道家识人术就一条：反过来看。不看相，不问卦，就看一样，看他多什么。一个人拼命往外显摆的，恰恰是他最缺的。总说自己不在乎钱的，往往最在乎钱；逢人就讲自己多忙的，其实最怕被人看轻。下次再遇到这样的人，你就懂了。关注我，下期教你看穿第二种人。";

function Segmented<T extends string>({label,value,options,disabled,onChange}:{label:string;value:T;options:readonly {value:T;label:string;hint?:string}[];disabled:boolean;onChange:(v:T)=>void}){
  return <fieldset className="field"><legend>{label}</legend><div className="segmented">{options.map(o=><button key={o.value} type="button" aria-pressed={value===o.value} disabled={disabled} onClick={()=>onChange(o.value)}>{o.label}{o.hint&&<small>{o.hint}</small>}</button>)}</div></fieldset>;
}

export default function Setup(){
  const {project,update,save,locked}=useProject();const router=useRouter();const [error,setError]=useState("");const [moving,setMoving]=useState(false);
  const config=project.config;
  const setConfig=(patch:Partial<StudioConfig>)=>update({config:{...config,...patch}});
  const speed=normalizeSpeed(config.speechSpeed);
  // New speed needs new speech; mark existing speech for regeneration.
  const setSpeed=(value:number)=>update(p=>({config:{...p.config,speechSpeed:normalizeSpeed(value)},...(p.speechId?{speechStale:true}:{})}));
  const report=checkScript(project.text,config.platform,config.speechSpeed);
  const [styleNotice,setStyleNotice]=useState("");
  function chooseStyle(style:string){
    const before=packOf(config.style),after=packOf(style);
    update(p=>applyStyle(p,style));
    if(before===after){setStyleNotice("");return;}
    const images=Object.keys(project.tasks).length?"已生成的画面不会自动换风格，需要的话请在分镜页重新生成。":"";
    setStyleNotice(after?`已套用「${style}」的成片包装：字幕、开场、水印、转场和分镜密度（${after==="warm"?"标准":"精简"}）已同步调整，可在成片页微调。${images}`:`已恢复默认的爆款包装（字幕、标题条、进度条、片尾卡等）。${images}`);
  }
  async function next(){if(!project.text.trim()){setError("请先输入文案。");return;}setMoving(true);try{update({step:2});await save();router.push(`/projects/${project.id}/storyboard`);}catch{setError("项目尚未保存成功，请重试。");}finally{setMoving(false);}}
  return <div className="page">
    <div className="page-head"><div><h1>文案与方向</h1><p>先把要说的话写清楚，再决定它在哪个平台、用什么画风讲。</p></div></div>
    <div className="setup-layout">
      <section className="surface script-editor">
        <input aria-label="项目名称" className="title-input" value={project.name} maxLength={80} disabled={locked} onChange={e=>update({name:e.target.value})}/>
        <div className="field-row"><label htmlFor="project-script">口播文案</label><button className="link-button" disabled={locked} onClick={()=>update({text:example})}>填入示例文案</button></div>
        <textarea id="project-script" className="script-textarea" value={project.text} maxLength={10000} disabled={locked} onChange={e=>update({text:e.target.value})} placeholder="粘贴完整口播文案。拆分镜时会逐字保留原文，不会改写。"/>
        <div className="script-meta"><span>{report.chars} 字</span><span>约 {Math.round(report.seconds)} 秒</span><span>{project.text.length.toLocaleString()} / 10,000</span></div>
      </section>
      <aside className="setup-side">
        <section className="surface">
          <h2>文案体检 <span className={`score is-${report.score>=3?"good":report.score>=2?"ok":"weak"}`}>{project.text.trim()?`${report.score} / 4`:"—"}</span></h2>
          {project.text.trim()?<ul className="checklist">{report.checks.map(c=><li key={c.tip} className={c.ok?"is-ok":"is-warn"}><strong>{c.label}</strong>{!c.ok&&<p>{c.tip}</p>}</li>)}</ul>:<p className="muted">输入文案后，这里会提示开头钩子、句子长度、行动引导和时长。</p>}
        </section>
        <section className="surface settings-stack">
          <h2>发布与画面</h2>
          <Segmented label="发布平台" value={config.platform||"抖音"} disabled={locked} options={platforms.map(p=>({value:p,label:p}))} onChange={platform=>setConfig({platform})}/>
          <Segmented label="内容类型" value={config.genre||"知识"} disabled={locked} options={genres.map(g=>({value:g,label:g}))} onChange={genre=>setConfig({genre})}/>
          <p className="field-note">平台和内容类型决定分镜的叙事结构，比如知识类用“反常识开头、拆解、金句、引导关注”。</p>
          <Segmented label="画面比例" value={config.ratio} disabled={locked} options={[{value:"9:16",label:"竖屏",hint:"9:16"},{value:"16:9",label:"横屏",hint:"16:9"}] as const} onChange={ratio=>setConfig({ratio})}/>
          <StylePicker value={config.style} disabled={locked} onChange={chooseStyle}/>
          {styleNotice&&<p className="field-note" role="status">{styleNotice}</p>}
          <div className="field-grid">
            <label className="field"><span>分镜密度</span><select className="input" value={config.shotDensity||"精简"} disabled={locked} onChange={e=>setConfig({shotDensity:e.target.value as StudioConfig["shotDensity"]})}><option value="精简">精简 · 约60字一镜</option><option value="标准">标准 · 约35字一镜</option><option value="细致">细致 · 约20字一镜</option></select></label>
            <label className="field"><span>运镜力度</span><select className="input" value={config.pace} disabled={locked} onChange={e=>setConfig({pace:e.target.value as StudioConfig["pace"]})}><option value="紧凑">紧凑</option><option value="标准">舒缓</option></select></label>
            <label className="field"><span>图片清晰度</span><select className="input" value={config.imageResolution||"1k"} disabled={locked} onChange={e=>setConfig({imageResolution:e.target.value as StudioConfig["imageResolution"]})}><option value="1k">1K（推荐）</option><option value="2k">2K</option><option value="4k">4K</option></select></label>
          </div>
          <label className="field"><span>配音语速 <output>{speed.toFixed(2)}x</output></span><input type="range" min={SPEECH_SPEED.min} max={SPEECH_SPEED.max} step={SPEECH_SPEED.step} value={speed} disabled={locked} onChange={e=>setSpeed(Number(e.target.value))} aria-label="配音语速"/></label>
          <p className="field-note">新项目默认 1.30x，抖音口播常用 1.10x–1.30x。语速影响时长估算和最终配音，改动后已有配音需重新生成。</p>
        </section>
      </aside>
    </div>
    {error&&<div className="banner is-error" role="alert">{error}</div>}
    <div className="page-actions"><span className="muted">修改会自动保存。</span><button className="button primary large" disabled={locked||moving||!project.text.trim()} onClick={next}>{moving?"正在保存…":"下一步：制作分镜"}</button></div>
  </div>;
}
