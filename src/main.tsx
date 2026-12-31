import {useEffect,useState,useCallback} from "react";
import {createRoot} from "react-dom/client";
import {createClient,Session} from "@supabase/supabase-js";
import "./app.css";
import {Tasks} from "./tasks";
import {Calendar} from "./calendar";
import {Habits} from "./habits";
import {Study} from "./study";
import {Stopwatch,Ticks} from "./stopwatch";
import {Settings} from "./settings";
import {Dashboard} from "./dashboard";
import {Overview} from "./overview";
import {SubjectSelect,useList,valid,SUBJECTS} from "./subjects";
import {Welcome} from "./welcome";
import {Auth} from "./auth";
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const db=url&&key?createClient(url,key):null;
type T={status:"idle"|"running"|"paused";phase:"focus"|"short"|"long";subject:string;duration_s:number;started_at:string|null;paused_at:string|null;paused_s:number;version:number};
const IDLE:T={status:"idle",phase:"focus",subject:"",duration_s:1500,started_at:null,paused_at:null,paused_s:0,version:0};
const MIN={focus:25,short:5,long:15},NAMES={focus:"Focus",short:"Short break",long:"Long break"};

const ICONS:Record<string,string>={Dashboard:"M3 11 12 4l9 7v9H3z",Timer:"M12 5a8 8 0 1 0 .1 0M12 9v4l3 2M9 2h6",Tasks:"M4 5h16v5H4zM4 14h16v5H4z",Calendar:"M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",Habits:"M4 12l5 5L20 6",Graph:"M5 20v-7M12 20V4M19 20v-11",Settings:"M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4",Statistics:"M3 3v18h18M7 14l4-4 4 3 6-7"};
function Timer({uid}:{uid:string}){
 const [mode,setMode]=useState("Pomodoro");
 return <div><div className="seg">{["Pomodoro","Stopwatch"].map(m=><button key={m} className={mode===m?"on":""} onClick={()=>setMode(m)}>{m}</button>)}</div>
  <div hidden={mode!=="Pomodoro"}><Pomodoro uid={uid}/></div><div hidden={mode!=="Stopwatch"}><Stopwatch db={db!}/></div></div>;
}
function Pomodoro({uid}:{uid:string}){
 const [gear,setGear]=useState(false);
 const [t,setT]=useState<T>(IDLE),[off,setOff]=useState(0),[now,setNow]=useState(Date.now()),[today,setToday]=useState<{subject:string;duration_s:number}[]>([]),[err,setErr]=useState(""),[ready,setReady]=useState(false);
 const load=useCallback(async()=>{
  const d=new Date();d.setHours(0,0,0,0);const a=Date.now();
  const [s,x,n]=await Promise.all([db!.from("timers").select().maybeSingle(),db!.from("focus_sessions").select("subject,duration_s").gte("completed_at",d.toISOString()),db!.rpc("server_now")]);
  const e=s.error||x.error||n.error;if(e){setErr(e.message);return}
  setT((s.data as T)??IDLE);setToday(x.data!);setOff(Date.parse(n.data)-(a+Date.now())/2);setErr("");setReady(true);
 },[]);
 useEffect(()=>{load();
  const ch=db!.channel("sync").on("postgres_changes",{event:"*",schema:"public",table:"timers",filter:`user_id=eq.${uid}`},load)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"focus_sessions",filter:`user_id=eq.${uid}`},load).on("postgres_changes",{event:"DELETE",schema:"public",table:"focus_sessions"},load).subscribe(s=>{if(s==="SUBSCRIBED")load()});
  const i=setInterval(()=>setNow(Date.now()),500);
  addEventListener("online",load);document.addEventListener("visibilitychange",load);
  return()=>{clearInterval(i);db!.removeChannel(ch);removeEventListener("online",load);document.removeEventListener("visibilitychange",load)};
 },[uid,load]);
 const act=useCallback(async(a:string,extra={})=>{
  let v=t.version;
  if(a==="start"&&!SUBJECTS.includes(t.subject)){
   const x=await db!.rpc("timer_action",{p_action:"set",p_version:v,p_subject:valid(t.subject)});
   if(x.error){setErr("Not saved: "+x.error.message);return}
   v=(x.data as T).version;
  }
  const r=await db!.rpc("timer_action",{p_action:a,p_version:v,...extra});
  if(r.error)setErr("Not saved: "+r.error.message);else{setT(r.data as T);setErr("");load()}
 },[t.version,t.subject,load]);
 const end=t.status==="paused"?Date.parse(t.paused_at!):now+off;
 const left=t.status==="idle"?t.duration_s:Math.max(0,Math.ceil(t.duration_s-((end-Date.parse(t.started_at!))/1000-t.paused_s)));
 useEffect(()=>{if(t.status!=="running"||left>0)return;act("complete");const i=setInterval(()=>act("complete"),3000);return()=>clearInterval(i)},[t.status,left===0,act]);
 const idle=t.status==="idle";
 const subjectTime=(subject:string)=>{
  const sec=today.filter(x=>x.subject===subject).reduce((a,x)=>a+x.duration_s,0);
  return [Math.floor(sec/3600),Math.floor(sec%3600/60),sec%60]
   .map(v=>String(v).padStart(2,"0")).join(":");
 };
 return <section className="card timer">
  <button className="gear" aria-label="Timer settings" aria-expanded={gear} onClick={()=>setGear(!gear)}>⚙</button>
  {gear&&<><div className="row">{(["focus","short","long"] as const).map(p=><button key={p} disabled={!idle||!ready} className={t.phase===p?"on":""} onClick={()=>act("set",{p_phase:p,p_duration:MIN[p]*60})}>{NAMES[p]}</button>)}</div>
  <div className="row">
   <SubjectSelect db={db!} value={t.subject||valid("")} disabled={!idle||!ready} onChange={v=>act("set",{p_subject:v})}/>
   <input aria-label="Minutes" type="number" min={1} max={240} disabled={!idle||!ready} key={t.duration_s} defaultValue={t.duration_s/60} onBlur={e=>{const m=Math.round(+e.target.value);if(m>=1&&m<=240)act("set",{p_duration:m*60})}}/>
  </div>
  </>}
  <div className="dial ypt-dial" style={{["--p" as string]:`${360*(1-left/t.duration_s)}deg`}}>
   <Ticks lit={0}/>
   <i>
    <svg className="ypt-drop" viewBox="0 0 64 80" aria-hidden="true">
     <path d="M32 3 C27 16 9 31 9 48 C9 65 19 76 32 76 C45 76 55 65 55 48 C55 31 37 16 32 3Z"/>
    </svg>
   </i>
   <u/>
  </div>
  <b className="time">{String(Math.floor(left/60)).padStart(2,"0")}:{String(left%60).padStart(2,"0")}</b>
  <p>{NAMES[t.phase]}, {t.subject||valid("")}</p>
  <div className="row">
   <button className="primary" disabled={!ready} onClick={()=>act(idle?"start":t.status==="running"?"pause":"resume")}>{idle?"Start":t.status==="running"?"Pause":"Resume"}</button>
   {idle
    ? <button disabled={!ready} onClick={()=>act("reset")}>Reset</button>
    : <>
       <button disabled={!ready} onClick={()=>act("finish")}>{t.phase==="focus"?"Finish & Save":"End break"}</button>
       <button disabled={!ready} onClick={()=>act("reset")}>Discard</button>
      </>
   }
  </div>
  <p>{ready?`Today: ${today.length} ${today.length===1?"session":"sessions"}, ${Math.round(today.reduce((a,s)=>a+s.duration_s,0)/60)} min focused`:"Loading…"}</p>
  <div className="subject-timers">
   <div className="subject-heading">Your subjects</div>
   {SUBJECTS.map(subject=><div className="subject-row" key={subject}>
    <button className="subject-play" disabled={!ready||!idle}
     aria-label={"Start "+subject}
     onClick={async()=>{
      const selected=await db!.rpc("timer_action",{p_action:"set",p_version:t.version,p_subject:subject});
      if(selected.error){setErr("Not saved: "+selected.error.message);return}
      const started=await db!.rpc("timer_action",{p_action:"start",p_version:(selected.data as T).version});
      if(started.error){setErr("Not saved: "+started.error.message);return}
      setT(started.data as T);setErr("");load();
     }}>▶</button>
    <span className="subject-name">{subject}</span>
    <span className="subject-time">{subjectTime(subject)}</span>
    <details className="subject-menu">
     <summary aria-label={"Options for "+subject}>⋮</summary>
     <button onClick={()=>{act("set",{p_subject:subject});setGear(true)}}>Use in Pomodoro</button>
    </details>
   </div>)}
  </div>
   {err&&<p role="alert">{err} <button onClick={load}>Retry</button></p>}
 </section>;
}

