import {ProductTechnicalEditor} from './ProductTechnicalEditor';
import {BusinessNavLink as NavLink} from "./BusinessFilterControls";
import {PartReferencePrices} from "./SpareCatalogPicker";
import { useParams } from "react-router-dom";
import { useRemoteResource } from "./useRemoteResource";
import { ListLoadStatus } from "./ListLoadStatus";
import { money, type Product } from "./types";

export function ProductDetail() {
  const { id } = useParams();
  const { data, error, loading, reload } = useRemoteResource<Product>(
    `/products/${id}/detail`,
  );
  if (!data)
    return <ListLoadStatus loading={loading} error={error} onRetry={reload} />;
  return (
    <>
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
        <NavLink className="mini-btn" to={`/satislar?productId=${data.id}`}>
          Bu ürünün siparişleri
        </NavLink>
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
      <ProductTechnicalEditor id={data.id}/>
    </>
  );
}
