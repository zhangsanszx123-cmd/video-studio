"use client";
import { useRef, useState } from "react";
import { allVisualStyles, type VisualStyle } from "@/lib/visual-styles";

function Thumbnail({ style, small=false }: {style:VisualStyle;small?:boolean}) {
  if(style.thumbnailSrc)return <span className={`style-thumb ${small?"small":""}`} aria-hidden style={{backgroundImage:`url("${style.thumbnailSrc}")`,backgroundSize:"cover",backgroundPosition:"center"}}/>;
  if(style.thumbnail<0)return <span className={`style-thumb style-thumb-text ${small?"small":""}`} aria-hidden>{style.name.slice(0,2)}</span>;
  const scale=small?42/68:1;
  const x=6+76*(style.thumbnail%10), y=1+124*Math.floor(style.thumbnail/10);
  return <span className={`style-thumb ${small?"small":""}`} aria-hidden style={{backgroundImage:'url("/style-reference.png")',backgroundSize:`${815*scale}px ${643*scale}px`,backgroundPosition:`-${x*scale}px -${y*scale}px`}}/>;
}

export default function StylePicker({value,onChange,disabled}:{value:string;onChange:(value:string)=>void;disabled:boolean}) {
  const [query,setQuery]=useState("");const [category,setCategory]=useState("全部");
  const panel=useRef<HTMLDialogElement>(null);
  const selected=allVisualStyles.find(style=>style.name===value);
  const filtered=allVisualStyles.filter(style=>(category==="全部"||style.category===category)&&`${style.name} ${style.description}`.includes(query.trim()));
  return <div className="style-picker"><span className="field-label" id="style-picker-label">画面风格</span>
    <button type="button" className="style-current" aria-labelledby="style-picker-label style-current-name" aria-haspopup="dialog" disabled={disabled} onClick={()=>panel.current?.showModal()}>{selected && <Thumbnail style={selected} small/>}<span className="style-current-copy"><strong id="style-current-name">{value}</strong><small>{selected?.pack ? "含字幕、开场与成片包装" : "统一全片画面风格"}</small></span><span className="style-change">更换</span></button>
    <dialog ref={panel} className="style-dialog" aria-labelledby="style-dialog-title" onClick={e=>{if(e.target===e.currentTarget)panel.current?.close();}}>
    <div className="style-dialog-content"><header className="style-dialog-heading"><div><h2 id="style-dialog-title">选择画面风格</h2><p>为整条视频选择统一的视觉语言。</p></div><button type="button" className="button ghost" aria-label="关闭画风选择" onClick={()=>panel.current?.close()}>关闭</button></header>
    <div className="style-catalog"><input className="style-search" aria-label="搜索画风" type="search" placeholder="搜索画风，例如 水墨、写实、动漫" value={query} disabled={disabled} onChange={e=>setQuery(e.target.value)}/>
      <div className="style-categories" aria-label="画风分类">{["全部","解说模板","写实","动漫","国风","3D","手绘","科幻","原有画风"].map(name=><button key={name} type="button" disabled={disabled} aria-pressed={category===name} onClick={()=>setCategory(name)}>{name}</button>)}</div>
      <div className="style-grid" aria-label="画风列表">{filtered.map(style=><button className={`style-card ${value===style.name?"selected":""}`} key={style.name} type="button" title={style.description} aria-pressed={value===style.name} disabled={disabled} onClick={()=>{onChange(style.name);panel.current?.close();}}><Thumbnail style={style}/><span>{style.name}</span>{style.pack&&<small className="style-pack-tag">含成片包装</small>}{value===style.name&&<span className="style-check" aria-hidden>✓</span>}</button>)}</div>
      {!filtered.length&&<p className="style-empty">未找到匹配画风，试试其他关键词。</p>}
      <p className="style-reference-note">参考缩略图包含你提供的画风图和 AI 生成示例，仅用于说明视觉方向，生成效果以实际出图为准。</p>
      <p className="style-selection-note">已有画面不会自动更换风格，需要在分镜页重新生成。解说模板还会同步调整字幕、开场、水印和转场。</p>
    </div></div></dialog></div>;
}
