import type {ReactNode} from "react";
export function Dashboard({panels}:{panels:[string,ReactNode][]}){
 return <div className="dash">{panels.map(([name,el])=><div key={name} className={"panel p-"+name}>{el}</div>)}</div>;
}
