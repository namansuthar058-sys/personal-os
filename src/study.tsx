import {useCallback,useEffect,useMemo,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";

type S={run_id:string;subject:string;duration_s:number;completed_at:string};
const DAYS=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const mins=(a:S[])=>Math.round(a.reduce((n,s)=>n+s.duration_s,0)/60);
const hm=(m:number)=>`${Math.floor(m/60)}h ${m%60}m`;
const key=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const dayStart=(s:string)=>new Date(`${s}T00:00:00`);

export function Study({db}:{db:SupabaseClient}){
 const [list,setList]=useState<S[]>([]);
 const [err,setErr]=useState("");
 const [mode,setMode]=useState<"Day"|"Week"|"Month">("Day");
 const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const [selected,setSelected]=useState(()=>key(new Date()));
 const [sub,setSub]=useState("All");

 const load=useCallback(async()=>{
  const start=new Date(month.getFullYear(),month.getMonth(),1);
  const end=new Date(month.getFullYear(),month.getMonth()+1,1);
  const r=await db.from("focus_sessions")
   .select("run_id,subject,duration_s,completed_at")
   .gte("completed_at",start.toISOString())
   .lt("completed_at",end.toISOString())
   .order("completed_at",{ascending:false}).limit(2000);
  if(r.error)setErr(r.error.message);
  else{setList(r.data as S[]);setErr("")}
 },[db,month]);

 useEffect(()=>{
  load();
  const ch=db.channel("study-statistics")
   .on("postgres_changes",{event:"*",schema:"public",table:"focus_sessions"},load)
   .subscribe(s=>{if(s==="SUBSCRIBED")load()});
  addEventListener("online",load);
  return()=>{db.removeChannel(ch);removeEventListener("online",load)};
 },[db,load]);

 const remove=async(s:S)=>{
  if(!confirm(`Delete this ${s.subject} session?`))return;
  const r=await db.from("focus_sessions").delete().eq("run_id",s.run_id).select();
  if(r.error||!r.data.length){setErr(r.error?"Not deleted: "+r.error.message:"Not deleted.");return}
  load();
 };

 const daily=useMemo(()=>{
  const map:Record<string,S[]>={};
  list.forEach(s=>{
   const k=key(new Date(s.completed_at));
   (map[k]??=[]).push(s);
  });
  return map;
 },[list]);

 const selectedSessions=daily[selected]??[];
 const selectedTotal=mins(selectedSessions);
 const selectedDate=dayStart(selected);
 const weekStart=new Date(selectedDate);
 weekStart.setDate(weekStart.getDate()-(weekStart.getDay()+6)%7);
 const weekSessions=list.filter(s=>{
  const d=new Date(s.completed_at);
  return d>=weekStart&&d<new Date(weekStart.getTime()+7*86400000);
 });
 const monthTotal=mins(list);
 const weekTotal=mins(weekSessions);
 const subjects=[...new Set(list.map(s=>s.subject))];

 const first=new Date(month.getFullYear(),month.getMonth(),1);
 const offset=(first.getDay()+6)%7;
 const daysInMonth=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const cells=Array.from({length:Math.ceil((offset+daysInMonth)/7)*7},(_,i)=>{
  const day=i-offset+1;
  return day>0&&day<=daysInMonth?new Date(month.getFullYear(),month.getMonth(),day):null;
 });
 const maxDay=Math.max(1,...Object.values(daily).map(mins));
 const heat=(d:Date)=>{
  const amount=mins(daily[key(d)]??[]);
  if(!amount)return 0;
  return Math.min(4,Math.max(1,Math.ceil(amount/maxDay*4)));
 };

 const timeline=Array.from({length:24},(_,hour)=>{
  const start=new Date(selectedDate);start.setHours(hour,0,0,0);
  const end=new Date(selectedDate);end.setHours(hour+1,0,0,0);
  const sessions=selectedSessions.filter(s=>{
   const finish=new Date(s.completed_at);
   const begin=new Date(finish.getTime()-s.duration_s*1000);
   return begin<end&&finish>start;
  });
  const seconds=sessions.reduce((sum,s)=>{
   const finish=new Date(s.completed_at);
   const begin=new Date(finish.getTime()-s.duration_s*1000);
   return sum+Math.max(0,Math.min(finish.getTime(),end.getTime())-Math.max(begin.getTime(),start.getTime()))/1000;
  },0);
  return {hour,seconds};
 });

 const moveMonth=(n:number)=>{
  const next=new Date(month.getFullYear(),month.getMonth()+n,1);
  setMonth(next);
  setSelected(key(new Date(next.getFullYear(),next.getMonth(),1)));
 };

 const selectedLabel=selectedDate.toLocaleDateString("en-IN",{
  weekday:"short",day:"numeric",month:"short",year:"numeric"
 });

 const shown=mode==="Day"?selectedSessions:
  mode==="Week"?weekSessions:list;

 const filtered=shown.filter(s=>sub==="All"||s.subject===sub);
 const total=mins(filtered);

 return <section className="card graph stats-page">
  <div className="stats-heading">
   <div>
    <span className="dashboard-eyebrow">YOUR PROGRESS</span>
    <h2>Statistics</h2>
   </div>
   <select aria-label="Filter subject" value={sub} onChange={e=>setSub(e.target.value)}>
    <option>All</option>{subjects.map(s=><option key={s}>{s}</option>)}
   </select>
  </div>

  <div className="stats-tabs">
   {(["Day","Week","Month"] as const).map(v=>
    <button key={v} className={mode===v?"on":""} onClick={()=>setMode(v)}>{v}</button>
   )}
  </div>

  <section className="stats-calendar">
   <div className="stats-month">
    <button aria-label="Previous month" onClick={()=>moveMonth(-1)}>‹</button>
    <strong>{month.toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</strong>
    <button aria-label="Next month" onClick={()=>moveMonth(1)}>›</button>
    <button className="stats-today" onClick={()=>{
     const now=new Date();setMonth(new Date(now.getFullYear(),now.getMonth(),1));setSelected(key(now));
    }}>Today</button>
   </div>

   <div className="stats-calendar-grid">
    {DAYS.map(d=><span className="stats-weekday" key={d}>{d}</span>)}
    {cells.map((d,i)=>d?
     <button key={key(d)} onClick={()=>{setSelected(key(d));setMode("Day")}}
      className={`stats-date heat-${heat(d)} ${selected===key(d)?"selected":""} ${key(d)===key(new Date())?"today":""}`}>
      <span>{d.getDate()}</span>
      {mins(daily[key(d)]??[])>0&&<small>{hm(mins(daily[key(d)]??[]))}</small>}
     </button>
     :<span key={`empty-${i}`} className="stats-empty"/>)}
   </div>

   <div className="stats-calendar-footer">
    <span><i className="heat-1"/> <i className="heat-2"/> <i className="heat-3"/> <i className="heat-4"/></span>
    <span>{month.toLocaleDateString("en-IN",{month:"short"})}: {hm(monthTotal)}</span>
   </div>
  </section>

  <section className="stats-detail">
   <h3>{selectedLabel}</h3>
   <div className="stats-detail-total">
    <span>{mode==="Day"?"Study time today":mode==="Week"?"Study time this week":"Study time this month"}</span>
    <strong>{hm(total)}</strong>
   </div>

   <h4>Daily activity</h4>
   <div className="stats-timeline">
    {timeline.map(t=><div className="stats-hour" key={t.hour}>
     <span>{t.hour===0?"12 AM":t.hour<12?`${t.hour} AM`:t.hour===12?"12 PM":`${t.hour-12} PM`}</span>
     <div className="stats-hour-track">
      <div style={{width:`${Math.min(100,t.seconds/3600*100)}%`}}/>
     </div>
     <small>{t.seconds>=60?`${Math.round(t.seconds/60)}m`:""}</small>
    </div>)}
   </div>

   <h4>Subject breakdown</h4>
   {filtered.length===0?<p>No study sessions recorded for this period.</p>:
    [...new Set(filtered.map(s=>s.subject))].map(s=>{
     const amount=mins(filtered.filter(a=>a.subject===s));
     return <div className="stats-subject" key={s}>
      <span>{s}</span><strong>{hm(amount)}</strong>
     </div>
    })}
  </section>

  {list.length>0&&<details className="stats-history">
   <summary>Sessions this month ({list.length})</summary>
   {list.map(s=><div className="line" key={s.run_id}>
    <span>{s.subject}, {s.duration_s<60?s.duration_s+"s":hm(Math.round(s.duration_s/60))}</span>
    <small>{new Date(s.completed_at).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}</small>
    <button className="del" aria-label="Delete session" onClick={()=>remove(s)}>×</button>
   </div>)}
  </details>}
  {err&&<p role="alert">{err} <button onClick={load}>Retry</button></p>}
 </section>;
}
