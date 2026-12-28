import {useState} from "react";
import type {SupabaseClient,User} from "@supabase/supabase-js";
import {SUBJECTS,addSubject,saveSubjects,latest} from "./subjects";
export function Settings({db,user}:{db:SupabaseClient;user:User}){
 const m=user.user_metadata,[name,setName]=useState<string>(m.name??""),[mins,setMins]=useState<Record<string,number>>({focus:25,short:5,long:15,...m.mins}),[pw,setPw]=useState(""),[msg,setMsg]=useState("");
 const update=async(v:object)=>{const r=await db.auth.updateUser(v);setMsg(r.error?r.error.message:"Saved")};
 const [subject,setSubject]=useState("");
 const add=async(e:React.FormEvent)=>{e.preventDefault();const r=await addSubject(db,subject);setMsg(r.error?"Not saved: "+r.error:"Saved");if(!r.error)setSubject("")};
 const drop=async(s:string)=>{if(!confirm(`Remove “${s}” from the list? Past records keep it.`))return;
  const now=await latest(db);const error=now.error??await saveSubjects(db,now.list.filter(x=>x.toLowerCase()!==s.toLowerCase()));setMsg(error?"Not saved: "+error:"Removed")};
 const backup=async()=>{const out:Record<string,unknown>={subjects:SUBJECTS};
  for(const t of ["tasks","habits","habit_logs","focus_sessions"]){const r=await db.from(t).select();if(r.error){setMsg(r.error.message);return}out[t]=r.data}
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,1)],{type:"application/json"}));a.download="personal-os-backup.json";a.click()};
 return <section className="card settings">
  <form onSubmit={e=>{e.preventDefault();update({data:{name:name.trim(),mins}})}}>
   <b>Profile</b><small>{user.email}</small>
   <label>Display name<input maxLength={40} value={name} onChange={e=>setName(e.target.value)}/></label>
   <b>Pomodoro minutes</b>
   {(["focus","short","long"] as const).map(k=><label key={k}>{k==="focus"?"Focus":k==="short"?"Short break":"Long break"}<input type="number" min={1} max={240} required value={mins[k]||""} onChange={e=>setMins({...mins,[k]:+e.target.value})}/></label>)}
   <button className="primary">Save</button></form>
  <form onSubmit={add}><b>Subjects</b>
   {SUBJECTS.map(s=><div className="line" key={s}><span>{s}</span><button type="button" className="del" aria-label={"Remove "+s} disabled={SUBJECTS.length<2} onClick={()=>drop(s)}>×</button></div>)}
   <input required maxLength={40} pattern=".*\S.*" placeholder="New subject" value={subject} onChange={e=>setSubject(e.target.value)}/><button>Add subject</button></form>
  <form onSubmit={e=>{e.preventDefault();update({password:pw});setPw("")}}><b>Password</b><input type="password" minLength={8} required placeholder="New password" value={pw} onChange={e=>setPw(e.target.value)}/><button>Change password</button></form>
  <button onClick={backup}>Download backup</button>
  <p role="status">{msg}</p>
 </section>;
}
