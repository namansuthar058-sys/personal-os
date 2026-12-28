import {useCallback,useEffect,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
type Habit={id:string;name:string;per_week:number};
type Log={habit_id:string;day:string};
const back=(n:number)=>{const d=new Date();d.setDate(d.getDate()-n);return d};
const key=(d:Date)=>d.toLocaleDateString("en-CA");

export function Habits({db,mini}:{db:SupabaseClient;mini?:boolean}){
 const [open,setOpen]=useState(false);
 const [habits,setH]=useState<Habit[]|null>(null),[logs,setL]=useState<Log[]>([]),[name,setN]=useState(""),[per,setP]=useState(7),[msg,setMsg]=useState("");
 const load=useCallback(async()=>{
  const [h,l]=await Promise.all([db.from("habits").select().order("created_at"),db.from("habit_logs").select("habit_id,day").gte("day",key(back(365))).order("day",{ascending:false}).limit(1000)]);
  const e=h.error||l.error;if(e){setMsg(e.message);return}
  setH(h.data as Habit[]);setL(l.data as Log[])},[db]);
 useEffect(()=>{load();
  const ch=db.channel("habits").on("postgres_changes",{event:"*",schema:"public",table:"habits"},load).on("postgres_changes",{event:"*",schema:"public",table:"habit_logs"},load).subscribe(s=>{if(s==="SUBSCRIBED")load()});
  addEventListener("online",load);
  return()=>{db.removeChannel(ch);removeEventListener("online",load)}},[db,load]);
 const done=(r:{error:{message:string}|null})=>{setMsg(r.error?"Not saved: "+r.error.message:"");load();return !r.error};
 const add=async(e:React.FormEvent)=>{e.preventDefault();if(done(await db.from("habits").insert({name:name.trim(),per_week:per}))){setN("");setOpen(false)}};
 const toggle=async(id:string,day:string,on:boolean)=>done(on?await db.from("habit_logs").delete().eq("habit_id",id).eq("day",day):await db.from("habit_logs").upsert({habit_id:id,day},{onConflict:"habit_id,day",ignoreDuplicates:true}));
 const rename=async(h:Habit)=>{const v=prompt("Habit name",h.name)?.trim();if(v)done(await db.from("habits").update({name:v}).eq("id",h.id))};
 const remove=async(h:Habit)=>{if(confirm(`Delete “${h.name}” and its history?`))done(await db.from("habits").delete().eq("id",h.id))};
 const monday=(new Date().getDay()+6)%7;
 const form=<form className="card row form-row" onSubmit={add}>
   <input required pattern=".*\S.*" maxLength={80} placeholder="New habit" value={name} onChange={e=>setN(e.target.value)}/>
   <select aria-label="Target" value={per} onChange={e=>setP(+e.target.value)}>{[1,2,3,4,5,6,7].map(n=><option key={n} value={n}>{n}× a week</option>)}</select>
   <button className="primary">Add</button></form>;
 const head=(t:string)=><div className="head"><b>{t}</b><button aria-label={open?"Close":"Add"} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?"×":"+"}</button></div>;
 if(mini)return <>{head("Today’s habits")}{open&&form}<small role="status">{msg}</small>
  {habits&&!habits.length&&<p>No habits yet.</p>}{!habits&&<p>Loading…</p>}
  {habits?.map(h=>{const d=key(back(0)),on=logs.some(l=>l.habit_id===h.id&&l.day===d);
   return <div className="line" key={h.id}><label><input type="checkbox" checked={on} onChange={()=>toggle(h.id,d,on)}/><span className={on?"done":""}>{h.name}</span></label><button className="del" aria-label={"Delete "+h.name} onClick={()=>remove(h)}>×</button></div>})}
 </>;
 return <>
  {form}
  <p role="status">{msg||(!habits?"Loading…":habits.length?"":"No habits yet.")}</p>
  {habits?.map(h=>{const days=new Set(logs.filter(l=>l.habit_id===h.id).map(l=>l.day));
   let i=days.has(key(back(0)))?0:1,streak=0;while(days.has(key(back(i++))))streak++;
   const week=Array.from({length:monday+1},(_,n)=>key(back(n))).filter(d=>days.has(d)).length;
   return <article className="card habit" key={h.id}>
    <b>{h.name}</b><p>{week}/{h.per_week} this week, {streak}-day streak</p>
    <div className="row">{[6,5,4,3,2,1,0].map(n=>{const d=key(back(n)),on=days.has(d);
     return <button key={d} className={on?"on":""} aria-pressed={on} aria-label={d} onClick={()=>toggle(h.id,d,on)}>{back(n).getDate()}</button>})}</div>
    <div className="row"><button onClick={()=>rename(h)}>Rename</button><button onClick={()=>remove(h)}>Delete</button></div>
   </article>})}
 </>;
}
