"use client";
import { useEffect, useState } from "react";
import type { Shot } from "@/lib/contracts";
import { guessMotion, motionOptions } from "./shot-video";

type Job = { id: string; status: string; stage: string; progress: number; url?: string; seconds?: number; hasAudio?: boolean; hasSubtitles?: boolean };
type Props = { shots: Shot[]; tasks: Record<number,string>; ratio: string; audio: string; disabled: boolean; onBusy: (busy: boolean) => void; onCompleted?: (id:string)=>void; onSpeechReady?: (id:string)=>void; projectKey?:string };

export default function FinalVideo({ shots, tasks, ratio, audio, disabled, onBusy, onCompleted, onSpeechReady, projectKey }: Props) {
  const [id,setId] = useState("");
  const [job,setJob] = useState<Job | null>(null);
  const [submitting,setSubmitting] = useState(false);
  const [includeAudio,setIncludeAudio] = useState(true);
  const [includeSubtitles,setIncludeSubtitles] = useState(true);
  const [subtitleFontSize,setSubtitleFontSize] = useState(56);
  const [message,setMessage] = useState("");
  const [queryTick,setQueryTick] = useState(0);
  const storageKey = `yingke-final-captioned:${ratio}:${shots.map(s=>tasks[s.id] || `missing-${s.id}`).join(",")}`;
  const fontKey=projectKey?`yingke-subtitle-font-size:${projectKey}`:"yingke-subtitle-font-size";
  useEffect(()=>{try{const size=Number(localStorage.getItem(fontKey)||localStorage.getItem("yingke-subtitle-font-size"));if(Number.isInteger(size) && size>=24 && size<=96)setSubtitleFontSize(size);}catch{}},[fontKey]);
  function changeFontSize(size:number){if(!Number.isInteger(size)||size<24||size>96)return;setSubtitleFontSize(size);try{localStorage.setItem(fontKey,String(size));}catch{}}

  useEffect(()=>{
    setJob(null); setMessage("");
    try { setId(localStorage.getItem(storageKey) || ""); } catch { setId(""); }
  },[storageKey]);

  useEffect(()=>{
    if (!id) return;
    let cancelled=false; let timer: ReturnType<typeof setTimeout>;
    const abort = new AbortController();
    async function poll(){
      try {
        const response=await fetch(`/api/videos/${id}`,{cache:"no-store",signal:abort.signal});
        const data=await response.json();
        if (!response.ok) throw new Error(data.error || "查询合成进度失败。");
        if(cancelled) return;
        setJob(data);
        if(data.status==="completed")onCompleted?.(data.id);
        const pending=["queued","rendering"].includes(data.status);
        onBusy(pending);
        if(pending) timer=setTimeout(poll,2000);
      } catch(e){if(!cancelled){setMessage(e instanceof Error ? e.message : "读取合成进度失败。");onBusy(false);}}
    }
    poll(); return ()=>{cancelled=true;abort.abort();clearTimeout(timer);};
  },[id,queryTick,onBusy,onCompleted]);

  async function compose(){
    setSubmitting(true);setMessage("");onBusy(true);
    try {
      const ids:string[]=[];
      for(const shot of shots){
        const imageTaskId=tasks[shot.id];
        if(!imageTaskId) throw new Error(`分镜 ${shot.id} 尚未生成图片，请先生成图片和分镜视频。`);
        let seconds=4,motion=guessMotion(shot.motion);
        try{const options=JSON.parse(localStorage.getItem(`yingke-video-options:${imageTaskId}:${ratio}`)||"null");if(options?.seconds>=2 && options.seconds<=15) seconds=options.seconds;if(typeof options?.motion==="string" && options.motion in motionOptions) motion=options.motion;}catch{}
        const jobId=localStorage.getItem(`yingke-video:${imageTaskId}:${ratio}:${seconds}:${motion}`);
        if(!jobId) throw new Error(`分镜 ${shot.id} 尚未渲染，请先点击“渲染全部视频”。`);
        const response=await fetch(`/api/videos/${jobId}`,{cache:"no-store",signal:AbortSignal.timeout(30_000)});
        if(!response.ok) throw new Error(`分镜 ${shot.id} 的视频不存在，请重新渲染。`);
        const data=await response.json();
        if(data.status!=="completed") throw new Error(`分镜 ${shot.id} 尚未渲染完成，请完成后再合成。`);
        ids.push(jobId);
      }
      const form=new FormData();form.append("jobIds",JSON.stringify(ids));
      form.append("subtitles",String(includeSubtitles));
      form.append("subtitleFontSize",String(subtitleFontSize));
      if(includeAudio) {
        const narration=shots.map(s=>s.narration).join("").trim();
        let speechId="";
        try {
          const cached=localStorage.getItem(`yingke-speech:${narration}`);
          if(cached){const response=await fetch(`/api/speech/${cached}?format=json`,{cache:"no-store"});if(response.ok){const metadata=await response.json();if(metadata.text===narration && metadata.captions?.length) speechId=cached;}}
        } catch {}
        if(!speechId && !includeSubtitles && audio){const response=await fetch(audio);if(!response.ok) throw new Error("读取配音失败，请重新生成配音。");form.append("audio",await response.blob(),"narration.mp3");}
        else {
          if(!speechId){
            setMessage("正在生成咪仔配音及同步字幕时间戳，按配音服务商规则计费…");
            const response=await fetch("/api/speech",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:narration}),signal:AbortSignal.timeout(120_000)});
            if(!response.ok){const data=await response.json();throw new Error(data.error||"生成配音失败。");}
            speechId=response.headers.get("X-Speech-Id") || "";
            await response.arrayBuffer();
            if(!speechId) throw new Error("未获取配音字幕记录，请重试。");
            try{localStorage.setItem(`yingke-speech:${narration}`,speechId);}catch{}
          }
          form.append("speechId",speechId);
          onSpeechReady?.(speechId);
        }
      }
      const response=await fetch("/api/videos/compose",{method:"POST",body:form,signal:AbortSignal.timeout(120_000)});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error||"创建合成任务失败。");
      try{localStorage.setItem(storageKey,data.id);}catch{}
      setMessage("");setJob(data);setId(data.id);
    }catch(e){setMessage(e instanceof Error?e.message:"合成失败，请重试。");onBusy(false);}
    finally{setSubmitting(false);}
  }
  const active=submitting || !!job && ["queued","rendering"].includes(job.status);
  return <section className="panel final-video"><div className="section-title"><div><h2>完整视频</h2><p>按当前分镜顺序拼接，输出一个 MP4。</p></div><button className="button primary" disabled={disabled || active || !shots.length} onClick={compose}>{active ? "正在合成…" : job?.url ? "重新合成完整视频" : "合成完整视频"}</button></div>
    <label className="final-audio-option"><input type="checkbox" checked={includeAudio} disabled={active || disabled} onChange={e=>{setIncludeAudio(e.target.checked);if(!e.target.checked)setIncludeSubtitles(false);}} />咪仔配音 <span>自动生成或复用与当前文案一致的配音</span></label>
    <label className="final-audio-option"><input type="checkbox" checked={includeSubtitles} disabled={active || disabled} onChange={e=>{setIncludeSubtitles(e.target.checked);if(e.target.checked)setIncludeAudio(true);}} />同步字幕 <span>按真实配音时间戳显示，白字黑描边，烧录进 MP4</span></label>
    {includeSubtitles && <div className="subtitle-size-setting"><div className="subtitle-size-controls"><label htmlFor="subtitle-font-size">字幕字号</label><input id="subtitle-font-size" type="range" min={24} max={96} step={1} value={subtitleFontSize} disabled={active || disabled} onChange={e=>changeFontSize(Number(e.target.value))}/><output htmlFor="subtitle-font-size">{subtitleFontSize} px</output><button type="button" className="text-button" disabled={active || disabled} onClick={()=>changeFontSize(56)}>恢复默认</button></div><div className="subtitle-size-preview"><span style={{fontSize:`${subtitleFontSize/3}px`}}>把想法，变成画面。</span></div><p className="final-note">字号对应最终1080p画面；下方为缩小预览。调整后点击“重新合成完整视频”生效。</p></div>}
    <p className="final-note">默认带配音和字幕，不加背景音乐；缺少对应配音时会调用咪仔生成。画面按配音总时长适配，镜头切换尚未逐句对齐。</p>
    {active && <div className="batch-message" role="status"><p>{job?.stage || "正在检查分镜"} · {job?.progress || 0}%</p><progress max={100} value={job?.progress || 0} aria-label="完整视频合成进度" /></div>}
    {message && <p className="notice" role="status">{message}{id && <button className="text-button" onClick={()=>{setMessage("");setQueryTick(n=>n+1);}}>重新查询</button>}</p>}
    {job?.status==="failed" && <p className="notice" role="status">{job.stage}</p>}
    {job?.url && <div className="final-result"><video controls playsInline preload="metadata" src={job.url} aria-label="完整视频预览" /><div><a className="button primary" href={job.url} download="full-video.mp4">下载完整 MP4</a><p>{job.seconds?.toFixed(1)} 秒 · {ratio} · {job.hasAudio ? "咪仔配音" : "无声视频"} · {job.hasSubtitles ? "同步字幕" : "无字幕"} · 无背景音乐</p></div></div>}
  </section>;
}