function App(){
 const [s,setS]=useState<Session|null>(null),[theme,setTh]=useState(localStorage.getItem("theme")||"dark"),[recover,setR]=useState(false),[page,setPage]=useState(()=>matchMedia("(min-width:900px)").matches?"Dashboard":"Timer");
 useEffect(()=>{const q=matchMedia("(prefers-color-scheme:dark)");
  const f=()=>{document.documentElement.dataset.theme=theme==="system"?(q.matches?"dark":"light"):theme};
  f();localStorage.setItem("theme",theme);q.addEventListener("change",f);return()=>q.removeEventListener("change",f)},[theme]);
 useEffect(()=>db?.auth.onAuthStateChange((e,x)=>{setS(x);if(e==="PASSWORD_RECOVERY")setR(true)}).data.subscription.unsubscribe,[]);
 const [fresh,setFresh]=useState(false),uid=s?.user.id;
 // fetch the account's newest settings on opening the app and on returning to it
 useEffect(()=>{if(!uid){setFresh(false);return}
  const f=()=>{if(document.visibilityState==="visible")db!.auth.refreshSession().finally(()=>setFresh(true))};
  f();addEventListener("focus",f);document.addEventListener("visibilitychange",f);
  return()=>{removeEventListener("focus",f);document.removeEventListener("visibilitychange",f)}},[uid]);
 if(!db)return <p className="card auth">Add your Supabase URL and key to .env.local, then restart.</p>;
 if(!s)return <Auth db={db}/>;
 Object.assign(MIN,{focus:25,short:5,long:15},s.user.user_metadata.mins);
 if(!fresh)return <p className="card auth">Loading…</p>;
 useList(s.user.user_metadata.subjects);
 if(recover)return <div className="authwrap"><form className="card auth" onSubmit={async e=>{e.preventDefault();const r=await db.auth.updateUser({password:new FormData(e.currentTarget).get("p") as string});r.error?alert(r.error.message):setR(false)}}><input name="p" type="password" minLength={8} required placeholder="New password"/><button className="primary">Save password</button></form></div>;
 if(!s.user.user_metadata.subjects?.length)return <Welcome db={db}/>;
 return <main>
  <header><h1>{s.user.user_metadata.name?`Hi, ${s.user.user_metadata.name}`:"Personal OS"}</h1>
   <select aria-label="Theme" value={theme} onChange={e=>setTh(e.target.value)}><option value="light">Sage Forest</option><option value="dark">Charcoal</option><option value="rose">Rose</option><option value="system">System</option></select>
   <button onClick={()=>db.auth.signOut()}>Log out</button></header>
  <nav className="row">{["Dashboard","Timer","Tasks","Statistics","Settings"].map(p=><button key={p} className={page===p?"on":""} aria-label={p} title={p} onClick={()=>setPage(p)}><svg viewBox="0 0 24 24" className="ic"><path d={ICONS[p]}/></svg></button>)}</nav>
  <div className="view">{page==="Dashboard"?<Dashboard key={s.user.id} panels={[["overview",<Overview db={db}/>],["timer",<Timer uid={s.user.id}/>],["graph",<Study db={db}/>],["tasks",<Tasks db={db} mini/>],["calendar",<Calendar db={db}/>],["habits",<Habits db={db} mini/>]]}/>:page==="Timer"?<Timer key={s.user.id} uid={s.user.id}/>:page==="Tasks"?<Tasks key={s.user.id} db={db}/>:page==="Calendar"?<Calendar key={s.user.id} db={db}/>:page==="Habits"?<Habits key={s.user.id} db={db}/>:(page==="Graph"||page==="Statistics")?<Study key={s.user.id} db={db}/>:<Settings key={s.user.id} db={db} user={s.user}/>}</div></main>;
}
createRoot(document.getElementById("root")!).render(<App/>);
