/** Additional approval authority belongs to the existing administrator account. */
export function supervisesApprovals(req:{user:{role:string;email?:string}}){
 return req.user.role==='ADMIN'&&req.user.email?.trim().toLowerCase()==='cigdem@celmak.com';
}
