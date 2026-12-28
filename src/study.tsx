import {useCallback,useEffect,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
type S={run_id:string;subject:string;duration_s:number;completed_at:string};
const DAYS=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const mins=(a:S[])=>Math.round(a.reduce((n,s)=>n+s.duration_s,0)/60);
const hm=(m:number)=>`${Math.floor(m/60)}h ${m%60}m`;

export function Study({db}:{db:SupabaseClient}){
 const [list,setList]=useState<S[]|null>(null),[err,setErr]=useState(""),[sub,setSub]=useState("All"),[pick,setPick]=useState<number|null>(null);
 const today=new Date(),idx=(today.getDay()+6)%7;
 const at=(n:number)=>new Date(today.getFullYear(),today.getMonth(),today.getDate()-idx+n);
 const load=useCallback(async()=>{
  const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7-7);
  const r=await db.from("focus_sessions").select("run_id,subject,duration_s,completed_at").gte("completed_at",d.toISOString()).order("completed_at",{ascending:false}).limit(1000);
  if(r.error)setErr(r.error.message);else{setList(r.data as S[]);setErr("")}},[db]);
 useEffect(()=>{load();
  const ch=db.channel("study").on("postgres_changes",{event:"*",schema:"public",table:"focus_sessions"},load).subscribe(s=>{if(s==="SUBSCRIBED")load()});
  addEventListener("online",load);
  return()=>{db.removeChannel(ch);removeEventListener("online",load)}},[db,load]);
 const remove=async(s:S)=>{if(!confirm(`Delete this ${s.subject} session?`))return;
  const r=await db.from("focus_sessions").delete().eq("run_id",s.run_id).select();
  if(r.error||!r.data.length){setErr(r.error?"Not deleted: "+r.error.message:"Not deleted.");return}load()};
 if(!list)return <p>{err||"Loading…"}</p>;
 const between=(a:Date,b:Date,from=list)=>from.filter(s=>{const t=new Date(s.completed_at);return t>=a&&t<b});
 const chosen=list.filter(s=>sub==="All"||s.subject===sub);
 const week=between(at(0),at(7),chosen),total=mins(week),prev=mins(between(at(-7),at(0),chosen));
 const vals=DAYS.slice(0,idx+1).map((_,i)=>mins(between(at(i),at(i+1),chosen)));
 const max=Math.max(60,...vals),x=(i:number)=>20+i*60,y=(v:number)=>170-v/max*150;
 // control points share their neighbour's height, so the curve never dips below real values
 const line=vals.map((v,i)=>i?`C${x(i)-30},${y(vals[i-1])} ${x(i)-30},${y(v)} ${x(i)},${y(v)}`:`M${x(0)},${y(v)}`).join("");
 const all=between(at(0),at(7)),subjects=[...new Set(list.map(s=>s.subject))];
 return <section className="card graph">
  <div className="row"><b>This week: {hm(total)}</b>
   <select aria-label="Subject" value={sub} onChange={e=>setSub(e.target.value)}><option>All</option>{subjects.map(s=><option key={s}>{s}</option>)}</select></div>
  <p>Last week in total: {hm(prev)}</p>
  <svg viewBox="0 0 400 195" role="img" aria-label="Study minutes per day this week">
   <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity=".45"/><stop offset="1" stopColor="var(--accent)" stopOpacity="0"/></linearGradient></defs>
   {[20,70,120,170].map(g=><line key={g} x1="20" x2="380" y1={g} y2={g} stroke="var(--line)" strokeDasharray="4"/>)}
   <path d={`${line}L${x(idx)},170L${x(0)},170Z`} fill="url(#g)"/>
   <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5"/>
   {vals.map((v,i)=><circle key={i} cx={x(i)} cy={y(v)} r={pick===i?7:4} fill="var(--accent)" onClick={()=>setPick(i)} onMouseEnter={()=>setPick(i)}><title>{DAYS[i]}: {hm(v)}</title></circle>)}
   {DAYS.map((d,i)=><text key={d} x={x(i)} y="190" textAnchor="middle" fontSize="13" fill="var(--muted)">{d}</text>)}
  </svg>
  <p role="status">{err||(pick!==null&&pick<=idx?`${DAYS[pick]}: ${hm(vals[pick])}`:all.length?"Tap a point for its time.":"No focus sessions this week yet.")}</p>
  {[...new Set(all.map(s=>s.subject))].map(s=><p key={s}>{s}: {hm(mins(all.filter(a=>a.subject===s)))}</p>)}
  {list.length>0&&<details><summary>Sessions (this and last week)</summary>
   {list.map(s=><div className="line" key={s.run_id}><span>{s.subject}, {s.duration_s<60?s.duration_s+"s":hm(Math.round(s.duration_s/60))}</span><small>{new Date(s.completed_at).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}</small><button className="del" aria-label="Delete session" onClick={()=>remove(s)}>×</button></div>)}
  </details>}
 </section>;
}
