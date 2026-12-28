import type {SupabaseClient} from "@supabase/supabase-js";
// each user adds their own; one shared list, saved with the account so laptop and phone match
export const SUBJECTS:string[]=[];
// "Dsa" and "dsa" are the same subject
export const unique=(l:string[])=>l.filter((v,i)=>l.findIndex(x=>x.toLowerCase()===v.toLowerCase())===i);
export const useList=(l?:string[])=>{SUBJECTS.splice(0,SUBJECTS.length,...unique(l??[]))};
// read the account's newest list before changing it, so one device can't erase another's
export async function latest(db:SupabaseClient){
 const r=await db.auth.getUser();
 if(r.error)return {list:[] as string[],error:r.error.message};
 return {list:unique(r.data.user.user_metadata.subjects??[]),error:undefined};
}

export const valid=(s:string)=>SUBJECTS.includes(s)?s:SUBJECTS[0]??"";

export async function saveSubjects(db:SupabaseClient,list:string[]){
 const r=await db.auth.updateUser({data:{subjects:list}});
 if(!r.error)useList(list);
 return r.error?.message;
}
export async function addSubject(db:SupabaseClient,name:string){
 const v=name.trim().slice(0,40);
 if(!v)return {name:"",error:undefined};
 const now=await latest(db);
 if(now.error)return {name:"",error:now.error};
 useList(now.list);
 const old=SUBJECTS.find(s=>s.toLowerCase()===v.toLowerCase());
 if(old)return {name:old,error:undefined};
 const error=await saveSubjects(db,[...SUBJECTS,v]);
 return {name:error?"":v,error};
}
export function SubjectSelect({db,value,onChange,disabled}:{db:SupabaseClient;value:string;onChange:(v:string)=>void;disabled?:boolean}){
 const pick=async(v:string)=>{
  if(v!=="__new"){onChange(v);return}
  const r=await addSubject(db,prompt("New subject name")??"");
  if(r.error)alert("Not saved: "+r.error);else if(r.name)onChange(r.name);
 };
 return <select aria-label="Subject" value={value} disabled={disabled} onChange={e=>pick(e.target.value)}>
  {[...new Set([...SUBJECTS,value])].filter(Boolean).map(s=><option key={s}>{s}</option>)}<option value="__new">＋ Add new…</option></select>;
}
