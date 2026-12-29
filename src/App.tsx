import {focusFormField} from './guidedFormBehavior';
import {ProductCards} from './ProductCards';
import {SaleExportDocuments} from './SaleExportDocuments';
import {prepareQuoteOrder,quoteOrderChanges} from './quoteOrder';
import {SaleFormNameEditor} from "./SaleFormNameEditor";
import {RecordChangeHistory} from "./RecordChangeHistory";
import {OrderNextSteps} from './OrderNextSteps';
import {marketAccessOf,marketPathAllowed} from './marketAccess';
import {OrderMarketTabs} from './OrderMarketTabs';
import {initialOrderMarket,orderMarketCounts,orderMarketCustomers,type OrderMarket} from './orderMarket';
import {TrailerConfigurator,TrailerDetails,TrailerOptions} from './TrailerConfigurator';
import {trailerProfiles,trailerKey,trailerInput,type TrailerInput} from './trailerConfigurations';
import {clearBusinessFilters} from './businessFilters';
import {QuoteScreen} from './Quotes';
import {companies,type Company} from './companies';
import {CompanySelector} from './BusinessFilterControls';
import {ForeignPaymentEditor} from './ForeignPaymentEditor';
import {ForeignPaymentDates} from './ForeignPaymentDates';
import {defaultForeignTerms,foreignPaymentLabel,type ForeignTerms} from './foreignPayments';
import {ForeignPaymentReport} from './ForeignPaymentReport';
import {CustomerAgroSource} from './CustomerAgroSource';
import {AgroReport} from './AgroReport';
import {ApprovalHistory} from "./ApprovalHistory";
import {SaleApprovalActions} from "./SaleApprovalActions";
import {SaleResponsibility} from "./SaleResponsibility";
import {ShipmentDetailsEditor} from "./ShipmentDetailsEditor";
import {orderKindLabels} from "./businessFilters";
import {ProductSalesReport} from "./ProductSalesReport";
import {BusinessNavLink as NavLink} from "./BusinessFilterControls";
import {BusinessFilterFrame,CustomerMarketFilter} from "./BusinessFilterControls";
import { PersonBuyer } from "./PersonBuyer";
import { SpareCatalogPicker, PartsCatalogImport, PartReferencePrices } from "./SpareCatalogPicker";
import { customerMarketMatches } from "./foreignCustomers";
import { ForeignCustomerImport } from "./ForeignCustomerImport";
import { canOpenModule, canCreateOrder, canCreateShipment, isResponsible, canManageFinance, canManageShipments } from "./userAccess";
import { ProductDetail } from "./ProductDetail";
import { RecordLink, RecordNavigationProvider } from "./RecordLink";
import { recordLink } from "./recordLinks";
import { OrderSortSelect } from "./OrderSortSelect";
import { defaultOrderSort, readOrderSort, sortOrders, orderDateRange, orderSortHints } from "./orderSorting";
import { filterShipments } from "./shipmentFilters";
import { prepareOrderCopy } from "./orderCopy";
import { SavedViews } from "./SavedViews";
import { GlobalSearch, WorkCenter } from "./Workspace";
import { auditActionLabel as actionLabel, auditEntityLabel } from "./auditPresentation";
import { canReadCustomerHistory, isOpenCustomerSchedule, remainingScheduleAmount, isReceivedPayment } from "./customerFinance";
import { Info as StatusInfo, Undo2 } from "lucide-react";
import { transactionTypeLabel } from "./transactionLabels";
import { endorsementImpact, supplierBalanceText } from "./endorsementImpact";
import { shipmentEditValues, type ShipmentEditValues } from "./shipmentFormState";
import { instrumentGroupKey, matchesInstrumentCustomer, instrumentScope, updateInstrumentFinder } from "./instrumentFinder";
import { addBusinessDays, businessToday as istanbulToday } from "./businessDate";
import { useRemoteResource } from "./useRemoteResource";
import { shipmentQuantityTotals } from "./shipmentQuantities";
import { AccountActivity } from "./AccountActivity";
import { PaymentMethods } from "./PaymentMethods";
import { addPaymentMethod, removePaymentMethod, hasIncompleteSplitPayment } from "./paymentSelection";
import { useUnsavedChanges } from "./useUnsavedChanges";
import { UnsavedChangesDialog } from "./UnsavedChangesDialog";
import { useRemoteList } from "./useRemoteList";
import { ListLoadStatus } from "./ListLoadStatus";
import { ReceiptHistory, type ReceiptRecord } from "./ReceiptHistory";
import { matchesWords } from "./search";
import { downloadCsv } from "./csv";
import { AdvanceBalanceEditor } from "./AdvanceBalanceEditor";
import { DoubtfulReceivables } from "./DoubtfulReceivables";
import { PaymentDueAlert } from "./PaymentDueAlert";
import { RevisionReview } from "./RevisionReview";
import celmakLogo from "./assets/celmak-logo.jpg";
import {
  Fragment, lazy, Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from "react";
import {
  Route,
  Routes,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  Bell,
  Boxes,
  ChartColumn,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  FileClock,
  FileText,
  Landmark,
  LayoutDashboard,
  Menu,
  PackageCheck,
  Pencil,
  Plus,
  Printer,
  ScrollText,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { api, apiFile } from "./api";
import { CheckAdvanceForm, CheckAdvanceHistory } from "./CheckAdvances";
import { CustomerImport } from "./CustomerImport";
import { SupplierSync } from "./SupplierSync";
import { CustomerPicker } from "./CustomerPicker";
import { UnbackedReport } from "./UnbackedReport";
import { NotificationBell } from "./NotificationBell";
import { AdvanceCorrections, type AdvanceReceipt, type OpeningBalance } from "./AdvanceCorrections";
import { LegacyPeriod } from "./LegacyPeriod";
import { OpeningBalanceImport } from "./OpeningBalanceImport";
import { ForcedPasswordChange, PasswordChangeForm, TemporaryPasswordForm, UserForm } from "./UserManagement";
import {
  MachineReport,
  CustomerNoteEditor,
  MoneyInput,
  SaleAmendPanel,
  SalePrint,
  SaleReturnPanel,
  ShipmentPrint,
  UnbackedReceivableBadge,
  UnbackedReceivableNotice,
  type SaleDoc,
} from "./OrderTools";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import {
  VAT_RATES,
  customerTagLabels,
  isBuyer,
  money,
  paymentMethodLabels,
  roleLabels,
  statusLabels,
  type Approval,
  type Customer,
  type EDocument,
  type Instrument,
  type Product,
  type Sale,
  type User,
} from "./types";

const CatalogImages=lazy(()=>import('./CatalogImages').then(m=>({default:m.CatalogImages})));
const ExportScreen=lazy(()=>import('./Exports').then(m=>({default:m.ExportScreen})));
const ExportSettings=lazy(()=>import('./ExportSettings').then(m=>({default:m.ExportSettings})));


function Login({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState(import.meta.env.DEV ? "selin@celmak.com" : "");
  const [password, setPassword] = useState(import.meta.env.DEV ? "Celmak!2026" : "");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          code: code || undefined,
          deviceName: navigator.platform || "Web tarayıcı",
        }),
      });
      onSuccess();
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      if (message.includes("doğrulama") || message.includes("Doğrulama"))
        setNeedsCode(true);
    } finally {
      setBusy(false);
    }
  };
  const passkey = async () => {
    setBusy(true);
    setError("");
    try {
      const options = await api<
        Parameters<typeof startAuthentication>[0]["optionsJSON"]
      >("/auth/passkey/options", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      const response = await startAuthentication({ optionsJSON: options });
      await api("/auth/passkey/verify", {
        method: "POST",
        body: JSON.stringify(response),
      });
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="login-page">
      <section className="login-brand">
        <img className="corporate-logo" src={celmakLogo} alt="ÇELMAK Tarım Makinaları" />
        <h1>
          Siparişin her adımı
          <br />
          tek ve güvenli yerde.
        </h1>
        <p>Müşteriden tahsilata, onaydan sevkiyata kadar bütün operasyon.</p>
        <div>
          <ShieldCheck />
          <span>
            <b>Güvenli oturum</b>
            <small>İşlemleriniz denetim kaydında korunur.</small>
          </span>
        </div>
      </section>
      <form className="login-card" onSubmit={submit}>
        <span className="eyebrow">ÇELMAK SİPARİŞ YÖNETİMİ</span>
        <h2>Hesabınıza giriş yapın</h2>
        <p>Kişisel kullanıcı bilgilerinizle devam edin.</p>
        {error && <div className="error-box">{error}</div>}
        <label className="field">
          <span>E-posta</span>
          <input
            type="email"
            autoComplete="username webauthn"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Parola</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {needsCode && (
          <label className="field">
            <span>6 haneli doğrulama kodu</span>
            <input
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </label>
        )}
        <button className="primary-btn full" disabled={busy}>
          {busy ? "Giriş yapılıyor…" : "Giriş yap"}
          <ChevronRight />
        </button>
        <button type="button" className="passkey-btn" onClick={passkey}>
          Passkey ile giriş
        </button>
        {import.meta.env.DEV && <small className="demo-note">Geliştirme ortamı — İlk parola: Celmak!2026</small>}
      </form>
    </main>
  );
}

function App() {
  const marketLocation=useLocation();
  const [session, setSession] = useState<{
    currentUser: User;
    users: User[];
  } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [logoutError,setLogoutError]=useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  // Kullanıcıya atanmış bekleyen onay sayısı: bildirim zili yeniler, Onaylar menüsünde rozet olarak görünür.
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const loadSession = useCallback(
    () =>
      api<{ currentUser: User; users: User[] }>("/session")
        .then(setSession)
        .catch(() => setSession(null))
        .finally(() => setAuthChecked(true)),
    [],
  );
  useEffect(() => {
    loadSession();
  }, [loadSession]);
  useEffect(()=>{const expired=()=>setSession(null);window.addEventListener("celmak-session-expired",expired);return ()=>window.removeEventListener("celmak-session-expired",expired);},[]);
  if (!authChecked) return <div className="loading">Çelmak hazırlanıyor…</div>;
  if (!session) return <Login onSuccess={loadSession} />;
  const logout = async () => {
    if(!window.dispatchEvent(new Event("celmak-before-logout",{cancelable:true})))return;
    try{await api("/auth/logout", { method: "POST" });setLogoutError("");setSession(null);}catch(e){setLogoutError(e instanceof Error?e.message:"Çıkış yapılamadı. Yeniden deneyin.");}
  };
  // Yöneticinin verdiği geçici parolayla giren kullanıcı önce kendi parolasını belirler.
  if (session.currentUser.mustChangePassword)
    return <ForcedPasswordChange user={session.currentUser} onDone={loadSession} onLogout={logout} />;
  const can=(permission:string)=>marketAccessOf(session.currentUser)!=='ALL'&&['AUDIT','USER_MANAGEMENT'].includes(permission)?false:permission==="WORKSPACE"?session.currentUser.role==="ADMIN"||["CUSTOMERS","SALES","APPROVALS","RECEIPTS","SHIPMENTS","INSTRUMENTS"].some(p=>session.currentUser.permissions?.includes(p)):permission==="ACCOUNT_ACTIVITY"?(["ADMIN","SALES","ACCOUNTING","AUDITOR"].includes(session.currentUser.role)&&(session.currentUser.role==="ADMIN"||Boolean(session.currentUser.permissions?.includes("CUSTOMERS")))):session.currentUser.role==="ADMIN"||Boolean(session.currentUser.permissions?.includes(permission));
  const menu=[
    ["DASHBOARD","/","Ana Sayfa",<LayoutDashboard/>],
    ["WORKSPACE","/is-merkezi","İş Merkezi",<ClipboardCheck/>],
    ["CUSTOMERS","/musteriler","Cariler",<Users/>],
    ["ACCOUNT_ACTIVITY","/cari-hareketler","Cari hesap ve sevkiyat hareketleri",<FileText/>],
    ["SALES","/teklifler","Teklifler",<FileText/>],
    ["SALES","/ihracat-dosyalari","İhracat dosyaları",<FileText/>],
    ["SALES","/satislar","Siparişler",<ShoppingCart/>],
    ["SALES","/yedek-parcalar","Yedek Parçalar",<Boxes/>],
    ["SALES","/urunler?market=FOREIGN","Yurt dışı ürün kartları · HS / kg",<Boxes/>],
    ["SALES","/raporlar","Raporlar",<ChartColumn/>],
    ["SALES","/raporlar/evraksiz","Evraksız Alacaklar",<FileClock/>],
    ["SALES","/raporlar/supheli","Şüpheli Alacaklar",<FileClock/>],
    ["INSTRUMENTS","/kiymetli-evrak","Çek ve Senetler",<Landmark/>],
    ["RECEIPTS","/tahsilatlar","Tahsilatlar",<CircleDollarSign/>],
    ["RECEIPTS","/avanslar","Avanslar",<CircleDollarSign/>],
    ["APPROVALS","/onaylar","Onaylar",<ClipboardCheck/>],
    ["SHIPMENTS","/sevkiyatlar","Sevkiyatlar",<PackageCheck/>],
    ["EDOCUMENTS","/e-belgeler","e-Belgeler",<FileText/>],
    ["AUDIT","/loglar","İşlem Geçmişi",<ShieldCheck/>],
    ["SECURITY","/guvenlik","Güvenlik",<ShieldCheck/>],
    ["USER_MANAGEMENT","/kullanici-yetkileri","Kullanıcılar",<Users/>],
  ] as const;
  const guard=(permission:string,element:ReactNode)=>can(permission)&&marketPathAllowed(session.currentUser,marketLocation.pathname)?element:<Empty title="Erişim yok" text="Bu ekran yöneticiniz tarafından hesabınıza açılmamış."/>;
  return (
    <RecordNavigationProvider user={session.currentUser}><div className="app-shell">
      <aside className={mobileOpen ? "sidebar open" : "sidebar"}>
        <NavLink className="brand" to="/" aria-label="Çelmak ana sayfa" onClick={()=>setMobileOpen(false)}>
          <img className="corporate-logo" src={celmakLogo} alt="ÇELMAK Tarım Makinaları" />
          <span className="brand-caption">SATIŞ VE SİPARİŞ YÖNETİMİ</span>
        </NavLink>
        <nav>
          {menu.filter(([permission,to])=>marketPathAllowed(session.currentUser,to as string)&&!(to.startsWith('/urunler?')&&new URLSearchParams(marketLocation.search).get('market')==='DOMESTIC')&&can(permission)&&!(session.currentUser.responsibilityScope==="SPARE_PART"&&to==="/raporlar/supheli")).map(([,to,label,icon])=><SideLink key={to} to={to} icon={icon} label={label} badge={to==="/onaylar"&&pendingApprovals>0?String(pendingApprovals):undefined} close={()=>setMobileOpen(false)}/>)}
        </nav>
        <div className="sidebar-foot">
          <ShieldCheck />
          <span>
            Güvenli oturum
            <br />
            <small>Tüm işlemler kayıt altında</small>
          </span>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <button
            className="icon-btn mobile-menu"
            aria-label={mobileOpen?"Menüyü kapat":"Menüyü aç"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            <Menu />
          </button>
          <div className="top-context"><span className="top-brand-label">ÇELMAK · KURUMSAL PORTAL</span><b>Satış ve Operasyon Yönetimi</b></div>
          <div className="top-actions">
            <GlobalSearch user={session.currentUser}/>
            <CompanySelector marketAccess={marketAccessOf(session.currentUser)}/><CustomerMarketFilter marketAccess={marketAccessOf(session.currentUser)} responsibilityScope={session.currentUser.responsibilityScope}/>
            <NotificationBell onPending={setPendingApprovals} />
            <div className="user-select">
              <div className="avatar">
                {session.currentUser.name
                  .split(" ")
                  .map((x) => x[0])
                  .join("")
                  .slice(0, 2)}
              </div>
              <span>
                <b>{session.currentUser.name}</b>
                <small>{session.currentUser.responsibilityScope==="FOREIGN"?"Yurt dışı sorumlusu":session.currentUser.responsibilityScope==="SPARE_PART"?"Yedek parça sorumlusu":roleLabels[session.currentUser.role]}</small>
              </span>
              <button className="logout-btn" onClick={logout}>
                Çıkış
              </button>
            </div>
          </div>
        </header>
        <div className="page">
          {logoutError&&<div className="error-box" role="alert">{logoutError}</div>}
          <PaymentDueAlert user={session.currentUser}/>
          <BusinessFilterFrame marketAccess={marketAccessOf(session.currentUser)} responsibilityScope={session.currentUser.responsibilityScope}><Routes>
            <Route
              path="/"
              element={guard("DASHBOARD",<Dashboard user={session.currentUser} />)}
            />
            <Route path="/is-merkezi" element={guard("WORKSPACE",<WorkCenter user={session.currentUser}/>)} />
            <Route path="/cari-hareketler" element={guard("ACCOUNT_ACTIVITY",<AccountActivity user={session.currentUser}/>)} />
            <Route path="/musteriler" element={guard("CUSTOMERS",<Customers user={session.currentUser} />)} />
            <Route path="/musteriler/yeni" element={guard("CUSTOMERS",<NewCustomer user={session.currentUser} />)} />
            <Route path="/musteriler/ice-aktar" element={guard("CUSTOMERS",<CustomerImport />)} />
            <Route path="/musteriler/satinalma-tedarikcileri" element={guard("CUSTOMERS",["ADMIN","ACCOUNTING"].includes(session.currentUser.role)?<SupplierSync />:<Empty title="Erişim yok" text="Satınalmadan tedarikçi aktarımını yönetici veya muhasebe yapabilir."/>)} />
            <Route path="/musteriler/acilis-bakiyesi" element={guard("CUSTOMERS",["ADMIN","ACCOUNTING"].includes(session.currentUser.role)?<OpeningBalanceImport />:<Empty title="Erişim yok" text="Açılış bakiyesi aktarımını yönetici veya muhasebe yapabilir."/>)} />
            <Route path="/musteriler/:id/duzenle" element={guard("CUSTOMERS",<NewCustomer user={session.currentUser} key="edit" />)} />
            <Route path="/musteriler/:id" element={guard("CUSTOMERS",<CustomerDetail user={session.currentUser} />)} />
            <Route
              path="/satislar"
              element={guard("SALES",<Sales user={session.currentUser} />)}
            />
            <Route path="/satislar/yeni" element={guard("SALES",<NewSale key="new" user={session.currentUser} />)} />
            <Route path="/satislar/:id/duzenle" element={guard("SALES",<NewSale key="edit" user={session.currentUser} />)} />
            <Route path="/urunler" element={guard("SALES",<ProductCards/>)}/>
            <Route path="/urunler/:id" element={guard("SALES",<ProductDetail/>)}/>
            <Route path="/yedek-parcalar" element={guard("SALES",<SpareParts user={session.currentUser} />)} />
            <Route path="/yedek-parcalar/yeni" element={guard("SALES",<NewSale key="spare" spare user={session.currentUser} />)} />
            <Route path="/onaylar/siparis/:id" element={guard("APPROVALS",<SaleDetail user={session.currentUser} />)} />
            <Route path="/satislar/:id" element={guard("SALES",<SaleDetail user={session.currentUser} />)} />
            <Route path="/satislar/:id/yazdir" element={guard("SALES",<SalePrint />)} />
            <Route path="/raporlar" element={guard("SALES",<ProductSalesReport />)} />
            <Route path="/ihracat-dosyalari/*" element={guard("SALES",<Suspense fallback={<p className="info-note">Ekran yükleniyor…</p>}><ExportScreen/></Suspense>)}/>
            <Route path="/ihracat-dosyalari/:id" element={guard("SALES",<Suspense fallback={<p className="info-note">Ekran yükleniyor…</p>}><ExportScreen/></Suspense>)}/>
            <Route path="/ihracat-dosyalari/:id/belge-yeni" element={guard("SALES",<Suspense fallback={<p className="info-note">Ekran yükleniyor…</p>}><ExportScreen/></Suspense>)}/>
            <Route path="/ihracat-belgeleri/:id" element={guard("SALES",<Suspense fallback={<p className="info-note">Ekran yükleniyor…</p>}><ExportScreen/></Suspense>)}/>
            <Route path="/ihracat-belgeleri/:id/revizyon" element={guard("SALES",<Suspense fallback={<p className="info-note">Ekran yükleniyor…</p>}><ExportScreen/></Suspense>)}/>
            <Route path="/ihracat-belgeleri/:id/yazdir" element={guard("SALES",<Suspense fallback={<p className="info-note">Ekran yükleniyor…</p>}><ExportScreen/></Suspense>)}/>
            <Route path="/katalog-gorselleri" element={guard("SALES",<Suspense fallback={<p className="info-note">Ekran yükleniyor…</p>}><CatalogImages/></Suspense>)}/>
            <Route path="/ihracat-ayarlar" element={guard("SALES",<Suspense fallback={<p className="info-note">Ekran yükleniyor…</p>}><ExportSettings/></Suspense>)}/>
            <Route path="/teklifler" element={guard("SALES",<QuoteScreen/>)}/>
            <Route path="/teklifler/yeni" element={guard("SALES",<QuoteScreen/>)}/>
            <Route path="/teklifler/:id" element={guard("SALES",<QuoteScreen/>)}/>
            <Route path="/teklifler/:id/revizyon" element={guard("SALES",<QuoteScreen/>)}/>
            <Route path="/teklifler/:id/yazdir" element={guard("SALES",<QuoteScreen/>)}/>
            <Route path="/raporlar/yurtdisi-odemeler" element={guard("SALES",<ForeignPaymentReport/>)}/>
          <Route path="/raporlar/agro" element={guard("SALES",<AgroReport />)} />
            <Route path="/raporlar/bayi-model" element={guard("SALES",<MachineReport />)} />
            <Route path="/raporlar/evraksiz" element={guard("SALES",<UnbackedReport user={session.currentUser}/>)} />
            <Route path="/raporlar/supheli" element={guard("SALES",<DoubtfulReceivables user={session.currentUser}/>)} />
            <Route
              path="/onaylar"
              element={guard("APPROVALS",<Approvals user={session.currentUser} />)}
            />
            <Route
              path="/kiymetli-evrak"
              element={guard("INSTRUMENTS",<Instruments user={session.currentUser} />)}
            />
            <Route
              path="/tahsilatlar"
              element={guard("RECEIPTS",<Receipts key="receipts" user={session.currentUser} />)}
            />
            <Route
              path="/sevkiyatlar"
              element={guard("SHIPMENTS",<Shipments user={session.currentUser} />)}
            />
            <Route path="/avanslar" element={guard("RECEIPTS",<Receipts key="advances" user={session.currentUser} advanceOnly />)} />
            <Route path="/sevkiyatlar/yeni" element={guard("SHIPMENTS",<NewShipment />)} />
            <Route path="/sevkiyatlar/:id/yazdir" element={guard("SHIPMENTS",<ShipmentPrint />)} />
            <Route
              path="/e-belgeler"
              element={guard("EDOCUMENTS",<EDocuments user={session.currentUser} />)}
            />
            <Route
              path="/loglar"
              element={guard("AUDIT",<AuditLogs user={session.currentUser} />)}
            />
            <Route path="/guvenlik" element={guard("SECURITY",<SecuritySettings />)} />
            <Route path="/kullanici-yetkileri" element={guard("USER_MANAGEMENT",<UserPermissions currentUser={session.currentUser}/>)} />
            <Route path="*" element={<section className="panel missing-page"><h1>Sayfa bulunamadı</h1><p>Bu bağlantı artık geçerli olmayabilir. Sol menüden ilgili modülü açabilir veya ana sayfaya dönebilirsiniz.</p><NavLink className="primary-btn" to="/">Ana sayfaya dön</NavLink></section>}/>
          </Routes></BusinessFilterFrame>
        </div>
      </main>
    </div></RecordNavigationProvider>
  );
}

function SideLink({
  to,
  icon,
  label,
  badge,
  close,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  badge?: string;
  close: () => void;
}) {
  return (
    <NavLink to={to} end={to === "/" || to === "/raporlar"} onClick={close}>
      {icon}
      <span>{label}</span>
      {badge && <em>{badge}</em>}
    </NavLink>
  );
}

function PageHead({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function ScreenGuide({title,steps,note}:{title:string;steps:string[];note?:string}){
  return <section className="screen-guide"><div><span className="eyebrow">BU EKRANDA NE YAPACAĞIM?</span><h2>{title}</h2>{note&&<p>{note}</p>}</div><ol>{steps.map((step,index)=><li key={step}><i>{index+1}</i><span>{step}</span></li>)}</ol></section>
}

function Dashboard({ user }: { user: User }) {
  type DashboardData = {
    totals: {
      receivables: number;
      pendingApprovals: number;
      pendingSales: number;
      approvedSales: number;
    };
    recent: Sale[];
    notifications: {
      id: number;
      title: string;
      message: string;
      created_at: string;
      link: string | null;
      decisionBy?: string | null;
      decidedAt?: string | null;
    }[];
  };
  const [dashboardParams,setDashboardParams]=useSearchParams();
  const dashboardSort=readOrderSort(dashboardParams.get("siparisSirala"));
  const {data,error:dashboardError,reload:reloadDashboard}=useRemoteResource<DashboardData>("/dashboard?sort="+dashboardSort,{refreshIntervalMs:30000});
  if(dashboardError)return <ListLoadStatus loading={false} error={dashboardError} onRetry={reloadDashboard}/>;
  if (!data)
    return (
      <div className="skeleton-grid">
        <i />
        <i />
        <i />
        <i />
      </div>
    );
  return (
    <>
      <PageHead
        eyebrow={new Intl.DateTimeFormat("tr-TR",{dateStyle:"full"}).format(new Date())}
        title={`Merhaba, ${user.name.split(" ")[0]}`}
        description="Bugünün sipariş, tahsilat ve onay gündemi burada."
        action={
          <div className="head-actions">
            {(user.role==="ADMIN"||["CUSTOMERS","SALES","APPROVALS","RECEIPTS","SHIPMENTS","INSTRUMENTS"].some(p=>user.permissions?.includes(p)))&&<NavLink className="mini-btn" to="/is-merkezi"><ClipboardCheck/>İş Merkezini aç</NavLink>}
            {["ADMIN","SALES"].includes(user.role)&&(user.role==="ADMIN"||user.permissions?.includes("SALES"))&&<NavLink className="primary-btn" to="/satislar/yeni"><Plus/>Yeni sipariş</NavLink>}
          </div>
        }
      />
      <ScreenGuide title="Bugün nereden başlamalısınız?" steps={["Onay bekleyen iş varsa Onaylar ekranını kontrol edin.","Vadesi gelen ödemeler için Tahsilatlar veya Çek ve Senetler ekranına gidin.","Yeni sipariş için Yeni sipariş düğmesini kullanın."]} note="İlgili kayıtlara ulaşmak için özet kartlarına tıklayın."/>
      <div className="metric-grid">
        <Metric
          icon={<CircleDollarSign />}
          tone="green"
          label="Genel cari alacağı"
          to={user.permissions?.includes("CUSTOMERS") ? "/musteriler?filtre=borclu" : undefined}
          value={money(data.totals.receivables)}
          note="Seçilen bölge · tüm ürün türleri"
        />
        <Metric
          icon={<ClipboardCheck />}
          tone="amber"
          label="Onayınızı bekleyen"
          to={user.permissions?.includes("APPROVALS") ? "/onaylar" : undefined}
          value={String(data.totals.pendingApprovals)}
          note="Yönetici işlemi"
        />
        <Metric
          icon={<FileClock />}
          tone="blue"
          label="Bekleyen sipariş"
          to={user.permissions?.includes("SALES") ? "/satislar?durum=PENDING_APPROVAL" : undefined}
          value={String(data.totals.pendingSales)}
          note="İşlem sırasındaki"
        />
        <Metric
          icon={<CheckCircle2 />}
          tone="violet"
          label="Onaylı sipariş hacmi"
          to={user.permissions?.includes("SALES") ? "/satislar?durum=APPROVED_TOTAL" : undefined}
          value={money(data.totals.approvedSales)}
          note="Sipariş kuru ile TL karşılığı"
        />
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <PanelTitle title={dashboardSort==="DATE_ASC"?"En eski siparişler":dashboardSort==="CREATED_ASC"?"İlk eklenen siparişler":dashboardSort==="AMOUNT_DESC"?"Tutarı en yüksek siparişler":dashboardSort==="AMOUNT_ASC"?"Tutarı en düşük siparişler":"Son siparişler"} link={`/satislar?sirala=${dashboardSort}`} />
          <div className="toolbar"><OrderSortSelect value={dashboardSort} onChange={value=>{const next=new URLSearchParams(dashboardParams);if(value===defaultOrderSort)next.delete("siparisSirala");else next.set("siparisSirala",value);setDashboardParams(next);}}/><small>{orderSortHints[dashboardSort]} İlk 6 sipariş gösterilir.</small></div>
          <SaleTable user={user} sales={data.recent} />
          <small className="info-note">Sipariş listesi ve satış toplamı seçilen türe göre süzülür. Genel cari alacağı tüm ürün türlerini kapsar; bildirimler kişisel görevlerinizin tamamını gösterir.</small>
        </section>
        <section className="panel">
          <PanelTitle title="Bildirimler" />
          <div className="notifications">
            {data.notifications.length ? (
              data.notifications.map((n) => (
                <NotificationEntry key={n.id} link={n.link}>
                  <span>
                    <Bell />
                  </span>
                  <div>
                    <b>{n.title}</b>
                    <p>{n.message}</p>
                    {n.decidedAt && <p>Karar veren: {n.decisionBy || "Kayıtlı değil"} · {formatDate(n.decidedAt)}</p>}
                    <small>Bildirim: {formatDate(n.created_at)}</small>
                    {!n.link && <small>İlgili kayıt bulunamadı veya erişim yetkiniz yok.</small>}
                  </div>
                </NotificationEntry>
              ))
            ) : (
              <EmptyInline text="Yeni bildiriminiz bulunmuyor." />
            )}
          </div>
        </section>
      </div>
    </>
  );
}

function NotificationEntry({link,children}:{link:string|null;children:ReactNode}) {
  return link ? <NavLink className="notification notification-link" to={link}>{children}</NavLink> : <div className="notification">{children}</div>;
}

function Metric({
  icon,
  tone,
  label,
  value,
  note,
  to,
  onClick,
}: {
  to?: string;
  onClick?: () => void;
  icon: ReactNode;
  tone: string;
  label: string;
  value: string;
  note: string;
}) {
  const content = <>
      <span className={`metric-icon ${tone}`}>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        <p>{note}</p>
      </div>
    </>;
  if (to) return <NavLink className="metric drill-card" to={to} aria-label={`${label}: ${value}, ilgili kayıtları göster`}>{content}</NavLink>;
  if (onClick) return <button type="button" className="metric drill-card" onClick={onClick} aria-label={`${label}: ${value}, ilgili kayıtları göster`}>{content}</button>;
  return <div className="metric">{content}</div>;
}
function PanelTitle({ title, link }: { title: string; link?: string }) {
  return (
    <div className="panel-title">
      <h2>{title}</h2>
      {link && (
        <NavLink to={link}>
          Tümünü gör <ChevronRight />
        </NavLink>
      )}
    </div>
  );
}

function Customers({ user }: { user: User }) {
  const [customerParams, setCustomerParams] = useSearchParams();
  const reportCustomerIds=customerParams.has('reportCustomerIds')?new Set((customerParams.get('reportCustomerIds')||'').split(',').filter(x=>/^\d+$/.test(x)).map(Number)):null;
  const inactiveOnly=customerParams.get("pasif")==="true";
  const {items,loading,error,reload}=useRemoteList<Customer>(reportCustomerIds?"/customers?includeInactive=true":`/customers?status=${inactiveOnly?"INACTIVE":"ACTIVE"}`);
  const query=customerParams.get("ara")||"";
  const customerType=customerParams.get("tur")||"ALL";
  const market=customerParams.get("market")||customerParams.get("bolge")||"ALL";
  const sort=customerParams.get("sirala")||"NAME";
  const updateCustomerFilters=(key:string,value:string)=>{const next=new URLSearchParams(customerParams);if(key==="market")next.delete("bolge");if(value&&value!=="ALL"&&value!=="NAME")next.set(key,value);else next.delete(key);next.delete("sayfa");setCustomerParams(next);};
  const setQuery=(value:string)=>updateCustomerFilters("ara",value);
  const unbackedOnly = customerParams.get("filtre") === "borclu";
  const setUnbackedOnly = (value: boolean) => updateCustomerFilters("filtre",value?"borclu":"");
  const unbacked = items.filter((x) => customerMarketMatches(x,market) && isBuyer(x.tags) && x.balance > 0.009);
  const shown = items.filter((x) =>
    (!reportCustomerIds||reportCustomerIds.has(x.id))&&
    customerMarketMatches(x,market)&&
    (customerType==="ALL"||(x.tags||"").split(",").includes(customerType))&&
    (!unbackedOnly || (isBuyer(x.tags) && x.balance > 0.009)) &&
    matchesWords([x.name,x.code,x.country,x.city,x.district,x.phone,x.taxNumber,x.note].filter(Boolean).join(" "),query),
  ).sort((a,b)=>sort==="DEBT"?b.balance-a.balance:sort==="ADVANCE"?a.balance-b.balance:a.name.localeCompare(b.name,"tr"));
  const pageSize=24;
  const page=Math.max(1,Math.min(Math.trunc(Number(customerParams.get("sayfa")))||1,Math.ceil(shown.length/pageSize)||1));
  return (
    <>
      <PageHead
        eyebrow="CARİ YÖNETİMİ"
        title={reportCustomerIds?"Rapordaki cariler":inactiveOnly?"Pasif cariler":"Aktif cariler"}
        description="Müşteri, bayi ve tedarikçi carileri; bakiye, risk ve iletişim bilgileri."
        action={
          <div className="head-actions">
            {["ADMIN","ACCOUNTING"].includes(user.role) && (
              <NavLink className="mini-btn" to="/musteriler/acilis-bakiyesi">
                <CircleDollarSign />
                Açılış bakiyesi aktar
              </NavLink>
            )}
            {["ADMIN","ACCOUNTING"].includes(user.role) && (
              <NavLink className="mini-btn" to="/musteriler/satinalma-tedarikcileri">
                <PackageCheck />
                Satınalmadan tedarikçileri çek
              </NavLink>
            )}
            <NavLink className="mini-btn" to="/musteriler/ice-aktar">
              <FileText />
              Excel'den içe aktar
            </NavLink>
            <NavLink className="primary-btn" to={market==="FOREIGN"?"/musteriler/yeni?bolge=FOREIGN":"/musteriler/yeni"}>
              <Plus />
              Yeni cari
            </NavLink>
          </div>
        }
      />
      <ScreenGuide title="Müşteri ve tedarikçi hesaplarını buradan bulun." steps={["Arama alanına firma adı veya cari kodu yazın.","Kartta bakiye ve risk durumunu kontrol edin.","Sipariş, ödeme ve sevkiyat geçmişi için Cari detayını açın."]}/>
      <SavedViews userId={user.id}/>
      {reportCustomerIds&&<p className="info-note">Seçilen rapordaki cariler gösteriliyor; pasif kayıtlar da dahildir. <NavLink to="/musteriler">Tüm cari listesini aç</NavLink></p>}
      {market==="FOREIGN"&&user.role==="ADMIN"&&<ForeignCustomerImport onImported={reload}/>}
      <ListLoadStatus loading={loading} error={error} onRetry={reload}/>
      <section className="panel">
        <div className="head-actions" role="group" aria-label="Cari durumu">
          <button type="button" className={inactiveOnly?"mini-btn":"primary-btn"} aria-pressed={!inactiveOnly} onClick={()=>{const next=new URLSearchParams(customerParams);next.delete("reportCustomerIds");next.delete("pasif");next.delete("filtre");next.delete("sayfa");setCustomerParams(next);}}>Aktif cariler</button>
          <button type="button" className={inactiveOnly?"primary-btn":"mini-btn"} aria-pressed={inactiveOnly} onClick={()=>{const next=new URLSearchParams(customerParams);next.delete("reportCustomerIds");next.set("pasif","true");next.delete("filtre");next.delete("sayfa");setCustomerParams(next);}}>Pasif cariler</button>
        </div>
        <p className="info-note">{inactiveOnly?"Yalnızca pasif cariler listeleniyor. Cari detayından geçmiş işlemleri inceleyebilirsiniz.":"Yalnızca aktif cariler listeleniyor. Silinmiş kayıtlar için Pasif cariler bölümünü açın."}</p>
        <div className="toolbar">
          <label className="search-input">
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari ara…"
            />
          </label>
          {unbacked.length > 0 && (
            <button type="button" className={unbackedOnly ? "unbacked-filter active" : "unbacked-filter"} onClick={() => setUnbackedOnly(!unbackedOnly)} title="Çek/senet ya da ödeme ile karşılanmamış cari borcu olanlar">
              <span className="unbacked-badge" aria-hidden="true">!</span>
              {unbackedOnly ? "Tüm carileri göster" : `${unbacked.length} caride evraksız alacak`}
            </button>
          )}
          {unbacked.length > 0 && user.permissions?.includes("SALES") && <NavLink className="text-btn unbacked-report-link" to="/raporlar/evraksiz">Evraksız alacak raporu <ChevronRight /></NavLink>}
          <select aria-label="Cari türü filtresi" value={customerType} onChange={e=>updateCustomerFilters("tur",e.target.value)}><option value="ALL">Tüm cari türleri</option><option value="CUSTOMER">Müşteriler</option><option value="DEALER">Bayiler</option><option value="SUPPLIER">Tedarikçiler</option></select>
          <select aria-label="Cari sıralaması" value={sort} onChange={e=>updateCustomerFilters("sirala",e.target.value)}><option value="NAME">Ada göre</option><option value="DEBT">Borcu en yüksek önce</option><option value="ADVANCE">Avansı en yüksek önce</option></select>

          <span>{shown.length} / {items.length} cari</span>
          <button type="button" className="mini-btn" disabled={!shown.length} onClick={()=>downloadCsv('celmak-cariler.csv',['Cari kodu','Cari adı','Türler','Bölge','Ülke','İl','İlçe','Telefon','E-posta','Bakiye (TL)','Agro üzerinden edinildi'],shown.map(x=>[x.code,x.name,x.tags,x.isForeign?"Yurt dışı":"Yurt içi",x.country,x.city,x.district,x.phone,x.email,x.balance,x.isAgro?"Evet":"İşaretli değil"]))}>Excel için CSV indir</button>
          {(query||unbackedOnly||customerType!=="ALL"||market!=="ALL"||sort!=="NAME")&&<button type="button" className="mini-btn" onClick={()=>setCustomerParams(clearBusinessFilters(customerParams.toString(),inactiveOnly?{pasif:"true"}:{}))}>Filtreleri temizle</button>}
        </div>
        <div className="customer-grid">
          {shown.slice((page-1)*pageSize,page*pageSize).map((c) => (
            <article className="customer-card" key={c.id}>
              <div className="customer-top">
                <span className="company-avatar">
                  {c.name.slice(0, 2).toUpperCase()}
                </span>
                <span
                  className={isBuyer(c.tags) && c.riskLimit > 0 && c.balance > c.riskLimit ? "risk danger" : "risk"}
                >
                  {isBuyer(c.tags)?(c.riskLimit > 0 && c.balance > c.riskLimit ? "Limit aşıldı" : "Risk normal"):"Tedarikçi hesabı"}
                </span>
              </div>
              <h3><RecordLink kind="customer" id={c.id}>{c.name}</RecordLink>{c.active===0 ? " · Pasif" : ""}{isBuyer(c.tags) && <UnbackedReceivableBadge balance={c.balance} />}</h3>
              <div className="account-tags">{c.isAgro?<span>Agro</span>:null}{c.customerKind==="PERSON"&&<span>Şahıs</span>}{c.isForeign ? <span>Yurt dışı · {c.country||"Ülke belirtilmedi"}</span> : null}{(c.tags||"CUSTOMER").split(",").map(tag=><span key={tag}>{customerTagLabels[tag]||tag}</span>)}</div>
              <p>
                {c.code}{c.city ? ` · ${[c.city, c.district].filter(Boolean).join(" / ")}` : ""}
              </p>
              {c.note && <p className="customer-card-note" title={c.note}><b>Not:</b> {c.note}</p>}
              <div className="customer-finance">
                <div>
                  <small>{c.balance>0?"Bizim alacağımız":c.balance<0?"Bizim borcumuz":"Bakiye kapalı"}</small>
                  <strong><RecordLink kind="customer" id={c.id}>{money(Math.abs(c.balance))}</RecordLink></strong>
                </div>
                <div>
                  <small>{isBuyer(c.tags)?"Risk limiti":"Hesap türü"}</small>
                  <strong>{isBuyer(c.tags)?money(c.riskLimit):"Tedarikçi"}</strong>
                </div>
              </div>
              <NavLink className="text-btn" to={`/musteriler/${c.id}`}>
                Cari detayını aç <ChevronRight />
              </NavLink>
            </article>
          ))}
        </div>
        {!loading&&!error&&!shown.length&&<p className="info-note pad">{items.length?"Filtrelere uygun cari bulunamadı. Filtreleri temizleyerek tekrar deneyin.":inactiveOnly?"Bu kapsamda pasif cari bulunmuyor. Aktif cariler sekmesinden mevcut kartları inceleyebilirsiniz.":"Bu kapsamda aktif cari bulunmuyor. Bölge ve filtreleri kontrol edin; arşivlenen kayıtlar için Pasif cariler sekmesini açın."}</p>}
        <CatalogPager label="cari" page={page} total={shown.length} pageSize={pageSize} onChange={value=>{const next=new URLSearchParams(customerParams);next.set("sayfa",String(value));setCustomerParams(next);}}/>
      </section>
    </>
  );
}

/** Yeni cari açma; URL'de :id varsa aynı form mevcut cariyi düzenler. */
function NewCustomer({user}:{user:User}) {
  const {id}=useParams();
  return <CustomerForm key={id||"new"} user={user}/>;
}
function CustomerForm({user}:{user:User}) {
  const guard=useUnsavedChanges();
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const [formParams]=useSearchParams();
  const [isForeign,setIsForeign]=useState(marketAccessOf(user)==='DOMESTIC'?false:user.responsibilityScope==="FOREIGN"||formParams.get("bolge")==="FOREIGN"||formParams.get("market")==="FOREIGN");
  const [country,setCountry]=useState("");
  const [isAgro,setIsAgro]=useState(false);
  const [source, setSource] = useState("AUTO");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tags,setTags]=useState(["CUSTOMER"]);
  const [initial, setInitial] = useState<(Customer & { taxNumber?: string | null }) | null>(null);
  useEffect(() => {
    if (!editId) return;
    const controller=new AbortController();
    api<{ customer: Customer & { taxNumber?: string | null } }>(`/customers/${editId}`,{signal:controller.signal})
      .then(({ customer }) => {
        if(controller.signal.aborted)return;
        setInitial(customer);
        setIsForeign(!!customer.isForeign);
        setIsAgro(!!customer.isAgro);
        setCountry(customer.isForeign?customer.country||"":"");
        setTags((customer.tags || "CUSTOMER").split(","));
      })
      .catch((e) => {if(!controller.signal.aborted)setError(e.message);});
    return()=>controller.abort();
  }, [editId]);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (editId) {
        await api(`/customers/${editId}`, {
          method: "PUT",
          body: JSON.stringify({
            ...values,
            isForeign,
            isAgro,
            paymentTermDays: Number(values.paymentTermDays),
            riskLimit: Number(values.riskLimit),
            tags,
          }),
        });
        guard.allowLeave();
      navigate(`/musteriler/${editId}`);
        return;
      }
      await api("/customers", {
        method: "POST",
        body: JSON.stringify({
          ...values,
          codeSource: source,
          isForeign,
          isAgro,
          paymentTermDays: Number(values.paymentTermDays),
          riskLimit: Number(values.riskLimit),
          tags,
        }),
      });
      guard.allowLeave();
      navigate(isForeign?"/musteriler?bolge=FOREIGN":"/musteriler");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (editId && !initial) return error ? <div className="error-box">{error}</div> : <div className="loading">Cari bilgileri hazırlanıyor…</div>;
  const v = initial;
  const termOptions = Array.from(new Set([0, 15, 30, 45, 60, 90, v?.paymentTermDays ?? 30])).sort((a, b) => a - b);
  return (
    <form onSubmit={submit} onChange={guard.markDirty}><UnsavedChangesDialog guard={guard}/>
      <PageHead
        eyebrow={v ? `${v.code} · CARİ KARTI` : "YENİ CARİ KART"}
        title={v ? "Cariyi düzenle" : "Yeni cari"}
        description="Bir cari aynı anda perakende, bayi ve tedarikçi olarak işaretlenebilir."
      />
      <ScreenGuide title="Firma hesabını üç bölümde oluşturun." steps={["Firma ve iletişim bilgilerini yazın.","Firmanın perakende, bayi veya tedarikçi rollerini seçin.","Cari kodu, varsayılan vade ve risk limitini belirleyip kaydedin."]} note="Aynı firma hem müşteriniz hem tedarikçinizse iki türü birlikte işaretleyebilirsiniz."/>
      {error && <div className="error-box">{error}</div>}
      <section className="panel customer-form">
        <div className="form-block">
          <h2>Temel bilgiler</h2>
          <label className="check-field"><input type="checkbox" checked={isAgro} onChange={e=>setIsAgro(e.target.checked)}/> Bu cari Agro programı üzerinden edinildi</label>
          <p className="muted-note">Agro katkısı raporunda ve cari kaynak filtrelerinde kullanılır. Sonradan değiştirilebilir.</p>
          <label className="field"><span><input type="checkbox" checked={isForeign} disabled={marketAccessOf(user)!=='ALL'||isResponsible(user)&&(!!editId||user.responsibilityScope==="FOREIGN")} onChange={e=>setIsForeign(e.target.checked)}/> Yurt dışı carisi</span></label>
          <p className="info-note">Yurt dışı siparişlerinde KDV uygulanmaz. İşlem sırasında TL, EUR (avro) veya USD seçebilirsiniz.</p>
          <div className="form-grid">
            {isForeign&&<label className="field"><span>Ülke / bölge</span><input name="country" maxLength={80} value={country} onChange={e=>setCountry(e.target.value)} placeholder="Örn. Bulgaristan"/><small>Bilinmiyorsa boş bırakabilirsiniz.</small></label>}
            <label className="field wide">
              <span>Firma / unvan *</span>
              <input required name="name" placeholder="Firma adını yazın" defaultValue={v?.name} />
            </label>
            <label className="field">
              <span>Vergi numarası</span>
              <input name="taxNumber" maxLength={isForeign?40:11} defaultValue={v?.taxNumber || ""} />
            </label>
            <label className="field">
              <span>Vergi dairesi</span>
              <input name="taxOffice" maxLength={80} defaultValue={v?.taxOffice || ""} />
            </label>
            <label className="field">
              <span>İl</span>
              <input name="city" defaultValue={v?.city || ""} />
            </label>
            <label className="field">
              <span>İlçe</span>
              <input name="district" defaultValue={v?.district || ""} />
            </label>
            <label className="field wide">
              <span>Adres</span>
              <input name="address" maxLength={300} placeholder="Mahalle, cadde, no — sevkiyat adresi olarak da kullanılır" defaultValue={v?.address || ""} />
            </label>
            <label className="field">
              <span>Telefon</span>
              <input name="phone" defaultValue={v?.phone || ""} />
            </label>
            <label className="field">
              <span>E-posta</span>
              <input name="email" type="email" defaultValue={v?.email || ""} />
            </label>
          </div>
        </div>
        <div className="form-block"><h2>Cari türleri</h2><p className="info-note">Aynı firmaya birden fazla rol verebilirsiniz. Sorumluluk profillerinde tedarikçi sınıflandırmasını yönetici düzenler.</p><div className="tag-picker">{["CUSTOMER","DEALER","SUPPLIER"].map(value=>[value,customerTagLabels[value]]).map(([value,label])=><label key={value} className={tags.includes(value)?"selected":""}><input type="checkbox" checked={tags.includes(value)} disabled={isResponsible(user)&&value==="SUPPLIER"} onChange={e=>setTags(e.target.checked?[...tags,value]:tags.length>1?tags.filter(x=>x!==value):tags)}/><span>{label}</span></label>)}</div></div>
        {v ? (
          <div className="form-block">
            <h2>Cari kodu</h2>
            <p className="info-note"><b>{v.code}</b> — cari kodu siparişlere, cari hareketlerine ve entegrasyonlara bağlı olduğu için değiştirilemez.</p>
          </div>
        ) : <div className="form-block">
          <h2>Cari kodu</h2>
          <div className="choice-grid code-source">
            {[
              ["AUTO", "Otomatik cari kodu"],
              ["MANUAL", "Cari kodunu elle gir"],
              ["EXTERNAL", "ERP / muhasebe kodu"],
            ].map(([value, label]) => (
              <label className={source === value ? "selected" : ""} key={value}>
                <input
                  type="radio"
                  checked={source === value}
                  onChange={() => setSource(value)}
                />
                <span>{label}</span>
                <CheckCircle2 />
              </label>
            ))}
          </div>
          {source !== "AUTO" && (
            <div className="form-grid integration-fields">
              <label className="field">
                <span>Cari kodu *</span>
                <input required name="code" placeholder="Örn. 120.01.001" />
              </label>
              {source === "EXTERNAL" && (
                <>
                  <label className="field">
                    <span>Kaynak sistem *</span>
                    <select required name="externalSystem">
                      <option value="">Seçin…</option>
                      <option>LOGO</option>
                      <option>MIKRO</option>
                      <option>NETSIS</option>
                      <option>ERP</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Harici kayıt no *</span>
                    <input required name="externalId" />
                  </label>
                </>
              )}
            </div>
          )}{" "}
          {source === "AUTO" && (
            <p className="info-note">
              Kod kayıt sırasında otomatik üretilecek. Entegrasyon için ayrıca
              değişmeyen iç kimlik saklanır.
            </p>
          )}
        </div>}
        <div className="form-block">
          <h2>Ticari koşullar</h2>
          <div className="form-grid">
            <label className="field">
              <span>Varsayılan vade</span>
              <select name="paymentTermDays" defaultValue={String(v?.paymentTermDays ?? 30)}>
                {termOptions.map((days) => <option key={days} value={days}>{days ? `${days} gün` : "Peşin"}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Risk limiti</span>
              <input name="riskLimit" type="number" min="0" step="0.01" defaultValue={String(v?.riskLimit ?? 0)} />
            </label>
          </div>
        </div>
        <div className="form-block">
          <h2>Cari notu</h2>
          <label className="field">
            <span>Not (cari listesinde ve cari detayında görünür)</span>
            <textarea name="note" maxLength={1000} rows={3} placeholder="Örn. Ödemeleri ayın 15'inde yapar, sevkiyatı depodan teslim alır…" defaultValue={v?.note || ""} />
          </label>
        </div>
        <div className="form-footer">
          <button
            type="button"
            className="reject-btn"
            onClick={() => navigate(v ? `/musteriler/${v.id}` : "/musteriler")}
          >
            Vazgeç
          </button>
          <button className="primary-btn" disabled={busy}>
            {busy ? "Kaydediliyor…" : v ? "Değişiklikleri kaydet" : "Cariyi oluştur"}
            <ChevronRight />
          </button>
        </div>
      </section>
    </form>
  );
}

function CustomerDetail({user}:{user:User}) {
  type Detail = {
    company?:Company;companyBalances?:Record<Company,number>;
    customer: Customer & { taxNumber?: string; createdAt: string };
    stats: {
      approvedSales: number;
      salesTryTotal: number;
      openInstruments: number;
      openShipments: number;
    };
    sales: Sale[];
    schedules: {
      id: number;
      saleId: number;
      saleNumber: string;
      sequenceNo: number;
      paymentType: string;
      dueDate: string;
      foreignLabel?:string;
      amount: number;
      paidAmount:number;
      remainingAmount:number;
      saleStatus:string;
      currency: string;
      exchangeRate: number;
      status: string;
    }[];
    instruments: {
      id: number;
      number: string;
      instrumentType: string;
      dueDate: string;
      amount: number;
      currency: string;
      status: string;
      currentHolder?: string;
    }[];
    shipments: {
      id: number;
      number: string;
      status: string;
      plannedDate: string;
      actualDate?: string;
      saleId: number;
      saleNumber: string;
      totalQuantity: number;
      canManage?:boolean;
  quantities?: {unit:string;quantity:number}[];
    }[];
  };
  type Ledger = {
    transactions: {
      id:number;transactionType:string;transactionDate:string;description:string;debit:number;credit:number;currency:string;foreignAmount:number;exchangeRate:number;runningBalance:number;isReversed?:number;target?:string|null;createdBy?:string;createdByEmail?:string
    }[];
  };
  const { id } = useParams();
  const readHistory=canReadCustomerHistory(user);
  const [data, setData] = useState<Detail | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [detailLoadError,setDetailLoadError]=useState<{id:string|undefined;error:string}>({id:undefined,error:""});
  const [detailReload,setDetailReload]=useState(0);
  const shipmentRequest=useRef(0);
  const [shipmentError,setShipmentError]=useState("");
  const [tab, setTab] = useState("overview");
  const [openShipment,setOpenShipment]=useState<number|null>(null);
  const [shipmentDetail,setShipmentDetail]=useState<{shipment:{deliveryAddress:string;vehiclePlate?:string;driverName?:string;dispatchNumber?:string;recipientName?:string;actualDate?:string;note?:string};items:{id:number;productId:number;trailerConfigJson?:string|null;code:string;name:string;unit:string;quantity:number}[]}|null>(null);
  const showShipment=async(shipmentId:number)=>{
    const request=++shipmentRequest.current;
    if(openShipment===shipmentId){setOpenShipment(null);setShipmentDetail(null);return;}
    setOpenShipment(shipmentId);setShipmentDetail(null);setShipmentError("");
    try{const response=await api<NonNullable<typeof shipmentDetail>>(`/shipments/${shipmentId}`);if(request===shipmentRequest.current)setShipmentDetail(response);}
    catch(error){if(request===shipmentRequest.current)setShipmentError(error instanceof Error?error.message:"Sevkiyat detayı yüklenemedi.");}
  };
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deleteCustomer = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      await api(`/customers/${id}`, { method: "DELETE" });
      navigate("/musteriler");
    } catch (e) {
      setDeleteError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  };
  useEffect(() => {
    const controller=new AbortController();const requests=shipmentRequest;
    Promise.all([api<Detail>(`/customers/${id}`,{signal:controller.signal}),readHistory?api<Ledger>(`/customers/${id}/account-history`,{signal:controller.signal}):Promise.resolve<Ledger>({transactions:[]})]).then(([detail,account])=>{
      if(controller.signal.aborted)return;
      setData(detail);setLedger(account);setDetailLoadError({id,error:""});setOpenShipment(null);setShipmentDetail(null);shipmentRequest.current++;
    }).catch(error=>{if(!controller.signal.aborted)setDetailLoadError({id,error:error.message});});
    return()=>{controller.abort();requests.current++;};
  }, [id,detailReload,readHistory]);
  if(detailLoadError.id===id&&detailLoadError.error)return <ListLoadStatus loading={false} error={detailLoadError.error} onRetry={()=>{setDetailLoadError({id,error:""});setDetailReload(x=>x+1);}}/>;
  if (!data || !ledger || Number(data.customer.id)!==Number(id)) return <div className="loading">Cari bilgileri hazırlanıyor…</div>;
  const c = data.customer;
  const today=istanbulToday();
  const openSchedules=data.schedules.filter(isOpenCustomerSchedule);
  const overdueSchedules=openSchedules.filter(x=>!!x.dueDate&&x.dueDate<today);
  const nextSchedule=openSchedules.find(x=>x.dueDate>=today);
  const openTry=openSchedules.reduce((sum,x)=>sum+remainingScheduleAmount(x)*x.exchangeRate,0);
  const overdueTry=overdueSchedules.reduce((sum,x)=>sum+remainingScheduleAmount(x)*x.exchangeRate,0);
  const receivedPayments=ledger.transactions.filter(isReceivedPayment);
  const lastReceipt=receivedPayments[0];
  const canSeeLegacy=["ADMIN","ACCOUNTING","AUDITOR"].includes(user.role)||isResponsible(user);
  const openLegacy=()=>{setTab("legacy");document.getElementById("cari-detay-sekmeleri")?.scrollIntoView({behavior:"smooth"});};
  return (
    <>
      <PageHead
        eyebrow={`${c.code} · ${c.codeSource === "EXTERNAL" ? c.externalSystem || "ERP" : "ÇELMAK"}`}
        title={c.name+(c.active===0?" · Pasif":"")}
        description={`${[c.address, c.district, c.city].filter(Boolean).join(", ") || "Adres belirtilmedi"} · ${c.phone || "Telefon belirtilmedi"}`}
        action={
          <div className="head-actions">
            {["ADMIN","SALES","ACCOUNTING","AUDITOR"].includes(user.role)&&<NavLink className="mini-btn" to={`/cari-hareketler?customerId=${c.id}&scope=REAL`}>Hesap ve sevkiyat ekstresi</NavLink>}
            {["ADMIN", "SALES", "ACCOUNTING"].includes(user.role) && c.active!==0 && (
              <NavLink className="mini-btn" to={`/musteriler/${c.id}/duzenle`}>
                <Pencil />
                Düzenle
              </NavLink>
            )}
            {user.role === "ADMIN" && c.active!==0 && (
              <button type="button" className="mini-btn danger-btn" onClick={() => { setConfirmDelete(true); setDeleteError(""); }}>
                <Trash2 />
                Sil
              </button>
            )}
            {canOpenModule(user,"INSTRUMENTS")&&<NavLink className="mini-btn" to={`/kiymetli-evrak?filtre=ALL&cariId=${c.id}`}>
              Kıymetli evrak
            </NavLink>}
            {canManageFinance(user) && c.active!==0 && <button type="button" className="mini-btn" onClick={openLegacy}>Eski dönem bakiyesi / evrakı</button>}
            {c.active!==0 && canCreateOrder(user) && <NavLink className="primary-btn" to={`/satislar/yeni?customerId=${c.id}`}>
              <Plus />
              Yeni sipariş
            </NavLink>}
          </div>
        }
      />
      {readHistory&&<RecordChangeHistory path={`/customers/${id}`}/>}
      {c.isForeign&&data.companyBalances&&<section className="panel pad"><h2>Ortak cari — ayrı şirket hesapları</h2><div className="metric-grid">{Object.entries(data.companyBalances).map(([company,balance])=><NavLink key={company} className="metric drill-card" to={`/musteriler/${c.id}?company=${company}`}><small>{companies[company as Company].name} · genel cari bakiyesi (TL){data.company===company?' · açık hesap':''}</small><strong>{money(balance)}</strong><small>Bu şirketin hesabını aç</small></NavLink>)}</div><p>Şirketlerin borç, tahsilat, açılış bakiyesi ve avansları ayrıdır. Aşağıdaki hareketler {companies[data.company||"CELMAK"].name} hesabını gösterir.</p></section>}
      {c.active===0&&<p className="info-note">Bu cari pasiftir. Geçmiş kayıtları görüntülenebilir; yeni işlem için kullanılamaz.</p>}
      {confirmDelete && (
        <section className="panel delete-confirm" role="alertdialog" aria-label="Cari silme onayı">
          <Trash2 />
          <div>
            <b>{c.name} silinsin mi?</b>
            <p>Cari, listelerden ve yeni işlem seçimlerinden kalkar. Geçmiş siparişleri, cari hareketleri ve raporlardaki kayıtları korunur; bu işlem İşlem Geçmişi'ne yazılır. Açık bakiyesi veya süren işi olan cari silinemez.</p>
            {deleteError && <div className="error-box">{deleteError}</div>}
          </div>
          <div className="head-actions">
            <button type="button" className="mini-btn" disabled={deleting} onClick={() => setConfirmDelete(false)}>Vazgeç</button>
            <button type="button" className="reject-btn delete-final" disabled={deleting} onClick={deleteCustomer}>{deleting ? "Siliniyor…" : "Evet, sil"}</button>
          </div>
        </section>
      )}
      <ScreenGuide title="Bu carinin bütün hareketlerini tek yerde görün." steps={["Üstte güncel borç ve gecikmiş ödemeyi kontrol edin.","Sekmelerden sipariş, vade veya sevkiyat geçmişini açın.","Yeni işlem için sağ üstteki sipariş veya kıymetli evrak düğmesini kullanın."]}/>
      <section className="customer-finance-hero">
        <div className={`debt-answer ${c.balance>0?"has-debt":"clear"}`}>
          <small>MÜŞTERİNİN BUGÜNKÜ BORCU</small>
          <strong>{money(Math.max(0,c.balance))}</strong>
          <p>{c.balance>0?(c.riskLimit&&c.balance>c.riskLimit?`Risk limiti ${money(c.balance-c.riskLimit)} aşılmış.`:`Risk limitinin %${c.riskLimit?Math.round(c.balance/c.riskLimit*100):0}'i kullanılıyor.`):"Bu müşterinin ödenmemiş cari borcu bulunmuyor."}</p>
        </div>
        <div className="finance-facts">
          <button type="button" onClick={()=>{setTab("payments");document.getElementById("cari-detay-sekmeleri")?.scrollIntoView({behavior:"smooth"});}} className={overdueSchedules.length?"danger":""}><small>Gecikmiş ödeme</small><b>{money(overdueTry)}</b><span>{overdueSchedules.length?`${overdueSchedules.length} vadenin süresi geçti`:"Geciken ödeme yok"}</span></button>
          <button type="button" onClick={()=>{setTab("payments");document.getElementById("cari-detay-sekmeleri")?.scrollIntoView({behavior:"smooth"});}}><small>Sıradaki ödeme</small><b>{nextSchedule?money(remainingScheduleAmount(nextSchedule),nextSchedule.currency):"—"}</b><span>{nextSchedule?dateOnly(nextSchedule.dueDate):"Planlanmış ödeme yok"}</span></button>
          <button type="button" onClick={()=>{setTab("payments");document.getElementById("cari-detay-sekmeleri")?.scrollIntoView({behavior:"smooth"});}}><small>Son ödeme / evrak girişi</small><b>{lastReceipt?money(lastReceipt.credit):"—"}</b><span>{lastReceipt?dateOnly(lastReceipt.transactionDate):(readHistory?"Henüz giriş yok":"Finansal geçmiş yetkisi gerekiyor")}</span></button>
          <button type="button" onClick={()=>{setTab("payments");document.getElementById("cari-detay-sekmeleri")?.scrollIntoView({behavior:"smooth"});}}><small>Açık ödeme planı</small><b>{money(openTry)}</b><span>{openSchedules.length} ödeme / çek / senet</span></button>
        </div>
      </section>
      {isBuyer(c.tags) && <UnbackedReceivableNotice balance={c.balance} />}
      <CustomerAgroSource key={`agro-${c.id}-${c.isAgro}`} customerId={c.id} isAgro={!!c.isAgro} canEdit={['ADMIN','SALES','ACCOUNTING'].includes(user.role)} onSaved={value=>setData(current=>current?{...current,customer:{...current.customer,isAgro:value?1:0}}:current)}/>
      <CustomerNoteEditor
        customerId={c.id}
        note={c.note}
        canEdit={["ADMIN", "SALES", "ACCOUNTING"].includes(user.role)}
        onSaved={(note) => setData(current=>current&&current.customer.id===data.customer.id?{...current,customer:{...current.customer,note}}:current)}
      />
      <section className="panel advance-panel">
        <div><span className="eyebrow">BAĞLANTI AVANSI</span><h2>Avans ve siparişten düşme</h2><p>Önceden alınan ödeme cariye işlenir. Mevcut borçlardan sonra kalan tutarı makine veya yedek parça siparişinde kullanabilirsiniz.</p></div>
        <div className="advance-balance"><span>Kullanılabilir cari avansı</span><strong>{money(Math.max(0,-c.balance))}</strong><small>Net cari alacak bakiyesi · TL</small></div>
        <div className="head-actions">{user.permissions?.includes("RECEIPTS")&&<NavLink className="primary-btn" to={`/avanslar?customerId=${c.id}`}><Plus/>Avans gir / hareketleri gör</NavLink>}{canCreateOrder(user)&&c.active!==0&&<><NavLink className="mini-btn" to={`/satislar/yeni?customerId=${c.id}`}>Makine siparişinde kullan</NavLink><NavLink className="mini-btn" to={`/yedek-parcalar/yeni?customerId=${c.id}`}>Parça siparişinde kullan</NavLink></>}</div>
        <small>Avans kullanımı siparişin kayıtlı işleyişine göre kayıtta veya yönetici onayında gerçekleşir. Avans girişini yetkili sorumlu, muhasebe veya yönetici yapabilir.</small>
      </section>
      <div className="detail-tabs" id="cari-detay-sekmeleri">
        {[
          ["overview", "Borç özeti"],
          ["sales", "Siparişler"],
          ["payments", "Vadeler ve tahsilatlar"],
          ["shipments", "Sevkiyatlar"],
          ...(canSeeLegacy ? [["legacy", "Eski dönem"]] : []),
        ].map(([value, label]) => (
          <button
            className={tab === value ? "active" : ""}
            onClick={() => setTab(value)}
            key={value}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "overview" && (
        <div className="customer-overview-grid">
          <section className="panel debt-explanation">
            {readHistory?<>
            <PanelTitle title="Borç nasıl oluştu?" />
            <div className="debt-equation">
              <span><small>Toplam borç hareketi</small><b>{money(ledger.transactions.reduce((s,x)=>s+x.debit,0))}</b></span>
              <i>−</i>
              <span><small>Toplam alacak hareketi</small><b>{money(ledger.transactions.reduce((s,x)=>s+x.credit,0))}</b></span>
              <i>=</i>
              <span className="result"><small>Kalan borç</small><b>{money(c.balance)}</b></span>
            </div>
            <p>Alacak hareketleri ödeme, evrak girişi, iade ve bakiye düzeltmelerini kapsar.</p>
            </>:<p className="info-note">Detaylı cari finansal geçmişi için yetki gerekiyor. Cari kartı ve izin verilen diğer sekmeleri kullanabilirsiniz.</p>}
          </section>
          <section className="panel customer-mini-info">
            <PanelTitle title="Müşteri bilgileri" />
            <p><span>Bölge / ülke</span><b>{c.isForeign ? `Yurt dışı · ${c.country||"Ülke belirtilmedi"}` : "Yurt içi · Türkiye"}</b></p>
            <p><span>Vergi no</span><b>{c.taxNumber || "—"}</b></p>
            <p><span>Vergi dairesi</span><b>{c.taxOffice || "—"}</b></p>
            <p><span>Telefon</span><b>{c.phone?<a href={`tel:${c.phone.replace(/[^+\d]/g,"")}`}>{c.phone}</a>:"—"}</b></p>
            <p><span>E-posta</span><b>{c.email?<a href={`mailto:${c.email}`}>{c.email}</a>:"—"}</b></p>
            <p><span>Varsayılan vade</span><b>{c.paymentTermDays} gün</b></p>
          </section>
          <section className="panel account-story">
            <PanelTitle title="En son ne oldu?" />
            <div className="account-events">
              {ledger.transactions.slice(0,8).map(x=><div key={x.id} className={x.debit>0?"debit":"credit"}>
                <span className="event-sign">{x.debit>0?"+":"−"}</span>
                <span><b>{x.target?<NavLink className="record-link" to={x.target}>{x.description}</NavLink>:x.description}</b><small>{dateOnly(x.transactionDate)} · {x.createdBy||"Sistem"}{x.createdByEmail&&<> · <span title="Güncel hesap e-postası">{x.createdByEmail}</span></>}</small></span>
                <strong>{x.debit>0?"Borç işlendi":"Alacak işlendi"}<em>{money(x.debit||x.credit)}</em></strong>
              </div>)}
              {!ledger.transactions.length&&<EmptyInline text={readHistory?"Henüz finansal hareket bulunmuyor.":"Finansal geçmiş görüntüleme yetkisi gerekiyor."}/>}
            </div>
          </section>
        </div>
      )}
      {tab === "legacy" && canSeeLegacy && (
        <LegacyPeriod key={`legacy-${c.id}`} customerId={c.id} canEdit={canManageFinance(user)} onChanged={()=>setDetailReload(x=>x+1)} renderStatus={(status)=><Status value={status}/>} />
      )}
      {tab === "sales" && (
        <section className="panel">
          <SaleTable user={user} sales={data.sales} />
        </section>
      )}
      {tab === "payments" && (
        <div className="detail-grid">
          <section className="panel">
            <PanelTitle title="Ne zaman ne ödenecek?" />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Sipariş</th>
                    <th>Vade</th>
                    <th>Tür</th>
                    <th>Tutar</th>
                    <th>Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {data.schedules.map((x) => (
                    <tr key={x.id} className={isOpenCustomerSchedule(x)&&!!x.dueDate&&x.dueDate<today?"overdue-row":""}>
                      <td><RecordLink kind="sale" id={x.saleId}>{x.saleNumber}</RecordLink></td>
                      <td><b>{x.dueDate?dateOnly(x.dueDate):"Tarih bekleniyor"}</b>{isOpenCustomerSchedule(x)&&!!x.dueDate&&x.dueDate<today&&<small className="danger-text">Vadesi geçti</small>}</td>
                      <td>{x.foreignLabel||paymentTypeLabel(x.paymentType)}</td>
                      <td>{money(x.amount, x.currency)}{x.paidAmount>0&&<small>Ödenen: {money(x.paidAmount,x.currency)} · Kalan: {money(remainingScheduleAmount(x),x.currency)}</small>}</td>
                      <td>
                        {!["APPROVED","COMPLETED"].includes(x.saleStatus)?<small>Sipariş onayı bekleniyor</small>:<Status value={x.status} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <PanelTitle title="Çek ve senetler" />
            <div className="compact-list">
              {data.instruments.map((x) => (
                <div key={x.id}>
                  <span>
                    <b><RecordLink kind="instrument" id={x.id}>{x.number}</RecordLink></b>
                    <small>
                      {x.instrumentType === "CHECK" ? "Çek" : "Senet"} ·{" "}
                      {x.dueDate?dateOnly(x.dueDate):"Tarih bekleniyor"}
                    </small>
                  </span>
                  <strong>{money(x.amount, x.currency)}</strong>
                  <Status value={x.status} />
                </div>
              ))}
              {!data.instruments.length && (
                <EmptyInline text="Kıymetli evrak yok." />
              )}
            </div>
          </section>
          <section className="panel payments-history">
            <PanelTitle title="Ödeme / evrak girişleri" />
            <div className="table-wrap"><table><thead><tr><th>Tarih</th><th>Açıklama</th><th>Ödeme türü</th><th>Alınan tutar</th></tr></thead><tbody>
              {receivedPayments.map(x=><tr key={x.id}><td>{dateOnly(x.transactionDate)}</td><td><b>{x.description}</b><small>{x.createdBy||"Sistem"}{x.createdByEmail&&<> · <span title="Güncel hesap e-postası">{x.createdByEmail}</span></>}</small></td><td>{transactionTypeLabel(x.transactionType)}</td><td className="paid-amount">− {money(x.credit)}</td></tr>)}
              {!receivedPayments.length&&<tr><td colSpan={4}><EmptyInline text={readHistory?"Henüz ödeme / evrak girişi bulunmuyor.":"Finansal geçmiş görüntüleme yetkisi gerekiyor."}/></td></tr>}
            </tbody></table></div>
          </section>
        </div>
      )}
      {tab === "shipments" && (
        <section className="panel">
          <div className="panel-title">
            <h2>Sevkiyat geçmişi</h2>
            {canCreateShipment(user)&&c.active!==0&&<NavLink className="primary-btn small" to="/sevkiyatlar/yeni">
              <Plus />
              Sevkiyat oluştur
            </NavLink>}
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sevkiyat</th>
                  <th>Sipariş</th>
                  <th>Planlanan tarih</th>
                  <th>Miktar</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.shipments.map((x) => (
                  <Fragment key={x.id}><tr className="clickable-row" onClick={()=>showShipment(x.id)}>
                    <td>
                      <b><RecordLink kind="shipment" id={x.id}>{x.number}</RecordLink></b>
                    </td>
                    <td><RecordLink kind="sale" id={x.saleId}>{x.saleNumber}</RecordLink></td>
                    <td>{dateOnly(x.plannedDate)}</td>
                    <td>{x.quantities?.map(q=>`${q.quantity.toLocaleString("tr-TR",{maximumFractionDigits:4})} ${q.unit}`).join(" · ")||x.totalQuantity}</td>
                    <td><Status value={x.status} /> <button className="mini-btn">{openShipment===x.id?"Kapat":"Detayı gör"}</button></td>
                  </tr>
                  {openShipment===x.id&&<tr className="shipment-detail-row"><td colSpan={5}>{shipmentError?<div className="error-box" role="alert">{shipmentError}</div>:shipmentDetail?<div className="shipment-detail-box"><div><span><small>Teslimat adresi</small><b>{shipmentDetail.shipment.deliveryAddress}</b></span><span><small>Araç / şoför</small><b>{shipmentDetail.shipment.vehiclePlate||"Atanmadı"} · {shipmentDetail.shipment.driverName||"Atanmadı"}</b></span><span><small>İrsaliye</small><b>{shipmentDetail.shipment.dispatchNumber||"Henüz düzenlenmedi"}</b></span><span><small>Teslim alan</small><b>{shipmentDetail.shipment.recipientName||"Henüz teslim edilmedi"}</b></span></div><table><thead><tr><th>Ürün</th><th>Sevk miktarı</th></tr></thead><tbody>{shipmentDetail.items.map(item=><tr key={item.id}><td><b><RecordLink kind="product" id={item.productId}>{item.name}</RecordLink></b><small>{item.code}</small><TrailerDetails raw={item.trailerConfigJson}/></td><td>{item.quantity} {item.unit}</td></tr>)}</tbody></table></div>:"Yükleniyor…"}</td></tr>}
                  </Fragment>
                ))}
                {!data.shipments.length && (
                  <tr>
                    <td colSpan={5}>
                      <EmptyInline text="Henüz sevkiyat yok." />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function Sales({ user }: { user: User }) {
  const [saleParams, setSaleParams] = useSearchParams();
  const saleSort=readOrderSort(saleParams.get("sirala"));
  const saleFilter = saleParams.get("durum") || "ALL";
  const saleQuery=saleParams.get("ara")||"";
  const from=saleParams.get("baslangic")||"";
  const to=saleParams.get("bitis")||"";
  const updateFilters=(key:string,value:string)=>{const next=new URLSearchParams(saleParams);if(value&&value!=="ALL")next.set(key,value);else next.delete(key);next.delete("sayfa");setSaleParams(next);};
  const recordFilters=new URLSearchParams();
  for(const key of ["customerId","productId","productGroup","orderKind"])if(saleParams.get(key))recordFilters.set(key,saleParams.get(key)!);
  const {items:sales,loading,error,reload:load}=useRemoteList<Sale>("/sales?"+recordFilters.toString());
  const [message, setMessage] = useState("");
  const submit = async (id: number) => {
    try {
      const r = await api<{ message: string }>(`/sales/${id}/submit`, {
        method: "POST",
      });
      setMessage(r.message);
      load();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  const filtered=sortOrders(sales.filter(x=>{
    const date=(x.orderDate||x.createdAt).slice(0,10);
    return (saleFilter==="ALL"||(saleFilter==="APPROVED_TOTAL"?["APPROVED","COMPLETED"].includes(x.status):saleFilter==="REPORT_TOTAL"?["APPROVED","COMPLETED","PENDING_APPROVAL"].includes(x.status):x.status===saleFilter))&&matchesWords(`${x.number} ${x.customerName} ${x.createdBy} ${foreignPaymentLabel(x.foreignPaymentTerms,paymentMethodLabels[x.paymentMethod]||x.paymentMethod)}`,saleQuery)&&(!from||date>=from)&&(!to||date<=to);
  }),saleSort);
  const setPeriod=(kind:"MONTH"|"YEAR"|"LAST_30")=>{const range=orderDateRange(kind,istanbulToday());const next=new URLSearchParams(saleParams);next.set("baslangic",range.from);next.set("bitis",range.to);next.delete("sayfa");setSaleParams(next);};
  const pageSize=25;
  const page=Math.max(1,Math.min(Math.trunc(Number(saleParams.get("sayfa")))||1,Math.ceil(filtered.length/pageSize)||1));
  const exportOrders=()=>downloadCsv('celmak-siparisler.csv',["Sipariş","Cari","Sipariş tarihi","Durum","Ödeme yöntemi","Para birimi","Tutar","Sipariş türü","Ülke"],filtered.map(x=>[x.number,x.customerName,(x.orderDate||x.createdAt).slice(0,10),statusLabels[x.status]||x.status,foreignPaymentLabel(x.foreignPaymentTerms,paymentMethodLabels[x.paymentMethod]||x.paymentMethod),x.currency,x.grandTotal,x.orderKind,x.country]));
  return (
    <>
      <PageHead
        eyebrow="SİPARİŞ YÖNETİMİ"
        title="Siparişler"
        description="Taslak, onay bekleyen ve tamamlanan siparişleri takip edin."
        action={
          (user.role === "SALES" || user.role === "ADMIN") && (
            <NavLink className="primary-btn" to={`/satislar/yeni${saleParams.get('market')?'?market='+saleParams.get('market'):''}`}>
              <Plus />
              Yeni sipariş
            </NavLink>
          )
        }
      />
      <ScreenGuide title="Siparişin hangi aşamada olduğunu kontrol edin." steps={["Sipariş numarasına tıklayarak ürün ve ödeme detayını açın.","Onay gerektiren taslağı onaya gönderin. Yeni yurt dışı ve yedek parça siparişleri kayıtta kesinleşir.","Onaylanan sipariş için sevkiyat ve tahsilat ekranlarından devam edin."]}/>
      {message && <Toast text={message} close={() => setMessage("")} />}
      <OrderMarketTabs value={initialOrderMarket(new URLSearchParams({market:saleParams.get('market')||saleParams.get('bolge')||'ALL'}).toString(),user.responsibilityScope,marketAccessOf(user))} domesticOnly={marketAccessOf(user)==='DOMESTIC'} foreignOnly={user.responsibilityScope==='FOREIGN'} onChange={market=>{const next=new URLSearchParams(saleParams);next.delete('bolge');next.delete('customerId');next.delete('sayfa');if(market==='ALL')next.delete('market');else next.set('market',market);setSaleParams(next);}}/>
      <SavedViews userId={user.id}/>
      {!!recordFilters.toString()&&<p className="info-note">İlişkili kayıt filtresi açık: yalnızca seçilen ürün veya carinin siparişleri gösterilir. Sipariş tutarları bütün kalemleri kapsar.</p>}
      <ListLoadStatus loading={loading} error={error} onRetry={load}/>
      <section className="panel">
        <div className="filter-tabs" aria-label="Sipariş durumu">{["ALL","DRAFT","PENDING_APPROVAL","REVISION_REQUESTED","REPORT_TOTAL","APPROVED_TOTAL","COMPLETED","CANCELLED","REJECTED"].map(value=><button type="button" key={value} className={saleFilter===value?"active":""} onClick={()=>updateFilters("durum",value)}>{value==="ALL"?"Tümü":value==="REPORT_TOTAL"?"Rapor: onaylı + bekleyen":value==="APPROVED_TOTAL"?"Onaylı ve tamamlanan":statusLabels[value]||value}</button>)}</div>
        <div className="toolbar order-finder">
          <label className="search-input"><Search/><input aria-label="Sipariş ara" placeholder="Sipariş no, cari veya oluşturan kişi…" value={saleQuery} onChange={e=>updateFilters("ara",e.target.value)}/></label>
          <label className="field"><span>Başlangıç</span><input type="date" value={from} max={to||undefined} onChange={e=>updateFilters("baslangic",e.target.value)}/></label>
          <label className="field"><span>Bitiş</span><input type="date" value={to} min={from||undefined} onChange={e=>updateFilters("bitis",e.target.value)}/></label>
          <OrderSortSelect value={saleSort} onChange={value=>updateFilters("sirala",value===defaultOrderSort?"":value)}/>
          <span>{filtered.length} / {sales.length} sipariş</span>
          <button type="button" className="mini-btn" disabled={!filtered.length} onClick={exportOrders}>Excel için CSV indir</button>
          {(saleQuery||from||to||saleFilter!=="ALL"||saleSort!==defaultOrderSort||recordFilters.toString())&&<button type="button" className="mini-btn" onClick={()=>setSaleParams(clearBusinessFilters(saleParams.toString()))}>Filtreleri temizle</button>}
        </div>
        <div className="toolbar"><span>Hızlı dönem:</span><button type="button" className="mini-btn" onClick={()=>setPeriod("MONTH")}>Bu ay</button><button type="button" className="mini-btn" onClick={()=>setPeriod("LAST_30")}>Son 30 gün</button><button type="button" className="mini-btn" onClick={()=>setPeriod("YEAR")}>Bu yıl</button><small>Hızlı dönemler sipariş tarihini kullanır. {orderSortHints[saleSort]}</small></div>
        {from&&to&&from>to&&<p className="error-box">Başlangıç tarihi bitişten sonra olamaz.</p>}
        <SaleTable user={user}
          sales={filtered.slice((page-1)*pageSize,page*pageSize)}
          emptyText={loading?"Siparişler yükleniyor…":error?"Sipariş listesi alınamadı. Yeniden dene düğmesini kullanın.":sales.length?"Seçtiğiniz filtrelere uygun sipariş bulunamadı. Filtreleri temizleyerek tekrar deneyin.":"Henüz sipariş kaydı yok."}
          action={
            user.role === "SALES" || user.role === "ADMIN" ? submit : undefined
          }
        />
        <CatalogPager label="sipariş" page={page} total={filtered.length} pageSize={pageSize} onChange={value=>{const next=new URLSearchParams(saleParams);next.set("sayfa",String(value));setSaleParams(next);}}/>
      </section>
    </>
  );
}

function SaleTable({
  user,
  sales,
  action,
  emptyText="Henüz sipariş kaydı yok.",
}: {
  user: User;
  sales: Sale[];
  action?: (id: number) => void;
  emptyText?:string;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Sipariş</th>
            <th>Müşteri</th>
            <th>Tutar</th>
            <th>Oluşturan</th>
            <th>Durum</th>
            <th>Sevkiyat</th>
            <th>Belge</th>
            {action && <th />}
          </tr>
        </thead>
        <tbody>
          {sales.length ? (
            sales.map((s) => (
              <tr key={s.id}>
                <td>
                  {recordLink("sale",s.id,user.permissions||[]) ? <NavLink className="sale-detail-link" to={recordLink("sale",s.id,user.permissions||[])!}>{s.number}</NavLink> : <b>{s.number}</b>}{s.company&&<small>{companies[s.company].name}</small>}
                  <small title={`Sisteme ilk oluşturulma: ${formatDate(s.createdAt)}`}>Sipariş tarihi: {s.orderDate ? dateOnly(s.orderDate) : formatDate(s.createdAt)}{s.orderDate && s.orderDate < s.createdAt.slice(0, 10) ? " · geçmiş tarihli" : ""}</small>
                </td>
                <td><RecordLink kind="customer" id={s.customerId}>{s.customerName}</RecordLink><small>{orderKindLabels[s.orderKind]||s.orderKind}{s.country?` · ${s.country}`:""}</small></td>
                <td className="amount">
                  <RecordLink kind="sale" id={s.id}>{money(s.grandTotal, s.currency || "TRY")}</RecordLink>
                  {s.instrumentCount > 0 && (
                    <small>{s.instrumentCount} evrak</small>
                  )}
                </td>
                <td>{s.createdBy}</td>
                <td>
                  <RecordLink kind="sale" id={s.id}><Status value={s.status} label={s.status==="APPROVED"&&s.approvalRequired===0?"Kesinleşti":undefined} /></RecordLink>
                </td>
                <td>
                  {s.fulfillmentStatus&&user.permissions?.includes("SHIPMENTS")?<NavLink className="mini-btn" to={`/sevkiyatlar?saleId=${s.id}`}>{{DELIVERED:"Teslim edildi",PARTIAL:"Kısmen teslim edildi",PLANNED:"Sevk planlandı",NOT_SHIPPED:"Sevk edilmedi"}[s.fulfillmentStatus]}</NavLink>:s.fulfillmentStatus?<span>{{DELIVERED:"Teslim edildi",PARTIAL:"Kısmen teslim edildi",PLANNED:"Sevk planlandı",NOT_SHIPPED:"Sevk edilmedi"}[s.fulfillmentStatus]}</span>:"—"}
                  {['APPROVED','COMPLETED'].includes(s.status)&&s.canManage!==false&&s.fulfillmentStatus!=='DELIVERED'&&canCreateShipment(user)&&<NavLink className="mini-btn" to={`/sevkiyatlar/yeni?saleId=${s.id}`}>Sevkiyat hazırla</NavLink>}
                  {user.permissions?.includes('SALES')&&['APPROVED','COMPLETED'].includes(s.status)&&<NavLink className="text-btn" to={`/satislar/${s.id}#sonraki-adimlar`}>Sonraki adımlar</NavLink>}
                </td><td>
                  {user.permissions?.includes("SALES")&&<NavLink className="mini-btn doc-link" to={`/satislar/${s.id}/yazdir`} title="Sipariş formunu yazdır veya PDF olarak kaydet"><Printer />PDF</NavLink>}
                </td>
                {action && (
                  <td>
                    {s.canManage!==false&&["DRAFT", "REVISION_REQUESTED"].includes(s.status) && (
                      <><NavLink className="mini-btn" to={`/satislar/${s.id}/duzenle`}>Düzenle</NavLink><button className="mini-btn" onClick={() => action(s.id)}>
                        {s.orderKind==="SPARE_PART"?"Siparişi kesinleştir":"Onaya gönder"}
                      </button></>
                    )}
                  </td>
                )}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={action?8:7}>
                <EmptyInline text={emptyText} />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function SaleDetail({user}:{user:User}){
  const{id}=useParams();const[message,setMessage]=useState("");
  const {data,error,loading,reload:load}=useRemoteResource<SaleDoc>(`/sales/${id}/detail`);
  if(!data)return <ListLoadStatus loading={loading} error={error} onRetry={load}/>;
  const s=data.sale;
  const noVat=Boolean(s.isForeign)&&s.vatTotal===0&&data.items.every(item=>item.vatRate===0);
  const method=`${foreignPaymentLabel(s.foreignPaymentTerms,paymentTypeLabel(s.paymentMethod))}${s.paymentMethod==="CREDIT_CARD"&&s.cardInstallments&&s.cardInstallments>1?` · ${s.cardInstallments} taksit`:""}`;
  return <><PageHead eyebrow={`${s.customerCode} · ${s.number}`} title={<RecordLink kind="customer" id={s.customerId}>{s.customerName}</RecordLink>} description={`Sipariş tarihi ${dateOnly(s.orderDate || s.createdAt.slice(0, 10))} · ${s.createdBy} tarafından ${formatDate(s.createdAt)} tarihinde girildi.`} action={<div className="head-actions">{["ADMIN","SALES"].includes(user.role)&&(user.role==="ADMIN"||user.permissions?.includes("SALES"))&&<NavLink className="mini-btn" to={`/satislar/yeni?kopya=${s.id}`}>Bu siparişten yeni taslak</NavLink>}{user.permissions?.includes("RECEIPTS")&&<NavLink className="mini-btn" to={`/tahsilatlar?customerId=${s.customerId}`}>Tahsilatlar</NavLink>}{canCreateShipment(user)&&(!isResponsible(user)||s.responsibleUserId===user.id)&&["APPROVED","COMPLETED"].includes(s.status)&&<NavLink className="mini-btn" to={`/sevkiyatlar/yeni?saleId=${s.id}`}>Sevkiyat hazırla</NavLink>}{canOpenModule(user,"SALES")&&<NavLink className="primary-btn" to={`/satislar/${s.id}/yazdir`}><Printer/>Sipariş PDF</NavLink>}</div>}/>
    {message&&<Toast text={message} close={()=>setMessage("")}/>}
    {s.isForeign&&["ADMIN","SALES"].includes(user.role)&&["APPROVED","COMPLETED"].includes(s.status)&&<p><NavLink className="mini-btn" to={`/ihracat-dosyalari/yeni?saleId=${s.id}&customerId=${s.customerId}&currency=${s.currency}&company=${s.company||'CELMAK'}`}>Bu sipariş için ihracat takip kaydı aç</NavLink></p>}
    <p className="info-note">İşlem şirketi: {companies[s.company||"CELMAK"].name}{s.sourceQuoteId&&<> · Kaynak teklif: <NavLink to={`/teklifler/${s.sourceQuoteId}?revision=${s.sourceQuoteRevision}&company=${s.company}`}>{s.sourceQuoteNumber} / R{s.sourceQuoteRevision}</NavLink></>}</p>
    {user.responsibilityScope!=='SPARE_PART'&&<SaleExportDocuments data={data} canEdit={['ADMIN','SALES'].includes(user.role)}/>}
    <div className="sale-detail-grid"><section className="panel"><PanelTitle title="Satılan ürünler"/><div className="table-wrap"><table><thead><tr><th>Ürün</th><th>Miktar</th><th>{noVat?"Birim fiyat":"Birim fiyat (KDV dahil)"}</th>{!noVat&&<th>KDV</th>}<th>Satır toplamı</th></tr></thead><tbody>{data.items.map(x=><tr key={x.id}><td><b><RecordLink kind="product" id={x.productId}>{x.name}</RecordLink></b><small>{[x.model,x.code].filter(Boolean).join(" · ")}</small><TrailerDetails raw={x.trailerConfigJson}/></td><td>{x.quantity} {x.unit}{x.shippedQuantity>0&&<small>{x.shippedQuantity} sevk edildi{x.returnedQuantity>0?` · ${x.returnedQuantity} iade`:""}</small>}</td><td>{money(x.lineTotal/x.quantity,s.currency)}</td>{!noVat&&<td>%{x.vatRate}</td>}<td className="amount">{money(x.lineTotal,s.currency)}</td></tr>)}</tbody></table></div></section><aside className="panel sale-financial-summary"><PanelTitle title="Finansal özet"/><p><span>{noVat?"Ürün toplamı":"Ara toplam (KDV hariç)"}</span><b>{money(s.subtotal,s.currency)}</b></p>{!noVat&&<p><span>KDV</span><b>{money(s.vatTotal,s.currency)}</b></p>}<p className="grand"><span>Genel toplam</span><b>{money(s.grandTotal,s.currency)}</b></p><p><span>Yeni peşinat</span><b>{money(s.downPayment,s.currency)}</b></p><p><span>Cari avansından mahsup</span><b>{money(s.advanceAmount,s.currency)}</b></p>{s.advanceAmount>0&&<p><span>TL bakiyeden kullanılan · kayıtlı kur {s.exchangeRate}</span><b>{money(s.advanceAppliedTry??s.advanceAmount*s.exchangeRate)}</b></p>}{data.returns.length>0&&<p><span>İade edilen</span><b>− {money(data.returns.reduce((sum,r)=>sum+r.grandTotal,0),s.currency)}</b></p>}<p><span>Sipariş notu</span><b>{s.note||"—"}</b></p><p><span>Ödeme şekli</span><b>{method}</b></p><p><span>{s.approvalRequired===0?"İşlem akışı":"Onay yetkilisi"}</span><b>{s.approvalRequired===0?"Onay gerektirmez · sipariş kaydında sabit":"Yönetici onayı · "+(s.approvalAssignee||"Belirlenmedi")}</b></p><Status value={s.status} label={s.status==="APPROVED"&&s.approvalRequired===0?"Kesinleşti":undefined}/></aside></div>
    {data.quoteConversion&&<section className="panel pad"><h2>Tekliften siparişe geçiş kaydı</h2><p>{data.quoteConversion.actor} · {formatDate(data.quoteConversion.createdAt)}</p><p><strong>Gerekçe:</strong> {data.quoteConversion.reason||'Kaynak teklif korundu; varsa belirtilmemiş miktarlar tamamlandı.'}</p>{data.quoteConversion.changes.length>0?<div className="table-wrap"><table><thead><tr><th>Alan</th><th>Kaynak teklif</th><th>Sipariş oluşturulurken</th></tr></thead><tbody>{data.quoteConversion.changes.map((c,i)=><tr key={i}><td>{c.field}</td><td>{c.before}</td><td>{c.after}</td></tr>)}</tbody></table></div>:<p>Teklifteki ürünler, fiyatlar ve koşullar aynen aktarıldı.</p>}</section>}
    <OrderNextSteps data={data} user={user}/>
    {['ADMIN','SALES'].includes(user.role)&&(!isResponsible(user)||s.responsibleUserId===user.id)&&!['CANCELLED','REJECTED'].includes(s.status)&&<SaleFormNameEditor sale={s} onSaved={load}/>}
    <RecordChangeHistory path={`/sales/${id}`}/>
    <ForeignPaymentDates data={data} canEdit={['ADMIN','SALES','ACCOUNTING'].includes(user.role)&&(!isResponsible(user)||s.responsibleUserId===user.id)} onSaved={load}/>
    <section className="panel sale-schedule"><div className="panel-title"><h2>Ödeme ve vade planı</h2>{data.schedule.some(x=>x.instrumentId)&&user.permissions?.includes("INSTRUMENTS")&&<NavLink to={`/kiymetli-evrak?filtre=ALL&siparis=${encodeURIComponent(s.number)}`}>Bu siparişin çek / senetleri <ChevronRight/></NavLink>}</div>{data.schedule.length?<div className="compact-list">{data.schedule.map(x=><div key={x.sequenceNo}><span><b>{x.sequenceNo===0?"Peşinat":`${data.schedule.filter(y=>y.sequenceNo>0&&y.sequenceNo<=x.sequenceNo).length}. ödeme`} · {paymentTypeLabel(x.paymentType)}</b><small>{x.foreignLabel&&<>{x.foreignLabel} · </>}{x.dueDate?dateOnly(x.dueDate):"Tarih bekleniyor"}{x.instrumentNumber?` · ${x.instrumentNumber}${x.instrumentStatus==="PLANNED"?" · teslim alınmadı":""}`:""}</small></span><strong>{money(x.amount,x.currency)}<small>{x.paidAmount?`${money(x.paidAmount,x.currency)} ödendi`:"Ödeme bekleniyor"}</small></strong><Status value={x.status}/></div>)}</div>:<p className="info-note pad">{s.paymentMethod==="CREDIT_CARD"?"Kredi kartıyla tahsil edilir; vade planı oluşmaz.":s.paymentMethod==="CASH"?"Peşin tahsil edilir; vade planı oluşmaz.":"Vade planı yok."}</p>}</section>
    <SaleResponsibility saleId={s.id} canTransfer={user.role==="ADMIN"||(isResponsible(user)&&s.responsibleUserId===user.id)} onSaved={(text)=>{setMessage(text);load();}}/>
    <SaleAmendPanel data={data} canAmend={user.role==="ADMIN"||(isResponsible(user)&&s.responsibleUserId===user.id)} onDone={(text)=>{setMessage(text);load();}}/>
    <SaleReturnPanel data={data} canReturn={user.role==="ADMIN"||(isResponsible(user)&&s.responsibleUserId===user.id)} onDone={(text)=>{setMessage(text);load();}}/>
    <ApprovalHistory items={data.approvalHistory||[]}/>
    <SaleApprovalActions key={s.id} saleId={s.id} user={user} onDone={text=>{setMessage(text);load();}}/>
  </>;
}

function CatalogPager({page,total,pageSize,onChange,label="ürün"}:{page:number;total:number;pageSize:number;onChange:(page:number)=>void;label?:string}) {
  const pages=Math.max(1,Math.ceil(total/pageSize));
  return <nav className="catalog-pager" aria-label={`${label} sayfaları`}><span>{total?`${(page-1)*pageSize+1}–${Math.min(page*pageSize,total)} / ${total} ${label}`:`0 ${label}`}</span><div><button type="button" className="mini-btn" disabled={page<=1} onClick={()=>onChange(page-1)}>Önceki</button><b aria-live="polite">{page} / {pages}</b><button type="button" className="mini-btn" disabled={page>=pages} onClick={()=>onChange(page+1)}>Sonraki</button></div></nav>;
}

const partCategoryLabels:Record<string,string>={STANDARD:"Standart parça",READY:"Hazır parça",SEMI_FINISHED:"Yarı mamul",OTHER:"Diğer parça"};
function SpareParts({user}:{user:User}) {
  const [products,setProducts]=useState<Product[]>([]);
  const [loading,setLoading]=useState(true);
  const [orders,setOrders]=useState<Sale[]>([]);
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(1);
  const [category,setCategory]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [showForm,setShowForm]=useState(false);
  const [part,setPart]=useState({code:"",name:"",partCategory:"STANDARD",unit:"Adet",unitPrice:0,vatRate:20,stockQuantity:0});
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try {
      const results=await Promise.allSettled([
        api<Product[]>("/products").then(p=>setProducts(p.filter(x=>x.partCategory!=="MACHINE"))),
        api<Sale[]>("/sales").then(s=>setOrders(s.filter(x=>x.orderKind==="SPARE_PART")))
      ]);
      const errors=results.flatMap(r=>r.status==="rejected"?[(r.reason as Error).message]:[]);
      if(errors.length)setError(Array.from(new Set(errors)).join(" "));
    } finally {setLoading(false);}
  },[]);
  useEffect(()=>{void Promise.resolve().then(load).catch(e=>setError(e.message));},[load]);
  const filteredProducts=products.filter(p=>(!category||p.partCategory===category)&&`${p.code} ${p.name}`.toLocaleLowerCase("tr").includes(search.trim().toLocaleLowerCase("tr")));
  const currentPage=Math.min(page,Math.max(1,Math.ceil(filteredProducts.length/10)));
  const visibleProducts=filteredProducts.slice((currentPage-1)*10,currentPage*10);
  const canWrite=["SALES","ADMIN"].includes(user.role);
  const submit=async(id:number)=>{try{await api(`/sales/${id}/submit`,{method:"POST"});await load();}catch(e){setError((e as Error).message);}};
  const save=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError("");try{await api("/products/parts",{method:"POST",body:JSON.stringify(part)});setShowForm(false);setPart({...part,code:"",name:""});await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
  return <><PageHead eyebrow="PARÇA VE SİPARİŞ" title="Yedek Parçalar" description="Yedek parça siparişlerini onay beklemeden kaydedin ve sevkiyat akışında takip edin." action={canWrite?<NavLink className="primary-btn" to="/yedek-parcalar/yeni"><Plus/>Yeni parça siparişi</NavLink>:undefined}/>
    <div className="receipt-context general"><b>Parça kataloğu ve yerel kayıtlar</b><span>PDF katalogları makine ve aksam bazında kullanılabilir. Bayi/perakende fiyatları bilgi amaçlıdır; satış fiyatını siparişte KDV dahil elle girin.</span></div>
    {error&&<div className="error-box">{error} <button type="button" className="mini-btn" disabled={loading} onClick={()=>void load()}>Tekrar dene</button></div>}
    {loading&&<p role="status">Parça kataloğu ve siparişler yükleniyor…</p>}
    {user.role==="ADMIN"&&<PartsCatalogImport onImported={()=>load()}/>}
    <section className="panel"><PanelTitle title="Parça kataloğu"/>
      <div className="form-grid"><label className="field"><span>Parça ara</span><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Kod veya ad"/></label><label className="field"><span>Tür</span><select value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="">Tüm parçalar</option>{Object.entries(partCategoryLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>{canWrite&&<button className="mini-btn" onClick={()=>setShowForm(!showForm)}>Yerel parça ekle</button>}</div>
      {showForm&&<form onSubmit={save} className="form-grid">{(["code","name","unit"] as const).map(k=><label className="field" key={k}><span>{{code:"Parça kodu",name:"Parça adı",unit:"Birim"}[k]}</span><input required value={part[k]} onChange={e=>setPart({...part,[k]:e.target.value})}/></label>)}<label className="field"><span>Parça türü</span><select value={part.partCategory} onChange={e=>setPart({...part,partCategory:e.target.value})}>{Object.entries(partCategoryLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>{(["unitPrice","stockQuantity"] as const).map(k=><label className="field" key={k}><span>{{unitPrice:"Birim fiyat (TL)",stockQuantity:"Stok miktarı"}[k]}</span><input required type="number" min="0" step="0.01" value={part[k]} onChange={e=>setPart({...part,[k]:Number(e.target.value)})}/></label>)}<label className="field"><span>KDV (%)</span><select value={part.vatRate} onChange={e=>setPart({...part,vatRate:Number(e.target.value)})}>{VAT_RATES.map(rate=><option key={rate} value={rate}>%{rate}</option>)}</select></label><button className="primary-btn" disabled={busy}>{busy?"Kaydediliyor…":"Parçayı kaydet"}</button></form>}
      <div className="table-wrap"><table><thead><tr><th>Kod / Parça</th><th>Tür</th><th>Stok</th><th>Katalog fiyatları · bilgi amaçlı</th></tr></thead><tbody>{visibleProducts.map(p=><tr key={p.id}><td><b><RecordLink kind="product" id={p.id}>{p.name}</RecordLink></b><small>{p.code}</small></td><td>{partCategoryLabels[p.partCategory]}</td><td>{p.stockTracking===0?"Stok takibi kapalı":`${p.stockQuantity} ${p.unit}`}</td><td><PartReferencePrices product={p}/></td></tr>)}{!loading&&!error&&!filteredProducts.length&&<tr><td colSpan={4}>{products.length?"Aramanıza uygun parça bulunamadı.":"Henüz parça kaydı yok."}</td></tr>}</tbody></table></div>
      <CatalogPager page={currentPage} total={filteredProducts.length} pageSize={10} onChange={setPage}/>
    </section><section className="panel"><PanelTitle title="Carilerin yedek parça siparişleri"/><SaleTable user={user} sales={orders} action={canWrite?submit:undefined}/></section></>;
}

function NewSale({spare=false,user}:{spare?:boolean;user:User}) {
  const guard=useUnsavedChanges();
  const {id:editId}=useParams();
  const [productSearch,setProductSearch]=useState("");
  const [productPage,setProductPage]=useState(1);
  const [productGroup,setProductGroup]=useState("");
  const [productSubgroup,setProductSubgroup]=useState("");
  const [searchParams]=useSearchParams();
  const [orderMarket,setOrderMarket]=useState<OrderMarket>(()=>initialOrderMarket(searchParams.toString(),user.responsibilityScope,marketAccessOf(user)));
  const copyId=Number(searchParams.get("kopya"))||0;
  const [orderKind,setOrderKind]=useState(spare||user.responsibilityScope==="SPARE_PART"?"SPARE_PART":"MACHINE");
  const [newPerson,setNewPerson]=useState(false);
  const [advanceAmount,setAdvanceAmount]=useState(0);
  const [note,setNote]=useState("");
  type Assignee={id:number;name:string;email:string};
  type Config = {
    rates: {
      currency: string;
      rate: number;
      rateDate: string;
      source: string;
    }[];
  };
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [config, setConfig] = useState<Config>({ rates: [] });
  const [assignees,setAssignees]=useState<Assignee[]>([]);
  const [formName,setFormName]=useState("");
  const [issuerCompany,setIssuerCompany]=useState<Company|''>(()=>searchParams.get('company') as Company||'');
  const sourceQuoteId=Number(searchParams.get('quoteId'))||0;
  const sourceQuoteRevision=Number(searchParams.get('quoteRevision'))||0;
  const [sourceOffer,setSourceOffer]=useState<import('./quoteTypes').QuoteDoc|null>(null);
  const [sourceLoading,setSourceLoading]=useState(!!sourceQuoteId);
  const [quoteConversionReason,setQuoteConversionReason]=useState('');
  const [approvalAssigneeId,setApprovalAssigneeId]=useState(0);
  const [savedApprovalRequired,setSavedApprovalRequired]=useState<number|null>(null);
  const [immediateShipment,setImmediateShipment]=useState(false);
  const [recipientName,setRecipientName]=useState("");
  const [customerId, setCustomerId] = useState(()=>Number(searchParams.get("customerId"))||0);
  const [lines, setStoredLines] = useState<
    { lineKey?:string;trailerConfig?:TrailerInput;productId: number; quantity: number; unitPrice: number; vatRate: number }[]
  >([]);
  const setLines:typeof setStoredLines=(value)=>{guard.markDirty();setStoredLines(value);};
  const [payment, setPayment] = useState("TERM");
  const [foreignTerms,setForeignTerms]=useState<ForeignTerms>(defaultForeignTerms);
  const [legacyForeign,setLegacyForeign]=useState(false);
  const [cardInstallments, setCardInstallments] = useState(1);
  const [saleRequestId]=useState(()=>crypto.randomUUID());
  const [overpaymentPrompt,setOverpaymentPrompt] = useState(false);
  const [shortfallPrompt,setShortfallPrompt] = useState(false);
  const [shortfallChoice,setShortfallChoice] = useState<"USE_ADVANCE"|"OPEN_ACCOUNT"|null>(null);
  const [shortfallAccepted,setShortfallAccepted] = useState(false);
  const [splitRows, setSplitRows] = useState([{ paymentType: "CREDIT_CARD", dueDate: istanbulToday(), amount: 0 }]);
  const today = istanbulToday();
  const [orderDate, setOrderDate] = useState(today);
  const [storedDown, setDown] = useState(0);
  const [currency, setCurrency] = useState("TRY");
  const [exchangeRate, setExchangeRate] = useState(1);
  const [instrumentType, setInstrumentType] = useState("CHECK");
  const [instrumentCount, setInstrumentCount] = useState(1);
  const [termInstallmentCount, setTermInstallmentCount] = useState(1);
  // Vade planlayıcı: ilk vade kaç gün sonra, vadeler arası kaç gün (evraksız ve çekli satışta ortak).
  const [planFirstDays, setPlanFirstDays] = useState(30);
  const [planInterval, setPlanInterval] = useState(30);
  const [manualPlanAmount,setManualPlanAmount]=useState(false);
  const [paymentSchedule, setPaymentSchedule] = useState([
    { dueDate: addDaysToToday(30), amount: 0 },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Katalog dışı ürün (siparişe özel; kataloğa kaydedilmez).
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customUnit,setCustomUnit]=useState("Adet");
  const [customVat, setCustomVat] = useState(spare ? 20 : 10);
  const [customBusy, setCustomBusy] = useState(false);
  // Siparişle birlikte gelen fazla ödeme: avans olarak cariye işlenir, sipariş için kullanılabilir.
  const canTakeAdvance = canManageFinance(user) && !!user.permissions?.includes("RECEIPTS");
  const [advanceFormOpen, setAdvanceFormOpen] = useState(false);
  const [advanceForm, setAdvanceForm] = useState({ amount: 0, method: "BANK_TRANSFER", date: istanbulToday(), reference: "" });
  const [advanceBusy, setAdvanceBusy] = useState(false);
  const advanceSaving=useRef(false);
  const [advanceRequestId,setAdvanceRequestId]=useState(()=>crypto.randomUUID());
  const [advanceNotice, setAdvanceNotice] = useState("");
  useEffect(() => {
    const controller=new AbortController();
    Promise.all([
      api<Customer[]>("/customers?market=ALL&leadSource=ALL",{signal:controller.signal}),
      api<Product[]>("/products",{signal:controller.signal}),
      api<Config>("/configuration",{signal:controller.signal}),
      api<Assignee[]>("/approval-assignees",{signal:controller.signal}),
    ]).then(([c, p, conf, approvers]) => {
      if(controller.signal.aborted)return;
      setCustomers(c);
      setProducts(p);
      setConfig(conf);
      setAssignees(approvers);setApprovalAssigneeId(approvers[0]?.id||0);
      if(sourceQuoteId)return api<import('./quoteTypes').QuoteDoc>(`/quotes/${sourceQuoteId}`+(sourceQuoteRevision?'?revision='+sourceQuoteRevision:''),{signal:controller.signal}).then(d=>{
        if(controller.signal.aborted)return;
        if(editId||copyId)throw new Error('Teklif aktarımı, sipariş kopyalama ve düzenleme birlikte kullanılamaz.');
        const prepared=prepareQuoteOrder(d,p.map(x=>x.id),istanbulToday());
        if(!c.some(x=>x.id===prepared.customerId))throw new Error('Teklifin alıcısı aktif cari listesinde bulunamadı. Cari durumunu kontrol edin.');
        setSourceOffer(d);setIssuerCompany(prepared.company);setCustomerId(prepared.customerId);setOrderMarket('FOREIGN');setOrderKind(prepared.orderKind);setCurrency(prepared.currency);setExchangeRate(prepared.exchangeRate);setForeignTerms(prepared.foreignPaymentTerms);setStoredLines(prepared.lines);setNote(prepared.note);setOrderDate(prepared.orderDate);setAdvanceAmount(0);setDown(0);setPayment('TERM');setQuoteConversionReason('');
      });
      if(editId||copyId) return api<{sale:{company?:Company;approvalRequired?:number;foreignPaymentTerms?:string|null;formName?:string|null;customerId:number;status:string;paymentMethod:string;cardInstallments?:number|null;downPayment:number;advanceAmount:number;currency:string;exchangeRate:number;approvalAssigneeId:number;instrumentType:string;orderKind:string;note:string};items:{trailerConfigJson?:string|null;productId:number;code:string;name:string;unit:string;partCategory:string;isCustom?:number;quantity:number;unitPrice:number;vatRate:number;lineTotal:number}[];schedule:{sequenceNo:number;accountAmount?:number;paymentType:string;dueDate:string;amount:number}[]}&{sale:{orderDate?:string;createdAt:string}}>(`/sales/${editId||copyId}/detail`,{signal:controller.signal}).then(d=>{
        if(controller.signal.aborted)return;
        if(editId&&!["DRAFT","REVISION_REQUESTED"].includes(d.sale.status)) throw new Error("Bu sipariş düzenlenemez.");
        // Katalog dışı ürünler katalog listesinde yoktur; siparişteki bilgiden yeniden kurulur.
        const known=new Set(p.map(x=>x.id));
        const extra=d.items.filter(i=>!known.has(i.productId)).map(i=>({id:i.productId,code:i.code,name:i.name,unit:i.unit,partCategory:i.partCategory,unitPrice:0,minimumPrice:0,vatRate:i.vatRate,stockQuantity:0,manualPrice:1,stockTracking:0,isCustom:i.isCustom??1}));
        if(extra.length)setProducts([...p,...extra]);
        if(!editId){
          const copy=prepareOrderCopy(d,c.map(x=>x.id),istanbulToday(),conf.rates);
          setCustomerId(copy.customerId);setOrderMarket(c.find(x=>x.id===copy.customerId)?.isForeign?'FOREIGN':'DOMESTIC');setOrderKind(copy.orderKind);setCurrency(copy.currency);setExchangeRate(copy.exchangeRate);setStoredLines(copy.lines);setOrderDate(copy.orderDate);setFormName("");setDown(0);setAdvanceAmount(0);setPayment("TERM");setNote("");setManualPlanAmount(false);setPaymentSchedule([{dueDate:addDaysTo(copy.orderDate,30),amount:0}]);setSplitRows([]);setInstrumentCount(1);setTermInstallmentCount(1);setCardInstallments(1);
          return;
        }
        setIssuerCompany(d.sale.company||"CELMAK");setLegacyForeign(!d.sale.foreignPaymentTerms&&!copyId);if(d.sale.foreignPaymentTerms)setForeignTerms(JSON.parse(d.sale.foreignPaymentTerms));setSavedApprovalRequired(d.sale.approvalRequired??1);setFormName(d.sale.formName||"");setCustomerId(d.sale.customerId);setOrderMarket(c.find(x=>x.id===d.sale.customerId)?.isForeign?'FOREIGN':'DOMESTIC');setOrderDate(d.sale.orderDate||d.sale.createdAt.slice(0,10));setPayment(d.sale.paymentMethod);setCardInstallments(d.sale.cardInstallments||1);setDown(d.sale.downPayment);setAdvanceAmount(d.sale.advanceAmount);setCurrency(d.sale.currency);setExchangeRate(d.sale.exchangeRate);setApprovalAssigneeId(approvers.some(x=>x.id===d.sale.approvalAssigneeId)?d.sale.approvalAssigneeId:approvers[0]?.id||0);setInstrumentType(d.sale.instrumentType||"CHECK");setOrderKind(d.sale.orderKind);setNote(d.sale.note||"");
        // Formda fiyat KDV dahil gösterilir: satır toplamı / miktar.
        setStoredLines(d.items.map(({productId,quantity,vatRate,lineTotal,trailerConfigJson},i)=>({lineKey:`loaded-${i}`,trailerConfig:trailerInput(trailerConfigJson),productId,quantity,unitPrice:Number((lineTotal/quantity).toFixed(2)),vatRate:normalizeVat(vatRate)})));
        setSplitRows(d.schedule.filter(x=>x.sequenceNo>0).map(x=>({paymentType:x.paymentType,dueDate:x.dueDate,amount:x.amount})));
        const plan=d.schedule.filter(x=>x.sequenceNo>0).map(({dueDate,amount})=>({dueDate,amount}));setManualPlanAmount(true);setPaymentSchedule(plan.length?plan:[{dueDate:addDaysTo(d.sale.orderDate||d.sale.createdAt.slice(0,10),30),amount:0}]);setInstrumentCount(plan.length||1);setTermInstallmentCount(plan.length||1);
      });
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setSourceLoading(false);});
    return()=>controller.abort();
  }, [editId,copyId,sourceQuoteId,sourceQuoteRevision]);
  const machineGroups=Array.from(new Set(products.filter(p=>p.partCategory==="MACHINE"&&p.productGroup).map(p=>p.productGroup!)));
  const activeProductGroup=productGroup||machineGroups[0]||"";
  const machineSubgroups=Array.from(new Set(products.filter(p=>p.partCategory==="MACHINE"&&p.productGroup===activeProductGroup&&p.productSubgroup).map(p=>p.productSubgroup!)));
  const activeProductSubgroup=productSubgroup&&machineSubgroups.includes(productSubgroup)?productSubgroup:machineSubgroups[0]||"";
  const normalizedProductSearch=productSearch.trim().toLocaleLowerCase("tr");
  const matchingProducts=products.filter(p=>{
    const correctKind=!p.isCustom && (orderKind==="SPARE_PART"?p.partCategory!=="MACHINE":p.partCategory==="MACHINE");
    const correctGroup=orderKind==="SPARE_PART"||Boolean(normalizedProductSearch)||p.productGroup===activeProductGroup;
    const correctSubgroup=orderKind==="SPARE_PART"||Boolean(normalizedProductSearch)||!activeProductSubgroup||p.productSubgroup===activeProductSubgroup;
    const searchable=`${p.code} ${p.manufacturerModel||""} ${p.productGroup||""} ${p.productSubgroup||""} ${p.name}`.toLocaleLowerCase("tr");
    return !p.exportConfigOnly&&correctKind&&correctGroup&&correctSubgroup&&searchable.includes(normalizedProductSearch);
  });
  const pickerPage=Math.min(productPage,Math.max(1,Math.ceil(matchingProducts.length/8)));
  const pickerProducts=matchingProducts.slice((pickerPage-1)*8,pickerPage*8);
  const companyCustomerRequest=useRef(0);
  const loadCompanyCustomers=(company:Company)=>{const request=++companyCustomerRequest.current;api<Customer[]>(`/customers?company=${company}&market=ALL&leadSource=ALL`).then(rows=>{if(request===companyCustomerRequest.current)setCustomers(rows)}).catch(e=>{if(request===companyCustomerRequest.current)setError(e.message)});};
  const chooseOrderCustomer=(id:number)=>{setCustomerId(id);if(id)setNewPerson(false);setAdvanceAmount(0);setAdvanceNotice('');const picked=customers.find(c=>c.id===id);if(picked&&!picked.isForeign&&issuerCompany==='CELPA'){setIssuerCompany('CELMAK');loadCompanyCustomers('CELMAK');}};
  const customerCounts=orderMarketCounts(customers);
  const visibleCustomers=orderMarketCustomers(customers,orderMarket);
  const changeOrderMarket=(market:OrderMarket)=>{
    if(market==='DOMESTIC'&&lines.some(l=>l.trailerConfig)){setError('Opsiyonlu römorklar yurt dışına özeldir. Yurt içi siparişe geçmeden önce bu kalemleri kaldırın.');return;}
    setOrderMarket(market);setError('');if(market==='DOMESTIC'&&issuerCompany==='CELPA'){setIssuerCompany('CELMAK');loadCompanyCustomers('CELMAK');}
    if(!visibleCustomers.length||!orderMarketCustomers(customers.filter(c=>c.id===customerId),market).length){setCustomerId(0);setAdvanceAmount(0);setAdvanceNotice('');}
  };
  const customer = customers.find((c) => c.id === customerId);
  const foreignOrder=Boolean(customer?.isForeign)||user.responsibilityScope==="FOREIGN";
  const useForeignTerms=foreignOrder&&!legacyForeign;
  const down=useForeignTerms?0:storedDown;
  const directOrder=editId&&savedApprovalRequired!==null?savedApprovalRequired===0:orderKind==="SPARE_PART"||user.responsibilityScope==="FOREIGN"||Boolean(customer?.isForeign);
  const postingMoment=directOrder?"kaydedildiğinde":"onaylandığında";
  const afterPosting=directOrder?"Kayıt sonrası":"Onay sonrası";
  const detail = lines
    .map((l) => ({
      ...l,
      lineKey:l.lineKey||`product-${l.productId}`,
      vatRate:foreignOrder?0:l.vatRate,
      product: products.find((p) => p.id === l.productId)!,
    }))
    .filter((x) => x.product);
  const convertedPrice = (product: Product) =>
    currency === "TRY" ? product.unitPrice : product.unitPrice / exchangeRate;
  // Katalog fiyatı KDV hariçtir; formda KDV dahil fiyat kullanılır.
  const grossCatalogPrice = (product: Product) =>
    Number((convertedPrice(product) * (1 + (foreignOrder?0:normalizeVat(product.vatRate)) / 100)).toFixed(2));
  // Girilen birim fiyat KDV DAHİLDİR: toplam = fiyat × miktar, KDV bu tutarın içinden ayrılır.
  const lineGross = (l: { unitPrice: number; quantity: number }) => Number((l.unitPrice * l.quantity).toFixed(2));
  const total = Number(detail.reduce((s, l) => s + lineGross(l), 0).toFixed(2));
  const subtotal = Number(detail.reduce((s, l) => s + Number((lineGross(l) / (1 + l.vatRate / 100)).toFixed(2)), 0).toFixed(2));
  const availableAdvance = Math.max(0, -(customer?.balance || 0));
  const maxAdvance = exchangeRate > 0 ? Math.max(0, Math.min(total, Math.floor(availableAdvance/exchangeRate*100)/100)) : 0;
  const remainingPayment = Number((total-down-advanceAmount).toFixed(2));
  const fullyFromAdvance = total > 0 && down === 0 && remainingPayment === 0 && advanceAmount > 0;
  const invalidAdvance = advanceAmount < 0 || advanceAmount > maxAdvance;
  const changeAdvance = (value: number) => {
    guard.markDirty();
    setAdvanceAmount(value);
    // Preserve custom multi-row plans; a single installment can track the remaining payment directly.
    setPaymentSchedule(rows => rows.length === 1 ? [{...rows[0],amount:Math.max(0,Number((total-down-value).toFixed(2)))}] : rows);
  };
  const addProduct = (id: number) => {
    guard.markDirty();
    const selectedProduct = products.find((p) => p.id === id)!;
    const initialPrice = orderKind==="SPARE_PART" || selectedProduct.manualPrice ? 0 : grossCatalogPrice(selectedProduct);
    if (!lines.length) {
      setPaymentSchedule((current) => [{
        ...current[0],
        amount: initialPrice,
      }]);
    }
    setLines((v) => {
      const found = v.find((x) => x.productId === id&&!x.trailerConfig);
      return found
        ? v.map((x) =>
            x.productId === id&&!x.trailerConfig ? { ...x, quantity: x.quantity + 1 } : x,
          )
        : [
            ...v,
            {
              productId: id,
              quantity: 1,
              unitPrice: initialPrice,
              vatRate: normalizeVat(selectedProduct.vatRate),
            },
          ];
    });
  };
  const addCustomProduct = async () => {
    if(customBusy)return;
    setCustomBusy(true);
    setError("");
    try {
      const product = await api<Product>("/products/custom", { method: "POST", body: JSON.stringify({ name: customName.trim(), unit:customUnit.trim()||"Adet", orderKind, vatRate: foreignOrder?0:customVat, productGroup:orderKind==="MACHINE"?activeProductGroup||undefined:undefined, productSubgroup:orderKind==="MACHINE"?activeProductSubgroup||undefined:undefined }) });
      setProducts((current) => [...current, product]);
      if (!lines.length) setPaymentSchedule((current) => [{ ...current[0], amount: 0 }]);
      setLines((current) => [...current, { productId: product.id, quantity: 1, unitPrice: 0, vatRate: foreignOrder?0:customVat }]);
      setCustomName("");
      setCustomOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCustomBusy(false);
    }
  };
  const saveAdvanceReceipt = async () => {
    if (!customer || advanceForm.amount <= 0 || advanceSaving.current) return;
    advanceSaving.current=true;
    setAdvanceBusy(true);
    setError("");
    try {
      await api("/receipts", { method: "POST", headers:{"Idempotency-Key":advanceRequestId}, body: JSON.stringify({ customerId, method: advanceForm.method, receiptDate: advanceForm.date, amount: advanceForm.amount, currency: "TRY", exchangeRate: 1, reference: advanceForm.reference || undefined, note: "Sipariş girişinde alınan ödeme (avans)" }) });
      const updated = await api<Customer[]>("/customers");
      setCustomers(updated);
      const fresh = updated.find((c) => c.id === customerId);
      const available = Math.max(0, -(fresh?.balance || 0));
      const applied = exchangeRate > 0 ? Math.max(0, Math.min(Number((total - down).toFixed(2)), Math.floor(available / exchangeRate * 100) / 100)) : 0;
      changeAdvance(applied);
      const left = Math.max(0, available - applied * exchangeRate);
      setAdvanceNotice(`${money(advanceForm.amount)} cariye avans olarak işlendi. Bu siparişe ${money(applied, currency)} uygulandı${left > 0.009 ? `; ${money(left)} avans hesabında kalacak` : ""}.`);
      setAdvanceForm({ amount: 0, method: "BANK_TRANSFER", date: istanbulToday(), reference: "" });
      setAdvanceFormOpen(false);setAdvanceRequestId(crypto.randomUUID());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      advanceSaving.current=false;setAdvanceBusy(false);
    }
  };
  const changeCurrency = (value: string) => {
    setCurrency(value);
    setExchangeRate(
      value === "TRY"
        ? 1
        : config.rates.find((r) => r.currency === value)?.rate || 1,
    );
  };
  // Sipariş tarihi değişince vade tarihleri aynı gün sayısı kadar kayar (plan sipariş tarihine göre kurulur).
  const changeOrderDate = (value: string) => {
    if (!value) return;
    const shift = Math.round((new Date(`${value}T12:00:00`).getTime() - new Date(`${orderDate}T12:00:00`).getTime()) / 86400000);
    setOrderDate(value);
    if (shift) setSplitRows(rows=>rows.map(row=>({...row,dueDate:addDaysTo(row.dueDate,shift)})));
    if (shift) setPaymentSchedule((rows) => rows.map((row) => ({ ...row, dueDate: addDaysTo(row.dueDate, shift) })));
  };
  /** Vadeleri sipariş tarihinden itibaren kurar: ilk vade + eşit aralık, kalan tutar eşit bölünür. */
  const buildPlan = (count: number, firstDays = planFirstDays, interval = planInterval, downValue = down) => {
    const n = Math.max(1, Math.min(24, count || 1));
    const remaining = Math.max(0, Number((total - downValue - advanceAmount).toFixed(2)));
    const base = Math.floor((remaining / n) * 100) / 100;
    setManualPlanAmount(false);
    setPaymentSchedule(Array.from({ length: n }, (_, i) => ({
      dueDate: addDaysTo(orderDate, firstDays + interval * i),
      amount: i === n - 1 ? Number((remaining - base * i).toFixed(2)) : base,
    })));
  };
  const planCount = payment === "TERM" ? termInstallmentCount : instrumentCount;
  const changeDown = (value: number) => {
    guard.markDirty();
    setDown(value);
    if (["TERM", "CHECK", "MIXED"].includes(payment)) buildPlan(planCount, planFirstDays, planInterval, value);
  };
  // Tek vadeli planın tutarı her zaman kalan ödemeye eşittir (ürün/fiyat/peşinat değişince elle düzeltmek gerekmesin).
  const effectiveSchedule = !manualPlanAmount && paymentSchedule.length===1 ? [{...paymentSchedule[0],amount:Math.max(0,Number((total-down-advanceAmount).toFixed(2)))}] : paymentSchedule;
  const editPaymentSchedule: typeof setPaymentSchedule = (value)=>{setManualPlanAmount(true);setPaymentSchedule(value);};
  const currentPaymentRows = () => payment === "SPLIT" ? splitRows : payment === "TERM" ? [...(down>0?[{paymentType:"CASH",dueDate:orderDate,amount:down}]:[]),...effectiveSchedule.map(row=>({...row,paymentType:"OPEN_ACCOUNT"}))] : [
    ...(down > 0 ? [{ paymentType: "CASH", dueDate: orderDate, amount: down }] : []),
    ...(["CHECK", "MIXED"].includes(payment) ? effectiveSchedule.map(row => ({ ...row, paymentType: instrumentType }))
      : [{ paymentType: payment === "CREDIT_CARD" ? "CREDIT_CARD" : "CASH", dueDate: orderDate, amount: Math.max(0, remainingPayment) }]),
  ];
  const selectedPaymentTypes = Array.from(new Set(currentPaymentRows().map(row => row.paymentType)));
  const addSelectedPayment = (type: string) => {
    guard.markDirty();
    const rows = currentPaymentRows();
    const amount = rows.length ? 0 : Math.max(0, Number((total - advanceAmount).toFixed(2)));
    if (!rows.length && !["BANK_TRANSFER","OPEN_ACCOUNT"].includes(type)) {
      setPayment(["CHECK", "PROMISSORY_NOTE"].includes(type) ? "CHECK" : type);
      setSplitRows([]); setDown(0); setCardInstallments(1);
      setInstrumentType(type === "PROMISSORY_NOTE" ? type : "CHECK"); setInstrumentCount(1); setPlanFirstDays(30); setPlanInterval(30); setManualPlanAmount(false);
      setPaymentSchedule([{dueDate:addDaysTo(orderDate,30),amount}]);
      return;
    }
    setSplitRows(addPaymentMethod(rows, type, ["CHECK", "PROMISSORY_NOTE", "BANK_TRANSFER", "OPEN_ACCOUNT"].includes(type) ? addDaysTo(orderDate, 30) : orderDate, amount));
    setPayment("SPLIT"); setDown(0); setCardInstallments(1);
  };
  const removeSelectedPayment = (type: string) => {
    guard.markDirty();
    setSplitRows(removePaymentMethod(currentPaymentRows(), type));
    setPayment("SPLIT"); setDown(0); setCardInstallments(1);
  };
  const splitTotal = Number(splitRows.reduce((sum, row) => sum + row.amount, 0).toFixed(2));
  const planTotal = payment === "SPLIT" ? splitTotal : effectiveSchedule.reduce((sum, row) => sum + row.amount, 0);
  const overpayment = useForeignTerms?0:Number(Math.max(0, down + advanceAmount + (["TERM","CHECK","MIXED","SPLIT"].includes(payment) && remainingPayment>0 ? planTotal : 0) - total).toFixed(2));
  const shortfall = useForeignTerms?0:["TERM","CHECK","MIXED","SPLIT"].includes(payment) ? Number(Math.max(0,remainingPayment-planTotal).toFixed(2)) : 0;
  const unusedAdvance = Math.max(0,availableAdvance-advanceAmount*exchangeRate);
  const canCoverShortfall = exchangeRate>0 && Number((shortfall*exchangeRate).toFixed(2))<=Number(unusedAdvance.toFixed(2));
  const quoteChanges=sourceOffer?quoteOrderChanges(sourceOffer.payload,{items:lines,currency,exchangeRate,foreignPaymentTerms:foreignTerms,note}):[];
  const quoteNeedsReason=quoteChanges.some(c=>c.requiresReason);
  const quoteReasonIssueText="Tekliften farklı düzenlemelerin gerekçesini girin";
  const saveIssues=[
    sourceQuoteId&&!sourceOffer?'Kaynak teklif yüklenemedi; boş sipariş kaydedilemez':'',
    quoteNeedsReason&&quoteConversionReason.trim().length<3?quoteReasonIssueText:'',
    directOrder&&orderKind==="SPARE_PART"&&immediateShipment&&recipientName.trim().length<2?"Teslim alan kişiyi girin":"",
    useForeignTerms&&Math.abs(foreignTerms.rows.reduce((sum,row)=>sum+row.percent,0)-100)>0.00001?"Ödeme yüzdeleri toplamı %100 olmalı":"",
    foreignOrder&&!issuerCompany?"Siparişi düzenleyen şirketi seçin":"",
    !customerId?"Bir müşteri seçin":"",
    !formName.trim()?"Formda yer alacak ad soyadı girin":"",
    !lines.length?"En az bir ürün ekleyin":"",
    lines.some(row=>row.quantity<=0||row.unitPrice<=0)?"Ürün miktarı ve fiyatı sıfırdan büyük olmalı":"",
    !directOrder&&!approvalAssigneeId?"Onay yetkilisini seçin":"",
    invalidAdvance?"Kullanılacak avansı düzeltin":"",
    !Number.isFinite(exchangeRate)||exchangeRate<=0?"Geçerli bir işlem kuru girin":"",
    !useForeignTerms&&hasIncompleteSplitPayment(payment,fullyFromAdvance,splitRows)?"Ödeme yöntemlerinin tarih ve tutarlarını tamamlayın":"",
  ].filter(Boolean);
  const save = async (e?: FormEvent, confirmed = false, shortagePolicy?: "USE_ADVANCE"|"OPEN_ACCOUNT") => {
    e?.preventDefault();
    setError("");
    if(busy)return;
    if(!formName.trim()){setError("Sipariş formunda yer alacak ad soyadı girin.");return;}
    if (!useForeignTerms&&hasIncompleteSplitPayment(payment,fullyFromAdvance,splitRows)) {
      setError("En az bir ödeme yöntemi seçin; her satır için tarih ve sıfırdan büyük tutar girin."); return;
    }
    if(shortfall>0&&!shortagePolicy){setShortfallChoice(null);setShortfallAccepted(false);setShortfallPrompt(true);return;}
    setShortfallPrompt(false);
    if(overpayment>0 && !confirmed){setOverpaymentPrompt(true);return;}
    setOverpaymentPrompt(false);
    setBusy(true);
    try {
      const saved=await api<{id:number}>((editId ? `/sales/${editId}` : "/sales")+`?company=${foreignOrder?issuerCompany||"CELMAK":"CELMAK"}`, {
        method: editId ? "PUT" : "POST",
        headers: editId ? undefined : {"Idempotency-Key":saleRequestId},
        body: JSON.stringify({
          company:foreignOrder?issuerCompany||undefined:"CELMAK",
          quoteId:sourceQuoteId||undefined,quoteRevision:sourceOffer?.revision||sourceQuoteRevision||undefined,quoteConversionReason:sourceOffer?quoteConversionReason.trim()||undefined:undefined,
          customerId,
          orderKind,
          immediateShipment:directOrder&&orderKind==="SPARE_PART"&&immediateShipment,
          recipientName:directOrder&&orderKind==="SPARE_PART"&&immediateShipment?recipientName.trim():undefined,
          advanceAmount,
          foreignPaymentTerms:useForeignTerms?foreignTerms:undefined,
          paymentMethod: useForeignTerms||fullyFromAdvance ? "TERM" : payment,
          cardInstallments: !useForeignTerms && !fullyFromAdvance && payment === "CREDIT_CARD" ? cardInstallments : undefined,
          orderDate,
          paymentTermDays: customer?.paymentTermDays || 30,
          downPayment: useForeignTerms?0:down,
          overpaymentPolicy: overpayment>0 && confirmed ? "CREDIT_BALANCE" : undefined,
          shortfallPolicy: shortagePolicy,
          currency,
          exchangeRate,
          formName:formName.trim(),
          approvalAssigneeId:directOrder?undefined:approvalAssigneeId||undefined,
          termInstallmentCount,
          instrumentType: !useForeignTerms && !fullyFromAdvance && ["CHECK", "MIXED"].includes(payment)
            ? instrumentType
            : undefined,
          instrumentCount: !useForeignTerms && !fullyFromAdvance && ["CHECK", "MIXED"].includes(payment)
            ? instrumentCount
            : 0,
          paymentSchedule: useForeignTerms?undefined:payment === "SPLIT" && remainingPayment > 0 ? (splitRows.filter(row=>row.amount>0).length?splitRows.filter(row=>row.amount>0):undefined) : total-down-advanceAmount>0 && ["CHECK", "MIXED", "TERM"].includes(payment)
            ? (effectiveSchedule.some(row=>row.amount>0)?effectiveSchedule.filter(row=>row.amount>0):undefined)
            : undefined,
          note,
          items: lines.map(line=>({...line,trailerConfig:line.trailerConfig??null,vatRate:foreignOrder?0:line.vatRate})),
        }),
      });
      guard.allowLeave();
      if(sourceOffer){navigate(`/satislar/${saved.id}?company=${sourceOffer.quote.company}`);return;}
      navigate((orderKind==="SPARE_PART"?"/yedek-parcalar":"/satislar")+`?company=${foreignOrder?issuerCompany||"CELMAK":"CELMAK"}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if(sourceQuoteId&&(sourceLoading||!sourceOffer))return <><ListLoadStatus loading={sourceLoading} error={error} onRetry={()=>window.location.reload()}/><NavLink className="mini-btn" to={`/teklifler/${sourceQuoteId}`}>Teklife dön</NavLink></>;
  return (
    <form onSubmit={save} onChange={guard.markDirty}>
      <UnsavedChangesDialog guard={guard}/>
      {shortfallPrompt && <div className="overpayment-backdrop"><section className="overpayment-dialog" role="alertdialog" aria-modal="true" aria-labelledby="shortfall-title" onKeyDown={e=>{if(e.key==="Escape")setShortfallPrompt(false);if(e.key==="Tab"){const nodes=e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)');const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}}>
        <span className="eyebrow">EKSİK ÖDEME / ÖDEME PLANI</span><h2 id="shortfall-title">Kalan tutarı nasıl karşılayalım?</h2>
        <div className="overpayment-summary"><span>Sipariş tutarı <b>{money(total,currency)}</b></span><span>Girilen ödeme / avans ve plan <b>{money(total-shortfall,currency)}</b></span><span>Eksik tutar <b>{money(shortfall,currency)}</b></span><span>Kullanılmamış cari avansı <b>{money(unusedAdvance)}</b></span></div>
        <p>Ödeme planı tahsilat değildir. {directOrder?"Seçiminiz sipariş kaydedildiğinde uygulanır.":"Seçiminiz siparişle birlikte yönetici onayına sunulur."}</p>
        <div className="shortfall-options">
          <label><input type="radio" name="shortfall-choice" disabled={!canCoverShortfall} checked={shortfallChoice==="USE_ADVANCE"} onChange={()=>{setShortfallChoice("USE_ADVANCE");setShortfallAccepted(false);}}/><span><b>{money(shortfall,currency)} mevcut avanstan düşülsün</b><small>{canCoverShortfall?`Avanstan ${money(shortfall*exchangeRate)} karşılanacak; tahmini kalan kullanılmamış avans ${money(Math.max(0,unusedAdvance-shortfall*exchangeRate))}.`:"Bu farkı kapatacak yeterli kullanılabilir avans yok."}</small></span></label>
          <label><input type="radio" name="shortfall-choice" checked={shortfallChoice==="OPEN_ACCOUNT"} onChange={()=>{setShortfallChoice("OPEN_ACCOUNT");setShortfallAccepted(false);}}/><span><b>{money(shortfall,currency)} açık cari borcu olarak kalsın</b><small>Bu kısma vade veya evrak eklenmez. Mevcut cari bakiyesiyle mahsuplaşır; alacak/avans oluşturmaz.</small></span></label>
        </div>
        {shortfallChoice&&<label className="shortfall-confirm"><input type="checkbox" checked={shortfallAccepted} onChange={e=>setShortfallAccepted(e.target.checked)}/><span>{shortfallChoice==="USE_ADVANCE"?`${money(shortfall,currency)} farkın mevcut avanstan karşılanmasını onaylıyorum.`:`${money(shortfall,currency)} farkın açık cari borcu olarak kalmasını onaylıyorum.`}</span></label>}
        <div className="head-actions"><button type="button" autoFocus className="mini-btn" onClick={()=>setShortfallPrompt(false)}>Ödemeyi düzeltmeye dön</button><button type="button" className="primary-btn" disabled={busy||!shortfallChoice||!shortfallAccepted||(shortfallChoice==="USE_ADVANCE"&&!canCoverShortfall)} onClick={()=>shortfallChoice&&void save(undefined,false,shortfallChoice)}>Onaylıyorum, siparişi kaydet</button></div>
      </section></div>}
      {overpaymentPrompt && <div className="overpayment-backdrop"><section className="overpayment-dialog" role="alertdialog" aria-modal="true" aria-labelledby="overpayment-title" aria-describedby="overpayment-description" onKeyDown={e=>{if(e.key==="Escape")setOverpaymentPrompt(false);if(e.key==="Tab"){const buttons=e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");const first=buttons[0],last=buttons[buttons.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}}>
        <span className="eyebrow">FAZLA ÖDEME TESPİT EDİLDİ</span><h2 id="overpayment-title">Fazla tutarı ne yapalım?</h2>
        <div className="overpayment-summary"><span>Sipariş tutarı <b>{money(total,currency)}</b></span><span>Ödeme / avans ve plan toplamı <b>{money(total+overpayment,currency)}</b></span><span>Fazla tutar <b>{money(overpayment,currency)}</b></span></div>
        <p id="overpayment-description">Siparişin ürün toplamı değişmez. Fazla tutar cariye alacak olarak izlenir; mevcut borçlardan sonra kalan alacak sonraki siparişlerde avans olarak kullanılabilir.</p>
        <p className="info-note">Peşinat sipariş {postingMoment} tahsil edilmiş sayılır. Vadeli ödeme ve çek/senet planları henüz tahsilat değildir; yalnızca planlanan tutar için şimdiden avans oluşturulmaz.</p>
        <div className="head-actions"><button type="button" autoFocus className="mini-btn" onClick={()=>setOverpaymentPrompt(false)}>Tutarı düzeltmeye dön</button><button type="button" className="primary-btn" disabled={busy} onClick={()=>void save(undefined,true)}>Fazlayı cari alacak / avans olarak kabul et ve kaydet</button></div>
      </section></div>}
      <PageHead
        eyebrow="YENİ İŞLEM"
        title={editId ? "Sipariş formunu düzenle" : orderKind==="SPARE_PART" ? "Yedek parça siparişi oluştur" : "Ana mamul siparişi oluştur"}
        description="Müşteriyi ve ürünleri seçin; sipariş fiyatını ve esnek vade planını belirleyin."
      />
      <ScreenGuide title="Siparişi müşteri, ürün ve ödeme sırasıyla hazırlayın." steps={["Müşteriyi seçip bakiye ve risk bilgisini kontrol edin.",foreignOrder?"Ürünleri ekleyip miktar ve fiyatı doğrulayın; yurt dışı siparişinde KDV uygulanmaz.":"Ürünleri ekleyin; miktar, birim fiyat ve KDV oranını doğrulayın.",directOrder?"Ödemeyi düzenleyip siparişi kaydedin; elden teslimse Hemen sevk et seçeneğini işaretleyin.":"Peşinat ile vade planını düzenleyip doğru yetkiliye gönderilecek taslağı oluşturun."]} note="Eksik veya fazla ödeme varsa kaydederken nasıl izleneceği sorulur. Her vade tarihi ve tutarı ayrı ayrı değiştirilebilir."/>
      {!!copyId&&!editId&&<p className="info-note" role="status">Yeni bir sipariş hazırlıyorsunuz. Yalnızca müşteri ve ürünler alındı; önceki tahsilat, avans, vade, onay ve sevkiyatlar taşınmadı. Fiyatları ve kuru kontrol edip formda yer alacak ismi ve yeni ödeme planını girin.</p>}
      {sourceOffer&&<section className="panel pad"><h2>Tekliften siparişe geçiş</h2><p>{quoteChanges.length?'Siparişinizin kaynak tekliften farkları aşağıda gösterilir.':'Ürünler ve ticari koşullar kaynak teklifle aynı. Miktarları ve ödeme tarihlerini kontrol edin.'} Sipariş formunda görünecek ismi ayrıca girin. Kur, teklifin referans kuruyla gelir ve elle değiştirilebilir. B/L, banka ve sipariş teyidi gibi gerçekleşen olay tarihleri yeni sipariş için yeniden doğrulanır; tekliften gerçekleşmiş işlem gibi taşınmaz.</p>{quoteChanges.length>0&&<div className="table-wrap"><table><thead><tr><th>Alan</th><th>Teklif</th><th>Sipariş</th></tr></thead><tbody>{quoteChanges.map((c,i)=><tr key={i}><td>{c.field}</td><td>{c.before}</td><td>{c.after}</td></tr>)}</tbody></table></div>}<label className="field"><span>Tekliften farklı düzenlemelerin gerekçesi {quoteNeedsReason?'(zorunlu)':'(isteğe bağlı)'}</span><textarea id="quote-conversion-reason" aria-describedby="quote-conversion-reason-help" maxLength={500} required={quoteNeedsReason} minLength={quoteNeedsReason?3:undefined} value={quoteConversionReason} onChange={e=>{guard.markDirty();setQuoteConversionReason(e.target.value);}} placeholder="Örnek: Müşteri iki makine yerine üç makine istedi; birim fiyat güncellendi."/><small id="quote-conversion-reason-help">Gerekçeyi bu kutuya yazın. Örnek: Müşteri miktarı değiştirdi veya yeni fiyat üzerinde anlaşıldı. Gerekçe zorunluysa en az 3 karakter girin; açıklama kaynak teklifi değiştirmez, siparişle birlikte kaydedilir.</small></label></section>}
      <div className="stepper">
        <span className="active">
          1 <b>Müşteri</b>
        </span>
        <i />
        <span className={customerId ? "active" : ""}>
          2 <b>Ürünler</b>
        </span>
        <i />
        <span className={lines.length ? "active" : ""}>
          3 <b>Ödeme</b>
        </span>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="form-layout">
        <div className="form-main">
          <section className="panel form-section">
            <div className="section-number">1</div>
            <div className="section-content">
              <h2>Siparişin şirketini ve alıcısını seçin</h2>
              {foreignOrder&&<label className="field"><span>Siparişi düzenleyen şirket</span><select required disabled={!!editId||!!sourceQuoteId} value={issuerCompany} onChange={e=>{const next=e.target.value as Company;setIssuerCompany(next);setAdvanceAmount(0);if(next)loadCompanyCustomers(next);}}><option value="">Şirket seçin</option>{Object.entries(companies).map(([key,c])=><option key={key} value={key}>{c.name}</option>)}</select><small>Bu şirketin borç ve avans hesabı kullanılır; diğer şirketin avansı kullanılamaz.</small></label>}
              {sourceOffer&&<section className="info-note"><b>Kaynak teklif: <NavLink to={`/teklifler/${sourceOffer.quote.id}?revision=${sourceOffer.revision}&company=${sourceOffer.quote.company}`}>{sourceOffer.quote.number} / Revizyon {sourceOffer.revision}</NavLink></b><p>Ürünler, teklif fiyatları, belirtilen miktarlar, döviz, ödeme ve teslimat koşulları aktarıldı. Aşağıdaki kalemleri değiştirebilir, kaldırabilir veya ürün ekleyebilirsiniz. Gönderilmiş teklif sürümü korunur; yalnızca siparişi kaydettiğinizde bu teklifle bağlantılı yeni sipariş oluşur.</p>{sourceOffer.payload.items.some(i=>i.quantity===null)&&<p><strong>Miktar bekleniyor:</strong> Teklifte miktarı belirtilmeyen ürünlerin miktarını aşağıda girin. Otomatik 1 adet kabul edilmedi.</p>}<a className="mini-btn" href="#siparis-kalemleri">Aktarılan ürünlere git</a></section>}

              <OrderMarketTabs value={orderMarket} onChange={changeOrderMarket} counts={customerCounts} domesticOnly={marketAccessOf(user)==='DOMESTIC'} foreignOnly={user.responsibilityScope==='FOREIGN'} locked={!!editId||!!sourceQuoteId}/>
              <p className="order-market-hint">{orderMarket==='ALL'?`Tüm aktif cariler: ${customerCounts.DOMESTIC} yurt içi, ${customerCounts.FOREIGN} yurt dışı. Liste alfabetiktir; adı veya kodu yazarak arayabilirsiniz.`:orderMarket==='DOMESTIC'?'Yalnızca yurt içi cariler gösteriliyor. Sipariş ÇELMAK hesabında oluşturulur.':'Yalnızca yurt dışı cariler gösteriliyor. Sipariş için ÇELMAK veya ÇELPA seçin.'}</p>
              <p>Bakiye, vade ve risk bilgileri otomatik getirilecek.</p>
              {orderKind==="SPARE_PART"&&!sourceQuoteId&&<div className="head-actions"><button type="button" className={!newPerson?"primary-btn":"mini-btn"} onClick={()=>setNewPerson(false)}>Kayıtlı alıcı</button><button type="button" className={newPerson?"primary-btn":"mini-btn"} onClick={()=>{setNewPerson(true);setCustomerId(0);setAdvanceAmount(0);}}>Şahıs / yeni alıcı</button></div>}
              {newPerson&&orderKind==="SPARE_PART"&&<PersonBuyer onSelect={c=>{setCustomers(items=>[...items.filter(x=>x.id!==c.id),c]);setCustomerId(c.id);setOrderMarket(c.isForeign?'FOREIGN':'DOMESTIC');setNewPerson(false);setAdvanceAmount(0);guard.markDirty();}}/>}
              <div className="field">
                <span>Müşteri / alıcı</span>
                {sourceOffer?<p><strong>{customer?.name}</strong> · Kaynak teklifin alıcısı korunur.</p>:<CustomerPicker customers={visibleCustomers} value={customerId} required onChange={chooseOrderCustomer} />}
              </div>
              {customer && (
                <div className="customer-summary">
                  <div>
                    <small>Güncel bakiye</small>
                    <b>{money(customer.balance)}</b>
                  </div>
                  <div>
                    <small>Risk limiti</small>
                    <b>{money(customer.riskLimit)}</b>
                  </div>
                  <div>
                    <small>Varsayılan vade</small>
                    <b>{customer.paymentTermDays} gün</b>
                  </div>
                </div>
              )}
              <label className="field"><span>Sipariş formunda yer alacak ad soyad *</span><input required maxLength={100} value={formName} onChange={e=>{guard.markDirty();setFormName(e.target.value);}} placeholder="Ad soyad girin"/><small>Bu isim siparişle kaydedilir ve PDF formunda kullanılır. İşlemi yapan kullanıcı ayrıca kayıt altında tutulur.</small></label>
              <label className="field order-date-field">
                <span>Sipariş tarihi</span>
                <input type="date" required max={today} min="2000-01-01" value={orderDate} onChange={(e) => changeOrderDate(e.target.value)} />
                {orderDate < today
                  ? <small className="warn-text">Geçmiş tarihli sipariş: {postingMoment} cari borç, peşinat ve peşin/kart tahsilatı bu tarihle işlenir. Vade planı tarihle birlikte kaydırıldı; kontrol edin. Dövizli siparişte o günün kurunu girin.</small>
                  : <small>Eski bir siparişi giriyorsanız gerçek sipariş tarihini seçin.</small>}
              </label>
              {customer && <UnbackedReceivableNotice balance={customer.balance} />}
              {customer?.note && <p className="customer-card-note order-customer-note"><b>Cari notu:</b> {customer.note}</p>}
            </div>
          </section>
          <section className="panel form-section">
            <div className="section-number">2</div>
            <div className="section-content">
              <h2>Sipariş türü ve ürün seçimi</h2>
              <div className="choice-grid" role="group" aria-label="Sipariş türü">
                {([["MACHINE","Ana mamul"],["SPARE_PART","Yedek parça"]] as const).map(([kind,label])=><label key={kind} className={orderKind===kind?"selected":""}><input type="radio" name="orderKind" value={kind} checked={orderKind===kind} disabled={!!sourceQuoteId||(lines.length>0&&orderKind!==kind)||(user.responsibilityScope==="SPARE_PART"&&kind==="MACHINE")} onChange={()=>{setOrderKind(kind);setProductSearch("");setProductGroup("");setProductSubgroup("");setProductPage(1);setAdvanceAmount(0);setDown(0);setPaymentSchedule([{dueDate:addDaysTo(orderDate,30),amount:0}]);setInstrumentCount(1);setTermInstallmentCount(1);}}/><span>{label}</span><CheckCircle2/></label>)}
              </div>
              <p>{orderKind==="MACHINE"?"Önce ürün ailesini, ardından satılacak modeli seçin. Ana mamul fiyatı siparişte elle girilir.":"Yedek parçalar: standart parça, hazır parça, yarı mamul ve diğer parçalar."} {foreignOrder?<b>Yurt dışı siparişinde KDV uygulanmaz. Girdiğiniz fiyat doğrudan satış bedelidir.</b>:<><b>Fiyatı KDV dahil yazın</b>; KDV (%0, %10 veya %20) tutarın içinden ayrılır, üzerine eklenmez.</>}{sourceOffer?" Sipariş türü kaynak tekliften alınır.":lines.length>0&&" Sipariş türünü değiştirmek için önce eklenen ürünleri kaldırın."}</p>
              {orderKind==="MACHINE"&&<><div className="machine-groups" role="group" aria-label="Ürün ailesi">{machineGroups.map(group=><button type="button" className={activeProductGroup===group&&!normalizedProductSearch?"active":""} onClick={()=>{setProductGroup(group);setProductSubgroup("");setProductSearch("");setProductPage(1);}} key={group}>{group}<small>{products.filter(p=>!p.exportConfigOnly&&p.partCategory==="MACHINE"&&p.productGroup===group).length} model</small></button>)}</div>{machineSubgroups.length>0&&<div className="machine-subgroups" role="group" aria-label={`${activeProductGroup} alt grupları`}><b>Römork alt grubu</b><div>{machineSubgroups.map(subgroup=><button type="button" className={activeProductSubgroup===subgroup&&!normalizedProductSearch?"active":""} onClick={()=>{setProductSubgroup(subgroup);setProductSearch("");setProductPage(1);}} key={subgroup}>{subgroup}<small>{products.filter(p=>!p.exportConfigOnly&&p.productSubgroup===subgroup).length} model</small></button>)}</div></div>}</>}
              {foreignOrder&&orderKind==="MACHINE"&&<TrailerConfigurator products={products} onAdd={(product,input)=>{const key=trailerKey(product.id,input);setLines(rows=>{const existing=rows.find(l=>trailerKey(l.productId,l.trailerConfig)===key);return existing?rows.map(l=>l===existing?{...l,quantity:l.quantity+1}:l):[...rows,{lineKey:crypto.randomUUID(),productId:product.id,quantity:1,unitPrice:0,vatRate:0,trailerConfig:input}]})}}/>}
              {orderKind==="SPARE_PART"&&<SpareCatalogPicker products={products} onAdd={addProduct}/>}
              {orderKind==="MACHINE"&&<><label className="field catalog-search"><span>{orderKind==="MACHINE"?"Model ara":"Ürün / parça ara"}</span><input value={productSearch} onChange={e=>{setProductSearch(e.target.value);setProductPage(1);}} placeholder={orderKind==="MACHINE"?"Model adı veya katalog modeli…":"Kod, parça veya ürün adı…"}/></label>
              <div className="product-picker">
                {pickerProducts.map((p) => (
                  <button
                    type="button"
                    onClick={() => addProduct(p.id)}
                    key={p.id}
                  >
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {p.partCategory==="MACHINE"?`${p.manufacturerModel||"Model bilgisi bekleniyor"} · ${p.productSubgroup||p.productGroup}`:`${p.code} · Stok ${p.stockQuantity}`}
                      </small>
                    </span>
                    <strong>
                      {p.manualPrice?"Fiyatı siparişte gir":<>{money(grossCatalogPrice(p), currency)}{!foreignOrder&&<small>KDV dahil</small>}</>}
                      <Plus />
                    </strong>
                  </button>
                ))}
              </div>
              {!matchingProducts.length&&<EmptyInline text="Aramanıza uygun ürün bulunamadı."/>}
              <CatalogPager page={pickerPage} total={matchingProducts.length} pageSize={8} onChange={setProductPage}/>
              </>}
              <div className="custom-product">
                {!customOpen ? (
                  <button type="button" className="mini-btn" onClick={() => { setCustomOpen(true); setCustomName(productSearch); }}><Plus /> Katalogda olmayan ürün ekle</button>
                ) : (
                  <div className="custom-product-form">
                    {orderKind==="MACHINE"&&activeProductGroup&&<p className="info-note">Kategori: <b>{activeProductGroup}{activeProductSubgroup?` / ${activeProductSubgroup}`:""}</b>. Siparişe özel ürün bu kategoride saklanır.</p>}
                    <label className="field wide"><span>Ürün adı ve özellikleri</span><input autoFocus maxLength={180} value={customName} onChange={(e) => setCustomName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (customName.trim().length >= 3 && !customBusy) addCustomProduct(); } }} placeholder={orderKind === "MACHINE" ? "Örn. Römork 5 ton, 5 lastikli, damperli" : "Örn. Özel ölçü bıçak 45 cm"} /></label>
                    <label className="field"><span>Birim</span><input maxLength={20} value={customUnit} onChange={e=>setCustomUnit(e.target.value)} placeholder="Adet, kg, takım…"/></label>
                    {!foreignOrder&&<label className="field"><span>KDV</span><select value={customVat} onChange={(e) => setCustomVat(Number(e.target.value))}>{VAT_RATES.map((rate) => <option key={rate} value={rate}>%{rate}</option>)}</select></label>}
                    <div className="head-actions"><button type="button" className="mini-btn" onClick={() => setCustomOpen(false)} disabled={customBusy}>Vazgeç</button><button type="button" className="primary-btn" disabled={customBusy || customName.trim().length < 3} onClick={addCustomProduct}>{customBusy ? "Ekleniyor…" : "Siparişe ekle"}</button></div>
                    <small className="muted-note">Bu ürün yalnızca bu siparişte, sipariş formunda ve sevkiyatta görünür; ürün kataloğuna eklenmez. Fiyatı aşağıdaki satırda girin.</small>
                  </div>
                )}
              </div>
              {detail.length > 0 && (
                <div className="selected-lines" id="siparis-kalemleri">
                  {detail.map((l) => (
                    <div key={l.lineKey}>
                      <span>
                        <b><RecordLink kind="product" id={l.productId}>{l.product.name}</RecordLink></b>
                        {l.trailerConfig&&<details><summary>Seçilen donanımı görüntüle / düzenle ({l.trailerConfig.options.length} opsiyon)</summary><TrailerOptions profile={trailerProfiles.find(p=>p.id===l.trailerConfig!.profileId)!} value={l.trailerConfig} onChange={input=>setLines(rows=>rows.map(x=>(x.lineKey||`product-${x.productId}`)===l.lineKey?{...x,trailerConfig:input}:x))}/></details>}
                        <small>
                          {l.product.isCustom?["Siparişe özel",l.product.productGroup,l.product.productSubgroup].filter(Boolean).join(" · "):l.product.partCategory==="MACHINE"?`${l.product.manufacturerModel||"Model"} · ${l.product.productGroup}${l.product.productSubgroup?` / ${l.product.productSubgroup}`:""}`:`${l.product.code}${l.product.catalogModels?` · ${l.product.catalogModels}`:""}`}
                        </small>
                      </span>
                      <label>
                        <button
                          type="button"
                          onClick={() =>
                            setLines((v) =>
                              v.map((x) =>
                                (x.lineKey||`product-${x.productId}`) === l.lineKey
                                  ? {
                                      ...x,
                                      quantity: Math.max(l.product.unit.toLocaleLowerCase("tr")==="adet"?1:0.001,Number((x.quantity-1).toFixed(3))),
                                    }
                                  : x,
                              ),
                            )
                          }
                          disabled={l.quantity<=(l.product.unit.toLocaleLowerCase("tr")==="adet"?1:0.001)}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          value={l.quantity||""}
                          placeholder="Miktar girin"
                          aria-label={`${l.product.name} miktarı`}
                          min="0.001"
                          step="0.001"
                          required
                          max={l.product.stockTracking?l.product.stockQuantity:undefined}
                          onChange={(e) =>
                            setLines((v) =>
                              v.map((x) =>
                                (x.lineKey||`product-${x.productId}`) === l.lineKey
                                  ? { ...x, quantity: Number(e.target.value) }
                                  : x,
                              ),
                            )
                          }
                        />
                        <button
                          type="button"
                          onClick={()=>setLines(v=>v.map(x=>(x.lineKey||`product-${x.productId}`)===l.lineKey?{...x,quantity:x.quantity+1}:x))}
                        >
                          +
                        </button>
                      </label>
                      <label className="field line-field">
                        <span>{foreignOrder?"Birim fiyat":"Birim fiyat · KDV dahil"}</span>
                        <MoneyInput
                          required
                          currency={currency}
                          placeholder="Fiyat girin"
                          value={l.unitPrice}
                          onChange={(value) =>
                            setLines((v) =>
                              v.map((x) =>
                                (x.lineKey||`product-${x.productId}`) === l.lineKey
                                  ? { ...x, unitPrice: value }
                                  : x,
                              ),
                            )
                          }
                        />
                      </label>
                      {!foreignOrder&&<>
                      <label className="field line-field vat-field">
                        <span>KDV oranı</span>
                        <select
                          required
                          value={l.vatRate}
                          onChange={(e) =>
                            setLines((v) =>
                              v.map((x) =>
                                (x.lineKey||`product-${x.productId}`) === l.lineKey
                                  ? { ...x, vatRate: Number(e.target.value) }
                                  : x,
                              ),
                            )
                          }
                        >
                          {VAT_RATES.map((rate) => <option key={rate} value={rate}>%{rate}</option>)}
                        </select>
                      </label>
                      </>}
                      <strong>
                        {money(lineGross(l), currency)}
                        {!foreignOrder&&<small>içinde KDV {money(lineGross(l) - lineGross(l) / (1 + l.vatRate / 100), currency)}</small>}
                      </strong>
                      <button
                        type="button"
                        className="remove"
                        aria-label={`${l.product.name} kalemini kaldır`}
                        onClick={() =>
                          setLines((v) =>
                            v.filter((x) => (x.lineKey||`product-${x.productId}`) !== l.lineKey),
                          )
                        }
                      >
                        <X />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          <section className="panel form-section">
            <div className="section-number">3</div>
            <div className="section-content">
              <h2>Ödeme ve döviz planı</h2>
              <p>Siparişte kullanılacak avansı belirleyin; yalnızca kalan tutar için ödeme planı oluşturun. Avans kullanımı kayıtta tekrar kontrol edilir; aynı tutar iki siparişte kullanılamaz.</p>
              <div className="currency-row">
                <label className="field">
                  <span>Para birimi</span>
                  <select
                    value={currency}
                    onChange={(e) => changeCurrency(e.target.value)}
                  >
                    <option>TRY</option>
                    <option>USD</option>
                    <option>EUR</option>
                  </select>
                </label>
                <label className="field">
                  <span>İşlem kuru</span>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    readOnly={currency === "TRY"}
                    value={exchangeRate}
                    onChange={(e) => setExchangeRate(Number(e.target.value))}
                  />
                </label>
              </div>
              <section className="order-advance-box">
                <div className="order-advance-heading"><div><h3>Avans hesabından düş</h3><p>Nakit, havale veya teslim alınmış çeklerden oluşan net cari alacak kullanılabilir. Avans TL olarak izlenir; ayrı EUR/USD cüzdanı değildir. Dövizli ödeme giriş tarihindeki kurla TL bakiyeye işlenir.</p></div><strong>{money(availableAdvance)}<small>Kullanılabilir avans · TL</small></strong></div>
                <label className="field"><span>Siparişte kullanılacak avans</span><MoneyInput currency={currency} value={advanceAmount} invalid={invalidAdvance} onChange={changeAdvance}/></label>
                <div className="head-actions"><button type="button" className="mini-btn" disabled={!customerId||maxAdvance<=0} onClick={()=>changeAdvance(maxAdvance)}>Kullanılabilecek en yüksek tutarı uygula</button><button type="button" className="mini-btn" disabled={!advanceAmount} onClick={()=>changeAdvance(0)}>Avans kullanma</button></div>
                {invalidAdvance&&<div className="error-box" role="alert">Bu siparişte en fazla {money(maxAdvance,currency)} avans kullanabilirsiniz.</div>}
                <div className="order-advance-totals"><div><span>Avanstan düşülecek</span><b>{money(advanceAmount,currency)}</b>{currency!=="TRY"&&<small>{money(advanceAmount,currency)} × {exchangeRate.toLocaleString("tr-TR",{maximumFractionDigits:6})} = {money(advanceAmount*exchangeRate)} TL bakiyeden mahsup. Bu siparişin işlem kuru kullanılır.</small>}</div><div><span>{afterPosting} kalan avans (tahmini)</span><b>{money(Math.max(0,availableAdvance-advanceAmount*exchangeRate))}</b></div><div><span>Sipariş için kalan ödeme</span><b>{money(Math.max(0,remainingPayment),currency)}</b></div></div>
                <small>Düşüm sipariş {postingMoment} gerçekleşir. Önceden teslim alınmış çekler için yeniden çek kaydı oluşturulmaz. Bakiye işlem sırasında tekrar kontrol edilir.</small>
                {advanceNotice && <div className="toast inline-toast" role="status"><CheckCircle2 />{advanceNotice}</div>}
                {customerId > 0 && canTakeAdvance && (!advanceFormOpen ? (
                  <button type="button" className="mini-btn add-advance-btn" onClick={() => { setAdvanceFormOpen(true); setAdvanceNotice(""); }}><Plus /> Ödeme geldi: avans ekle</button>
                ) : (
                  <div className="add-advance-form">
                    <b>Bayiden gelen ödemeyi avans olarak kaydedin</b>
                    <p>Ödeme hemen cariye işlenir. Sipariş tutarı kadarı bu siparişe uygulanır; fazlası avans hesabında kalır ve sonraki siparişlerde kullanılır.</p>
                    <div className="form-grid">
                      <label className="field"><span>Gelen tutar (TL)</span><MoneyInput currency="TRY" value={advanceForm.amount} onChange={(amount) => setAdvanceForm({ ...advanceForm, amount })} /></label>
                      <label className="field"><span>Ödeme şekli</span><select value={advanceForm.method} onChange={(e) => setAdvanceForm({ ...advanceForm, method: e.target.value })}><option value="CREDIT_CARD">Kredi kartı</option><option value="BANK_TRANSFER">Havale / EFT</option><option value="CASH">Nakit</option></select></label>
                      <label className="field"><span>Ödeme tarihi</span><input type="date" max={istanbulToday()} value={advanceForm.date} onChange={(e) => setAdvanceForm({ ...advanceForm, date: e.target.value })} /></label>
                      <label className="field"><span>Dekont / açıklama</span><input maxLength={100} value={advanceForm.reference} onChange={(e) => setAdvanceForm({ ...advanceForm, reference: e.target.value })} /></label>
                    </div>
                    {advanceForm.amount > 0 && customer && (() => {
                      // Gelen ödeme önce carinin mevcut borcunu kapatır; kalan net alacak avans olur.
                      const debt = Math.max(0, customer.balance);
                      const newAdvance = Math.max(0, advanceForm.amount - customer.balance);
                      const applied = exchangeRate > 0 ? Math.min(Math.max(0, total - down), newAdvance / exchangeRate) : 0;
                      return <small className="muted-note">{debt > 0.009 ? `Önce mevcut borç ${money(Math.min(debt, advanceForm.amount))} kapanır. ` : ""}Kullanılabilir avans {money(newAdvance)} olur{total > 0 ? ` · bu siparişe ${money(applied, currency)} uygulanır · avans hesabında ${money(Math.max(0, newAdvance - applied * exchangeRate))} kalır` : ""}.</small>;
                    })()}
                    <div className="head-actions"><button type="button" className="mini-btn" disabled={advanceBusy} onClick={() => setAdvanceFormOpen(false)}>Vazgeç</button><button type="button" className="primary-btn" disabled={advanceBusy || advanceForm.amount <= 0 || !advanceForm.date} onClick={saveAdvanceReceipt}>{advanceBusy ? "Kaydediliyor…" : "Avansı kaydet ve siparişe uygula"}</button></div>
                  </div>
                ))}
              </section>
              <label className="field order-note"><span>Sipariş notu</span><textarea maxLength={4500} value={note} onChange={e=>setNote(e.target.value)}/></label>
              {foreignOrder&&legacyForeign&&<p className="info-note">Bu eski siparişin mevcut ödeme planı korunuyor. Yeni yurt dışı siparişleri ayrı ödeme koşullarıyla oluşturulur.</p>}
              {useForeignTerms?<ForeignPaymentEditor value={foreignTerms} onChange={setForeignTerms} total={total} advance={advanceAmount} currency={currency}/>:fullyFromAdvance?<div className="advance-covered"><CheckCircle2/><div><b>Siparişin tamamı avanstan karşılanıyor</b><p>Yeni tahsilat, taksit veya çek planı oluşturulmayacak.</p></div></div>:<>
              <h3>Kalan tutarın ödeme şekli</h3>
              <PaymentMethods selected={selectedPaymentTypes} onAdd={addSelectedPayment} onRemove={removeSelectedPayment} disabled={payment === "SPLIT" && splitRows.length >= 24}/>
              {payment === "SPLIT" && <div className="split-payment-plan" onInvalidCapture={event=>{const card=(event.target as HTMLElement).closest("details");if(card){card.open=true;card.scrollIntoView({behavior:"smooth",block:"center"});}}} >
                <nav className="payment-jump-nav" aria-label="Ödeme planına hızlı erişim">{selectedPaymentTypes.map(type=><button type="button" className="mini-btn" key={type} onClick={()=>{const card=document.getElementById(`payment-plan-${type}`) as HTMLDetailsElement|null;if(card){card.open=true;card.scrollIntoView({behavior:"smooth",block:"start"});card.focus({preventScroll:true});}}}>{type==="CASH"?"Nakit":paymentMethodLabels[type]} <strong>{money(splitRows.filter(row=>row.paymentType===type).reduce((sum,row)=>sum+row.amount,0),currency)}</strong></button>)}</nav>
                <p className="info-note">Her ödeme için yöntem, tarih ve tutar girin. Nakit ve kredi kartı dahil bu satırlar ödeme planıdır; gerçek tahsilatı Tahsilatlar ekranından kaydedin. Kart taksitleri için ayrı tarih ve tutar satırları ekleyebilirsiniz.</p>
                {selectedPaymentTypes.map(type => <details open className="payment-type-plan" id={`payment-plan-${type}`} tabIndex={-1} key={type}>
                  <summary><strong>{type === "CASH" ? "Nakit" : paymentMethodLabels[type]}</strong><span>{splitRows.filter(row=>row.paymentType===type).length} vade · {money(splitRows.filter(row=>row.paymentType===type).reduce((sum,row)=>sum+row.amount,0),currency)}</span></summary>
                  {splitRows.map((row, index) => row.paymentType !== type ? null : <div className="currency-row" key={index}>
                    <label className="field"><span>Ödeme tarihi</span><input required type="date" value={row.dueDate} onChange={e=>setSplitRows(rows=>rows.map((x,i)=>i===index?{...x,dueDate:e.target.value}:x))}/></label>
                    <label className="field"><span>Tutar</span><MoneyInput currency={currency} invalid={row.amount<=0} value={row.amount} onChange={amount=>setSplitRows(rows=>rows.map((x,i)=>i===index?{...x,amount}:x))}/></label>
                    <button type="button" className="mini-btn" aria-label={`${index+1}. ödeme satırını kaldır`} onClick={()=>{guard.markDirty();setSplitRows(rows=>rows.filter((_,i)=>i!==index));}}>Satırı kaldır</button>
                  </div>)}
                  <button type="button" className="mini-btn" disabled={splitRows.length>=24} onClick={()=>{guard.markDirty();setSplitRows(rows=>[...rows,{paymentType:type,dueDate:addDaysTo(rows.filter(x=>x.paymentType===type).at(-1)?.dueDate||orderDate,30),amount:Math.max(0,Number((remainingPayment-splitTotal).toFixed(2)))}]);}}>Bu yönteme vade / taksit ekle</button>
                </details>)}
                {splitRows.some(row=>row.amount<=0) && <p className="error-box">Seçtiğiniz her ödeme satırına sıfırdan büyük bir tutar girin veya kullanmayacağınız yöntemi kaldırın.</p>}
                {!splitRows.length && <p className="error-box">Devam etmek için en az bir ödeme yöntemi seçin.</p>}
                <p>Plan toplamı: <b>{money(splitTotal,currency)}</b> · Kalan: <b>{money(remainingPayment-splitTotal,currency)}</b></p>
                {Math.abs(splitTotal-remainingPayment)>0.009&&<div className="error-box">Ödeme planı eksikse tamamlayın. Fazla tutar varsa kaydederken cari alacak/avans olarak kabul etmeyi seçebilirsiniz.</div>}
              </div>}
              {payment === "TERM" && (
                <div className="term-panel">
                  <div className="term-intro">
                    <b>Evraksız (açık hesap) satış</b>
                    <p>Çek veya senet alınmaz. Tutar {postingMoment} cariye borç yazılır, vadesinde havale/EFT ile tahsil edilir; ödeme gelene kadar <b>Evraksız alacaklar</b> raporunda izlenir.</p>
                  </div>
                  <div className="term-down">
                    <label className="field"><span>Peşinat (varsa)</span><MoneyInput currency={currency} value={down} invalid={down + advanceAmount > total} placeholder="Peşinat yok" onChange={changeDown} /></label>
                    <div className="chip-filters">
                      <button type="button" className={down === 0 ? "active" : ""} onClick={() => changeDown(0)}>Peşinatsız</button>
                      {[10, 20, 30, 50].map((rate) => { const value = Number((Math.max(0, total - advanceAmount) * rate / 100).toFixed(2)); return <button type="button" key={rate} disabled={!total} className={down > 0 && Math.abs(down - value) < 0.01 ? "active" : ""} onClick={() => changeDown(value)}>%{rate}</button>; })}
                    </div>
                    <small className="muted-note">Peşinat sipariş {postingMoment} tahsil edilmiş sayılır ve cariden düşülür; vadeye yalnızca kalan tutar bölünür.</small>
                    {down + advanceAmount > total && <div className="error-box inline-warning">Fazla tutarı kaydetmeden önce cariye alacak/avans olarak aktarmayı onaylamanız istenecek.</div>}
                  </div>
                  {total - down - advanceAmount > 0.009 && (
                    <>
                      <DuePlanner orderDate={orderDate} count={termInstallmentCount} countLabel="Taksit adedi" firstDays={planFirstDays} interval={planInterval} defaultDays={customer?.paymentTermDays || 30}
                        onChange={(count, firstDays, interval) => { setTermInstallmentCount(count); setPlanFirstDays(firstDays); setPlanInterval(interval); buildPlan(count, firstDays, interval); }} />
                      <EditablePaymentPlan rows={effectiveSchedule} setRows={editPaymentSchedule} total={Math.max(0, total - down - advanceAmount)} currency={currency} />
                    </>
                  )}
                  {customer && total > 0 && (() => {
                    // Carinin evraksız borcu bu siparişle ne olur (TL); risk limiti tanımlıysa karşılaştırılır.
                    const current = Math.max(0, customer.balance);
                    const added = Math.max(0, total - down - advanceAmount) * exchangeRate;
                    const after = Math.max(0, customer.balance + (total - advanceAmount) * exchangeRate - down * exchangeRate);
                    const over = customer.riskLimit > 0 && after > customer.riskLimit;
                    return (
                      <div className={`term-risk ${over ? "over" : ""}`}>
                        <div><small>Carinin şu anki durumu</small><b>{customer.balance > 0.009 ? `Borç ${money(current)}` : customer.balance < -0.009 ? `Avans ${money(-customer.balance)}` : "Bakiye yok"}</b></div>
                        <div><small>Bu siparişle eklenecek</small><b>+ {money(added)}</b></div>
                        <div><small>{afterPosting} evraksız borç</small><b>{money(after)}</b></div>
                        <div><small>Risk limiti</small><b>{customer.riskLimit > 0 ? money(customer.riskLimit) : "Tanımsız"}</b></div>
                        {customer.balance < -0.009 && advanceAmount === 0 && <p className="muted-note">Carinin avansı {postingMoment} bu borçtan otomatik düşer. Vade planının da azalmasını istiyorsanız yukarıdaki <b>Avans hesabından düş</b> alanını kullanın.</p>}
                        {over && <p className="danger-text">{afterPosting} borç risk limitini {money(after - customer.riskLimit)} aşacak. Peşinat alın, çek/senet isteyin ya da ödeme koşullarını kontrol edin.</p>}
                      </div>
                    );
                  })()}
                </div>
              )}
              {payment === "CREDIT_CARD" && (
                <div className="instrument-plan card-plan">
                  <label className="field">
                    <span>Kart taksit sayısı</span>
                    <select value={cardInstallments} onChange={(e) => setCardInstallments(Number(e.target.value))}>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? "Tek çekim" : `${n} taksit`}</option>)}
                    </select>
                  </label>
                  <p className="info-note">Kalan {money(Math.max(0, total - down - advanceAmount), currency)} kredi kartıyla tahsil edilir ve sipariş {postingMoment} cariye işlenir. Taksitlendirme banka (POS) tarafındadır; carinin vadesi oluşmaz.</p>
                </div>
              )}
              {payment === "MIXED" && (
                <><label className="field compact">
                  <span>Peşinat tutarı</span>
                  <MoneyInput
                    currency={currency}
                    value={down}
                    invalid={down > total}
                    onChange={changeDown}
                  />
                </label>{down>total&&<div className="error-box inline-warning">Siparişten fazla {money(down-total,currency)} ödeme var. Kaydederken fazla tutarın nasıl izleneceğini seçebilirsiniz.</div>}</>
              )}
              {["CHECK", "MIXED"].includes(payment) && total-down-advanceAmount>0.009 && (
                <div className="instrument-plan">
                  <label className="field">
                    <span>Evrak türü</span>
                    <select
                      value={instrumentType}
                      onChange={(e) => setInstrumentType(e.target.value)}
                    >
                      <option value="CHECK">Çek</option>
                      <option value="PROMISSORY_NOTE">Senet</option>
                    </select>
                  </label>
                </div>
              )}
              {["CHECK", "MIXED"].includes(payment) && total-down-advanceAmount>0.009 && (
                <DuePlanner orderDate={orderDate} count={instrumentCount} countLabel={instrumentType === "CHECK" ? "Kaç adet çek?" : "Kaç adet senet?"} firstDays={planFirstDays} interval={planInterval} defaultDays={customer?.paymentTermDays || 30}
                  onChange={(count, firstDays, interval) => { setInstrumentCount(count); setPlanFirstDays(firstDays); setPlanInterval(interval); buildPlan(count, firstDays, interval); }} />
              )}
              {["CHECK", "MIXED"].includes(payment) && total-down-advanceAmount>0.009 && (
                <EditablePaymentPlan
                  rows={effectiveSchedule}
                  setRows={editPaymentSchedule}
                  total={Math.max(0,total - down - advanceAmount)}
                  currency={currency}
                />
              )}
              </>}
              {savedApprovalRequired!==null&&<p className="info-note">Bu siparişin onay kuralı oluşturulduğu anda kaydedildi. Cari bölgesi veya sipariş türü değişse de geçmiş kural otomatik değişmez.</p>}
              {!directOrder&&!assignees.length&&<p className="error-box" role="alert">Şu an seçilebilir onay yetkilisi yok. Yalnızca Zafer Günday seçilebilir; kendi oluşturduğu siparişi onaylayamaz. Yetkili hesabın aktif olduğunu ve farklı bir kullanıcıyla giriş yaptığınızı kontrol edin.</p>}
              {!directOrder&&<label className="field approval-picker"><span>Onaya gönderilecek yetkili</span><select required value={approvalAssigneeId} onChange={e=>setApprovalAssigneeId(Number(e.target.value))}><option value="">Yetkili seçin…</option>{assignees.map(x=><option key={x.id} value={x.id}>{x.name} · {x.email}</option>)}</select><small>Sipariş hazır olduğunda onay görevi seçtiğiniz yöneticiye gönderilir.</small></label>}
              {orderKind==="SPARE_PART"&&directOrder&&<><label className="field"><span><input type="checkbox" checked={immediateShipment} onChange={e=>setImmediateShipment(e.target.checked)}/> Hemen sevk et · elden teslim</span><small>Tüm ürünler bugün teslim edilmiş olarak kaydedilir. Ödeme, seçtiğiniz ödeme yöntemine göre işlenir.</small></label>{immediateShipment&&<label className="field"><span>Teslim alan kişi</span><input required minLength={2} maxLength={120} value={recipientName} onChange={e=>setRecipientName(e.target.value)}/></label>}</>}
              {directOrder&&<p className="info-box">Bu siparişin kayıtlı işleyişi onay gerektirmez. Kaydettiğinizde cari hesap ve ödeme kayıtları işlenir. Hemen sevk seçiliyse teslim kaydı da oluşur; değilse daha sonra sevk edebilirsiniz.</p>}
            </div>
          </section>
        </div>
        <aside className="summary-card">
          <span className="eyebrow">SİPARİŞ ÖZETİ</span>
          <h3>{customer?.name || "Müşteri seçilmedi"}</h3>
          <div>
            <span>{foreignOrder?"Ürün toplamı":"Ara toplam (KDV hariç)"}</span>
            <b>{money(subtotal, currency)}</b>
          </div>
          {!foreignOrder&&<div>
            <span>KDV (fiyatın içinde)</span>
            <b>{money(total - subtotal, currency)}</b>
          </div>}
          <div className="total">
            <span>Genel toplam</span>
            <b>{money(total, currency)}</b>
          </div>
          <div>
            <span>Peşinat</span>
            <b>− {money(down, currency)}</b>
          </div>
          {shortfall>0&&<div className="overpayment-notice"><span>Ödeme planındaki eksik</span><b>{money(shortfall,currency)}</b><small>Kaydederken avanstan karşılayabilir veya açık cari bırakabilirsiniz.</small></div>}
          {overpayment>0&&<div className="overpayment-notice"><span>Fazla ödeme / plan</span><b>{money(overpayment,currency)}</b><small>Kaydederken nasıl izleneceği sorulacak.</small></div>}
          <div><span>Cari avansından mahsup</span><b>− {money(advanceAmount,currency)}</b></div>
          <div>
            <span>Kalan ödeme</span>
            <b>{money(Math.max(0,total - down - advanceAmount), currency)}</b>
          </div>
          {currency !== "TRY" && (
            <div>
              <span>TL karşılığı</span>
              <b>{money(total * exchangeRate)}</b>
            </div>
          )}
          {!!saveIssues.length&&<p className="info-note" role="status"><b>Kaydetmek için:</b> {saveIssues.map((issue,i)=><span key={issue}>{i>0&&". "}{issue===quoteReasonIssueText?<button type="button" className="form-issue-link" aria-controls="quote-conversion-reason" onClick={()=>focusFormField("quote-conversion-reason")}>{issue} → Gerekçe alanına git</button>:issue}</span>)}.</p>}
          <button
            className="primary-btn full"
            disabled={busy || saveIssues.length>0}
          >
            {busy ? "Kaydediliyor…" : editId ? "Değişiklikleri kaydet" : directOrder?(immediateShipment?"Kaydet ve teslim et":"Siparişi kaydet"):"Taslağı oluştur"}
            <ChevronRight />
          </button>
          <small>
            {directOrder?(immediateShipment?"Onay beklenmez. Tüm ürünler bugün teslim edilmiş olarak kaydedilir.":"Onay beklenmez. Kaydedilen sipariş sevkiyata hazır olur."):"Kaydettikten sonra siparişler ekranından yönetici onayına gönderebilirsiniz."}
          </small>
        </aside>
      </div>
    </form>
  );
}

/** Vade süresi seçimi: ilk vade (gün), adet ve vadeler arası süre. Değişince plan yeniden kurulur. */
function DuePlanner({ orderDate, count, countLabel, firstDays, interval, defaultDays, onChange }: {
  orderDate: string; count: number; countLabel: string; firstDays: number; interval: number; defaultDays: number;
  onChange: (count: number, firstDays: number, interval: number) => void;
}) {
  const options = Array.from(new Set([defaultDays, 30, 45, 60, 90, 120, 180])).sort((a, b) => a - b);
  const lastDue = addDaysTo(orderDate, firstDays + interval * (Math.max(1, count) - 1));
  const averageDays = Math.round(firstDays + (interval * (Math.max(1, count) - 1)) / 2);
  const fmt = (iso: string) => iso.split("-").reverse().join(".");
  return (
    <div className="due-planner">
      <div className="due-planner-row">
        <span className="due-planner-label">İlk vade</span>
        <div className="chip-filters">
          {options.map((days) => <button type="button" key={days} className={firstDays === days ? "active" : ""} onClick={() => onChange(count, days, interval)}>{days} gün{days === defaultDays ? " · cari" : ""}</button>)}
        </div>
        <label className="due-days"><input type="number" min={0} max={720} value={firstDays} onChange={(e) => onChange(count, Math.max(0, Math.min(720, Number(e.target.value) || 0)), interval)} aria-label="İlk vade gün sayısı" /> gün sonra · <b>{fmt(addDaysTo(orderDate, firstDays))}</b></label>
      </div>
      <div className="due-planner-row">
        <label className="field"><span>{countLabel}</span><input type="number" min={1} max={24} value={count} onChange={(e) => onChange(Math.max(1, Math.min(24, Number(e.target.value) || 1)), firstDays, interval)} /></label>
        {count > 1 && (
          <label className="field"><span>Vadeler arası</span>
            <select value={interval} onChange={(e) => onChange(count, firstDays, Number(e.target.value))}>
              {[15, 30, 45, 60, 90].map((d) => <option key={d} value={d}>{d} gün</option>)}
            </select>
          </label>
        )}
        <button type="button" className="mini-btn" onClick={() => onChange(count, firstDays, interval)}>Planı yeniden kur</button>
        <p className="due-planner-summary">{count > 1 ? `${count} vade · son vade ${fmt(lastDue)} · ortalama vade ${averageDays} gün` : `Tek vade · ${fmt(lastDue)}`}</p>
      </div>
    </div>
  );
}

function EditablePaymentPlan({
  rows,
  setRows,
  total,
  currency,
}: {
  rows: { dueDate: string; amount: number }[];
  setRows: Dispatch<SetStateAction<{ dueDate: string; amount: number }[]>>;
  total: number;
  currency: string;
}) {
  const entered = rows.reduce((sum, row) => sum + row.amount, 0);
  const valid = Math.abs(entered - total) <= 0.01;
  return (
    <div className="payment-preview">
      <b>Her vade tarihini ve tutarını ayrı ayrı belirleyin</b>
      {rows.map((row, index) => (
          <span key={index}>
            <i>{index + 1}</i>
            <input type="date" value={row.dueDate} onChange={(e)=>setRows((current)=>current.map((x,i)=>i===index?{...x,dueDate:e.target.value}:x))}/>
            <MoneyInput currency={currency} value={row.amount} onChange={(value)=>setRows((current)=>current.map((x,i)=>i===index?{...x,amount:value}:x))}/>
          </span>
      ))}
      <div className={valid?"plan-total valid":"plan-total invalid"}><span>Plan toplamı</span><b>{money(entered,currency)} / {money(total,currency)}</b></div>
    </div>
  );
}

/** Ürün kaydındaki KDV 0/10/20 dışındaysa (eski kayıt) varsayılan %20 kullanılır. */
function normalizeVat(rate: number) {
  return (VAT_RATES as readonly number[]).includes(rate) ? rate : 20;
}

/** Türkiye saatine göre bugünün tarihi (YYYY-AA-GG). */


/** Verilen tarihe gün ekler (YYYY-AA-GG). */
function addDaysTo(date: string, days: number) { return addBusinessDays(date,days); }

function addDaysToToday(days: number) { return addBusinessDays(istanbulToday(),days); }
function Approvals({ user }: { user: User }) {
  const {items,loading,error,reload:load}=useRemoteList<Approval>("/approvals");
  const [query,setQuery]=useState("");
  const [busyId,setBusyId]=useState<number|null>(null);
  const submitting=useRef<number|null>(null);
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState<Record<number, string>>({});
  const decide = async (id: number, decision: string) => {
    if(submitting.current!==null)return;
    if(decision!=="APPROVED"&&(reason[id]||"").trim().length<3){setMessage("Ret veya düzeltme nedeni en az 3 karakter olmalıdır.");return;}
    submitting.current=id;setBusyId(id);
    try {
      await api(`/approvals/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, reason: reason[id] }),
      });
      setMessage("Onay kararı kaydedildi.");
      load();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {submitting.current=null;setBusyId(null);}
  };
  const pending=items.filter(x=>x.status==="PENDING");
  const shownPending=pending.filter(x=>matchesWords(`${x.saleNumber} ${x.customerName} ${x.requestedBy}`,query));
  if (user.role !== "ADMIN" && user.role !== "AUDITOR")
    return (
      <Empty
        title="Onay Merkezi"
        text="Bu ekran yalnızca yönetici ve denetçi rollerine açıktır."
      />
    );
  return (
    <>
      <PageHead
        eyebrow="KONTROL MERKEZİ"
        title="Onaylar"
        description="Risk, tutar ve müşteri durumunu inceleyerek karar verin."
      />
      <ScreenGuide title="Karar vermeden önce üç bilgiyi kontrol edin." steps={["Sipariş tutarını ve müşterinin mevcut bakiyesini karşılaştırın.","Sipariş sonrası risk, limitin üzerindeyse nedeni inceleyin.","Onaylayın; eksik varsa açıklama yazıp düzeltme isteyin veya reddedin."]} note="Denetçi kullanıcı yalnızca kayıtları görür; kararı yönetici verir."/>
      {message && <Toast text={message} close={() => setMessage("")} />}
      <ListLoadStatus loading={loading} error={error} onRetry={load}/>
      <section className="panel"><div className="toolbar"><label className="search-input"><Search/><input aria-label="Onaylarda ara" placeholder="Sipariş no, cari veya talep eden…" value={query} onChange={e=>setQuery(e.target.value)}/></label><span>{shownPending.length} / {pending.length} bekleyen onay</span>{query&&<button type="button" className="mini-btn" onClick={()=>setQuery("")}>Aramayı temizle</button>}</div></section>
      <div className="approval-list">
        {shownPending.length ? (
          shownPending
            .map((a) => (
              <article className="approval-card" key={a.id}>
                <div className="approval-main">
                  <div className="approval-head">
                    <span className="doc-icon">
                      <ScrollText />
                    </span>
                    <div>
                      <small><RecordLink kind="sale" id={a.saleId}>{a.saleNumber}</RecordLink>{a.revision ? " · SİPARİŞ REVİZYONU ONAYI" : ""}</small>
                      <h3>{a.customerName}</h3>
                      <p>
                        {a.requestedBy} tarafından gönderildi ·{" "}
                        {formatDate(a.requestedAt)}
                      </p>
                    </div>
                    <strong>{money(a.revision?.newTotal ?? a.grandTotal, a.currency || "TRY")}</strong>
                  </div>
                  <NavLink className="mini-btn" to={`/onaylar/siparis/${a.saleId}`}>Sipariş içeriğini ve ödeme planını gör</NavLink>
                  {a.revision && <RevisionReview preview={a.revision}/>}
                  {!a.revision && (a.shortfallAmount||0)>0&&<p className="info-note"><b>Eksik ödeme: {money(a.shortfallAmount!,a.currency)}</b> · {a.shortfallPolicy==="USE_ADVANCE"?"Mevcut avanstan karşılanması onaylandı; avans toplamına dahildir.":"Açık cari borcu olarak bırakılması onaylandı; bu kısım için vade/evrak yok."}</p>}
                  {!a.revision && (a.overpaymentAmount||0)>0 && <p className="info-note"><b>Fazla ödeme / ödeme planı: {money(a.overpaymentAmount!,a.currency)}</b> · Fazla tutarın cari alacak/avans olarak izlenmesi istendi. Planlanan ödeme henüz tahsil edilmiş sayılmaz.</p>}
                  <div className="risk-bar">
                    <span>
                      <b>Mevcut bakiye</b>
                      {money(a.balance)}
                    </span>
                    <ChevronRight />
                    <span>
                      <b>Sipariş sonrası TL risk</b>
                      {money(a.balance + (a.revision ? a.revision.difference : a.grandTotal) * a.exchangeRate)}
                    </span>
                    <span
                      className={
                        a.balance + (a.revision ? a.revision.difference : a.grandTotal) * a.exchangeRate > a.riskLimit
                          ? "danger-text"
                          : ""
                      }
                    >
                      <b>Risk limiti</b>
                      {money(a.riskLimit)}
                    </span>
                  </div>
                </div>
                <div className="approval-actions">
                  <input
                    placeholder="Ret/düzeltme nedeni…"
                    value={reason[a.id] || ""}
                    onChange={(e) =>
                      setReason({ ...reason, [a.id]: e.target.value })
                    }
                  />
                  {a.canDecide && (
                    <div>
                      <button
                        className="reject-btn"
                        disabled={busyId!==null||(reason[a.id]||"").trim().length<3}
                        onClick={() => decide(a.id, "REJECTED")}
                      >
                        Reddet
                      </button>
                      <button
                        className="revise-btn"
                        disabled={busyId!==null||(reason[a.id]||"").trim().length<3}
                        onClick={() => decide(a.id, "REVISION_REQUESTED")}
                      >
                        Düzeltme iste
                      </button>
                      <button
                        className="approve-btn"
                        disabled={busyId!==null}
                        onClick={() => decide(a.id, "APPROVED")}
                      >
                        <CheckCircle2 />
                        Onayla
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))
        ) : (
          <EmptyInline text={loading?"Onaylar yükleniyor…":error?"Onaylar alınamadı. Yeniden deneyin.":pending.length?"Aramanıza uygun bekleyen onay yok.":"Bekleyen onay bulunmuyor."} />
        )}
      </div>
      <ApprovalHistory items={items.filter(a=>a.status!=="PENDING")}/>
    </>
  );
}

type Shipment = {
  canManage?:boolean;
  orderKind?: string;
  country?: string | null;
  customerId?:number;
  id: number;
  number: string;
  status: string;
  plannedDate: string;
  actualDate?: string;
  deliveryAddress: string;
  vehiclePlate?: string;
  driverName?: string;
  dispatchNumber?: string;
  recipientName?: string;
  saleId: number;
  saleNumber: string;
  customerName: string;
  totalQuantity: number;
  quantities?: {unit:string;quantity:number}[];
};

function Receipts(props: { user: User; advanceOnly?:boolean }) {
  const [params]=useSearchParams();
  return <ReceiptsContent key={[params.get("customerId"),params.get("scheduleId"),params.get("receiptId")].join(":")} {...props}/>;
}

function ReceiptsContent({ user, advanceOnly=false }: { user: User; advanceOnly?:boolean }) {
  const [searchParams]=useSearchParams();
  const [saving,setSaving]=useState(false);
  const [advanceRefresh,setAdvanceRefresh]=useState(0);
  type Ledger = {
    customer: {
      id: number;
      code: string;
      name: string;
      balance: number;
      riskLimit: number;
    };
    transactions: {
      id: number;
      transactionType: string;
      transactionDate: string;
      description: string;
      debit: number;
      credit: number;
      currency: string;
      foreignAmount: number;
      exchangeRate: number;
      target?: string | null;
      sourceType: string;
      sourceId: number;
      runningBalance: number;
      createdBy: string;
      createdByEmail?:string;
    }[];
    reconciliations: {
      id: number;
      statementDate: string;
      systemBalance: number;
      declaredBalance: number;
      difference: number;
      status: string;
    }[];
    schedules:{canManage?:boolean;id:number;saleId:number;saleNumber:string;sequenceNo:number;accountAmount?:number;paymentType:string;foreignLabel?:string;dueDate:string;amount:number;paidAmount:number;remainingAmount:number;currency:string;exchangeRate:number;status:string;instrumentId?:number;instrumentNumber?:string;instrumentStatus?:string;issuer?:string;serialNumber?:string;bankName?:string}[];
    receipts?: ReceiptRecord[];
    advanceReceipts?: AdvanceReceipt[];
    opening?: OpeningBalance;
  };
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState(()=>Number(searchParams.get("customerId"))||0);
  const ledgerLoadId=useRef(0);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [message, setMessage] = useState("");
  const [currency, setCurrency] = useState("TRY");
  const [rate, setRate] = useState(1);
  const [receiptMode,setReceiptMode]=useState<"SCHEDULE"|"INSTRUMENT"|"GENERAL">(advanceOnly?"GENERAL":"SCHEDULE");
  const [scheduleId,setScheduleId]=useState(0);
  const [receiptAmount,setReceiptAmount]=useState("");
  const [confirmExcess,setConfirmExcess]=useState(false);
  const [receiptMethod,setReceiptMethod]=useState("BANK_TRANSFER");
  const [receiptRequestId,setReceiptRequestId]=useState(()=>crypto.randomUUID());
  const [generalCheck,setGeneralCheck]=useState({issuer:"",serialNumber:"",bankName:"",issueDate:istanbulToday(),dueDate:addDaysToToday(30)});
  useEffect(() => {
    api<Customer[]>("/customers").then(setCustomers).catch(e=>setMessage(e.message));
  }, []);
  const load = useCallback((signal?:AbortSignal) => {
    const loadId=++ledgerLoadId.current;
    if (customerId)
      api<Ledger>(`/customers/${customerId}/ledger`,{signal}).then(data=>{
        if(loadId!==ledgerLoadId.current)return;
        setLedger(data);
        const selected=data.schedules.find(x=>x.id===Number(searchParams.get("scheduleId")));
        if(selected){setScheduleId(selected.id);setReceiptMode(["CHECK","PROMISSORY_NOTE"].includes(selected.paymentType)?"INSTRUMENT":"SCHEDULE");setCurrency(selected.currency);setRate(selected.currency==="TRY"?1:selected.exchangeRate);setReceiptAmount(String(selected.remainingAmount));if(selected.paymentType==="OPEN_ACCOUNT")setReceiptMethod("BANK_TRANSFER");else if(["CASH","CREDIT_CARD","BANK_TRANSFER"].includes(selected.paymentType))setReceiptMethod(selected.paymentType);}
        else if(!data.schedules.length){setReceiptMode("GENERAL");setScheduleId(0);}
      }).catch(e=>{if(e.name!=="AbortError"&&loadId===ledgerLoadId.current)setMessage(e.message);});
  }, [customerId,searchParams]);
  useEffect(() => {
    const controller=new AbortController();load(controller.signal);
    return ()=>controller.abort();
  }, [load]);
  const chooseSchedule=(id:number)=>{setConfirmExcess(false);setScheduleId(id);const selected=ledger?.schedules.find(x=>x.id===id);if(selected){if(selected.paymentType==="OPEN_ACCOUNT")setReceiptMethod("BANK_TRANSFER");else if(["CASH","CREDIT_CARD","BANK_TRANSFER"].includes(selected.paymentType))setReceiptMethod(selected.paymentType);setReceiptMode(["CHECK","PROMISSORY_NOTE"].includes(selected.paymentType)?"INSTRUMENT":"SCHEDULE");setCurrency(selected.currency);setRate(selected.currency==="TRY"?1:selected.exchangeRate);setReceiptAmount(String(selected.remainingAmount))}};
  const receipt = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if(saving)return;
    const form=e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const selectedForConfirm=ledger?.schedules.find(x=>x.id===scheduleId);
    if(receiptMode==="SCHEDULE"&&selectedForConfirm&&Number(receiptAmount)>selectedForConfirm.remainingAmount){if(!confirmExcess)return;if(!window.confirm(`${money(Number(receiptAmount)-selectedForConfirm.remainingAmount,currency)} fazla kısmı önceki/diğer cari borçlara uygulayarak tahsilatı kaydetmek istediğinize emin misiniz?`))return;}
    setSaving(true);
    try {
      const selected=ledger?.schedules.find(x=>x.id===scheduleId);
      const result = receiptMode==="INSTRUMENT"&&selected?.instrumentId?await api<{message:string}>(`/instruments/${selected.instrumentId}/movements`,{method:"POST",body:JSON.stringify({status:"COLLECTED",movementDate:values.receiptDate,exchangeRate:currency==="TRY"?1:rate})}):receiptMode==="GENERAL"&&receiptMethod==="CHECK"?await api<{message:string}>("/instruments/intake",{method:"POST",body:JSON.stringify({customerId,amount:Number(receiptAmount),currency,exchangeRate:rate,...generalCheck,note:values.note})}):await api<{ message: string }>("/receipts", {
        method: "POST",
        headers:{"Idempotency-Key":receiptRequestId},
        body: JSON.stringify({
          customerId,
          overpaymentPolicy:confirmExcess?"CREDIT_BALANCE":undefined,
          paymentScheduleId:receiptMode==="SCHEDULE"?scheduleId:undefined,
          method: receiptMethod,
          receiptDate: values.receiptDate,
          amount: Number(receiptAmount),
          currency,
          exchangeRate: rate,
          reference: values.reference,
          note: values.note,
        }),
      });
      setMessage(result.message);
      setReceiptRequestId(crypto.randomUUID());
      load();
      form.reset();
      setScheduleId(0);setConfirmExcess(false);setReceiptAmount("");
    } catch (err) {
      setMessage((err as Error).message);
    } finally { setSaving(false); }
  };
  const reconcile = async () => {
    if (!ledger) return;
    const raw = prompt(
      "Müşterinin bildirdiği bakiye nedir?",
      String(ledger.customer.balance),
    );
    if (raw === null) return;
    try {
      const result = await api<{ message: string }>(
        `/customers/${customerId}/reconciliations`,
        {
          method: "POST",
          body: JSON.stringify({
            statementDate: istanbulToday(),
            declaredBalance: Number(raw),
          }),
        },
      );
      setMessage(result.message);
      load();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  const tcmb = async () => {
    try {
      const result = await api<{
        message: string;
        rates: { currency: string; rate: number }[];
      }>("/exchange-rates/tcmb", { method: "POST" });
      setMessage(result.message);
      const selected = result.rates.find((x) => x.currency === currency);
      if (selected) setRate(selected.rate);
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  const selectedSchedule=ledger?.schedules.find(x=>x.id===scheduleId);
  // Vadeli tahsilatta tutar, seçilen vadenin kalan tutarını aşamaz (sunucu da ayrıca kontrol eder).
  const scheduleRemaining=receiptMode==="SCHEDULE"&&selectedSchedule?selectedSchedule.remainingAmount:undefined;
  const receiptOverLimit=scheduleRemaining!==undefined&&Number(receiptAmount)>scheduleRemaining+0.005;
  const instrumentIncomplete=receiptMode==="INSTRUMENT"&&selectedSchedule&&(!selectedSchedule.instrumentId||!selectedSchedule.issuer||!selectedSchedule.serialNumber||(selectedSchedule.paymentType==="CHECK"&&!selectedSchedule.bankName));
  return (
    <>
      <PageHead
        eyebrow="FİNANS"
        title={advanceOnly?"Avanslar ve bağlantı ödemeleri":"Cari hesap ve tahsilat"}
        description={advanceOnly?"Sipariş belli olmadan alınan ödemeyi kaydedin; kalan avansı takip edip siparişlerde kullanın.":"Müşteri ekstresini inceleyin; nakit veya banka tahsilatını doğrudan cariye işleyin."}
        action={
          canManageFinance(user) && (
            <button className="mini-btn" onClick={tcmb}>
              TCMB kurlarını güncelle
            </button>
          )
        }
      />
      {advanceOnly?<ScreenGuide title="Avansı girin, sipariş geldikçe kullanın." steps={["Cariyi seçip sağdaki Avans girişi formuna tutar, tarih ve ödeme yöntemini yazın.","Avansı kaydedin; kullanılabilir tutar güncellensin.","Makine veya parça siparişi açıp Cari avansından kullanılacak tutarı girin."]} note="Düşüm sipariş onaylandığında gerçekleşir. Mevcut borçlar alınan ödemeden önce kapanır; kalan net alacak avans olarak kullanılabilir."/>:(<ScreenGuide title="Ödemeyi doğru cariye ve doğru vadeye işleyin." steps={["Ödeme yapan müşteriyi seçin.","Listeden kapanacak vadeyi seçin; listede yoksa Vadeden bağımsız ödeme kullanın.","Tutarı, ödeme şeklini ve tarihi kontrol edip tahsilatı kaydedin."]} note="Müşteriden fiziksel çek aldıysanız çek bilgilerini girin; çekin bankada tahsili daha sonra Çek ve Senetler ekranından tamamlanır."/>)}

      {message && <Toast text={message} close={() => setMessage("")} />}
      {isResponsible(user)&&<p className="info-note">Gösterilen bakiye carinin tüm sipariş türlerini kapsayan toplam bakiyesidir. İşlem yapabileceğiniz siparişler sorumluluk alanınızla sınırlıdır; aynı para ayrı bir parça/yurt dışı bakiyesi değildir.</p>}
      <section className="panel ledger-selector">
        <label className="field">
          <span>Müşteri</span>
          <CustomerPicker customers={customers} value={customerId} onChange={(id) => {ledgerLoadId.current++;setLedger(null);setCustomerId(id);setScheduleId(0);setConfirmExcess(false);setReceiptAmount("");setReceiptMode(advanceOnly?"GENERAL":"SCHEDULE");}} />
        </label>
        {ledger && (
          <>
            <div>
              <small>Güncel bakiye</small>
              <strong>{money(ledger.customer.balance)}</strong>
            </div>
            {canManageFinance(user)&&<button className="mini-btn" onClick={reconcile}>Mutabakat yap</button>}
          </>
        )}
      </section>
      {!advanceOnly&&ledger&&<section className="due-picker panel"><div className="due-picker-head"><div><span className="eyebrow">AÇIK VADELER</span><h2>Hangi ödemeyi tahsil ediyorsunuz?</h2><p>Normal taksit, çek ve senetlerin tamamı burada görünür. Vadesi gelmemiş evrak da erken tahsil edilebilir.</p></div><button className={receiptMode==="GENERAL"?"mini-btn active":"mini-btn"} onClick={()=>{setReceiptMode("GENERAL");setScheduleId(0);setConfirmExcess(false);setReceiptAmount("")}}>Vadeden bağımsız ödeme</button></div><div className="due-options">{ledger.schedules.map(x=>{const overdue=!!x.dueDate&&x.dueDate<istanbulToday();const instrument=["CHECK","PROMISSORY_NOTE"].includes(x.paymentType);return <button key={x.id} disabled={x.canManage===false} title={x.canManage===false?"Bu siparişin tahsilatını atanmış sorumlusu yapabilir.":undefined} className={`${scheduleId===x.id&&receiptMode!=="GENERAL"?"selected":""} ${overdue?"overdue":""}`} onClick={()=>chooseSchedule(x.id)}><span><b>{x.saleNumber} · {x.foreignLabel||paymentTypeLabel(x.paymentType)}</b><small>{overdue?"Vadesi geçti":x.dueDate>istanbulToday()&&instrument?"Erken tahsil edilebilir":"Vade"} · {x.dueDate?dateOnly(x.dueDate):"Tarih bekleniyor"}</small>{instrument&&<small>{x.instrumentNumber||"Evrak hazırlanıyor"}</small>}{(x.accountAmount||0)>0&&<small>{money(x.accountAmount!,x.currency)} önceki/diğer cari borç payı</small>}</span><strong>{money(x.remainingAmount,x.currency)}<small>{x.paidAmount>0?`${money(x.paidAmount,x.currency)} ödendi`:instrument?"Evrak tutarı":"Kalan taksit"}</small></strong></button>})}{!ledger.schedules.length&&<EmptyInline text="Bu müşterinin açık taksit, çek veya senedi bulunmuyor. Serbest tahsilat kullanabilirsiniz."/>}</div></section>}
      {advanceOnly&&ledger&&<section className="panel advance-panel"><div className="advance-balance"><span>Kullanılabilir avans</span><strong>{money(Math.max(0,-ledger.customer.balance))}</strong><small>Mevcut borçlardan sonra kalan net cari alacak</small></div>{canManageFinance(user)&&<AdvanceBalanceEditor key={`balance-${customerId}`} customerId={customerId} balance={ledger.customer.balance} onSaved={text=>{setMessage(text);load();}}/>}<div className="head-actions">{canCreateOrder(user)&&<><NavLink className="primary-btn" to={`/satislar/yeni?customerId=${customerId}`}>Makine siparişinde kullan</NavLink><NavLink className="mini-btn" to={`/yedek-parcalar/yeni?customerId=${customerId}`}>Parça siparişinde kullan</NavLink></>}<NavLink className="mini-btn" to={`/musteriler/${customerId}`}>Cari detayına dön</NavLink></div>{!canManageFinance(user)&&<p>Avans girişi için muhasebe veya yönetici yetkisi gerekir. Bu ekranda bakiye ve hareketleri inceleyebilirsiniz.</p>}</section>}
      {advanceOnly&&ledger&&<CheckAdvanceHistory key={customerId} customerId={customerId} refresh={advanceRefresh} canViewInstruments={!!user.permissions?.includes("INSTRUMENTS")}/>}
      {advanceOnly&&ledger&&<AdvanceCorrections key={`corr-${customerId}`} customerId={customerId} receipts={ledger.advanceReceipts||[]} opening={ledger.opening||null} canEdit={canManageFinance(user)} onSaved={(text)=>{setMessage(text);load();}}/>}
      {!advanceOnly&&ledger&&<ReceiptHistory key={`history-${customerId}`} rows={ledger.receipts||[]} canEdit={canManageFinance(user)} onSaved={text=>{setMessage(text);load();}}/>}
      {ledger && (
        <div className={`detail-grid ledger-layout ${advanceOnly&&receiptMethod==="CHECK"?"check-advance-layout":""}`}>
          <section className="panel">
            <PanelTitle title="Cari ekstre" />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih / açıklama</th>
                    <th>Borç</th>
                    <th>Alacak</th>
                    <th>Bakiye</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.transactions.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <b>{x.description}</b>
                        <small>
                          {dateOnly(x.transactionDate)} ·{" "}
                          {x.createdBy || "Sistem"}{x.createdByEmail&&<> · <span title="Güncel hesap e-postası">{x.createdByEmail}</span></>}
                        </small>
                      </td>
                      <td>{x.debit ? money(x.debit) : "—"}</td>
                      <td>{x.credit ? money(x.credit) : "—"}</td>
                      <td className="amount">{money(x.runningBalance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {canManageFinance(user) && (
            advanceOnly&&receiptMethod==="CHECK"?<CheckAdvanceForm key={customerId} customerId={customerId} onSaved={message=>{setMessage(message);load();setAdvanceRefresh(v=>v+1);}} onCancel={()=>setReceiptMethod("BANK_TRANSFER")}/>:<form className="panel receipt-form" onSubmit={receipt}>
              <PanelTitle title={advanceOnly?"Avans girişi":receiptMode==="INSTRUMENT"?"Çek / senet tahsil et":receiptMode==="SCHEDULE"?"Seçili vadeyi tahsil et":"Vadeden bağımsız tahsilat"} />
              {receiptMode!=="GENERAL"?<div className="receipt-context">{selectedSchedule?<><small>{receiptMode==="INSTRUMENT"?"TAHSİL EDİLEN EVRAK":"TAHSİL EDİLEN VADE"}</small><b>{selectedSchedule.saleNumber} · {dateOnly(selectedSchedule.dueDate)}</b><span>Kalan: {money(selectedSchedule.remainingAmount,selectedSchedule.currency)}</span>{instrumentIncomplete&&<><span className="danger-text">Tahsilattan önce keşideci/borçlu, seri no ve banka bilgisi tamamlanmalıdır.</span><NavLink className="mini-btn" to="/kiymetli-evrak">Kıymetli Evrakta tamamla</NavLink></>}</>:<p>Yukarıdaki açık vadelerden birini seçin.</p>}</div>:<div className="receipt-context general"><b>Genel cari ödemesi / yıllık bağlantı avansı</b><span>Sipariş belli olmadan alınan peşin ödemeyi burada kaydedin. Borcu aşan tutar cari alacak bakiyesi olur; sonraki makine ve yedek parça siparişlerinde kullanılabilir. Bağlantı yılı ve açıklamayı nota yazın.</span></div>}
              {receiptMode!=="INSTRUMENT"&&<label className="field">
                <span>Yöntem</span>
                <select name="method" value={receiptMethod} onChange={e=>setReceiptMethod(e.target.value)}>
                  <option value="CREDIT_CARD">Kredi kartı</option><option value="BANK_TRANSFER">Havale / EFT</option>
                  <option value="CASH">Nakit</option>
                  {receiptMode==="GENERAL"&&<option value="CHECK">{advanceOnly?"Çek / birden fazla çek":"Çek"}</option>}
                </select>
              </label>}
              {receiptMode==="GENERAL"&&receiptMethod==="CHECK"&&<div className="check-intake-fields">
                <div className="info-note"><b>Fiziksel çek teslim alınıyor</b><br/>Çek portföye girer ve müşteri carisi çek tutarı kadar azalır. Banka bakiyesi ancak çek tahsil edilince veya kırdırılınca artar.</div>
                <label className="field"><span>Keşideci</span><input required value={generalCheck.issuer} onChange={e=>setGeneralCheck({...generalCheck,issuer:e.target.value})}/></label>
                <label className="field"><span>Seri / çek no</span><input required value={generalCheck.serialNumber} onChange={e=>setGeneralCheck({...generalCheck,serialNumber:e.target.value})}/></label>
                <label className="field"><span>Banka</span><input required value={generalCheck.bankName} onChange={e=>setGeneralCheck({...generalCheck,bankName:e.target.value})}/></label>
                <label className="field"><span>Düzenleme tarihi</span><input required type="date" value={generalCheck.issueDate} onChange={e=>setGeneralCheck({...generalCheck,issueDate:e.target.value})}/></label>
                <label className="field"><span>Çek vadesi</span><input required type="date" value={generalCheck.dueDate} onChange={e=>setGeneralCheck({...generalCheck,dueDate:e.target.value})}/></label>
              </div>}
              <div className="currency-row">
                <label className="field">
                  <span>Para birimi</span>
                  <select
                    value={currency}
                    disabled={receiptMode!=="GENERAL"&&!!scheduleId}
                    onChange={(e) => {
                      setCurrency(e.target.value);
                      setRate(e.target.value === "TRY" ? 1 : rate);
                    }}
                  >
                    <option>TRY</option>
                    <option>USD</option>
                    <option>EUR</option>
                  </select>
                </label>
                <label className="field">
                  <span>Tahsilat kuru</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={rate}
                    readOnly={currency === "TRY"}
                    onChange={(e) => setRate(Number(e.target.value))}
                  />
                </label>
              </div>
              <label className="field">
                <span>Tutar</span>
                <MoneyInput
                  required
                  currency={currency}
                  readOnly={receiptMode==="INSTRUMENT"}
                  invalid={receiptOverLimit&&!confirmExcess}
                  value={Number(receiptAmount)||0}
                  onChange={value=>{setConfirmExcess(false);setReceiptAmount(value?String(value):"");}}
                />
                {receiptOverLimit&&!customers.find(c=>c.id===customerId)?.isForeign&&<div className="info-note"><b>{money(Number(receiptAmount)-(scheduleRemaining||0),currency)} vade tutarını aşıyor.</b><label><input type="checkbox" checked={confirmExcess} onChange={e=>setConfirmExcess(e.target.checked)}/>Fazla tutarı carinin önceki / diğer borçlarından düş; artan tutar cari alacak olarak kalsın.</label><small>Seçili vade yalnızca kalan tutarı kadar kapanır. Fazla tutar aynı carinin bakiyesine uygulanır; siparişin satış tutarı değişmez.</small></div>}
              </label>
              {receiptOverLimit&&Boolean(customers.find(c=>c.id===customerId)?.isForeign)&&<p className="error-box">Yurt dışı vadesinde kalan tutarı aşmadan, ayrı yurt dışı ödeme planını kullanın.</p>}
              {!(receiptMode==="GENERAL"&&receiptMethod==="CHECK")&&<label className="field">
                <span>Tahsilat tarihi</span>
                <input
                  required
                  name="receiptDate"
                  type="date"
                  defaultValue={istanbulToday()}
                />
              </label>}
              {!(receiptMode==="GENERAL"&&receiptMethod==="CHECK")&&<label className="field">
                <span>Dekont / referans</span>
                <input name="reference" />
              </label>}
              <label className="field">
                <span>{advanceOnly?"Bağlantı yılı / açıklama":"Not"}</span>
                <input name="note" maxLength={500} placeholder={advanceOnly?"Örn. 2026 yıllık bağlantı avansı":undefined} />
              </label>
              <button className="primary-btn full" disabled={saving||!receiptAmount||Number(receiptAmount)<=0||(receiptOverLimit&&(!confirmExcess||Boolean(customers.find(c=>c.id===customerId)?.isForeign)))||(receiptMode!=="GENERAL"&&!scheduleId)||!!instrumentIncomplete}>
                {saving?"Kaydediliyor…":advanceOnly?"Avansı cariye kaydet":receiptMode==="INSTRUMENT"?"Evrakı tahsil et":receiptMode==="SCHEDULE"?"Seçili vadeye tahsilat işle":receiptMethod==="CHECK"?"Çeki portföye al ve cariden düş":"Genel tahsilatı cariye işle"}
              </button>
            </form>
          )}
        </div>
      )}
    </>
  );
}

function Shipments({ user }: { user: User }) {
  const [shipmentParams, setShipmentParams] = useSearchParams();
  const shipmentFilter = shipmentParams.get("durum") || "ALL";
  const shipmentQuery=shipmentParams.get("ara")||"",shipmentFrom=shipmentParams.get("baslangic")||"",shipmentTo=shipmentParams.get("bitis")||"";
  const updateShipmentFilter=(key:string,value:string,replace=false)=>{const next=new URLSearchParams(shipmentParams);if(value&&value!=="ALL")next.set(key,value);else next.delete(key);next.delete("kayit");next.delete("sayfa");setShipmentParams(next,{replace});};
  const {items,loading,error,reload:load}=useRemoteList<Shipment>("/shipments?"+new URLSearchParams(Array.from(shipmentParams).filter(([key])=>["customerId","productId","saleId","orderFrom","orderTo"].includes(key))).toString());
  const filtered=filterShipments(items,shipmentParams);
  const pageSize=25;
  const page=Math.max(1,Math.min(Math.trunc(Number(shipmentParams.get("sayfa")))||1,Math.ceil(filtered.length/pageSize)||1));
  const quantityText=(item:Shipment)=>item.quantities?.map(q=>`${q.quantity.toLocaleString("tr-TR",{maximumFractionDigits:4})} ${q.unit}`).join(" · ")||String(item.totalQuantity);
  const exportShipments=()=>downloadCsv('celmak-sevkiyatlar.csv',['Sevkiyat','Sipariş','Cari','Durum','Planlanan tarih','Teslim tarihi','Miktar / birim','Plaka','Şoför','Teslim alan','İrsaliye','Sipariş türü','Ülke'],filtered.map(x=>[x.number,x.saleNumber,x.customerName,statusLabels[x.status]||x.status,x.plannedDate,x.actualDate,quantityText(x),x.vehiclePlate,x.driverName,x.recipientName,x.dispatchNumber,x.orderKind,x.country]));
  const [message, setMessage] = useState("");
  const changeLock=useRef(false);
  const [changingId,setChangingId]=useState<number|null>(null);
  const [states, setStates] = useState<Record<number, string>>({});
  const [extras,setExtras]=useState<Record<number,ShipmentEditValues>>({});
  const change = async (item: Shipment) => {
    if(changeLock.current)return;
    const status = states[item.id];
    if (!status) return setMessage("Yeni sevkiyat durumunu seçin.");
    const extra=extras[item.id]||shipmentEditValues(item,istanbulToday());
    if(status==="DELIVERED"&&(!extra.recipientName.trim()||!extra.actualDate||extra.actualDate>istanbulToday()))return setMessage("Teslim alan kişiyi ve bugünden ileri olmayan gerçek teslim tarihini girin.");
    changeLock.current=true;setChangingId(item.id);
    try {
      await api(`/shipments/${item.id}/status`, {
        method: "POST",
        body: JSON.stringify({
          status,
          expected:{status:item.status,vehiclePlate:item.vehiclePlate||"",driverName:item.driverName||"",dispatchNumber:item.dispatchNumber||"",recipientName:item.recipientName||""},
          ...extra,
          actualDate:
            status === "DELIVERED"
              ? extra.actualDate
              : undefined,
        }),
      });
      setMessage("Sevkiyat durumu güncellendi.");
      load();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {changeLock.current=false;setChangingId(null);}
  };
  const metricParams=new URLSearchParams(shipmentParams);metricParams.delete("durum");metricParams.delete("kayit");
  const metricItems=filterShipments(items,metricParams);
  const statusLink=(status:string)=>{const p=new URLSearchParams(metricParams);p.delete("sayfa");p.set("durum",status);return "/sevkiyatlar?"+p.toString()+"#sevkiyat-listesi";};
  const open = metricItems.filter(
    (x) => !["DELIVERED", "CANCELLED"].includes(x.status),
  );
  const delivered = metricItems.filter((x) => x.status === "DELIVERED");
  return (
    <>
      <PageHead
        eyebrow="OPERASYON"
        title="Sevkiyatlar"
        description="Onaylı siparişlerin bekleyen, teslim edilen ve iptal edilen sevkiyatlarını takip edin."
        action={
          canManageShipments(user) && (
            <NavLink className="primary-btn" to={"/sevkiyatlar/yeni"+(Number(shipmentParams.get("saleId"))>0?"?saleId="+Number(shipmentParams.get("saleId")):"")}>
              <Plus />
              Yeni sevkiyat
            </NavLink>
          )
        }
      />
      <ScreenGuide title="Sevkiyatın mevcut durumunu ve sıradaki adımını takip edin." steps={["Gönderilecek ürünleri ve teslimat adresini kontrol edin.","Teslimatta teslim alan kişinin adını girin.","Yalnızca gerçekleşen durumu seçip kaydedin."]} note="Durumu yalnızca teslimat gerçekleştiğinde veya sevkiyat iptal edildiğinde güncelleyin."/>
      <SavedViews userId={user.id}/>
      {message && <Toast text={message} close={() => setMessage("")} />}
      <ListLoadStatus loading={loading} error={error} onRetry={load}/>
      <div className="metric-grid shipment-metrics">
        <Metric
          icon={<PackageCheck />}
          tone="amber"
          label="Açık sevkiyat"
          to={statusLink("OPEN")}
          value={String(open.length)}
          note="Teslimat bekleyen"
        />
        <Metric
          icon={<CheckCircle2 />}
          tone="green"
          label="Teslim edilen"
          to={statusLink("DELIVERED")}
          value={String(delivered.length)}
          note="Tamamlanan teslimat"
        />
        <Metric
          icon={<Boxes />}
          tone="blue"
          label="İptal edilen"
          to={statusLink("CANCELLED")}
          value={String(metricItems.filter(x=>x.status==="CANCELLED").length)}
          note="İptal edilmiş sevkiyatlar"
        />
      </div>
      <div className="filter-tabs" aria-label="Sevkiyat durumu">{[["ALL","Tümü"],["OPEN","Açık sevkiyatlar"],["DELIVERED","Teslim edilenler"],["CANCELLED","İptal edilenler"]].map(([value,label])=><button type="button" key={value} className={shipmentFilter===value?"active":""} onClick={()=>updateShipmentFilter("durum",value)}>{label}</button>)}</div>
      <section className="panel"><div className="toolbar order-finder">
        <label className="search-input"><Search/><input aria-label="Sevkiyatlarda ara" placeholder="Cari, sipariş, sevk no, plaka veya irsaliye ara" value={shipmentQuery} onChange={e=>updateShipmentFilter("ara",e.target.value,true)}/></label>
        <label className="field"><span>Başlangıç</span><input type="date" value={shipmentFrom} max={shipmentTo||undefined} onChange={e=>updateShipmentFilter("baslangic",e.target.value)}/></label>
        <label className="field"><span>Bitiş</span><input type="date" value={shipmentTo} min={shipmentFrom||undefined} onChange={e=>updateShipmentFilter("bitis",e.target.value)}/></label>
        <span>{filtered.length} / {items.length} sevkiyat</span><button type="button" className="mini-btn" disabled={!filtered.length} onClick={exportShipments}>Excel için CSV indir</button>
        {!!shipmentParams.toString()&&<button type="button" className="mini-btn" onClick={()=>setShipmentParams(clearBusinessFilters(shipmentParams.toString()))}>Filtreleri temizle</button>}
      </div><p className="info-note pad">Teslim edilenlerde gerçek teslim tarihi, diğer kayıtlarda planlanan tarih kullanılır.</p></section>
      {shipmentFrom&&shipmentTo&&shipmentFrom>shipmentTo&&<p className="error-box" role="alert">Başlangıç tarihi bitişten sonra olamaz.</p>}
      <div className="shipment-list" id="sevkiyat-listesi" tabIndex={-1}>
        {!loading&&!error&&!filtered.length && <EmptyInline text="Bu filtreye uygun sevkiyat bulunmuyor."/>}
        {filtered.slice((page-1)*pageSize,page*pageSize).map((item) => {
          const extra=extras[item.id]||shipmentEditValues(item,istanbulToday());
          return (
            <article className="shipment-card" key={item.id}>
              <div className="shipment-card-top">
                <span className="doc-icon">
                  <PackageCheck />
                </span>
                <div>
                  <small>
                    <RecordLink kind="shipment" id={item.id}>{item.number}</RecordLink> · <RecordLink kind="sale" id={item.saleId}>{item.saleNumber}</RecordLink>
                  </small>
                  <h3><RecordLink kind="customer" id={item.customerId}>{item.customerName}</RecordLink></h3>
                  <p>{item.deliveryAddress}</p>
                </div>
                <div>
                  <small>{item.status==="DELIVERED"&&item.actualDate?"Teslim tarihi":"Planlanan tarih"}</small>
                  <b>{dateOnly(item.status==="DELIVERED"&&item.actualDate?item.actualDate:item.plannedDate)}</b>
                  {item.status==="DELIVERED"&&item.actualDate&&<small>Planlanan: {dateOnly(item.plannedDate)}</small>}
                  <Status value={item.status} />
                </div>
              </div>
              <div className="shipment-facts">
                <span>
                  <small>Toplam miktar</small>
                  <b>{quantityText(item)}</b>
                </span>
                <span>
                  <small>Araç</small>
                  <b>{item.vehiclePlate || "Atanmadı"}</b>
                </span>
                <span>
                  <small>Şoför</small>
                  <b>{item.driverName || "Atanmadı"}</b>
                </span>
                <span>
                  <small>İrsaliye</small>
                  <b title="Sevkiyatın irsaliye numarasıdır; teslimat kaydında girilebilir.">{item.dispatchNumber || "Henüz düzenlenmedi"}</b>
                  {!item.dispatchNumber&&<small>İrsaliye / teslim bilgilerini düzenle ile numara eklenebilir.</small>}
                </span>
              </div>
              {canManageShipments(user)&&item.canManage!==false&&item.status!=="CANCELLED"&&<ShipmentDetailsEditor shipment={item} onSaved={()=>{setMessage("İrsaliye ve teslim bilgileri güncellendi.");setExtras(values=>{const next={...values};delete next[item.id];return next;});load();}}/>}
              <div className="shipment-doc-link">
                <NavLink className="mini-btn doc-link" to={`/sevkiyatlar/${item.id}/yazdir`}><Printer />Sevk formu (PDF)</NavLink>
              </div>
              {canManageShipments(user) && item.canManage!==false &&
                !["DELIVERED", "CANCELLED"].includes(item.status) && (
                  <div className="shipment-actions">
                    <select
                      value={states[item.id] || ""}
                      onChange={(e) =>
                        setStates({ ...states, [item.id]: e.target.value })
                      }
                    >
                      <option value="">Durum seçin…</option>
                      <option value="DELIVERED">Teslim edildi</option>
                      <option value="CANCELLED">İptal</option>
                    </select>
                    {states[item.id] === "DELIVERED" && <>{([['vehiclePlate','Araç plakası'],['driverName','Şoför'],['dispatchNumber','İrsaliye numarası']] as const).map(([field,label])=><input key={field} aria-label={label} placeholder={`${label} (isteğe bağlı)`} value={extra[field]} onChange={e=>setExtras({...extras,[item.id]:{...extra,[field]:e.target.value}})}/>)}</>}
                    {states[item.id]==="DELIVERED"&&<label className="field"><span>Gerçek teslim tarihi</span><input type="date" aria-label="Gerçek teslim tarihi" max={istanbulToday()} value={extra.actualDate} disabled={changingId!==null} onChange={event=>setExtras({...extras,[item.id]:{...extra,actualDate:event.target.value}})}/></label>}
                    {states[item.id] === "DELIVERED" && (
                      <input
                        placeholder="Teslim alan kişi"
                        value={extra.recipientName}
                        onChange={(e) =>
                          setExtras({
                            ...extras,
                            [item.id]: {
                              ...extra,
                              recipientName: e.target.value,
                            },
                          })
                        }
                      />
                    )}
                    <button className="mini-btn" disabled={changingId!==null} onClick={() => change(item)}>
                      {changingId===item.id?"Kaydediliyor…":"Durumu güncelle"}
                    </button>
                  </div>
                )}
            </article>
          );
        })}

      </div>
      <CatalogPager label="sevkiyat" page={page} total={filtered.length} pageSize={pageSize} onChange={value=>{const next=new URLSearchParams(shipmentParams);next.set("sayfa",String(value));setShipmentParams(next);}}/>
    </>
  );
}

function NewShipment() {
  type Plan = {
    id: number;
    number: string;
    customerName: string;
    city: string;
    remainingQuantity: number;
    lineCount:number;
    customerActive?:number;
  };
  type PlanDetail = {
    sale: {
      canManage?:boolean;
      id: number;
      number: string;
      customerId: number;
      customerName: string;
      city: string;
      district?: string | null;
      address?: string | null;
    };
    items: {
      trailerConfigJson?:string|null;
      saleItemId: number;
      productId: number;
      code: string;
      name: string;
      unit: string;
      soldQuantity: number;
      allocatedQuantity: number;
      remainingQuantity: number;
    }[];
  };
  const navigate = useNavigate();
  const guard=useUnsavedChanges();
  const submitLock=useRef(false);
  const [requestId,setRequestId]=useState(()=>crypto.randomUUID());
  const {items:plans,loading:plansLoading,error:plansError,reload:reloadPlans}=useRemoteList<Plan>("/shipment-plans");
  const [shipmentSearch]=useSearchParams();
  const [saleId, setSaleId] = useState(()=>Number(shipmentSearch.get("saleId"))||0);
  const [detailVersion,setDetailVersion]=useState(0);
  const detailKey=`${saleId}:${detailVersion}`;
  const [detailState,setDetailState]=useState<{key:string;data:PlanDetail|null;error:string}>({key:"",data:null,error:""});
  const detail=detailState.key===detailKey?detailState.data:null;
  const detailError=detailState.key===detailKey?detailState.error:"";
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!saleId) return;
    const controller=new AbortController();
    api<PlanDetail>(`/sales/${saleId}/shipment-plan`,{signal:controller.signal}).then(data=>{
      if(controller.signal.aborted)return;
      setDetailState({key:detailKey,data,error:""});
      setQuantities(Object.fromEntries(data.items.filter(x=>x.remainingQuantity>0).map(x=>[x.saleItemId,x.remainingQuantity])));
    }).catch(e=>{if(!controller.signal.aborted)setDetailState({key:detailKey,data:null,error:e.message});});
    return()=>controller.abort();
  }, [saleId,detailKey]);
  const invalidQuantity=detail?.items.some(x=>!Number.isFinite(quantities[x.saleItemId]||0)||(quantities[x.saleItemId]||0)<0||(quantities[x.saleItemId]||0)>x.remainingQuantity);
  const selectedTotals=shipmentQuantityTotals((detail?.items||[]).map(x=>({unit:x.unit,quantity:quantities[x.saleItemId]||0})).filter(x=>x.quantity>0));
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!detail || detail.sale.canManage===false || submitLock.current) return;
    if(invalidQuantity||!selectedTotals.length){setError("Sevk miktarlarını kontrol edin; en az bir ürün seçilmeli ve kalan miktar aşılmamalıdır.");return;}
    submitLock.current=true;
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api("/shipments", {
        method: "POST",
        headers:{"Idempotency-Key":requestId},
        body: JSON.stringify({
          saleId,
          plannedDate: values.plannedDate,
          deliveryAddress: values.deliveryAddress,
          vehiclePlate: values.vehiclePlate || undefined,
          driverName: values.driverName || undefined,
          note: values.note || undefined,
          items: detail.items
            .filter((x) => (quantities[x.saleItemId] || 0) > 0)
            .map((x) => ({
              saleItemId: x.saleItemId,
              quantity: quantities[x.saleItemId],
            })),
        }),
      });
      guard.allowLeave();navigate("/sevkiyatlar");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      submitLock.current=false;setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} onChange={guard.markDirty}>
      <UnsavedChangesDialog guard={guard}/>
      <PageHead
        eyebrow="YENİ OPERASYON"
        title="Sevkiyat oluştur"
        description="Onaylı siparişi seçin; sistem yalnızca sevk edilmemiş miktarları getirsin."
      />
      <ScreenGuide title="Siparişten sevk edilecek miktarı oluşturun." steps={["Onaylanmış siparişi seçin.","Gönderilecek ürün miktarlarını kontrol edin; parçalı sevkiyatsa azaltın.","Tarih ve teslimat adresini yazıp sevkiyatı oluşturun."]}/>
      {error && <div className="error-box" role="alert">{error}</div>}
      <ListLoadStatus loading={plansLoading} error={plansError} onRetry={reloadPlans}/>
      <ListLoadStatus loading={saleId>0&&detailState.key!==detailKey} error={detailError} onRetry={()=>setDetailVersion(x=>x+1)}/>
      <div className="form-layout">
        <div className="form-main">
          <section className="panel form-section">
            <div className="section-number">1</div>
            <div className="section-content">
              <h2>Onaylı sipariş</h2>
              <p>Sevki bekleyen siparişler listelenir. Pasif carilerin mevcut siparişleri de tamamlanabilir.</p>
              <label className="field">
                <span>Sipariş seçin</span>
                <select
                  required
                  value={saleId}
                  disabled={busy||plansLoading}
                  onChange={(e) => {setSaleId(Number(e.target.value));setQuantities({});setError("");setRequestId(crypto.randomUUID());}}
                >
                  <option value="">Sipariş seçin…</option>
                  {plans.map((x) => (
                    <option value={x.id} key={x.id}>
                      {x.number} · {x.customerName}{x.customerActive===0?" (Pasif cari)":""} · {x.lineCount} ürün kalemi
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          {detail && (
            <>
              <section className="panel form-section">
                <div className="section-number">2</div>
                <div className="section-content">
                  <h2>Sevk edilecek ürünler</h2>
                  <p>
                    Kalanların tamamı seçildi; parçalı sevkiyat için miktarı
                    azaltabilirsiniz.
                  </p>
                  <div className="shipping-lines">
                    <div className="shipping-head">
                      <span>Ürün</span>
                      <span>Satılan</span>
                      <span>Önceki</span>
                      <span>Kalan</span>
                      <span>Bu sevkiyat</span>
                    </div>
                    {detail.items.map((x) => (
                      <div key={x.saleItemId}>
                        <span>
                          <b><RecordLink kind="product" id={x.productId}>{x.name}</RecordLink></b><TrailerDetails raw={x.trailerConfigJson}/>
                          <small>
                            {x.code} · {x.unit}
                          </small>
                        </span>
                        <span>{x.soldQuantity}</span>
                        <span>{x.allocatedQuantity}</span>
                        <span>
                          <b>{x.remainingQuantity}</b>
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          max={x.remainingQuantity}
                          value={quantities[x.saleItemId] || 0}
                          onChange={(e) =>
                            setQuantities({
                              ...quantities,
                              [x.saleItemId]: Number(e.target.value),
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </section>
              <section className="panel form-section" key={saleId}>
                <div className="section-number">3</div>
                <div className="section-content">
                  <h2>Plan ve teslimat</h2>
                  <p>Tarih ve adres zorunlu; araç daha sonra atanabilir.</p>
                  <div className="form-grid">
                    <label className="field">
                      <span>Planlanan tarih</span>
                      <input
                        required
                        name="plannedDate"
                        type="date"
                        defaultValue={addDaysToToday(1)}
                      />
                    </label>
                    <label className="field">
                      <span>Teslimat adresi</span>
                      <input
                        required
                        name="deliveryAddress"
                        defaultValue={[detail.sale.address, detail.sale.district, detail.sale.city].filter(Boolean).join(", ")}
                      />
                    </label>
                    <label className="field">
                      <span>Araç plakası</span>
                      <input name="vehiclePlate" />
                    </label>
                    <label className="field">
                      <span>Şoför</span>
                      <input name="driverName" />
                    </label>
                    <label className="field wide">
                      <span>Not</span>
                      <input name="note" />
                    </label>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
        <aside className="summary-card">
          <span className="eyebrow">SEVKİYAT ÖZETİ</span>
          {detail?.sale.canManage===false&&<p className="info-note">Bu sipariş salt okunurdur. Sevkiyatını atanmış sorumlusu hazırlayabilir.</p>}
          <h3>{detail?.sale.customerName || "Sipariş seçilmedi"}</h3>
          <div>
            <span>Sipariş</span>
            <b>{detail?.sale.number || "—"}</b>
          </div>
          <div className="total">
            <span>Toplam sevk</span>
            <b>{selectedTotals.map(x=>`${x.quantity.toLocaleString("tr-TR")} ${x.unit}`).join(" · ")||"0"}</b>
          </div>
          <button
            className="primary-btn full"
            disabled={
              busy || !detail || detail.sale.canManage===false || invalidQuantity || !selectedTotals.length
            }
          >
            {busy ? "Oluşturuluyor…" : "Sevkiyatı oluştur"}
            <ChevronRight />
          </button>
          <small>
            Sipariş miktarından fazla sevkiyat sunucu tarafından engellenir.
          </small>
        </aside>
      </div>
    </form>
  );
}

function Instruments({ user }: { user: User }) {
  type Detail = {
    issuer: string;
    serialNumber: string;
    bankName: string;
    issueDate: string;
  };
  type Collection = { date: string; rate: number };
  type Discount = { company: string; rate: number; pricingMethod:"DIRECT"|"ANNUAL"; commission:number; tax:number; fee: number; withRecourse:boolean; date: string; note: string };
  type Endorsement = { counterpartyCustomerId:number; settlementAmount:number; date:string; reference:string; note:string };
  type Config = { rates: { currency: string; rate: number }[] };
  const [items, setItems] = useState<Instrument[]>([]);
  const [customers,setCustomers]=useState<Customer[]>([]);
  const [message, setMessage] = useState("");
  const [instrumentLoadError,setInstrumentLoadError]=useState("");
  const [instrumentLoading,setInstrumentLoading]=useState(true);
  const loadController=useRef<AbortController|null>(null);
  const mutationLock=useRef(false);
  const [instrumentBusy,setInstrumentBusy]=useState(false);
  const runInstrumentMutation=async(action:()=>Promise<void>)=>{
    if(mutationLock.current)return;
    mutationLock.current=true;setInstrumentBusy(true);
    try{await action();}finally{mutationLock.current=false;setInstrumentBusy(false);}
  };
  const [instrumentParams, setInstrumentParams] = useSearchParams();
  const filter = instrumentScope(instrumentParams);
  const changeFinder=(name:string,value:string,replace=false)=>setInstrumentParams(updateInstrumentFinder(instrumentParams,name,value),{replace});
  const setFilter = (value:string) => changeFinder("filtre",value);
  const [openState,setOpenState]=useState<{scope:string;id:number|null}>({scope:"",id:null});
  const requestedCard=Number(instrumentParams.get("kayit"));
  const openId=openState.scope===instrumentParams.toString()?openState.id:Number.isSafeInteger(requestedCard)&&requestedCard>0?requestedCard:null;
  const setOpenId=(id:number|null)=>setOpenState({scope:instrumentParams.toString(),id});
  const [activeAction,setActiveAction]=useState<Record<number,"COLLECT"|"DISCOUNT"|"ENDORSE"|"OTHER"|null>>({});
  const [helpOpen,setHelpOpen]=useState(true);
  const [states, setStates] = useState<Record<number, string>>({});
  const [counterparties, setCounterparties] = useState<Record<number, string>>(
    {},
  );
  const [details, setDetails] = useState<Record<number, Detail>>({});
  const [collections, setCollections] = useState<Record<number, Collection>>(
    {},
  );
  const [discounts, setDiscounts] = useState<Record<number, Discount>>({});
  const [endorsements,setEndorsements]=useState<Record<number,Endorsement>>({});
  // Evrak bulma: arama, süzgeçler, sıralama ve görünüm (liste/siparişe göre/kart).
  // Sipariş detayından gelindiğinde (?siparis=SAT-...) o siparişin evrakları aranır.

  const query=instrumentParams.get("ara")||instrumentParams.get("siparis")||"";
  const setQuery=(value:string)=>changeFinder("ara",value,true);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const legacyCustomer=instrumentParams.get("cari")||"";
  const customerFilter=instrumentParams.get("cariId")||(legacyCustomer?"legacy:"+legacyCustomer:"");
  const setCustomerFilter=(value:string)=>changeFinder("cariId",value);
  const typeFilter=instrumentParams.get("tur")||"";
  const setTypeFilter=(value:string)=>changeFinder("tur",value);
  const dueFrom=instrumentParams.get("vadeBaslangic")||"";
  const setDueFrom=(value:string)=>changeFinder("vadeBaslangic",value);
  const dueTo=instrumentParams.get("vadeBitis")||"";
  const setDueTo=(value:string)=>changeFinder("vadeBitis",value);
  const requestedSort=instrumentParams.get("sirala")||"DUE_ASC";
  const sort=["DUE_ASC","DUE_DESC","AMOUNT_DESC","CUSTOMER"].includes(requestedSort)?requestedSort:"DUE_ASC";
  const setSort=(value:string)=>changeFinder("sirala",value);
  const [view, setView] = useState<"list" | "orders" | "cards">(() => {
    try { const saved = localStorage.getItem("celmak.instrumentView"); return saved === "cards" || saved === "orders" ? saved : "list"; } catch { return "list"; }
  });
  const finderScope=instrumentParams.toString();
  const [focusState,setFocusState]=useState<{scope:string;id:number|null}>({scope:"",id:null});
  const requestedInstrument=Number(instrumentParams.get("kayit"));
  const focusId=focusState.scope===finderScope?focusState.id:Number.isSafeInteger(requestedInstrument)&&requestedInstrument>0?requestedInstrument:null;
  const setFocusId=(id:number|null)=>setFocusState({scope:finderScope,id});
  const changeView = (next: "list" | "orders" | "cards") => {
    setView(next);
    setFocusId(null);
    try { localStorage.setItem("celmak.instrumentView", next); } catch { /* tarayıcı depolaması kapalı olabilir */ }
  };
  const allowed = ["ADMIN", "ACCOUNTING", "AUDITOR"].includes(user.role)||isResponsible(user);
  const load = useCallback(() => {
    if (!allowed)return Promise.resolve();
    loadController.current?.abort();
    const controller=new AbortController();loadController.current=controller;
    setInstrumentLoading(true);setInstrumentLoadError("");
    return Promise.all([
        api<Instrument[]>("/instruments",{signal:controller.signal}),
        api<Config>("/configuration",{signal:controller.signal}),
        api<Customer[]>("/customers",{signal:controller.signal}),
      ]).then(([rows, config, customerRows]) => {
        if(controller.signal.aborted)return;
        setItems(rows);
        setCustomers(customerRows);
        setDetails(
          Object.fromEntries(
            rows.map((x) => [
              x.id,
              {
                issuer: x.issuer || "",
                serialNumber: x.serialNumber || "",
                bankName: x.bankName || "",
                issueDate: x.issueDate || istanbulToday(),
              },
            ]),
          ),
        );
        setCollections((current) =>
          Object.fromEntries(
            rows.map((x) => [
              x.id,
              current[x.id] || {
                date: istanbulToday(),
                rate:
                  x.currency === "TRY"
                    ? 1
                    : config.rates.find((r) => r.currency === x.currency)
                        ?.rate || x.exchangeRate,
              },
            ]),
          ),
        );
        setDiscounts((current) => Object.fromEntries(rows.map((x) => [x.id, current[x.id] || { company: "", rate: 0, pricingMethod:"ANNUAL", commission:0, tax:0, fee: 0, withRecourse:true, date: istanbulToday(), note: "" }])));
        setEndorsements((current)=>Object.fromEntries(rows.map((x)=>[x.id,current[x.id]||{counterpartyCustomerId:0,settlementAmount:x.amount,date:istanbulToday(),reference:"",note:""}])));
      }).catch(error=>{if(!controller.signal.aborted)setInstrumentLoadError(error instanceof Error?error.message:"Evraklar yüklenemedi.");})
        .finally(()=>{if(!controller.signal.aborted)setInstrumentLoading(false);});
  }, [allowed]);
  useEffect(() => {
    let active=true;
    void Promise.resolve().then(()=>{if(active)return load();});
    return()=>{active=false;loadController.current?.abort();};
  }, [load]);
  const saveDetail = async (item: Instrument) => runInstrumentMutation(async()=>{
    try {
      await api(`/instruments/${item.id}`, {
        method: "PUT",
        body: JSON.stringify(details[item.id]),
      });
      setMessage("Evrak bilgileri tamamlandı.");
      await load();
    } catch (e) {
      setMessage((e as Error).message);
    }
  });
  const move = async (item: Instrument, forcedStatus?: string) => runInstrumentMutation(async()=>{
    const status = forcedStatus || states[item.id];
    if (!status) return setMessage("Yeni durum seçin.");
    const collection = collections[item.id];
    try {
      await api(`/instruments/${item.id}/movements`, {
        method: "POST",
        body: JSON.stringify({
          status,
          counterparty: counterparties[item.id] || undefined,
          movementDate:
            status === "COLLECTED"
              ? collection.date
              : istanbulToday(),
          exchangeRate:
            status === "COLLECTED"
              ? item.currency === "TRY"
                ? 1
                : collection.rate
              : undefined,
        }),
      });
      setMessage(
        status === "COLLECTED"
          ? "Tahsilat kuru ve kur farkıyla birlikte kaydedildi."
          : "Kıymetli evrak hareketi kaydedildi.",
      );
      await load();
    } catch (e) {
      setMessage((e as Error).message);
    }
  });
  const discount = async (item: Instrument) => runInstrumentMutation(async()=>{
    const value=discounts[item.id];
    if(!value?.company) return setMessage("Çekin kırdırıldığı banka veya finansman firmasını yazın.");
    try {
      const result=await api<{message:string}>(`/instruments/${item.id}/discount`,{method:"POST",body:JSON.stringify({company:value.company,discountRate:value.rate,pricingMethod:value.pricingMethod,commissionAmount:value.commission,taxAmount:value.tax,feeAmount:value.fee,withRecourse:value.withRecourse,transactionDate:value.date,note:value.note})});
      setMessage(result.message); await load();
    } catch(e){setMessage((e as Error).message)}
  });
  const endorse = async (item:Instrument) => runInstrumentMutation(async()=>{
    const value=endorsements[item.id];
    if(!value?.counterpartyCustomerId) return setMessage("Çekin verileceği tedarikçi carisini seçin.");
    if(!(value.settlementAmount>0)) return setMessage("Tedarikçiye işlenecek tutarı yazın.");
    try {
      // Onaydan hemen önce tedarikçinin güncel bakiyesi okunur; borç yetmiyorsa kullanıcıya açıkça sorulur.
      const fresh=await api<{customer:{name:string;balance:number}}>(`/customers/${value.counterpartyCustomerId}/ledger`);
      const impact=endorsementImpact(fresh.customer.balance,value.settlementAmount*item.exchangeRate);
      if(impact.excess>0&&!window.confirm(`${fresh.customer.name} carisinde ${impact.openDebt>0?`yalnızca ${money(impact.openDebt)} borcumuz var`:"borcumuz görünmüyor"}.\n\n${impact.closes>0?`${money(impact.closes)} borç kapanacak, `:""}${money(impact.excess)} tedarikçide AVANSIMIZ olarak kalacak.\n\nMüşteri carisi değişmez. Yanlış olursa ciroyu daha sonra "Ciroyu geri al" ile düzeltebilirsiniz.\n\nCiroyu kaydetmek istiyor musunuz?`))return;
      const result=await api<{message:string}>(`/instruments/${item.id}/endorse`,{method:"POST",body:JSON.stringify({counterpartyCustomerId:value.counterpartyCustomerId,settlementAmount:value.settlementAmount,transactionDate:value.date,documentReference:value.reference.trim()||undefined,note:value.note||undefined,allowSupplierAdvance:impact.excess>0||undefined})});
      setMessage(result.message); resetEndorsement(item.id); await load();
    } catch(e){setMessage((e as Error).message)}
  });
  // Ciro kaydı ya da geri alma sonrası form kapanır; çek yeniden ciro edilecekse değerler baştan girilir.
  const resetEndorsement=(id:number)=>{setActiveAction(current=>({...current,[id]:null}));setEndorsements(current=>{const next={...current};delete next[id];return next;});};
  const reverseEndorsement = async (item:Instrument) => runInstrumentMutation(async()=>{
    const reason=window.prompt(`${item.number} cirosu geri alınsın mı?\n\nÇek ${item.endorsementCompany||"tedarikçi"} carisinden geri alınır ve ciro öncesi durumuna (portföy / banka) döner. Tedarikçiye işlenen tutar ters kayıtla kapanır; eski kayıtlar silinmez. Müşteri carisi değişmez.\n\nGeri alma nedenini yazın:`);
    if(reason===null)return;
    if(reason.trim().length<3)return setMessage("Geri alma nedeni en az 3 karakter olmalıdır.");
    try {
      const result=await api<{message:string}>(`/instruments/${item.id}/endorsement/reverse`,{method:"POST",body:JSON.stringify({reason:reason.trim(),date:istanbulToday()})});
      setMessage(result.message); resetEndorsement(item.id); await load();
    } catch(e){setMessage((e as Error).message)}
  });
  const closedInstrument = (x: Instrument) => ["COLLECTED", "CANCELLED", "ENDORSED", "ASSIGNED"].includes(x.status);
  const inTab = (x: Instrument, tab: string) =>
    tab === "ALL" ||
    (tab === "OPEN" && !closedInstrument(x)) ||
    (tab === "ACTION" && !closedInstrument(x) && (x.daysToDue<=7 || !x.issuer || !x.serialNumber || (x.instrumentType==="CHECK"&&!x.bankName))) ||
    (tab === "DUE" && x.daysToDue === 0 && !closedInstrument(x)) ||
    (tab === "OVERDUE" && x.daysToDue < 0 && !closedInstrument(x)) ||
    (tab === "UPCOMING" && x.daysToDue > 0 && !closedInstrument(x)) ||
    (tab === "COLLECTED" && x.status === "COLLECTED") ||
    (tab === "DISCOUNTED" && !!x.discountCompany) ||
    (tab === "ENDORSED" && !!x.endorsementCompany);
  const words = query.trim().toLocaleLowerCase("tr").split(/\s+/).filter(Boolean);
  // Her kelime evrakın bir alanında geçmeli. Sayılar tutar ve seri no ile de eşleşir:
  // "28000", "28.000" ve "28.000,00" aynı çeki bulur.
  const matchesSearch = (x: Instrument) => {
    if (!words.length) return true;
    const haystack = [x.number, x.saleNumber, x.customerName, x.serialNumber, x.issuer, x.bankName, x.currentHolder, x.instrumentType === "CHECK" ? "çek" : "senet", money(x.amount, x.currency)]
      .filter(Boolean).join(" ").toLocaleLowerCase("tr");
    const amountDigits = String(Math.round(x.amount));
    const serialDigits = (x.serialNumber || "").replace(/\D/g, "");
    return words.every((word) => {
      if (haystack.includes(word)) return true;
      if (!/^[\d.,]+$/.test(word)) return false;
      const whole = word.split(",")[0].replace(/\D/g, "");
      const exact = Number(word.replace(/\./g, "").replace(",", "."));
      return (word.includes(",") && Math.abs(exact - x.amount) < 0.005) || (whole.length >= 2 && (amountDigits.includes(whole) || serialDigits.includes(whole)));
    });
  };
  const searching = Boolean(words.length || customerFilter || typeFilter || dueFrom || dueTo);
  const sorters: Record<string, (a: Instrument, b: Instrument) => number> = {
    DUE_ASC: (a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id,
    DUE_DESC: (a, b) => b.dueDate.localeCompare(a.dueDate) || b.id - a.id,
    AMOUNT_DESC: (a, b) => b.tryAmount - a.tryAmount,
    CUSTOMER: (a, b) => a.customerName.localeCompare(b.customerName, "tr") || a.dueDate.localeCompare(b.dueDate),
  };
  const shown = focusId
    ? items.filter((x) => x.id === focusId)
    : items.filter((x) => inTab(x, filter))
        .filter((x) =>
          matchesInstrumentCustomer(x,instrumentParams) &&
          (!typeFilter || x.instrumentType === typeFilter) &&
          (!dueFrom || x.dueDate >= dueFrom) &&
          (!dueTo || x.dueDate <= dueTo) &&
          matchesSearch(x))
        .sort(sorters[sort]);
  const instrumentCustomers=Array.from(new Map(items.filter(x=>x.customerId).map(x=>[x.customerId!,{id:x.customerId!,name:x.customerName,code:x.customerCode}])).values()).sort((a,b)=>a.name.localeCompare(b.name,"tr")||a.id-b.id);
  const clearFinder = () => setInstrumentParams({filtre:filter});
  const openFocused = (id: number) => { setFocusId(id); setOpenId(id); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const instrumentRow = (x: Instrument) => {
    const incompleteRow = !x.issuer || !x.serialNumber || (x.instrumentType === "CHECK" && !x.bankName);
    return (
      <tr key={x.id} className={x.daysToDue < 0 && !closedInstrument(x) ? "overdue-row" : ""} onClick={() => openFocused(x.id)}>
        <td><b>{x.dueDate?dateOnly(x.dueDate):"Tarih bekleniyor"}</b><small className={x.daysToDue < 0 && !closedInstrument(x) ? "danger-text" : ""}>{closedInstrument(x) ? "Kapandı" : x.daysToDue < 0 ? `${Math.abs(x.daysToDue)} gün gecikti` : x.daysToDue === 0 ? "Bugün" : `${x.daysToDue} gün kaldı`}</small></td>
        <td><b><RecordLink kind="customer" id={x.customerId}>{x.customerName}</RecordLink></b><small>{x.saleNumber ? <RecordLink kind="sale" id={x.saleId}>{x.saleNumber}</RecordLink> : x.legacy ? "Eski dönem evrakı" : "Bağlantı çeki"}</small></td>
        <td><b>{x.instrumentType === "CHECK" ? "Çek" : "Senet"}</b><small>{x.number}</small></td>
        <td>{incompleteRow ? <span className="import-chip warn">Bilgi eksik</span> : <><b>{x.serialNumber}</b><small>{[x.bankName, x.issuer].filter(Boolean).join(" · ")}</small></>}</td>
        <td className="num"><b>{money(x.amount, x.currency)}</b>{x.currency !== "TRY" && <small>{money(x.tryAmount)}</small>}</td>
        <td><Status value={x.discountCompany ? "DISCOUNTED" : x.status} /></td>
        <td><button type="button" className="mini-btn" onClick={(e) => { e.stopPropagation(); openFocused(x.id); }}>Aç</button></td>
      </tr>
    );
  };
  // Siparişe göre görünüm: aynı siparişin evrakları tek başlık altında; başlıklar en yakın açık vadeye göre sıralanır.
  const instrumentGroups = Array.from(
    shown.reduce((map, x) => {
      const key = instrumentGroupKey(x);
      map.set(key, [...(map.get(key) || []), x]);
      return map;
    }, new Map<string, Instrument[]>()),
  ).map(([key, groupItems]) => {
    const openItems = groupItems.filter((x) => !closedInstrument(x));
    const dues = (openItems.length ? openItems : groupItems).map((x) => x.dueDate).sort();
    return {
      key,
      saleNumber: groupItems[0].saleNumber,
      legacy: !groupItems[0].saleNumber && Boolean(groupItems[0].legacy),
      saleId: groupItems[0].saleId,
      customerName: groupItems[0].customerName,
      customerCode: groupItems[0].customerCode,
      items: groupItems,
      total: groupItems.reduce((t, x) => t + x.tryAmount, 0),
      overdue: openItems.filter((x) => x.daysToDue < 0).length,
      notReceived: groupItems.filter((x) => x.status === "PLANNED").length,
      closed: groupItems.length - openItems.length,
      nextDue: openItems.length ? dues[0] : dues[dues.length - 1],
      allClosed: !openItems.length,
    };
  }).sort((a, b) => Number(a.allClosed) - Number(b.allClosed) || a.nextDue.localeCompare(b.nextDue));
  if (!allowed)
    return (
      <Empty
        title="Kıymetli Evrak"
        text="Bu ekran muhasebe, yönetici ve denetçi rollerine açıktır."
      />
    );
  return (
    <>
      <PageHead
        eyebrow="ÇEK VE SENET"
        title="Kıymetli evrak"
        description="Çekin teslim alınmasından tahsil, kırdırma veya karşılıksız sonucuna kadar tüm hareketlerini yönetin."
      />
      <SavedViews userId={user.id}/>
      {message && <Toast text={message} close={() => setMessage("")} />}
      <ListLoadStatus loading={instrumentLoading} error={instrumentLoadError} onRetry={load}/>
      {instrumentBusy&&<p className="info-note" role="status">İşlem kaydediliyor; kayıtlar güncellenene kadar lütfen bekleyin.</p>}
      {dueFrom&&dueTo&&dueFrom>dueTo&&<p className="error-box" role="alert">Vade başlangıcı bitiş tarihinden sonra olamaz. Tarih aralığını düzeltin.</p>}
      <fieldset className="instrument-workspace" disabled={instrumentBusy||instrumentLoading||!!instrumentLoadError} aria-busy={instrumentBusy||instrumentLoading}>
      <section className="panel instrument-finder">
        <label className="search-input finder-search">
          <Search />
          <input value={query} onChange={(e) => { setQuery(e.target.value); setFocusId(null); }} placeholder="Çek ara: cari, evrak no, seri no, banka, keşideci veya tutar (ör. 28.000)" autoComplete="off" aria-label="Çek veya senet ara" />
          {query && <button type="button" className="finder-clear" aria-label="Aramayı temizle" onClick={() => setQuery("")}><X /></button>}
        </label>
        <select aria-label="Cari süzgeci" value={customerFilter} onChange={(e) => { setCustomerFilter(e.target.value); setFocusId(null); }}>
          <option value="">Tüm cariler</option>
          {legacyCustomer&&!instrumentParams.get("cariId")&&<option value={"legacy:"+legacyCustomer}>{legacyCustomer} (eski isim filtresi)</option>}
          {instrumentCustomers.map(c=><option key={c.id} value={String(c.id)}>{c.name} · {c.code||`Cari #${c.id}`}</option>)}
        </select>
        <select aria-label="Evrak türü" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setFocusId(null); }}>
          <option value="">Çek ve senet</option>
          <option value="CHECK">Yalnız çek</option>
          <option value="PROMISSORY_NOTE">Yalnız senet</option>
        </select>
        <label className="finder-dates"><span>Vade</span><input type="date" aria-label="Vade başlangıcı" value={dueFrom} max={dueTo || undefined} onChange={(e) => { setDueFrom(e.target.value); setFocusId(null); }} /><i>–</i><input type="date" aria-label="Vade bitişi" value={dueTo} min={dueFrom || undefined} onChange={(e) => { setDueTo(e.target.value); setFocusId(null); }} /></label>
        <select aria-label="Sıralama" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="DUE_ASC">Vadesi en yakın önce</option>
          <option value="DUE_DESC">Vadesi en uzak önce</option>
          <option value="AMOUNT_DESC">Tutarı en büyük önce</option>
          <option value="CUSTOMER">Cari adına göre</option>
        </select>
        <div className="view-toggle" role="group" aria-label="Görünüm">
          <button type="button" className={view === "list" ? "active" : ""} onClick={() => changeView("list")}>Liste</button>
          <button type="button" className={view === "orders" ? "active" : ""} onClick={() => changeView("orders")}>Siparişe göre</button>
          <button type="button" className={view === "cards" ? "active" : ""} onClick={() => changeView("cards")}>Kart</button>
        </div>
        <div className="finder-summary">
          {focusId ? (
            <><b>Seçilen evrak gösteriliyor.</b><button type="button" className="text-btn" onClick={() => { setFocusId(null); setOpenId(null); }}>← Listeye dön</button></>
          ) : (
            <>{searching && <span className="finder-scope">Seçili durum ve filtrelerde aranıyor ·</span>}<b>{shown.length}</b> evrak · {money(shown.reduce((sum, x) => sum + x.tryAmount, 0))}{searching && <button type="button" className="text-btn" onClick={clearFinder}>Süzgeçleri temizle</button>}</>
          )}
        </div>
      </section>
      {!searching && !focusId && <>
      <section className="instrument-welcome panel"><div><span className="eyebrow">BU EKRANDA NE YAPACAĞIM?</span><h2>Önce çeki bulun, sonra size gösterilen sıradaki adımı uygulayın.</h2><p>Teknik terimleri bilmeniz gerekmez. Kartı açtığınızda yalnızca o çek için yapılabilecek işlemler gösterilir.</p></div><button className="mini-btn" onClick={()=>setHelpOpen(!helpOpen)}>{helpOpen?"Açıklamayı gizle":"Nasıl kullanılır?"}</button></section>
      {helpOpen&&<section className="instrument-simple-flow"><div><i>1</i><span><b>Bilgileri tamamla</b><small>Keşideci, banka ve çek numarasını yazın.</small></span></div><div><i>2</i><span><b>Teslim aldım</b><small>Fiziksel çek elinize geçtiğinde portföye alın.</small></span></div><div><i>3</i><span><b>Sonucu seç</b><small>Tahsil edildi, kırdırıldı veya karşılıksız çıktı.</small></span></div></section>}
      <div className="instrument-stats">
        <Metric
          icon={<FileClock />}
          tone="amber"
          label="Bugün vadesi gelen"
          onClick={()=>{setFocusId(null);setInstrumentParams({filtre:"DUE"});}}
          value={String(
            items.filter(
              (x) =>
                x.daysToDue === 0 &&
                !["COLLECTED", "CANCELLED", "ENDORSED", "ASSIGNED"].includes(x.status),
            ).length,
          )}
          note="Tahsilat bekliyor"
        />
        <Metric
          icon={<CircleDollarSign />}
          tone="green"
          label="Açık portföy"
          onClick={()=>{setFocusId(null);setInstrumentParams({filtre:"OPEN"});}}
          value={money(
            items
              .filter((x) => !["COLLECTED", "CANCELLED", "ENDORSED", "ASSIGNED"].includes(x.status))
              .reduce((s, x) => s + x.tryAmount, 0),
          )}
          note="TL karşılığı"
        />
        <Metric
          icon={<FileClock />}
          tone="violet"
          label="Geciken"
          onClick={()=>{setFocusId(null);setInstrumentParams({filtre:"OVERDUE"});}}
          value={String(
            items.filter(
              (x) =>
                x.daysToDue < 0 &&
                !["COLLECTED", "CANCELLED", "ENDORSED", "ASSIGNED"].includes(x.status),
            ).length,
          )}
          note="İşlem gerekiyor"
        />
      </div>
      <section className="instrument-money-separation panel">
        <NavLink className="drill-card" to="/kiymetli-evrak?filtre=ENDORSED"><small>Tedarikçilere ciro edilen çekler</small><b>{money(items.reduce((sum,x)=>sum+(x.status==="ENDORSED"?(x.endorsementAmount||0):0)*x.exchangeRate,0))}</b><span>Nakit hareketi değildir</span></NavLink>
        <NavLink className="drill-card" to="/kiymetli-evrak?filtre=DISCOUNTED"><small>Kırdırmadan bankaya geçen net nakit</small><b>{money(items.reduce((sum,x)=>sum+(x.discountCashAmount||0)*x.exchangeRate,0))}</b><span>Gerçek para girişi</span></NavLink>
        <NavLink className="drill-card" to="/kiymetli-evrak?filtre=DISCOUNTED"><small>Toplam çek finansman maliyeti</small><b>{money(items.reduce((sum,x)=>sum+(x.discountFinanceCost||0)*x.exchangeRate,0))}</b><span>İskonto + komisyon + vergi + masraf</span></NavLink>
      </section>
      </>}
      <div className="filter-tabs">
        {[
          ["ACTION", "Benim işlem yapacaklarım"],
          ["OPEN", "Açık portföy"],
          ["DUE", "Bugün vadesi gelen"],
          ["OVERDUE", "Vadesi geçen"],
          ["UPCOMING", "İleride vadesi gelecek"],
          ["COLLECTED", "Tamamlanan tahsilatlar"],
          ["DISCOUNTED", "Kırdırılan çekler"],
          ["ENDORSED", "Ciro edilen çekler"],
          ["ALL", "Bütün evraklar"],
        ].map(([v, l]) => (
          <button
            className={filter === v && !searching && !focusId ? "active" : ""}
            onClick={() => { setFilter(v); setFocusId(null); }}
            key={v}
          >
            {l} <em>{items.filter((x) => inTab(x, v)).length}</em>
          </button>
        ))}
      </div>
      {view === "orders" && !focusId ? (
        <section className="panel instrument-groups">
          {instrumentGroups.map((g) => {
            const expanded = openGroups[g.key] ?? (instrumentGroups.length === 1 || words.length > 0);
            return (
              <div className={`instrument-group ${expanded ? "open" : ""}`} key={g.key}>
                <button type="button" className="instrument-group-head" aria-expanded={expanded} onClick={() => setOpenGroups((cur) => ({ ...cur, [g.key]: !expanded }))}>
                  <ChevronRight className="group-chevron" />
                  <span className="group-title"><b>{g.saleNumber || (g.legacy ? "Eski dönem çek ve senetleri" : "Bağlantı / avans çekleri")}</b><small>{g.customerName}{g.customerCode?` · ${g.customerCode}`:""}</small></span>
                  <span className="group-meta">
                    <em>{g.items.length} evrak</em>
                    {g.overdue > 0 && <em className="danger">{g.overdue} vadesi geçti</em>}
                    {g.notReceived > 0 && <em className="warn">{g.notReceived} teslim alınmadı</em>}
                    {g.closed === g.items.length && <em className="done">Tamamlandı</em>}
                  </span>
                  <span className="group-due"><small>{g.closed === g.items.length ? "Son vade" : "En yakın vade"}</small><b>{dateOnly(g.nextDue)}</b></span>
                  <strong>{money(g.total)}</strong>
                </button>
                {expanded && (
                  <div className="table-wrap">
                    <table className="instrument-table">
                      <thead><tr><th>Vade</th><th>Cari</th><th>Evrak</th><th>Seri no · banka</th><th className="num">Tutar</th><th>Durum</th><th /></tr></thead>
                      <tbody>{g.items.map(instrumentRow)}</tbody>
                    </table>
                    {g.saleId && <div className="group-foot"><NavLink className="text-btn" to={`/satislar/${g.saleId}`}>Sipariş detayını aç <ChevronRight /></NavLink></div>}
                  </div>
                )}
              </div>
            );
          })}
          {!shown.length && <EmptyInline text={searching ? "Aramanıza uygun evrak bulunamadı. Yazımı kontrol edin veya süzgeçleri temizleyin." : "Bu sekmede kıymetli evrak bulunmuyor."} />}
        </section>
      ) : view === "list" && !focusId ? (
        <section className="panel">
          <div className="table-wrap">
            <table className="instrument-table">
              <thead><tr><th>Vade</th><th>Cari</th><th>Evrak</th><th>Seri no · banka</th><th className="num">Tutar</th><th>Durum</th><th /></tr></thead>
              <tbody>
                {shown.map(instrumentRow)}
              </tbody>
            </table>
          </div>
          {!shown.length && <EmptyInline text={searching ? "Aramanıza uygun evrak bulunamadı. Yazımı kontrol edin veya süzgeçleri temizleyin." : "Bu sekmede kıymetli evrak bulunmuyor."} />}
        </section>
      ) : (
      <div className="instrument-list">
        {shown.map((item) => {
          const detail = details[item.id] || {
            issuer: "",
            serialNumber: "",
            bankName: "",
            issueDate: "",
          };
          const incomplete =
            !item.issuer ||
            !item.serialNumber ||
            (item.instrumentType === "CHECK" && !item.bankName);
          const expanded=openId===item.id;
          const discountValue=discounts[item.id];
          const discountDays=discountValue?Math.max(0,Math.ceil((new Date(`${item.dueDate}T12:00:00`).getTime()-new Date(`${discountValue.date}T12:00:00`).getTime())/86400000)):0;
          const discountCut=discountValue?item.amount*discountValue.rate/100*(discountValue.pricingMethod==="ANNUAL"?discountDays/360:1):0;
          const discountNet=Math.max(0,item.amount-discountCut-(discountValue?.commission||0)-(discountValue?.tax||0)-(discountValue?.fee||0));
          const nextStep=incomplete?"Önce çek bilgilerini tamamlayın":item.status==="PLANNED"?"Fiziksel çek elinize geçtiyse teslim alındı olarak işaretleyin":item.status==="IN_PORTFOLIO"?"Çek elinizde: tahsilat, bankaya verme, ciro veya kırdırma işlemini seçin":item.status==="GIVEN_TO_BANK"?"Çek bankada: tahsil edildi veya karşılıksız sonucunu kaydedin":item.status==="ENDORSED"?"Ciro tamamlandı; tutar tedarikçi carisine işlendi, nakit ve maliyet değişmedi":item.discountCompany?"Kırdırma tamamlandı; net nakit ve finansman maliyeti kaydedildi":["COLLECTED","ASSIGNED","CANCELLED"].includes(item.status)?"Bu evrak için işlem tamamlandı":"Evrakın güncel sonucunu kaydedin";
          return (
            <article
              className={`instrument-card ${item.daysToDue < 0 ? "overdue" : ""}`}
              key={item.id}
            >
              <div className="instrument-card-head">
                <span className="doc-icon">
                  <Landmark />
                </span>
                <div>
                  <small>
                    <RecordLink kind="instrument" id={item.id}>{item.number}</RecordLink> · {item.saleNumber ? <RecordLink kind="sale" id={item.saleId}>{item.saleNumber}</RecordLink> : item.legacy ? "Eski dönem evrakı" : "Bağlantı çeki"}
                  </small>
                  <h3><RecordLink kind="customer" id={item.customerId}>{item.customerName}</RecordLink></h3>
                  <p>
                    <span className={`currency-badge ${item.currency.toLowerCase()}`}>{item.currency}</span>
                    {item.instrumentType === "CHECK" ? "Çek" : "Senet"} · <b>{money(item.amount, item.currency)}</b>
                    {item.currency!=="TRY"&&<small className="try-equivalent">TL karşılığı {money(item.tryAmount)}</small>}
                  </p>
                </div>
                <div className="due-box">
                  <small>
                    {item.daysToDue < 0
                      ? `${Math.abs(item.daysToDue)} gün gecikti`
                      : item.daysToDue === 0
                        ? "Bugün vadeli"
                        : `${item.daysToDue} gün kaldı`}
                  </small>
                  <strong>
                    {new Intl.DateTimeFormat("tr-TR", {
                      dateStyle: "medium",
                    }).format(new Date(item.dueDate + "T12:00:00"))}
                  </strong>
                  <Status value={item.discountCompany ? "DISCOUNTED" : item.status} />
                  <button className="instrument-toggle" onClick={()=>setOpenId(expanded?null:item.id)}>{expanded?"Kartı kapat":item.status==="COLLECTED"?"Sonucu gör":"Aç ve devam et"}</button>
                </div>
              </div>
              <div className="instrument-next-step"><span>SIRADAKİ ADIM</span><b>{nextStep}</b></div>
              {!expanded&&incomplete&&<div className="instrument-warning">Evrak bilgileri eksik · işlem için tamamlayın</div>}
              {incomplete && expanded && (
                <div className="detail-editor">
                  <b>Evrak bilgilerini tamamlayın</b>
                  <div>
                    <label><small>{item.instrumentType === "CHECK" ? "Çeki düzenleyen kişi/firma (keşideci)" : "Senedi düzenleyen borçlu"}</small><input
                      placeholder={
                        item.instrumentType === "CHECK" ? "Keşideci" : "Borçlu"
                      }
                      value={detail.issuer}
                      onChange={(e) =>
                        setDetails({
                          ...details,
                          [item.id]: { ...detail, issuer: e.target.value },
                        })
                      }
                    /></label>
                    <label><small>Çekin üzerindeki seri / evrak numarası</small><input
                      placeholder="Seri / evrak no"
                      value={detail.serialNumber}
                      onChange={(e) =>
                        setDetails({
                          ...details,
                          [item.id]: {
                            ...detail,
                            serialNumber: e.target.value,
                          },
                        })
                      }
                    /></label>
                    {item.instrumentType === "CHECK" && (
                      <label><small>Çekin ait olduğu banka</small><input
                        placeholder="Banka"
                        value={detail.bankName}
                        onChange={(e) =>
                          setDetails({
                            ...details,
                            [item.id]: { ...detail, bankName: e.target.value },
                          })
                        }
                      /></label>
                    )}
                    <label><small>Çekin düzenlendiği tarih</small><input
                      type="date"
                      value={detail.issueDate}
                      onChange={(e) =>
                        setDetails({
                          ...details,
                          [item.id]: { ...detail, issueDate: e.target.value },
                        })
                      }
                    /></label>
                    {user.role !== "AUDITOR" && item.canManage!==false && (
                      <button
                        className="mini-btn"
                        onClick={() => saveDetail(item)}
                      >
                        Bilgileri kaydet
                      </button>
                    )}
                  </div>
                </div>
              )}
              {!incomplete && expanded && (
                <div className="instrument-info">
                  <span>
                    <small>
                      {item.instrumentType === "CHECK" ? "Keşideci" : "Borçlu"}
                    </small>
                    <b>{item.issuer}</b>
                  </span>
                  <span>
                    <small>Seri no</small>
                    <b>{item.serialNumber}</b>
                  </span>
                  {item.bankName && (
                    <span>
                      <small>Banka</small>
                      <b>{item.bankName}</b>
                    </span>
                  )}
                  {item.currentHolder && (
                    <span>
                      <small>Güncel hamil</small>
                      <b>{item.currentHolder}</b>
                    </span>
                  )}
                </div>
              )}{" "}
              {expanded && item.status === "COLLECTED" && item.collectionRate && (
                <div className="collection-summary">
                  <span><small>Kayıt / sipariş kuru</small><b>{item.currency === "TRY" ? "1,0000" : item.exchangeRate.toLocaleString("tr-TR", { minimumFractionDigits: 4 })}</b></span>
                  <span><small>Tahsilat tarihi</small><b>{dateOnly(item.collectionDate!)}</b></span>
                  <span><small>Tahsilat kuru</small><b>{item.collectionRate.toLocaleString("tr-TR", { minimumFractionDigits: 4 })}</b></span>
                  <span><small>Tahsil edilen TL</small><b>{money(item.collectedTryAmount || 0)}</b></span>
                  <span className={(item.exchangeDifference || 0) < 0 ? "negative" : "positive"}><small>Kur farkı</small><b>{money(item.exchangeDifference || 0)}</b></span>
                </div>
              )}
              {expanded && item.discountCompany && (
                <div className="collection-summary discount-summary">
                  <span><small>Kırdırılan firma</small><b>{item.discountCompany}</b></span>
                  <span><small>İşlem tarihi</small><b>{dateOnly(item.discountDate!)}</b></span>
                  <span><small>Kırdırma oranı</small><b>%{item.discountRate?.toLocaleString("tr-TR")}</b></span>
                  <span><small>Ek masraf</small><b>{money(item.discountFee||0,item.currency)}</b></span>
                  <span><small>Komisyon</small><b>{money(item.discountCommission||0,item.currency)}</b></span>
                  <span><small>Vergi</small><b>{money(item.discountTax||0,item.currency)}</b></span>
                  <span><small>Rücu</small><b>{item.discountWithRecourse?"Rüculu":"Rücusuz"}</b></span>
                  <span><small>Net ele geçen</small><b>{money(item.discountNetAmount||0,item.currency)}</b></span>
                  <span><small>Toplam finansman maliyeti</small><b>{money(item.discountFinanceCost||0,item.currency)}</b></span>
                  {item.discountWithRecourse&&item.status==="ASSIGNED"&&user.role!=="AUDITOR"&&!isResponsible(user)&&<button className="reject-btn" onClick={()=>move(item,"BOUNCED")}>Rüculu çek ödenmedi — cariyi yeniden aç</button>}
                </div>
              )}
              {expanded && item.endorsementCompany && (
                <div className="collection-summary endorsement-summary">
                  <span><small>Ciro edilen cari</small><b>{item.endorsementCompany}</b></span>
                  <span><small>Ciro tarihi</small><b>{dateOnly(item.endorsementDate!)}</b></span>
                  <span><small>Tedarikçiye işlenen tutar</small><b>{money(item.endorsementAmount||0,item.currency)}</b></span>
                  <span><small>Belge / borç referansı</small><b>{item.endorsementReference||"—"}</b></span>
                  <span><small>Nakit etkisi</small><b>{money(0)}</b></span>
                  <span><small>Finansman maliyeti</small><b>{money(0)}</b></span>
                  {item.status==="ENDORSED"&&user.role!=="AUDITOR"&&!isResponsible(user)&&<button className="mini-btn" onClick={()=>reverseEndorsement(item)}><Undo2/> Ciroyu geri al</button>}
                  {item.status==="ENDORSED"&&user.role!=="AUDITOR"&&!isResponsible(user)&&<button className="reject-btn" onClick={()=>move(item,"BOUNCED")}>Ciro edilen çek karşılıksız çıktı</button>}
                </div>
              )}
              {expanded&&isResponsible(user)&&item.canManage!==false&&!incomplete&&item.status==="PLANNED"&&<button className="collect-btn" onClick={()=>move(item,"IN_PORTFOLIO")}>Fiziksel çeki / senedi teslim aldım</button>}
              {expanded&&isResponsible(user)&&!incomplete&&["IN_PORTFOLIO","GIVEN_TO_BANK"].includes(item.status)&&<div className="collection-editor"><b>Tahsilat bilgisi</b><label><small>Gerçekleşen tarih</small><input type="date" max={istanbulToday()} value={collections[item.id]?.date||""} onChange={e=>setCollections({...collections,[item.id]:{...collections[item.id],date:e.target.value}})}/></label><label><small>Tahsilat kuru</small><input type="number" min="0.0001" step="0.0001" readOnly={item.currency==="TRY"} value={collections[item.id]?.rate||""} onChange={e=>setCollections({...collections,[item.id]:{...collections[item.id],rate:Number(e.target.value)}})}/></label><button className="collect-btn" disabled={!collections[item.id]?.date||!collections[item.id]?.rate} onClick={()=>move(item,"COLLECTED")}>Tahsilatı kaydet</button></div>}
              {expanded && !incomplete && user.role !== "AUDITOR"&&!isResponsible(user) &&
                !["COLLECTED", "CANCELLED", "ENDORSED", "ASSIGNED"].includes(
                  item.status,
                ) && (
                  <>
                  {item.status==="PLANNED"?<div className="receive-check-box"><div><b>Fiziksel çek size teslim edildi mi?</b><span>“Teslim aldım” dediğinizde çek portföye girer ve tutarı müşteri carisinden düşer.</span></div><button className="collect-btn" onClick={()=>move(item,"IN_PORTFOLIO")}><CheckCircle2/>Evet, çeki teslim aldım</button></div>:<div className="instrument-action-choice"><b>Bu çekle şimdi ne yapmak istiyorsunuz?</b><div><button className={activeAction[item.id]==="COLLECT"?"selected":""} onClick={()=>setActiveAction({...activeAction,[item.id]:"COLLECT"})}><CheckCircle2/><span><b>Tahsil edildi</b><small>Para bankaya geçti</small></span></button>{item.instrumentType==="CHECK"&&<button className={activeAction[item.id]==="DISCOUNT"?"selected":""} onClick={()=>setActiveAction({...activeAction,[item.id]:"DISCOUNT"})}><CircleDollarSign/><span><b>Çeki kırdır</b><small>Vadesinden önce nakde çevir</small></span></button>}<button className={activeAction[item.id]==="ENDORSE"?"selected":""} onClick={()=>{setActiveAction({...activeAction,[item.id]:"ENDORSE"});if(!endorsements[item.id])setEndorsements({...endorsements,[item.id]:{counterpartyCustomerId:0,settlementAmount:item.amount,date:istanbulToday(),reference:"",note:""}});}}><ShoppingCart/><span><b>Tedarikçiye ciro et</b><small>Nakit çıkmadan borç kapat</small></span></button><button className={activeAction[item.id]==="OTHER"?"selected":""} onClick={()=>setActiveAction({...activeAction,[item.id]:"OTHER"})}><FileClock/><span><b>Başka işlem</b><small>Bankaya ver, temlik et, karşılıksız</small></span></button></div></div>}
                  {item.status!=="PLANNED"&&activeAction[item.id]==="COLLECT"&&<div className="collection-editor">
                    <b>Tahsilat bilgisi</b>
                    <label><small>Gerçekleşen tarih</small><input type="date" value={collections[item.id]?.date || ""} onChange={(e) => setCollections({...collections,[item.id]:{...collections[item.id],date:e.target.value}})} /></label>
                    <label><small>{item.currency === "TRY" ? "Kur" : `${item.currency} tahsilat kuru`}</small><input type="number" min="0.0001" step="0.0001" readOnly={item.currency === "TRY"} value={collections[item.id]?.rate || ""} onChange={(e) => setCollections({...collections,[item.id]:{...collections[item.id],rate:Number(e.target.value)}})} /></label>
                    <span><small>Tahsilat TL karşılığı</small><b>{money(item.amount * (collections[item.id]?.rate || item.exchangeRate))}</b></span>
                    <button className="collect-btn" disabled={!collections[item.id]?.date || !collections[item.id]?.rate} onClick={() => move(item, "COLLECTED")}><CheckCircle2 />Tahsilatı kaydet</button>
                  </div>}
                  {item.status!=="PLANNED"&&activeAction[item.id]==="OTHER"&&<div className="instrument-actions simple-other-action">
                    <select
                      value={states[item.id] || ""}
                      onChange={(e) =>
                        setStates({ ...states, [item.id]: e.target.value })
                      }
                    >
                      <option value="">İşlem seçin…</option>
                      <option value="GIVEN_TO_BANK">Bankaya tahsile verdim</option>
                      <option value="ASSIGNED">Alacağı başka kuruma devrettim (temlik)</option>
                      <option value="BOUNCED">Çek karşılıksız çıktı</option>
                      <option value="PROTESTED">Senet protesto edildi</option>
                      <option value="RETURNED">Evrakı müşteriye iade ettim</option>
                    </select>
                    {states[item.id] === "ASSIGNED" && (
                      <input
                        placeholder="Devredilen kişi/kurum"
                        value={counterparties[item.id] || ""}
                        onChange={(e) =>
                          setCounterparties({
                            ...counterparties,
                            [item.id]: e.target.value,
                          })
                        }
                      />
                    )}
                    <button className="mini-btn" onClick={() => move(item)}>
                      Seçilen işlemi kaydet
                    </button>
                  </div>}
                  {item.status!=="PLANNED"&&activeAction[item.id]==="ENDORSE"&&<div className="endorsement-editor">
                    <div className="financial-safety-note"><b>Ciro nakit tahsilat değildir</b><small>Tutar seçtiğiniz tedarikçinin carisine işlenir: önce ona olan borcumuz kapanır, borç yoksa veya yetmezse kalan kısım tedarikçide avansımız olur. Müşteri carisi, banka ve ürün maliyeti değişmez.</small></div>
                    <label><small>Çekin verileceği tedarikçi carisi</small><select value={endorsements[item.id]?.counterpartyCustomerId||0} onChange={e=>setEndorsements({...endorsements,[item.id]:{...endorsements[item.id],counterpartyCustomerId:Number(e.target.value)}})}><option value={0}>Tedarikçi seçin…</option>{customers.filter(c=>(c.tags||"").split(",").includes("SUPPLIER")).map(c=><option key={c.id} value={c.id}>{c.name} · {supplierBalanceText(c.balance,v=>money(v))}</option>)}</select></label>
                    <label><small>Tedarikçiye işlenecek tutar ({item.currency})</small><input type="number" min="0.01" max={item.amount} step="0.01" value={endorsements[item.id]?.settlementAmount||""} onChange={e=>setEndorsements({...endorsements,[item.id]:{...endorsements[item.id],settlementAmount:Number(e.target.value)}})}/></label>
                    <label><small>Alış faturası / borç referansı (isteğe bağlı)</small><input placeholder="Örn. AF-2026-184" value={endorsements[item.id]?.reference||""} onChange={e=>setEndorsements({...endorsements,[item.id]:{...endorsements[item.id],reference:e.target.value}})}/></label>
                    <label><small>Ciro tarihi</small><input type="date" value={endorsements[item.id]?.date||""} onChange={e=>setEndorsements({...endorsements,[item.id]:{...endorsements[item.id],date:e.target.value}})}/></label>
                    <label><small>Açıklama (isteğe bağlı)</small><input placeholder="Ciro açıklaması" value={endorsements[item.id]?.note||""} onChange={e=>setEndorsements({...endorsements,[item.id]:{...endorsements[item.id],note:e.target.value}})}/></label>
                    {(()=>{const v=endorsements[item.id];const supplier=customers.find(c=>c.id===v?.counterpartyCustomerId);if(!supplier||!(v?.settlementAmount>0))return null;const impact=endorsementImpact(supplier.balance,v.settlementAmount*item.exchangeRate);return <div className={impact.excess>0?"error-box endorsement-advance-note":"info-note endorsement-advance-note"}>{impact.excess>0?<><b>Tedarikçiye borcumuz {impact.openDebt>0?`yalnızca ${money(impact.openDebt)}`:"görünmüyor"}.</b> {impact.closes>0?`${money(impact.closes)} borç kapanır, `:""}{money(impact.excess)} tedarikçide avansımız olarak kalır. Kaydederken onayınız sorulacak.</>:<><b>{money(impact.closes)} borç kapanır.</b> Kalan borcumuz: {money(-impact.balanceAfter)}.</>}</div>;})()}
                    <div className="endorsement-impact"><span><small>Çek nominali</small><b>{money(item.amount,item.currency)}</b></span><span><small>Nakit etkisi</small><b>{money(0)}</b></span><span><small>Finansman maliyeti</small><b>{money(0)}</b></span></div>
                    <button className="mini-btn" onClick={()=>endorse(item)}>Ciroyu ve cari mahsubu kaydet</button>
                  </div>}
                  {item.status!=="PLANNED"&&item.instrumentType==="CHECK"&&activeAction[item.id]==="DISCOUNT"&&<div className="discount-editor">
                    <div><b>Çeki kırdır / finansmana devret</b><small>Portföydeki bu çeki seçili firmaya devreder. Bu işlem müşterinin carisini ikinci kez düşürmez.</small></div>
                    <label><small>Banka / finansman firması</small><input placeholder="Örn. ABC Faktoring" value={discounts[item.id]?.company||""} onChange={e=>setDiscounts({...discounts,[item.id]:{...discounts[item.id],company:e.target.value}})}/></label>
                    <label><small>Kırdırma oranı (%)</small><input type="number" min="0" max="100" step="0.01" value={discounts[item.id]?.rate||0} onChange={e=>setDiscounts({...discounts,[item.id]:{...discounts[item.id],rate:Number(e.target.value)}})}/></label>
                    <label><small>Oran biçimi</small><select value={discounts[item.id]?.pricingMethod||"ANNUAL"} onChange={e=>setDiscounts({...discounts,[item.id]:{...discounts[item.id],pricingMethod:e.target.value as "DIRECT"|"ANNUAL"}})}><option value="ANNUAL">Yıllık oran × kalan gün / 360</option><option value="DIRECT">Doğrudan toplam oran</option></select></label>
                    <label><small>Komisyon ({item.currency})</small><input type="number" min="0" step="0.01" value={discounts[item.id]?.commission||0} onChange={e=>setDiscounts({...discounts,[item.id]:{...discounts[item.id],commission:Number(e.target.value)}})}/></label>
                    <label><small>Vergi ({item.currency})</small><input type="number" min="0" step="0.01" value={discounts[item.id]?.tax||0} onChange={e=>setDiscounts({...discounts,[item.id]:{...discounts[item.id],tax:Number(e.target.value)}})}/></label>
                    <label><small>Ek masraf ({item.currency})</small><input type="number" min="0" step="0.01" value={discounts[item.id]?.fee||0} onChange={e=>setDiscounts({...discounts,[item.id]:{...discounts[item.id],fee:Number(e.target.value)}})}/></label>
                    <label><small>İşlem tarihi</small><input type="date" value={discounts[item.id]?.date||""} onChange={e=>setDiscounts({...discounts,[item.id]:{...discounts[item.id],date:e.target.value}})}/></label>
                    <label className="recourse-choice"><input type="checkbox" checked={discounts[item.id]?.withRecourse??true} onChange={e=>setDiscounts({...discounts,[item.id]:{...discounts[item.id],withRecourse:e.target.checked}})}/><small>Rüculu (ödenmezse sorumluluk bizde)</small></label>
                    <span><small>Vade günü / iskonto</small><b>{discountDays} gün · {money(discountCut,item.currency)}</b></span>
                    <span><small>Net ele geçecek tutar</small><b>{money(discountNet,item.currency)}</b></span>
                    <button className="mini-btn" onClick={()=>discount(item)}>Çeki kırdır</button>
                  </div>}
                  </>
                )}
            </article>
          );
        })}
        {!shown.length && (
          <section className="panel">
            <EmptyInline text={searching ? "Aramanıza uygun evrak bulunamadı. Yazımı kontrol edin veya süzgeçleri temizleyin." : "Bu sekmede kıymetli evrak bulunmuyor."} />
          </section>
        )}
      </div>
      )}
      </fieldset>
    </>
  );
}

function EDocuments({ user }: { user: User }) {
  type Config = {
    settings: Record<string, string>;
    documentProviders: string[];
    documentDeliveryEnabled?:boolean;
  };
  const [message, setMessage] = useState("");
  const [sourceId, setSourceId] = useState(0);
  const [documentType, setDocumentType] = useState("E_INVOICE");
  const allowed = ["ADMIN", "ACCOUNTING", "SHIPPING", "AUDITOR"].includes(
    user.role,
  );
  const docsResource=useRemoteResource<EDocument[]>(allowed?"/e-documents":null);
  const configResource=useRemoteResource<Config>(allowed?"/configuration":null);
  const salesResource=useRemoteResource<Sale[]>(allowed?"/sales":null);
  const items=docsResource.data||[],config=configResource.data;
  const sales=(salesResource.data||[]).filter(x=>["APPROVED","COMPLETED"].includes(x.status));
  const loading=docsResource.loading||configResource.loading||salesResource.loading;
  const loadError=docsResource.error||configResource.error||salesResource.error;
  const load=()=>{docsResource.reload();configResource.reload();salesResource.reload();};
  const setProvider = async (value: string) => {
    try {
      const result = await api<{ message: string }>(
        "/configuration/edocument.provider",
        { method: "PUT", body: JSON.stringify({ value }) },
      );
      setMessage(result.message);
      load();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  const createDocument = async () => {
    if (!sourceId) return setMessage("Onaylanmış bir sipariş seçin.");
    try {
      const result = await api<{ message: string }>("/e-documents", {
        method: "POST",
        body: JSON.stringify({ documentType, sourceType: "SALE", sourceId }),
      });
      setMessage(result.message);
      load();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  if (!allowed)
    return (
      <Empty
        title="e-Belgeler"
        text="Bu ekran yönetici, muhasebe, sevkiyat ve denetçi rollerine açıktır."
      />
    );
  return (
    <>
      <PageHead
        eyebrow="GİB / ERP ENTEGRASYONU"
        title="e-Belgeler"
        description="Mevcut elektronik belge kayıtlarını ve sağlayıcı ayarını görüntüleyin."
      />
      <p className="info-note" role="status">Bu sürümde sipariş ve sevk formları PDF olarak hazırlanır. Resmî e-Fatura/e-İrsaliye gönderimi teslim kapsamı dışındadır; burada varsa önceki elektronik belge kayıtları görüntülenir. PDF sipariş formu Siparişler, PDF sevk formu Sevkiyatlar ekranındadır.</p>
      <ListLoadStatus loading={loading} error={loadError} onRetry={load}/>
      {message && <Toast text={message} close={() => setMessage("")} />}
      <section className="provider-card">
        <div>
          <FileText />
          <span>
            <b>Gelecekteki entegrasyon tercihi</b>
            <small>Sağlayıcı tercihi kaydedilir; gönderim bağlantısı henüz etkin değildir.</small>
          </span>
        </div>
        <select
          disabled={user.role !== "ADMIN"}
          value={config?.settings["edocument.provider"] || "NOT_CONFIGURED"}
          onChange={(e) => setProvider(e.target.value)}
        >
          {(config?.documentProviders || []).map((p) => (
            <option value={p} key={p}>
              {providerLabel(p)}
            </option>
          ))}
        </select>
      </section>
      {user.role !== "AUDITOR" && (
        <section className="document-create">
          <label className="field">
            <span>Onaylı sipariş</span>
            <select
              value={sourceId}
              onChange={(e) => setSourceId(Number(e.target.value))}
            >
              <option value="">Sipariş seçin…</option>
              {sales.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.number} · {s.customerName} ·{" "}
                  {money(s.grandTotal, s.currency)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Belge türü</span>
            <select
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value)}
            >
              <option value="E_INVOICE">e-Fatura</option>
              <option value="E_ARCHIVE">e-Arşiv Fatura</option>
              <option value="E_DISPATCH">e-İrsaliye</option>
            </select>
            <small className="field-help">{documentType==="E_INVOICE"?"e-Fatura mükellefi kurumsal alıcı için.":documentType==="E_ARCHIVE"?"e-Fatura kullanmayan alıcı için.":"Mal sevkiyatına eşlik eden elektronik irsaliye."}</small>
          </label>
          <button className="primary-btn" disabled={!config?.documentDeliveryEnabled||loading||!sourceId} onClick={createDocument}>
            <Plus />
            Belge talebi oluştur
          </button>
        </section>
      )}
      <section className="panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Belge türü</th>
                <th>Kaynak</th>
                <th>Sağlayıcı</th>
                <th>Belge no / UUID</th>
                <th>Durum</th>
              </tr>
            </thead>
            <tbody>
              {items.map((d) => (
                <tr key={d.id}>
                  <td>
                    <b>{documentTypeLabel(d.documentType)}</b>
                    <small>{formatDate(d.createdAt)}</small>
                  </td>
                  <td>{user.permissions?.includes(d.sourceType==="SALE"?"SALES":"SHIPMENTS") ? <NavLink to={d.sourceType==="SALE"?`/satislar/${d.sourceId}`:`/sevkiyatlar?kayit=${d.sourceId}`}>{d.sourceNumber || `${d.sourceType} #${d.sourceId}`}</NavLink> : d.sourceNumber || `${d.sourceType} #${d.sourceId}`}</td>
                  <td>{providerLabel(d.provider)}</td>
                  <td>
                    {d.documentNumber || "—"}
                    <small>{d.uuid || "Sağlayıcı cevabı bekleniyor"}</small>
                  </td>
                  <td>
                    <Status value={d.status} />
                  </td>
                </tr>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={5}>
                    <EmptyInline text="Henüz e-Belge talebi bulunmuyor." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function UserPermissions({currentUser}:{currentUser:User}){
  type ManagedUser=User&{active:boolean;permissions:string[];mustChangePassword?:boolean;lastLoginAt?:string|null};
  type Response={permissions:string[];users:ManagedUser[]};
const labels:Record<string,{title:string;description:string}>={DASHBOARD:{title:"Ana Sayfa",description:"Günlük özet ve bildirimler"},CUSTOMERS:{title:"Cariler",description:"Müşteri, bayi ve tedarikçi cari kartları"},SALES:{title:"Siparişler",description:"Sipariş listesi ve yeni sipariş"},INSTRUMENTS:{title:"Çek ve Senetler",description:"Çek ve senet işlemleri"},RECEIPTS:{title:"Tahsilatlar",description:"Cari ekstre, vadeler ve alınan ödemeler"},APPROVALS:{title:"Onaylar",description:"Onay, ret ve düzeltme kararları"},SHIPMENTS:{title:"Sevkiyatlar",description:"Sevkiyat planlama ve teslimat"},EDOCUMENTS:{title:"e-Belgeler",description:"e-Fatura, e-Arşiv ve e-İrsaliye"},AUDIT:{title:"İşlem Geçmişi",description:"Değiştirilemez işlem geçmişi"},SECURITY:{title:"Güvenlik",description:"İki aşamalı doğrulama, passkey ve cihazlar"},USER_MANAGEMENT:{title:"Kullanıcı Yetkileri",description:"Kullanıcı ekran erişimlerini yönetme"}};
  const guard=useUnsavedChanges();
  const selectedRef=useRef(0);const readRequest=useRef(0);const mutationLock=useRef(false);
  const [data,setData]=useState<Response|null>(null);const [selectedId,setSelectedId]=useState(0);const [draft,setDraft]=useState<string[]>([]);const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(true);const [loadError,setLoadError]=useState("");const [busy,setBusy]=useState(false);
  const [mode,setMode]=useState<"permissions"|"edit"|"password"|"create">("permissions");
  const load=useCallback(async(preferId?:number)=>{
    const request=++readRequest.current;
    try{const result=await api<Response>("/admin/users");if(request!==readRequest.current)return;
      setData(result);const wanted=preferId??selectedRef.current;const id=result.users.some(user=>user.id===wanted)?wanted:result.users.find(user=>user.role!=="ADMIN")?.id||result.users[0]?.id||0;
      selectedRef.current=id;setSelectedId(id);setDraft(result.users.find(user=>user.id===id)?.permissions||[]);setLoadError("");
    }catch(error){if(request===readRequest.current)setLoadError(error instanceof Error?error.message:"Kullanıcılar yüklenemedi.");}
    finally{if(request===readRequest.current)setLoading(false);}
  },[]);
  useEffect(()=>{let cancelled=false;const requests=readRequest;void Promise.resolve().then(()=>{if(!cancelled&&currentUser.role==="ADMIN")return load();});return()=>{cancelled=true;requests.current++;};},[currentUser.role,load]);
  const discard=()=>{if(mutationLock.current||loading)return false;if(guard.dirty&&!window.confirm("Kaydedilmemiş kullanıcı değişiklikleri silinsin mi?"))return false;guard.allowLeave();return true;};
  const refresh=()=>{if(!discard())return;setLoading(true);setLoadError("");void load();};
  if(currentUser.role!=="ADMIN")return <Empty title="Kullanıcılar" text="Bu ekran yalnızca yöneticilere açıktır."/>;
  if(!data||loadError)return <><PageHead title="Kullanıcılar ve yetkiler" description="Kullanıcı hesapları ve ekran erişimleri."/><ListLoadStatus loading={loading} error={loadError} onRetry={()=>{setLoading(true);setLoadError("");void load();}}/></>;
  const selected=data.users.find(user=>user.id===selectedId);const isAdmin=selected?.role==="ADMIN";
  const selectUser=(id:number)=>{if(!discard())return;selectedRef.current=id;setSelectedId(id);setDraft(data.users.find(user=>user.id===id)?.permissions||[]);setMessage("");setMode("permissions");};
  const changeMode=(next:typeof mode)=>{if(!discard())return;setDraft(data.users.find(user=>user.id===selectedId)?.permissions||[]);setMode(next);setMessage("");};
  const toggle=(key:string)=>{if(mutationLock.current||loading)return;guard.markDirty();setDraft(current=>current.includes(key)?current.filter(value=>value!==key):[...current,key]);};
  const childBusy=(value:boolean)=>{mutationLock.current=value;setBusy(value);};
  const save=async()=>{
    if(!selected||isAdmin||mutationLock.current||loading)return;
    mutationLock.current=true;setBusy(true);const targetId=selected.id;const permissions=[...draft];
    try{const result=await api<{message:string;permissions:string[]}>(`/admin/users/${targetId}/permissions`,{method:"PUT",body:JSON.stringify({permissions})});
      setMessage(result.message);setData(current=>current?{...current,users:current.users.map(user=>user.id===targetId?{...user,permissions:result.permissions}:user)}:current);setDraft(result.permissions);guard.allowLeave();
    }catch(error){setMessage(error instanceof Error?error.message:"Yetkiler kaydedilemedi.");}
    finally{mutationLock.current=false;setBusy(false);}
  };
  const done=(text:string,id?:number)=>{guard.allowLeave();setMessage(text);setMode("permissions");setLoading(true);setLoadError("");void load(id);};
  const initials=(name:string)=>name.split(" ").filter(Boolean).map(x=>x[0]).join("").slice(0,2).toLocaleUpperCase("tr");
  const activeCount=data.users.filter(u=>u.active).length;
  return <><UnsavedChangesDialog guard={guard}/><PageHead eyebrow="YÖNETİM" title="Kullanıcılar ve yetkiler" description="Çalışanlar için hesap açın, bilgilerini güncelleyin ve görebilecekleri ekranları belirleyin." action={<button className="primary-btn" disabled={busy||loading} onClick={()=>changeMode("create")}><Plus/>Yeni kullanıcı</button>}/>
    <ScreenGuide title="Çalışan hesaplarını buradan yönetin." steps={["Yeni çalışan için Yeni kullanıcı ile hesap açın; geçici parolayı kendisine iletin.","Soldan çalışanı seçip bilgilerini düzenleyin, gerekirse pasife alın veya geçici parola verin.","Kullanması gereken ekranları işaretleyip yetkileri kaydedin."]} note="Geçici parolayla giren kullanıcıdan ilk girişte kendi parolasını belirlemesi istenir. Ayrılan çalışanı silmek yerine pasife alın; geçmiş kayıtlarda adı korunur."/>
    <ListLoadStatus loading={loading} error={loadError} onRetry={refresh}/>
    {message&&<Toast text={message} close={()=>setMessage("")}/>}
    <div className="permission-layout"><section className="panel permission-users"><PanelTitle title={`Kullanıcılar (${activeCount} aktif)`}/><button type="button" className="mini-btn" disabled={busy||loading} onClick={refresh}>Listeyi yenile</button><div>{data.users.map(user=><button className={`${selectedId===user.id&&mode!=="create"?"selected":""} ${user.active?"":"inactive-user"}`} disabled={busy||loading} onClick={()=>selectUser(user.id)} key={user.id}><span className="avatar">{initials(user.name)}</span><span><b>{user.name}{user.id===currentUser.id&&<i className="you-badge">Siz</i>}</b><small>{roleLabels[user.role]} · {user.email}</small>{(!user.active||user.mustChangePassword)&&<small className="user-flags">{!user.active&&<em className="flag-off">Pasif</em>}{user.mustChangePassword&&<em className="flag-wait">İlk giriş / parola bekliyor</em>}</small>}</span><em>{user.role==="ADMIN"?"Tümü":`${user.permissions.length} ekran`}</em></button>)}</div></section>
    <section className="panel permission-editor" onChange={guard.markDirty}><fieldset disabled={busy||loading} className="permission-fields" aria-label="Kullanıcı ayarları">
      {mode==="create"?<UserForm currentUserId={currentUser.id} onSaved={done} onBusyChange={childBusy} onCancel={()=>changeMode("permissions")}/>
      :!selected?<EmptyInline text="Soldan bir kullanıcı seçin."/>
      :<>
        <div className="user-head">
          <span className="avatar large">{initials(selected.name)}</span>
          <div><span className="eyebrow">{roleLabels[selected.role].toLocaleUpperCase("tr")}{selected.active?"":" · PASİF"}</span><h2>{selected.name}</h2><p>{selected.email} · {selected.lastLoginAt?`son giriş ${formatDate(selected.lastLoginAt)}`:"henüz giriş yapmadı"}</p></div>
          <div className="head-actions"><button className="mini-btn" onClick={()=>changeMode(mode==="edit"?"permissions":"edit")}><Pencil/>Bilgileri düzenle</button>{selected.id!==currentUser.id&&<button className="mini-btn" onClick={()=>changeMode(mode==="password"?"permissions":"password")}><ShieldCheck/>Geçici parola ver</button>}</div>
        </div>
        {mode==="edit"&&<UserForm key={selected.id} initial={selected} currentUserId={currentUser.id} onSaved={done} onBusyChange={childBusy} onCancel={()=>changeMode("permissions")}/>}
        {mode==="password"&&<TemporaryPasswordForm key={selected.id} user={selected} onDone={done} onBusyChange={childBusy} onCancel={()=>changeMode("permissions")}/>}
        {selected.id===currentUser.id&&mode==="permissions"&&<p className="info-note">Kendi parolanızı <NavLink to="/guvenlik">Güvenlik</NavLink> ekranından değiştirebilirsiniz.</p>}
        {mode==="permissions"&&<>
        <div className="permission-head"><div><span className="eyebrow">ERİŞİM AYARLARI</span><h2>Görebileceği ekranlar</h2><p>{isAdmin?"Yönetici hesapları güvenlik nedeniyle bütün ekranlara erişir.":"İşaretlenen ekranlar kullanıcının sol menüsünde görünür. Sorumluluk profili olan hesaplarda ekranlar profil tarafından belirlenir; profili Kullanıcı bilgileri üzerinden değiştirebilirsiniz."}</p></div><button className="primary-btn" disabled={isAdmin||!!selected&&isResponsible(selected)} onClick={save}>Yetkileri kaydet</button></div><div className="permission-grid">{data.permissions.map(key=>{const meta=labels[key]||{title:key,description:""};const checked=isAdmin||draft.includes(key);return <label className={checked?"checked":""} key={key}><input type="checkbox" checked={checked} disabled={isAdmin||!!selected&&isResponsible(selected)} onChange={()=>toggle(key)}/><span><b>{meta.title}</b><small>{meta.description}</small></span><CheckCircle2/></label>})}</div><div className="permission-note"><ShieldCheck/><span><b>Sunucu koruması etkin</b><small>Menüde gizlenen bir ekrana adres yazarak veya doğrudan API isteğiyle erişilemez. Rolün izin vermediği işlem, ekran seçilmiş olsa bile açılamaz.</small></span></div>
        </>}
      </>}
    </fieldset></section></div></>;
}

function SecuritySettings() {
  type Device = {
    id: number;
    deviceName: string;
    ipAddress: string;
    userAgent: string;
    lastSeenAt: string;
    expiresAt: string;
  };
  const {data:deviceData,error:deviceError,loading:devicesLoading,reload:load}=useRemoteResource<Device[]>("/auth/devices");
  const devices=deviceData||[];
  const [message, setMessage] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const setup2fa = async () => {
    try {
      const result = await api<{ secret: string }>("/auth/2fa/setup", {
        method: "POST",
      });
      setSecret(result.secret);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  const enable2fa = async () => {
    try {
      const result = await api<{ message: string }>("/auth/2fa/enable", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      setMessage(result.message);
      setSecret("");
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  const registerPasskey = async () => {
    try {
      const options = await api<
        Parameters<typeof startRegistration>[0]["optionsJSON"]
      >("/auth/passkey/register/options", { method: "POST" });
      const response = await startRegistration({ optionsJSON: options });
      const result = await api<{ message: string }>(
        "/auth/passkey/register/verify",
        {
          method: "POST",
          body: JSON.stringify({ ...response, deviceName: navigator.platform }),
        },
      );
      setMessage(result.message);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  const revoke = async (id: number) => {
    try{await api(`/auth/devices/${id}`, {method:"DELETE"});setMessage("Cihaz oturumu kapatıldı.");load();}
    catch(error){setMessage(error instanceof Error?error.message:"Oturum kapatılamadı.");}
  };
  return (
    <>
      <PageHead
        eyebrow="HESAP"
        title="Güvenlik ve cihazlar"
        description="Parolanızı, iki aşamalı doğrulamayı, passkey'i ve açık oturumlarınızı yönetin."
      />
      <ScreenGuide title="Hesabınızı iki basit adımla koruyun." steps={["Yöneticinin verdiği geçici parolayı kendi parolanızla değiştirin.","İki aşamalı doğrulamayı kurun; desteklenen cihazlarda passkey ekleyin.","Tanımadığınız açık cihaz oturumlarını kapatın."]}/>
      {message && <Toast text={message} close={() => setMessage("")} />}
      <section className="panel security-password">
        <div><span className="eyebrow">PAROLA</span><h2>Parolamı değiştir</h2><p>Değiştirdiğinizde diğer cihazlardaki oturumlarınız kapatılır; bu cihazda oturumunuz açık kalır.</p></div>
        <PasswordChangeForm onDone={(text) => { setMessage(text); load(); }} />
      </section>
      <div className="security-grid">
        <section className="panel security-card">
          <ShieldCheck />
          <h2>İki aşamalı doğrulama</h2>
          <p>
            Authenticator uygulamasındaki tek kullanımlık kodla hesabınızı
            koruyun.
          </p>
          {!secret ? (
            <button className="primary-btn" onClick={setup2fa}>
              Kurulumu başlat
            </button>
          ) : (
            <>
              <div className="secret-box">
                <small>Authenticator uygulamasına girilecek anahtar</small>
                <code>{secret}</code>
              </div>
              <label className="field">
                <span>6 haneli doğrulama kodu</span>
                <input
                  value={code}
                  maxLength={6}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              </label>
              <button className="primary-btn" onClick={enable2fa}>
                Doğrula ve etkinleştir
              </button>
            </>
          )}
        </section>
        <section className="panel security-card">
          <Landmark />
          <h2>Passkey</h2>
          <p>
            Windows Hello, parmak izi veya cihaz PIN'iyle parolasız giriş yapın.
          </p>
          <button className="primary-btn" onClick={registerPasskey}>
            Bu cihazda passkey oluştur
          </button>
          <small>
            Canlı ortamda HTTPS ve kurumsal alan adına bağlı çalışır.
          </small>
        </section>
      </div>
      <section className="panel">
        <PanelTitle title="Açık cihaz oturumları" />
        <ListLoadStatus loading={devicesLoading} error={deviceError} onRetry={load}/>
        {!devicesLoading&&!deviceError&&!devices.length&&<p className="info-note">Açık cihaz oturumu yok.</p>}
        <div className="device-list">
          {devices.map((d) => (
            <div key={d.id}>
              <div className="avatar">
                <ShieldCheck />
              </div>
              <span>
                <b>{d.deviceName}</b>
                <small>
                  {d.ipAddress} · Son kullanım {formatDate(d.lastSeenAt)}
                </small>
              </span>
              <button className="reject-btn" onClick={() => revoke(d.id)}>
                Oturumu kapat
              </button>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function AuditLogs({user}:{user:User}) {
  type AuditLog={changeReason?:string|null;changeConfirmed?:number;id:number;action:string;entityType:string;entityId:string;correlationId:string;createdAt:string;actor:string|null;actorEmail:string|null;actorEmailSource:"RECORDED"|"CURRENT"|"NONE";target?:string|null};
  const [params,setParams]=useSearchParams();
  const exportLock=useRef(false);const [exporting,setExporting]=useState(false);const [exportError,setExportError]=useState("");
  const allowed=["ADMIN","AUDITOR"].includes(user.role)&&(user.role==="ADMIN"||!!user.permissions?.includes("AUDIT"));
  const requestParams=new URLSearchParams(params);requestParams.set("withMeta","true");
  const {data,error,loading,reload}=useRemoteResource<{items:AuditLog[];total:number;page:number;pageSize:number}>(allowed?"/audit-logs?"+requestParams.toString():null);
  const logs=data?.items||[];
  const update=(name:string,value:string)=>{const next=new URLSearchParams(params);if(value)next.set(name,value);else next.delete(name);if(name!=="page")next.delete("page");setParams(next);};
  const exportHistory=async()=>{
    if(exportLock.current)return;exportLock.current=true;setExporting(true);setExportError("");
    try{const filters=new URLSearchParams(params);filters.delete('page');filters.delete('withMeta');filters.set('format','CSV');const blob=await apiFile('/audit-logs?'+filters.toString());const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download='celmak-islem-gecmisi.csv';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    catch(error){setExportError(error instanceof Error?error.message:'İşlem geçmişi indirilemedi.');}finally{exportLock.current=false;setExporting(false);}
  };
  if(!allowed)return <Empty title="Erişim yok" text="İşlem geçmişi yalnızca yetkili yönetici ve denetçilere açıktır."/>;
  return <>
    <PageHead eyebrow="GÜVENLİK" title="İşlem geçmişi" description="Kim, neyi, ne zaman yaptı? Geçmiş kayıtları arayın ve ilgili işleme ulaşın."/>
    <section className="panel no-print">
      <form className="toolbar" onSubmit={event=>{event.preventDefault();update("search",String(new FormData(event.currentTarget).get("search")||"").trim());}}>
        <input key={params.get("search")||""} name="search" maxLength={100} defaultValue={params.get("search")||""} aria-label="İşlem geçmişinde ara" placeholder="Ad, e-posta, işlem kodu, kayıt veya takip no"/>
        <button className="mini-btn">Ara</button><button type="button" className="mini-btn" onClick={()=>setParams(clearBusinessFilters(params.toString()))}>Tüm geçmiş</button><button type="button" className="mini-btn" onClick={reload}>Yenile</button><button type="button" className="mini-btn" disabled={exporting||loading||!data?.total} onClick={exportHistory}>{exporting?"Hazırlanıyor…":"Filtredeki tüm geçmişi CSV indir"}</button>
      </form>
      <div className="form-grid"><label className="field"><span>Başlangıç · Türkiye saati</span><input type="date" value={params.get("from")||""} onChange={event=>update("from",event.target.value)}/></label><label className="field"><span>Bitiş · Türkiye saati</span><input type="date" value={params.get("to")||""} onChange={event=>update("to",event.target.value)}/></label></div>
    </section>
    <ListLoadStatus loading={loading} error={error} onRetry={reload}/>
    {data&&<p className="info-note">{data.total} kayıt · Sayfa {data.page} / {Math.max(1,Math.ceil(data.total/data.pageSize))}. En yeni işlemler üsttedir.</p>}
    {exportError&&<div className="error-box" role="alert">{exportError}</div>}
    <p className="info-note">Yeni işlemlerde işlem anındaki e-posta korunur. Eski kayıtlarda adresin yanındaki “güncel hesap” ibaresi, e-postanın işlem tarihinde kaydedilmediğini belirtir.</p>
    <section className="panel"><div className="audit-list">{logs.map(log=>{
      const target=log.target;
      return <div key={log.id}><span className="audit-dot"/><div><b>{actionLabel(log.action)}</b>{log.changeReason&&<p><strong>Gerekçe:</strong> {log.changeReason}{!!log.changeConfirmed&&<small> · Kullanıcı onayı alındı</small>}</p>}<p>{log.actor||"Sistem"}{log.actorEmail&&<small className="audit-email">{log.actorEmail}{log.actorEmailSource==="CURRENT"&&" (güncel hesap)"}</small>} · {target?<NavLink to={target}>{auditEntityLabel(log.entityType)} #{log.entityId}</NavLink>:`${auditEntityLabel(log.entityType)} #${log.entityId}`}</p></div><code title={log.correlationId}>{log.correlationId.slice(0,8)}</code><time>{formatDate(log.createdAt)}</time></div>;
    })}{!loading&&!error&&!logs.length&&<EmptyInline text="Bu filtrelere uygun işlem kaydı bulunamadı."/>}</div></section>
    {data&&<nav className="catalog-pager no-print" aria-label="İşlem geçmişi sayfaları"><button type="button" className="mini-btn" disabled={data.page<=1} onClick={()=>update("page",String(data.page-1))}>Önceki</button><span>{data.page} / {Math.max(1,Math.ceil(data.total/data.pageSize))}</span><button type="button" className="mini-btn" disabled={data.page*data.pageSize>=data.total} onClick={()=>update("page",String(data.page+1))}>Sonraki</button></nav>}
  </>;
}

function Status({ value,label }: { value: string;label?:string }) {
  return (
    <span className={`status ${value.toLowerCase()}`}>
      <i />
      {label||statusLabels[value] || value}
    </span>
  );
}
function Toast({ text, close }: { text: string; close: () => void }) {
  return (
    <div className="toast" role="status" aria-live="polite">
      <StatusInfo />
      <span>{text}</span>
      <button onClick={close}>
        <X />
      </button>
    </div>
  );
}
function Empty({ title, text }: { title: string; text: string }) {
  return (
    <>
      <PageHead title={title} description={text} />
      <section className="panel empty">
        <Boxes />
        <h2>{title}</h2>
        <p>{text}</p>
      </section>
    </>
  );
}
function EmptyInline({ text }: { text: string }) {
  return (
    <div className="empty-inline">
      <Boxes />
      <span>{text}</span>
    </div>
  );
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  }).format(new Date(value.replace(" ", "T") + "Z"));
}
function providerLabel(v: string) {
  return (
    (
      {
        NOT_CONFIGURED: "Yapılandırılmadı",
        LOGO: "Logo",
        MIKRO: "Mikro",
        NETSIS: "Netsis",
        PRIVATE_INTEGRATOR: "Özel entegratör",
        GIB_PORTAL_EXPORT: "GİB Portal dışa aktarım",
      } as Record<string, string>
    )[v] || v
  );
}
function documentTypeLabel(v: string) {
  return (
    (
      {
        E_INVOICE: "e-Fatura",
        E_ARCHIVE: "e-Arşiv Fatura",
        E_DISPATCH: "e-İrsaliye",
      } as Record<string, string>
    )[v] || v
  );
}
function paymentTypeLabel(v: string) {
  return ({ ...paymentMethodLabels, CHECK: "Çek" } as Record<string, string>)[v] || v;
}
function dateOnly(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium" }).format(
    new Date(`${value}T12:00:00`),
  );
}

export default App;
