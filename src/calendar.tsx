import {useCallback,useEffect,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import {valid} from "./subjects";
type Task={id:string;title:string;due_date:string;status:string;priority:string;version:number};
const key=(d:Date)=>d.toLocaleDateString("en-CA");

export function Calendar({db}:{db:SupabaseClient}){
 const now=new Date();
 const [month,setMonth]=useState(new Date(now.getFullYear(),now.getMonth(),1)),[day,setDay]=useState(key(now)),[list,setList]=useState<Task[]>([]),[title,setTitle]=useState(""),[msg,setMsg]=useState("");
 const y=month.getFullYear(),m=month.getMonth();
 const load=useCallback(async()=>{
  const r=await db.from("tasks").select().gte("due_date",key(new Date(y,m,1))).lte("due_date",key(new Date(y,m+1,0))).order("created_at");
  if(r.error)setMsg(r.error.message);else setList(r.data as Task[])},[db,y,m]);
 useEffect(()=>{load();
  const ch=db.channel("calendar").on("postgres_changes",{event:"*",schema:"public",table:"tasks"},load).subscribe(s=>{if(s==="SUBSCRIBED")load()});
  addEventListener("online",load);
  return()=>{db.removeChannel(ch);removeEventListener("online",load)}},[db,load]);
 const go=(d:Date)=>{setMonth(new Date(d.getFullYear(),d.getMonth(),1));setDay(key(d))};
 const add=async(e:React.FormEvent)=>{e.preventDefault();
  const r=await db.from("tasks").insert({title:title.trim(),due_date:day,subject:valid("")});
  if(r.error)setMsg("Not saved: "+r.error.message);else{setTitle("");setMsg("Saved");load()}};
 const toggle=async(t:Task)=>{
  const r=await db.from("tasks").update({status:t.status==="done"?"todo":"done"}).eq("id",t.id).eq("version",t.version);
  setMsg(r.error?"Not saved: "+r.error.message:"");load()};
 const blanks=(month.getDay()+6)%7,days=new Date(y,m+1,0).getDate();
 return <>
  <div className="row"><button aria-label="Previous month" onClick={()=>go(new Date(y,m-1,1))}>‹</button>
   <b className="month">{month.toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</b>
   <button aria-label="Next month" onClick={()=>go(new Date(y,m+1,1))}>›</button><button onClick={()=>go(new Date())}>Today</button></div>
  <div className="cal">
   {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d=><small key={d}>{d}</small>)}
   {Array.from({length:blanks},(_,i)=><span key={"b"+i}/>)}
   {Array.from({length:days},(_,i)=>{const k=key(new Date(y,m,i+1)),n=list.filter(t=>t.due_date===k).length;
    return <button key={k} className={(k===day?"on ":"")+(k===key(new Date())?"today":"")} onClick={()=>setDay(k)}>{i+1}<em>{n?"•"+n:""}</em></button>})}
  </div>
  <section className="card form">
   <b>{new Date(day+"T00:00").toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"})}</b>
   {list.filter(t=>t.due_date===day).map(t=><label key={t.id} className={t.status==="done"?"done":""}><input type="checkbox" checked={t.status==="done"} onChange={()=>toggle(t)}/> {t.title} <small>({t.priority})</small></label>)}
   <form className="row" onSubmit={add}><input required pattern=".*\S.*" maxLength={200} placeholder="New task on this day" value={title} onChange={e=>setTitle(e.target.value)}/><button className="primary">Add</button></form>
   <small role="status">{msg}</small>
  </section>
 </>;
}
