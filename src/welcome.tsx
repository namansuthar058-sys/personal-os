import {useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import {saveSubjects,latest,unique} from "./subjects";
export function Welcome({db}:{db:SupabaseClient}){
 const [list,setList]=useState<string[]>([]),[name,setName]=useState(""),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const add=(e:React.FormEvent)=>{e.preventDefault();const v=name.trim();
  if(v&&!list.some(s=>s.toLowerCase()===v.toLowerCase()))setList([...list,v]);setName("")};
 const done=async()=>{setBusy(true);const now=await latest(db);const error=now.error??await saveSubjects(db,unique([...now.list,...list]));if(error){setMsg("Not saved: "+error);setBusy(false)}};
 return <div className="authwrap"><div className="card auth">
  <h1>What are you working on?</h1>
  <p>Add your subjects. You can change them later in Settings.</p>
  {list.map(s=><div className="line" key={s}><span>{s}</span><button className="del" aria-label={"Remove "+s} onClick={()=>setList(list.filter(x=>x!==s))}>×</button></div>)}
  <form className="row" onSubmit={add}><input required autoFocus maxLength={40} pattern=".*\S.*" placeholder="Subject name" value={name} onChange={e=>setName(e.target.value)}/><button>Add</button></form>
  <button className="primary" disabled={!list.length||busy} onClick={done}>Continue</button>
  <button onClick={()=>db.auth.signOut()}>Log out</button>
  <p role="status">{msg}</p>
 </div></div>;
}
