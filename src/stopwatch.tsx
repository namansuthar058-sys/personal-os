import {useCallback,useEffect,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import {SubjectSelect,valid} from "./subjects";
type W={subject:string;run_id:string|null;started_at:string;paused_at:string|null;paused_s:number};
export const Ticks=({lit}:{lit:number})=><svg viewBox="0 0 200 200" aria-hidden="true">{Array.from({length:60},(_,i)=><line key={i} x1="100" y1="6" x2="100" y2="18" transform={`rotate(${i*6} 100 100)`} className={i<lit?(i===lit-1?"lit lead":"lit"):""}/>)}</svg>;

export function Stopwatch({db}:{db:SupabaseClient}){
 const [w,setW]=useState<W|null>(null),[pickd,setSub]=useState(""),[off,setOff]=useState(0),[now,setNow]=useState(Date.now()),[err,setErr]=useState(""),[gear,setGear]=useState(false);
 const sub=valid(pickd);
 const load=useCallback(async()=>{const a=Date.now();
  const [r,n]=await Promise.all([db.from("stopwatches").select().maybeSingle(),db.rpc("server_now")]);
  const e=r.error||n.error;if(e){setErr(e.message);return}
  setW(r.data as W|null);setOff(Date.parse(n.data)-(a+Date.now())/2);setErr("")},[db]);
 useEffect(()=>{load();
  const ch=db.channel("watch").on("postgres_changes",{event:"*",schema:"public",table:"stopwatches"},load).subscribe(s=>{if(s==="SUBSCRIBED")load()});
  const i=setInterval(()=>setNow(Date.now()),500);addEventListener("online",load);
  return()=>{clearInterval(i);db.removeChannel(ch);removeEventListener("online",load)}},[db,load]);
 const act=async(a:string)=>{const r=await db.rpc("stopwatch_action",{p_action:a,p_subject:sub});if(r.error)setErr(r.error.message);else{setErr("");load()}};
 const on=!!w?.run_id,secs=on?Math.max(0,Math.floor(((w!.paused_at?Date.parse(w!.paused_at):now+off)-Date.parse(w!.started_at))/1000-w!.paused_s)):0;
 const two=(n:number)=>String(n).padStart(2,"0");
 return <section className="card timer">
  <button className="gear" aria-label="Stopwatch settings" aria-expanded={gear} onClick={()=>setGear(!gear)}>⚙</button>
  {gear&&<SubjectSelect db={db} disabled={on} value={on?w!.subject:sub} onChange={setSub}/>}
  <div className="watch"><Ticks lit={on?secs%60+1:0}/><b>{secs>=3600&&Math.floor(secs/3600)+":"}{two(Math.floor(secs/60)%60)}:{two(secs%60)}</b><small>{on?w!.subject:sub}</small></div>
  <div className="row"><button className="primary" onClick={()=>act(!on?"start":w!.paused_at?"resume":"pause")}>{!on?"Start":w!.paused_at?"Resume":"Pause"}</button>
   {on&&<><button onClick={()=>act("save")}>Finish</button><button onClick={()=>act("discard")}>Discard</button></>}</div>
  <p role="status">{err||"Finish saves runs of 1 minute or more."}</p>
 </section>;
}
