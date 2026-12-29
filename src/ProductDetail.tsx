import {foreignProductToolsAllowed} from './marketAccess';
import {useNavigationUser} from './navigationUser';
import {useEffect,useState} from 'react';
import {useLocation} from 'react-router-dom';
import {ProductTechnicalEditor} from './ProductTechnicalEditor';
import {BusinessNavLink as NavLink} from "./BusinessFilterControls";
import {PartReferencePrices} from "./SpareCatalogPicker";
import { useParams } from "react-router-dom";
import { useRemoteResource } from "./useRemoteResource";
import { ListLoadStatus } from "./ListLoadStatus";
import { money, type Product } from "./types";

export function ProductDetail() {
  const { id } = useParams(),location=useLocation(),user=useNavigationUser(),technicalAllowed=foreignProductToolsAllowed(user,location.search),[notice,setNotice]=useState('');
  const { data, error, loading, reload } = useRemoteResource<Product>(
    `/products/${id}/detail`,
  );
  useEffect(()=>{if(data&&location.hash==='#teknik-bilgiler')document.getElementById('teknik-bilgiler')?.scrollIntoView({block:'start'});},[data,location.hash]);
  if (!data)
    return <ListLoadStatus loading={loading} error={error} onRetry={reload} />;
  return (
    <>
      {notice&&<p role="status" className="info-note">{notice}</p>}
      <header className="page-head">
        <div>
          <span className="eyebrow">ÜRÜN KARTI · {data.code}</span>
          <h1>{data.name}</h1>
          <p>
            {[data.manufacturerModel, data.productGroup, data.productSubgroup,data.catalogModels]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="head-actions"><>{technicalAllowed&&<><NavLink className="mini-btn" to="/urunler?market=FOREIGN">Yurt dışı ürün kartları</NavLink><a className="primary-btn" href="#teknik-bilgiler">HS / kg bilgilerine git</a></>}</><NavLink className="mini-btn" to={`/satislar?productId=${data.id}`}>
          Bu ürünün siparişleri
        </NavLink></div>
      </header>
      <section className="panel product-detail">
        <dl>
          <div>
            <dt>Birim</dt>
            <dd>{data.unit}</dd>
          </div>
          <div>
            <dt>{data.partCategory==="MACHINE"?"Katalog birim fiyatı (KDV hariç)":"Katalog fiyatları · bilgi amaçlı"}</dt>
            <dd>{data.partCategory==="MACHINE"?money(data.unitPrice):<PartReferencePrices product={data}/>}</dd>
          </div>
          <div>
            <dt>KDV</dt>
            <dd>%{data.vatRate}</dd>
          </div>
          <div>
            <dt>Stok</dt>
            <dd>
              {data.stockTracking === 0
                ? "Stok takibi kapalı"
                : `${data.stockQuantity.toLocaleString("tr-TR", { maximumFractionDigits: 4 })} ${data.unit}`}
            </dd>
          </div>
        </dl>
        <p className="info-note">
          Siparişlerdeki kayıtlı fiyatları görmek için ürünün siparişlerini
          açın.
        </p>
      </section>
      {technicalAllowed&&<ProductTechnicalEditor id={data.id} onSaved={()=>{setNotice('Ürün kartı güncellendi. Geçmiş teklif ve belgeler değişmedi.');reload();}}/>}
    </>
  );
}
