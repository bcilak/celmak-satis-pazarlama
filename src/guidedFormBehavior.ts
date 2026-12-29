import type {SyntheticEvent,MouseEvent} from 'react';
function revealAncestors(node:Element|null){let current=node;while(current){if(current instanceof HTMLDetailsElement)current.open=true;current=current.parentElement;}}
export function revealInvalidField(event:SyntheticEvent<HTMLElement>){if(event.target instanceof Element)revealAncestors(event.target);}
export function revealSectionLink(event:MouseEvent<HTMLElement>){
 if(!(event.target instanceof Element))return;const link=event.target.closest('a');if(!link)return;
 const url=new URL(link.href,window.location.href);if(url.origin!==window.location.origin||url.pathname!==window.location.pathname||!url.hash)return;
 let id:string;try{id=decodeURIComponent(url.hash.slice(1));}catch{return;}
 revealAncestors(document.getElementById(id));
}

/** Open folded sections, then bring a required field into view and start editing it. */
export function focusFormField(id:string){
 const field=document.getElementById(id);
 if(!field)return;
 revealAncestors(field);
 field.scrollIntoView({block:'center',behavior:'smooth'});
 field.focus({preventScroll:true});
}
