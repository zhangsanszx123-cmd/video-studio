"use client";
import { useRef, useState } from "react";
import { allVisualStyles, type VisualStyle } from "@/lib/visual-styles";

function Thumbnail({ style, small=false }: {style:VisualStyle;small?:boolean}) {
  if(style.thumbnail<0)return <span className={`style-thumb style-thumb-text ${small?"small":""}`} aria-hidden>{style.name.slice(0,2)}</span>;
  const scale=small?42/68:1;
  const x=6+76*(style.thumbnail%10), y=1+124*Math.floor(style.thumbnail/10);
  return <span className={`style-thumb ${small?"small":""}`} aria-hidden style={{backgroundImage:'url("/style-reference.png")',backgroundSize:`${815*scale}px ${643*scale}px`,backgroundPosition:`-${x*scale}px -${y*scale}px`}}/>;
}

export default function StylePicker({value,onChange,disabled}:{value:string;onChange:(value:string)=>void;disabled:boolean}) {
  const [query,setQuery]=useState("");const [category,setCategory]=useState("全部");
  const panel=useRef<HTMLDetailsElement>(null);
  const selected=allVisualStyles.find(style=>style.name===value);
  const filtered=allVisualStyles.filter(style=>(category==="全部"||style.category===category)&&`${style.name} ${style.description}`.includes(query.trim()));
  return <div className="style-picker"><label className="field-label" id="style-picker-label">画面风格</label><details ref={panel}>
    <summary aria-labelledby="style-picker-label" aria-disabled={disabled} onClick={e=>{if(disabled)e.preventDefault();}}>{selected && <Thumbnail style={selected} small/>}<span><strong>{value}</strong><small>点击选择画风</small></span><span className="style-expand" aria-hidden>⌄</span></summary>
    <div className="style-catalog"><input className="style-search" aria-label="搜索画风" type="search" placeholder="搜索画风，例如 水墨、写实、动漫" value={query} disabled={disabled} onChange={e=>setQuery(e.target.value)}/>
      <div className="style-categories" aria-label="画风分类">{["全部","解说模板","写实","动漫","国风","3D","手绘","科幻","原有画风"].map(name=><button key={name} type="button" disabled={disabled} aria-pressed={category===name} onClick={()=>setCategory(name)}>{name}</button>)}</div>
      <div className="style-grid" aria-label="画风列表">{filtered.map(style=><button className={`style-card ${value===style.name?"selected":""}`} key={style.name} type="button" title={style.description} aria-pressed={value===style.name} disabled={disabled} onClick={()=>{onChange(style.name);if(panel.current)panel.current.open=false;}}><Thumbnail style={style}/><span>{style.name}</span>{style.pack&&<small className="style-pack-tag">含成片包装</small>}{value===style.name&&<span className="style-check" aria-hidden>✓</span>}</button>)}</div>
      {!filtered.length&&<p className="style-empty">未找到匹配画风，试试其他关键词。</p>}
      <p className="style-reference-note">参考缩略图来自你提供的画风图，仅用于说明视觉方向，生成效果以实际出图为准。</p>
    </div>
  </details><p className="style-selection-note">选中的画风用于后续生成。已有分镜图如需换风格，请点击“重新生成图片”。{selected?.pack&&"「解说模板」类画风还会套用整套成片包装（字幕、开场、水印、转场）。"}</p></div>;
}
