import {useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
type Mode="in"|"up"|"reset";
const TITLE={in:"Log in",up:"Create account",reset:"Reset password"};
const EXISTS="An account with this email already exists. Log in, or use Forgot password.";

export function Auth({db}:{db:SupabaseClient}){
 const [mode,setMode]=useState<Mode>("in"),[email,setE]=useState(""),[pw,setP]=useState(""),[pw2,setP2]=useState(""),[msg,setM]=useState(""),[busy,setBusy]=useState(false),[show,setShow]=useState(false);
 const go=(m:Mode)=>{setMode(m);setP("");setP2("");setM("");setShow(false)};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();
  if(mode==="up"&&pw!==pw2){setM("The two passwords don't match.");return}
  setBusy(true);setM("");
  const mail=email.trim();
  try{
   if(mode==="in"){
    const r=await db.auth.signInWithPassword({email:mail,password:pw});
    if(r.error)setM(r.error.message==="Invalid login credentials"?"Wrong email or password.":r.error.message);
   }else if(mode==="up"){
    const r=await db.auth.signUp({email:mail,password:pw,options:{emailRedirectTo:location.origin}});
    if(r.error)setM(/already registered/i.test(r.error.message)?EXISTS:r.error.message);
    // for a registered email, Supabase reports success but returns a user with no identities
    else if(r.data.user&&r.data.user.identities?.length===0)setM(EXISTS);
    else if(!r.data.session)setM("Account created. Open the link in your email, then log in.");
   }else{
    const r=await db.auth.resetPasswordForEmail(mail,{redirectTo:location.origin});
    setM(r.error?r.error.message:"If this email has an account, a reset link is on its way.");
   }
  }catch{setM("Can't connect. Check your internet and try again.")}
  setM(m=>/rate limit/i.test(m)?"Too many emails were sent. Wait an hour and try again.":m);
  setBusy(false);
 };
 return <div className="authwrap"><form className="card auth" onSubmit={submit}>
  <h1>Personal OS</h1>
  <h2>{TITLE[mode]}</h2>
  <input type="email" required autoComplete="email" aria-label="Email" placeholder="Email" value={email} onChange={e=>setE(e.target.value)}/>
  {mode!=="reset"&&<input type={show?"text":"password"} required minLength={mode==="up"?8:undefined} autoComplete={mode==="up"?"new-password":"current-password"} aria-label="Password" placeholder={mode==="up"?"Password (8 or more characters)":"Password"} value={pw} onChange={e=>setP(e.target.value)}/>}
  {mode==="up"&&<input type={show?"text":"password"} required autoComplete="new-password" aria-label="Confirm password" placeholder="Confirm password" value={pw2} onChange={e=>setP2(e.target.value)}/>}
  {mode!=="reset"&&<label className="show"><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)}/>Show password</label>}
  <button className="primary" disabled={busy}>{busy?"Please wait…":mode==="reset"?"Send reset link":TITLE[mode]}</button>
  <p role="status">{msg}</p>
  {mode==="in"&&<><button type="button" className="link" onClick={()=>go("reset")}>Forgot password?</button>
   <button type="button" className="link" onClick={()=>go("up")}>New here? Create an account</button></>}
  {mode!=="in"&&<button type="button" className="link" onClick={()=>go("in")}>Back to log in</button>}
 </form></div>;
}
