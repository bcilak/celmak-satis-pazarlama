import {useState,type ReactNode} from 'react';
export function GuidedSection({id,title,description,summary,defaultOpen=false,children}:{id:string;title:string;description?:string;summary?:string;defaultOpen?:boolean;children:ReactNode}){
 const [open,setOpen]=useState(defaultOpen);
 return <details id={id} className="panel guided-section" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary><div><h2>{title}</h2>{summary&&<small>{summary}</small>}</div><span aria-hidden="true">{open?'−':'+'}</span></summary><div className="guided-section-body">{description&&<p className="guided-explanation">{description}</p>}{children}</div></details>;
}
export function FormSteps({steps}:{steps:{id:string;label:string;ready?:boolean}[]}){return <nav className="guided-steps" aria-label="Hazırlama adımları">{steps.map((step,i)=><a key={step.id} href={'#'+step.id} className={step.ready?'ready':''}><span>{i+1}</span><b>{step.label}</b>{step.ready!==undefined&&<small>{step.ready?'Bilgiler girildi':'Kontrol et'}</small>}</a>)}</nav>;}
