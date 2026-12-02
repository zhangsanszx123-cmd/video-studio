export type TimedWord = { word: string; startTime: number; endTime: number };
export type Caption = { text: string; start: number; end: number };
export function makeCaptions(words: TimedWord[]): Caption[] {
  const cues: Caption[] = []; let current: Caption | null = null;
  for (const w of words) {
    if (typeof w.word !== "string" || !Number.isFinite(w.startTime) || !Number.isFinite(w.endTime) || w.endTime <= w.startTime || w.startTime < 0) continue;
    if (current && (Array.from(current.text + w.word).length > 18 || w.startTime - current.end > .5)) { cues.push(current); current = null; }
    if (!current) current = { text: w.word, start: w.startTime, end: w.endTime };
    else { current.text += w.word; current.end = Math.max(current.end, w.endTime); }
    if (/[。！？!?；;]$/.test(w.word) || (/[，,：:]$/.test(w.word) && Array.from(current.text).length >= 8)) { cues.push(current); current = null; }
  }
  if (current) cues.push(current);
  // Keep very short trailing words with their preceding line instead of flashing a tiny cue.
  for (let i = 1; i < cues.length; i++) {
    if (Array.from(cues[i].text).length <= 3 && cues[i].start - cues[i-1].end < .2 && Array.from(cues[i-1].text + cues[i].text).length <= 24) {
      cues[i-1].text += cues[i].text; cues[i-1].end = cues[i].end; cues.splice(i,1); i--;
    }
  }
  return cues;
}
function clock(seconds: number) {
  const ms = Math.round(seconds * 1000);
  return `${String(Math.floor(ms/3600000)).padStart(2,"0")}:${String(Math.floor(ms/60000)%60).padStart(2,"0")}:${String(Math.floor(ms/1000)%60).padStart(2,"0")},${String(ms%1000).padStart(3,"0")}`;
}
export function toSrt(cues: Caption[]) { return cues.map((c,i)=>`${i+1}\n${clock(c.start)} --> ${clock(c.end)}\n${c.text}\n`).join("\n"); }
export function toAss(cues: Caption[], ratio: string, fontSize = 56) {
  if (!Number.isInteger(fontSize) || fontSize < 24 || fontSize > 96) throw new Error("字幕字号需为24到96之间的整数。");
  const width=ratio==="16:9"?1920:1080, height=ratio==="16:9"?1080:1920;
  const time=(seconds:number)=>{const cs=Math.round(seconds*100);return `${Math.floor(cs/360000)}:${String(Math.floor(cs/6000)%60).padStart(2,"0")}:${String(Math.floor(cs/100)%60).padStart(2,"0")}.${String(cs%100).padStart(2,"0")}`;};
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${width}\nPlayResY: ${height}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Microsoft YaHei,${fontSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,3,1,2,60,60,${ratio==="16:9"?60:140},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + cues.map(c=>`Dialogue: 0,${time(c.start)},${time(c.end)},Default,,0,0,0,,${c.text.replace(/\\/g,"＼").replace(/[{}]/g,"").replace(/\r?\n/g,"\\N")}`).join("\n");
}

