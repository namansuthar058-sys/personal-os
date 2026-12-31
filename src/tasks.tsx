import {useCallback,useEffect,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import {SubjectSelect,valid} from "./subjects";
type Task={id:string;title:string;description:string;subject:string;due_date:string|null;priority:"low"|"medium"|"high";status:"todo"|"doing"|"done";version:number};
const EMPTY={id:"",title:"",description:"",subject:"",due_date:"",priority:"medium",status:"todo",version:0};
const VIEWS=["Today","Upcoming","Overdue","All","Completed"];
const RANK={high:0,medium:1,low:2};

export function Tasks({db,mini}:{db:SupabaseClient;mini?:boolean}){
 const [open,setOpen]=useState(false);
 const [list,setList]=useState<Task[]|null>(null),[f,setF]=useState(EMPTY),[view,setView]=useState("All"),[q,setQ]=useState(""),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{const r=await db.from("tasks").select().order("created_at");
  if(r.error)setMsg(r.error.message);else setList(r.data as Task[])},[db]);
 useEffect(()=>{load();
  const ch=db.channel("tasks").on("postgres_changes",{event:"*",schema:"public",table:"tasks"},load).subscribe(s=>{if(s==="SUBSCRIBED")load()});
  addEventListener("online",load);
  return()=>{db.removeChannel(ch);removeEventListener("online",load)}},[db,load]);
 // version check stops an older screen overwriting a newer change
 const change=async(t:{id:string;version:number},v:object)=>{
  const r=await db.from("tasks").update(v).eq("id",t.id).eq("version",t.version).select();
  const ok=!r.error&&r.data.length>0;
  setMsg(r.error?"Not saved: "+r.error.message:ok?"Saved":"This task changed elsewhere. Press Edit again.");
  load();return ok;};
 const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setMsg("Saving…");
  const {id,version,...v}=f,row={...v,subject:v.subject||valid(""),title:v.title.trim(),due_date:v.due_date||null};
  let ok:boolean;
  if(id)ok=await change({id,version},row);
  else{const r=await db.from("tasks").insert(row);ok=!r.error;setMsg(r.error?"Not saved: "+r.error.message:"Saved");load()}
  if(ok){setF(EMPTY);setOpen(false)}setBusy(false);};
 const remove=async(t:Task)=>{if(!confirm(`Delete “${t.title}”?`))return;
  const r=await db.from("tasks").delete().eq("id",t.id);setMsg(r.error?r.error.message:"Deleted");load()};
 const today=new Date().toLocaleDateString("en-CA");
 const shown=(list??[]).filter(t=>{const d=t.due_date,done=t.status==="done";
  if(!(t.title+t.description).toLowerCase().includes(q.toLowerCase()))return false;
  return view==="All"||(view==="Completed"?done:!done&&!!d&&(view==="Today"?d===today:view==="Upcoming"?d>today:d<today));
 }).sort((a,b)=>(a.due_date??"9999").localeCompare(b.due_date??"9999")||RANK[a.priority]-RANK[b.priority]);
 const bind=(k:keyof typeof EMPTY)=>({value:String(f[k]),onChange:(e:{target:{value:string}})=>setF({...f,[k]:e.target.value})});
 const form=<form className="card form" onSubmit={save}>
   <input required maxLength={200} pattern=".*\S.*" placeholder="Task title" {...bind("title")}/>
   <textarea placeholder="Description" {...bind("description")}/>
   <div className="row"><input type="date" aria-label="Due date" {...bind("due_date")}/>
    <select aria-label="Priority" {...bind("priority")}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
    <select aria-label="Status" {...bind("status")}><option value="todo">Not started</option><option value="doing">In progress</option><option value="done">Completed</option></select>
    <SubjectSelect db={db} value={f.subject||valid("")} onChange={v=>setF(x=>({...x,subject:v}))}/></div>
   <div className="row"><button className="primary" disabled={busy}>{f.id?"Save changes":"Add task"}</button>{f.id&&<button type="button" onClick={()=>setF(EMPTY)}>Cancel</button>}</div>
  </form>;
 const head=(t:string)=><div className="head"><b>{t}</b><button aria-label={open?"Close":"Add"} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?"×":"+"}</button></div>;
 if(mini){const due=(list??[]).filter(t=>t.status!=="done").sort((a,b)=>(a.due_date??"9999").localeCompare(b.due_date??"9999")||RANK[a.priority]-RANK[b.priority]);
  return <>{head("Tasks")}{open&&form}<small role="status">{msg}</small>
   {list&&!due.length&&<p>Nothing pending.</p>}{!list&&<p>Loading…</p>}
   {due.map(t=><div className="line" key={t.id}><label><input type="checkbox" checked={false} onChange={()=>change(t,{status:"done"})}/><span>{t.title}</span><small>{t.due_date===today?"Today":t.due_date&&t.due_date<today?"Overdue":t.due_date?.slice(5).split("-").reverse().join("/")}</small></label><button className="del" aria-label={"Delete "+t.title} onClick={()=>remove(t)}>×</button></div>)}
  </>}
 return <>
  <div className="head tasks-heading"><b>Tasks</b><button aria-label={open?"Close task form":"Add task"} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?"×":"+"}</button></div>
  {open&&form}
  <p role="status">{msg}</p>
  <div className="row task-filters">{VIEWS.map(v=><button key={v} className={view===v?"on":""} onClick={()=>setView(v)}>{v}</button>)}<input placeholder="Search tasks" aria-label="Search tasks" value={q} onChange={e=>setQ(e.target.value)}/></div>
  <p>{list?`${list.filter(t=>t.status==="done").length} of ${list.length} completed`:"Loading…"}</p>
  {list&&!shown.length&&<p>No tasks here.</p>}
  {shown.map(t=><article className="card task" key={t.id}>
   <input type="checkbox" aria-label={"Complete "+t.title} checked={t.status==="done"} onChange={()=>change(t,{status:t.status==="done"?"todo":"done"})}/>
   <div><b className={t.status==="done"?"done":""}>{t.title}</b><p>{t.description}</p><small>{t.due_date?new Date(t.due_date+"T00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}):"No due date"}, {t.priority} priority, {t.subject}{t.status==="doing"&&", in progress"}</small></div>
   <button onClick={()=>{setF({...t,due_date:t.due_date??""});scrollTo(0,0)}}>Edit</button><button onClick={()=>remove(t)}>Delete</button>
  </article>)}
 </>;
}
