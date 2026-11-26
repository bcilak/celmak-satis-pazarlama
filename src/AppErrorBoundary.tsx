import { Component, type ErrorInfo, type ReactNode } from "react";
export class AppErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error:Error,info:ErrorInfo){console.error("Çelmak ekran hatası",error,info.componentStack);}
  render(){if(this.state.failed)return <main className="app-recovery" role="alert"><h1>Ekran yüklenirken bir sorun oluştu</h1><p>Kaydedilmemiş alanlar varsa önce not alın. Son işleminizin kaydedilip kaydedilmediğini kontrol edin.</p><button type="button" className="primary-btn" onClick={()=>window.location.reload()}>Sayfayı yeniden yükle</button><a className="mini-btn" href="/">Ana sayfaya dön</a></main>;return this.props.children;}
}
