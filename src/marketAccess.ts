export type MarketAccess='ALL'|'DOMESTIC'|'FOREIGN';
export type MarketUser={marketAccess?:MarketAccess;responsibilityScope?:string};
export function marketAccessOf(user?:MarketUser|null):MarketAccess{return user?.marketAccess&&user.marketAccess!=='ALL'?user.marketAccess:user?.responsibilityScope==='FOREIGN'?'FOREIGN':'ALL'}
export function knownAccountMarket(email:string):MarketAccess|null{const e=email.trim().toLowerCase();return e==='bulent@celmak.com'?'FOREIGN':['serkan@celmak.com','zafer@celmak.com','busra@celmak.com'].includes(e)?'DOMESTIC':null}
export function marketPathAllowed(user:MarketUser,path:string){if(user.responsibilityScope==='SPARE_PART'&&path.split('?')[0]==='/raporlar/bayi-model')return false;return marketAccessOf(user)!=='DOMESTIC'||!(path.split('?')[0]==='/urunler'||/^\/(?:teklifler|ihracat-dosyalari|ihracat-belgeleri|ihracat-ayarlar|raporlar\/yurtdisi-odemeler)(?:\/|$)/.test(path))}

export function foreignProductToolsAllowed(user:MarketUser|null|undefined,search:string){return marketAccessOf(user)!=='DOMESTIC'&&(marketAccessOf(user)==='FOREIGN'||new URLSearchParams(search).get('market')==='FOREIGN')}
