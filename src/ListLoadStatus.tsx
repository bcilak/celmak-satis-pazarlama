export function ListLoadStatus({loading,error,onRetry}:{loading:boolean;error:string;onRetry:()=>void}) {
 if(error)return <div className="error-box list-load-status" role="alert"><span>{error} Son gösterilen kayıtlar güncel olmayabilir.</span><button type="button" className="mini-btn" onClick={onRetry}>Yeniden dene</button></div>;
 if(loading)return <p className="info-note list-load-status" role="status">Kayıtlar yükleniyor…</p>;
 return null;
}
