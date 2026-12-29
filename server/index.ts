import {applyDomesticPartsAccountPolicy} from './database.ts';
import {allocateAccountExcess,receiptAllocation} from '../src/paymentAllocation.ts';
import {quoteOrderChanges} from '../src/quoteOrder.ts';
import {changeFields} from '../src/changePresentation.ts';
import {changeContext} from './changeContext.ts';
import {enforceMarketAccess,marketNotificationSql} from './marketAccess.ts';
import {marketAccessOf,knownAccountMarket,type MarketAccess} from '../src/marketAccess.ts';
import {snapshotTrailer,trailerKey,trailerInput,type TrailerInput} from '../src/trailerConfigurations.ts';
import {trailerSchema} from './trailerConfigurations.ts';
import {foreignRowEnglish,foreignMethodOf,foreignRowIssues,foreignMethods} from '../src/foreignPayments.ts';
import {registerForeignCollection} from './foreignCollection.ts';
import {registerExportDocuments} from './exportDocuments.ts';
import {registerProductTechnical} from './productTechnical.ts';
import {companies} from '../src/companies.ts';
import {registerQuotes,quoteSource,completeQuote} from './quotes.ts';
import {currentCompany,companyBalanceSql} from './companyContext.ts';
import {companyMiddleware} from './companyMiddleware.ts';
import {foreignTermsSchema,validateForeignPlan} from './foreignPayments.ts';
import {registerAgroReport} from './agroReport.ts';
import {supervisesApprovals} from './approvalAccess.ts';
import {realDataOnly,visibleNotificationSql} from "./realDataOnly.ts";
import {saleFinancialSummary} from "./saleFinancialSummary.ts";
import {enforceResponsibility,isResponsible,canManageLinkedSale,permittedRecordTarget,responsibleOperation,responsibleCustomerSql,responsibleSaleSql} from "./responsibility.ts";
import {marketScope,orderScope} from "./businessScope.ts";
import { registerPartsCatalog } from "./partsCatalog.ts";
import { importForeignCustomers } from "./foreignCustomerImport.ts";
import { buyerCustomerSql } from "./customerRoles.ts";
import { duplicateCheck } from "./checkIdentity.ts";
import { parseTcmbRates, latestExchangeRates } from "./exchangeRates.ts";
import { auditRecordLink } from "./recordNavigation.ts";
import { notificationFeed } from "./notifications.ts";
import { orderSortSql } from "../src/orderSorting.ts";
import { shipmentQuantityGroups } from "./shipmentQuantities.ts";
import { registerWorkspace } from "./workspace.ts";
import { customerAccountTransactions } from "./customerAccount.ts";
import { canReadCustomerHistory } from "../src/customerFinance.ts";
import { normalizeSearch } from "../src/search.ts";
import { remainingQuantity } from "./quantities.ts";
import { makeCsv, type CsvCell } from "../src/csv.ts";
import { accountActivity } from "./accountActivity.ts";
import {
  applySchema as purchasingApplySchema,
  applySupplierPlan,
  buildSupplierPlan,
  fetchPurchasingSuppliers,
  PurchasingApiError,
  purchasingConfig,
  summarize,
} from "./purchasingSuppliers.ts";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { audit, db, migrate, seed, transaction } from "./database.ts";

migrate();
seed();
applyDomesticPartsAccountPolicy();

export const app = express();
const webOrigins = (process.env.WEB_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((value) => value.trim().replace(/\/$/, ""))
  .filter(Boolean);
app.set("trust proxy", 1);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || webOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Bu kaynaktan erişime izin verilmiyor."));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", database: "sqlite" });
});

const sessionCookie = (token: string, maxAge = 43200) => {
  const crossOrigin = process.env.CROSS_ORIGIN_COOKIES === "true";
  const secure = process.env.NODE_ENV === "production" || crossOrigin;
  return [
    `celmak_session=${token}`,
    "HttpOnly",
    `SameSite=${crossOrigin ? "None" : "Lax"}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
};

const saleCustomerName = (saleId: number) =>
  (db.prepare("SELECT c.name FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=?").get(saleId) as { name: string } | undefined)?.name || "";
const moneyText = (value: number, currency = "TRY") =>
  `${value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency === "TRY" ? "TL" : currency}`;

/** Uygulama içi bildirim yazar; kullanıcı üst çubuktaki bildirim zilinde görür. */
function notifyUser(userId: number, title: string, message: string, link: string, approvalId: number | null = null) {
  db.prepare("INSERT INTO notifications (user_id,title,message,link,approval_id) VALUES (?,?,?,?,?)").run(userId, title, message, link, approvalId);
}

function postLedger(input: {
  customerId: number;
  type: string;
  date: string;
  description: string;
  debit?: number;
  credit?: number;
  currency: string;
  foreignAmount: number;
  rate: number;
  sourceType: string;
  sourceId: number;
  actorId: number;
  reversalOfId?: number;
}) {
  const debit=Number((input.debit||0).toFixed(2));
  const credit=Number((input.credit||0).toFixed(2));
  if(!Number.isFinite(debit)||!Number.isFinite(credit)||debit<0||credit<0||debit>1e12||credit>1e12)throw new Error("Cari hareket tutarı geçersiz veya işlem sınırını aşıyor.");
  const result = db
    .prepare(
      `INSERT OR IGNORE INTO account_transactions (company,customer_id,transaction_type,transaction_date,description,debit,credit,currency,foreign_amount,exchange_rate,source_type,source_id,reversal_of_id,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      input.customerId,
      input.type,
      input.date,
      input.description,
      debit,
      credit,
      input.currency,
      input.foreignAmount,
      input.rate,
      input.sourceType,
      input.sourceId,
      input.reversalOfId || null,
      input.actorId,
    );
  if (Number(result.changes) > 0&&currentCompany()==='CELMAK')
    db.prepare("UPDATE customers SET balance=ROUND(balance+?-?,2) WHERE id=?").run(
      debit,
      credit,
      input.customerId,
    );
  return Number(result.lastInsertRowid);
}

function linkedAccountTransactions(customerId:number,req:Request){
  return customerAccountTransactions(db,customerId).map(t=>({...t,target:permittedRecordTarget(req.user,auditRecordLink(String(t.sourceType).toLowerCase(),t.sourceId,req.user.permissions))}));
}

function mutationKey(req: Request, scope: string, input: unknown) {
  const id=req.header("Idempotency-Key");
  if(!id)return null;
  if(!z.string().uuid().safeParse(id).success)throw new Error("İşlem anahtarı geçersiz.");
  return {key:`${currentCompany()}:${scope}:${id}`,hash:createHash("sha256").update(JSON.stringify(input)).digest("hex")};
}
function previousMutation(req: Request, token: {key:string;hash:string}|null) {
  if(!token)return null;
  const row=db.prepare("SELECT actor_id,payload_hash,response_json FROM mutation_requests WHERE request_key=?").get(token.key) as {actor_id:number;payload_hash:string;response_json:string}|undefined;
  if(!row)return null;
  if(row.actor_id!==req.user.id||row.payload_hash!==token.hash)throw new Error("Bu işlem anahtarı farklı bir kayıt için kullanılmış. Sayfayı yenileyip kayıtları kontrol edin.");
  return JSON.parse(row.response_json);
}
function rememberMutation(req: Request, token:{key:string;hash:string}|null, result:unknown) {
  if(token)db.prepare("INSERT INTO mutation_requests (request_key,actor_id,payload_hash,response_json) VALUES (?,?,?,?)").run(token.key,req.user.id,token.hash,JSON.stringify(result));
}

type AppUser = {
  id: number;
  name: string;
  role: "ADMIN" | "SALES" | "ACCOUNTING" | "SHIPPING" | "AUDITOR";
  email: string;
  marketAccess?:MarketAccess;
  responsibilityScope?: "ALL"|"FOREIGN"|"SPARE_PART";
  permissions:string[];
  /** 1 ise kullanıcı yöneticinin verdiği geçici parolayı henüz değiştirmedi. */
  mustChangePassword?: number;
};
const permissionKeys=["DASHBOARD","CUSTOMERS","SALES","INSTRUMENTS","RECEIPTS","APPROVALS","SHIPMENTS","EDOCUMENTS","AUDIT","SECURITY","USER_MANAGEMENT"] as const;
type PermissionKey=(typeof permissionKeys)[number];
const roleDefaults:Record<AppUser["role"],PermissionKey[]>={
  ADMIN:[...permissionKeys],
  SALES:["DASHBOARD","CUSTOMERS","SALES","SECURITY"],
  ACCOUNTING:["DASHBOARD","CUSTOMERS","INSTRUMENTS","RECEIPTS","EDOCUMENTS","SECURITY"],
  SHIPPING:["DASHBOARD","CUSTOMERS","SHIPMENTS","EDOCUMENTS","SECURITY"],
  AUDITOR:["DASHBOARD","CUSTOMERS","SALES","INSTRUMENTS","RECEIPTS","APPROVALS","SHIPMENTS","EDOCUMENTS","AUDIT","SECURITY"],
};
function permissionsFor(user:{id:number;role:AppUser["role"]}){if(user.role==="ADMIN")return [...permissionKeys];const profile=db.prepare("SELECT permissions_configured configured,responsibility_scope scope FROM users WHERE id=?").get(user.id) as {configured:number;scope:string};if(profile.scope!=="ALL")return ["DASHBOARD","CUSTOMERS","SALES","RECEIPTS","SHIPMENTS","INSTRUMENTS","SECURITY"];const configured=profile.configured;const rows=db.prepare("SELECT permission FROM user_permissions WHERE user_id=?").all(user.id) as {permission:string}[];return configured?rows.map(x=>x.permission):roleDefaults[user.role]}
declare global {
  namespace Express {
    interface Request {
      user: AppUser;
      correlationId: string;
    }
  }
}

app.use((req, res, next) => {
  req.correlationId = randomUUID();
  res.setHeader("x-correlation-id", req.correlationId);
  next();
});

const passwordValid = (password: string, stored: string) => {
  const [salt, hash] = stored.split(":");
  return Boolean(
    salt &&
    hash &&
    /^[a-f0-9]{128}$/i.test(hash) &&
    timingSafeEqual(Buffer.from(hash, "hex"), scryptSync(password, salt, 64)),
  );
};
/** Türkiye saatine göre bugünün tarihi (YYYY-AA-GG); UTC gece yarısı farkını önler. */
const istanbulToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const hashPassword = (password: string) => {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
};
const passwordRule = z.string().min(10, "Parola en az 10 karakter olmalıdır.").max(200);
const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const cookieToken = (req: Request) =>
  req.headers.cookie
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith("celmak_session="))
    ?.slice("celmak_session=".length);
const b32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32encode = (buffer: Buffer) => {
  let bits = "";
  for (const byte of buffer) bits += byte.toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i < bits.length; i += 5)
    out += b32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return out;
};
const b32decode = (value: string) => {
  let bits = "";
  for (const char of value.toUpperCase())
    bits += b32.indexOf(char).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
};
const verifyTotp = (secret: string, code: string) => {
  const step = Math.floor(Date.now() / 30000);
  for (let offset = -1; offset <= 1; offset++) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step + offset));
    const h = createHmac("sha1", b32decode(secret)).update(counter).digest();
    const p = h[h.length - 1] & 15;
    const n =
      (((h[p] & 127) << 24) |
        ((h[p + 1] & 255) << 16) |
        ((h[p + 2] & 255) << 8) |
        (h[p + 3] & 255)) %
      1000000;
    if (String(n).padStart(6, "0") === code) return true;
  }
  return false;
};

const authAttempts=new Map<string,{count:number;until:number}>();
app.use("/api/auth",(req,res,next)=>{
  const limits:Record<string,number>={"/login":40,"/forgot-password":5,"/reset-password":10,"/passkey/options":60,"/passkey/verify":60};
  const limit=limits[req.path];if(req.method!=="POST"||!limit)return next();
  const now=Date.now();for(const [key,value] of authAttempts)if(value.until<=now)authAttempts.delete(key);
  const key=`${req.ip}:${req.path}`;const entry=authAttempts.get(key)||{count:0,until:now+15*60*1000};entry.count++;authAttempts.set(key,entry);
  if(entry.count>limit){res.setHeader("Retry-After",Math.ceil((entry.until-now)/1000));return res.status(429).json({message:"Çok fazla deneme yapıldı. Lütfen bir süre sonra tekrar deneyin."});}next();
});

app.post("/api/auth/login", (req, res) => {
  const parsed = z
    .object({
      email: z.string().email(),
      password: z.string().min(8).max(200),
      code: z.string().length(6).optional(),
      deviceName: z.string().max(80).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ message: "Giriş bilgileri geçersiz." });
  const user = db
    .prepare("SELECT * FROM users WHERE email=? AND active=1")
    .get(parsed.data.email) as
    | {
        id: number;
        name: string;
        email: string;
        role: AppUser["role"];
        password_hash: string;
        two_factor_enabled: number;
        totp_secret: string | null;
        must_change_password: number;
      }
    | undefined;
  if (!user || !passwordValid(parsed.data.password, user.password_hash))
    return res.status(401).json({ message: "E-posta veya parola hatalı." });
  if (
    user.two_factor_enabled &&
    (!parsed.data.code ||
      !user.totp_secret ||
      !verifyTotp(user.totp_secret, parsed.data.code))
  )
    return res
      .status(401)
      .json({
        message: parsed.data.code
          ? "Doğrulama kodu hatalı."
          : "İki aşamalı doğrulama kodu gerekli.",
        requiresTwoFactor: true,
      });
  const token = randomBytes(32).toString("base64url");
  db.prepare(
    `INSERT INTO auth_sessions (user_id,token_hash,device_name,ip_address,user_agent,expires_at) VALUES (?,?,?,?,?,datetime('now','+12 hours'))`,
  ).run(
    user.id,
    tokenHash(token),
    parsed.data.deviceName || "Web tarayıcı",
    req.ip ?? null,
    req.header("user-agent") || null,
  );
  res.setHeader(
    "set-cookie",
    sessionCookie(token),
  );
  audit(
    user.id,
    "LOGIN_SUCCESS",
    "auth_session",
    "new",
    null,
    { deviceName: parsed.data.deviceName },
    req.ip,
    req.correlationId,
  );
  res.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    mustChangePassword: Boolean(user.must_change_password),
  });
});

app.post("/api/auth/forgot-password", (req, res) => {
  if(process.env.NODE_ENV==="production")return res.status(503).json({message:"Parola sıfırlama e-posta hizmeti henüz bağlı değil. Yöneticinizden geçici parola isteyin."});
  const email = z.string().email().safeParse(req.body.email);
  if (email.success) {
    const user = db
      .prepare("SELECT id FROM users WHERE email=?")
      .get(email.data) as { id: number } | undefined;
    if (user) {
      const token = randomBytes(24).toString("base64url");
      db.prepare(
        "INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES (?,?,datetime('now','+30 minutes'))",
      ).run(user.id, tokenHash(token));
      console.log(
        `Parola sıfırlama geliştirme bağlantısı: ${webOrigins[0]}/sifre-sifirla?token=${token}`,
      );
    }
  }
  res.json({
    message: "Hesap bulunuyorsa parola sıfırlama bağlantısı gönderildi.",
  });
});

app.post("/api/auth/reset-password", (req, res) => {
  const parsed = z
    .object({ token: z.string().min(20), password: passwordRule })
    .safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ message: "Sıfırlama bilgileri geçersiz." });
  const row = db
    .prepare(
      "SELECT * FROM password_reset_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP AND EXISTS(SELECT 1 FROM users u WHERE u.id=password_reset_tokens.user_id AND u.active=1)",
    )
    .get(tokenHash(parsed.data.token)) as
    { id: number; user_id: number } | undefined;
  if (!row)
    return res
      .status(400)
      .json({ message: "Bağlantı geçersiz veya süresi dolmuş." });
  transaction(() => {
    db.prepare(
      "UPDATE users SET password_hash=?,password_changed_at=CURRENT_TIMESTAMP,must_change_password=0 WHERE id=?",
    ).run(hashPassword(parsed.data.password), row.user_id);
    db.prepare(
      "UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL",
    ).run(row.user_id);
    db.prepare(
      "UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL",
    ).run(row.user_id);
  });
  res.json({
    message: "Parolanız değiştirildi. Yeniden giriş yapabilirsiniz.",
  });
});

const rpID = process.env.WEBAUTHN_RP_ID || "localhost";
const expectedOrigin = process.env.WEBAUTHN_ORIGIN || "http://localhost:3000";
app.post("/api/auth/passkey/options", async (req, res) => {
  const email = z.string().email().safeParse(req.body.email);
  if (!email.success)
    return res.status(400).json({ message: "E-posta geçersiz." });
  const user = db
    .prepare("SELECT id FROM users WHERE email=? AND active=1")
    .get(email.data) as { id: number } | undefined;
  if (!user)
    return res.status(404).json({ message: "Passkey hesabı bulunamadı." });
  const credentials = db
    .prepare(
      "SELECT credential_id id,transports FROM passkey_credentials WHERE user_id=?",
    )
    .all(user.id) as { id: string; transports: string | null }[];
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "preferred",
    allowCredentials: credentials.map((x) => ({
      id: x.id,
      transports: x.transports ? JSON.parse(x.transports) : undefined,
    })),
  });
  db.prepare(
    "INSERT INTO auth_challenges (user_id,challenge,purpose,expires_at) VALUES (?,?,'AUTHENTICATE',datetime('now','+5 minutes'))",
  ).run(user.id, options.challenge);
  res.json(options);
});
app.post("/api/auth/passkey/verify", async (req, res) => {
  const credential = db
    .prepare("SELECT * FROM passkey_credentials WHERE credential_id=?")
    .get(req.body.id) as
    | {
        id: number;
        user_id: number;
        credential_id: string;
        public_key: string;
        counter: number;
        transports: string | null;
      }
    | undefined;
  if (!credential)
    return res.status(400).json({ message: "Passkey bulunamadı." });
  const challenge = db
    .prepare(
      "SELECT * FROM auth_challenges WHERE user_id=? AND purpose='AUTHENTICATE' AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP ORDER BY id DESC LIMIT 1",
    )
    .get(credential.user_id) as { id: number; challenge: string } | undefined;
  if (!challenge)
    return res
      .status(400)
      .json({ message: "Passkey isteğinin süresi dolmuş." });
  try {
    const verification = await verifyAuthenticationResponse({
      response: req.body,
      expectedChallenge: challenge.challenge,
      expectedOrigin,
      expectedRPID: rpID,
      credential: {
        id: credential.credential_id,
        publicKey: new Uint8Array(Buffer.from(credential.public_key, "base64")),
        counter: credential.counter,
        transports: credential.transports
          ? JSON.parse(credential.transports)
          : undefined,
      },
    });
    if (!verification.verified)
      return res.status(401).json({ message: "Passkey doğrulanamadı." });
    const token = randomBytes(32).toString("base64url");
    transaction(() => {
      db.prepare(
        "UPDATE auth_challenges SET used_at=CURRENT_TIMESTAMP WHERE id=?",
      ).run(challenge.id);
      db.prepare(
        "UPDATE passkey_credentials SET counter=?,last_used_at=CURRENT_TIMESTAMP WHERE id=?",
      ).run(verification.authenticationInfo.newCounter, credential.id);
      db.prepare(
        `INSERT INTO auth_sessions (user_id,token_hash,device_name,ip_address,user_agent,expires_at) VALUES (?,?,?,?,?,datetime('now','+12 hours'))`,
      ).run(
        credential.user_id,
        tokenHash(token),
        "Passkey",
        req.ip ?? null,
        req.header("user-agent") || null,
      );
    });
    res.setHeader(
      "set-cookie",
      sessionCookie(token),
    );
    res.json({ verified: true });
  } catch (error) {
    res
      .status(400)
      .json({
        message:
          error instanceof Error ? error.message : "Passkey doğrulama hatası.",
      });
  }
});

app.use("/api", (req, res, next) => {
  const token = cookieToken(req);
  let user: AppUser | undefined;
  if (token) {
    user = db
      .prepare(
        `SELECT u.id,u.name,u.role,u.email,u.must_change_password mustChangePassword,u.responsibility_scope responsibilityScope,u.market_access marketAccess FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>CURRENT_TIMESTAMP AND u.active=1`,
      )
      .get(tokenHash(token)) as AppUser | undefined;
    if (user)
      db.prepare(
        "UPDATE auth_sessions SET last_seen_at=CURRENT_TIMESTAMP WHERE token_hash=?",
      ).run(tokenHash(token));
  }
  if (!user && process.env.NODE_ENV !== "production" && req.header("x-user-id"))
    user = db
      .prepare("SELECT id,name,role,email,must_change_password mustChangePassword,responsibility_scope responsibilityScope,market_access marketAccess FROM users WHERE id=? AND active=1")
      .get(Number(req.header("x-user-id"))) as AppUser | undefined;
  if (!user)
    return res.status(401).json({ message: "Oturum açmanız gerekiyor." });
  const accountMarket=knownAccountMarket(user.email);
  if(user.marketAccess==='ALL'&&accountMarket){db.prepare("UPDATE users SET market_access=? WHERE id=? AND market_access='ALL'").run(accountMarket,user.id);user.marketAccess=accountMarket;}
  user.marketAccess=marketAccessOf(user);
  user.permissions=permissionsFor(user);
  if(user.marketAccess!=='ALL')user.permissions=user.permissions.filter(p=>!['AUDIT','USER_MANAGEMENT'].includes(p));
  req.user = user;
  const allowedWhileChanging = ["/session", "/auth/change-password", "/auth/logout"];
  if (user.mustChangePassword && !allowedWhileChanging.includes(req.path))
    return res.status(403).json({ message: "Devam etmeden önce yöneticinizin verdiği geçici parolayı değiştirin.", mustChangePassword: true });
  next();
});

app.use("/api",(req,_res,next)=>{
 let reason:string|null=null;try{reason=decodeURIComponent(String(req.headers['x-change-reason']||'')).trim().slice(0,500)||null;}catch{/* Invalid optional audit metadata is ignored. */}
 changeContext.run({reason,confirmed:!!reason&&req.headers['x-change-confirmed']==='true'},next);
});
app.use("/api",enforceMarketAccess);

// Test fixtures may exercise historical classification; operational servers are always real-only.
if(process.env.CELMAK_IN_PROCESS_TEST!=="true")app.use("/api",realDataOnly(db));

// Kullanıcının kendi parolasını değiştirmesi (geçici parola sonrası zorunlu).
app.post("/api/auth/change-password", (req, res) => {
  const parsed = z.object({ currentPassword: z.string().min(1), newPassword: passwordRule }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || "Parola bilgileri geçersiz." });
  const row = db.prepare("SELECT password_hash FROM users WHERE id=?").get(req.user.id) as { password_hash: string } | undefined;
  if (!row || !passwordValid(parsed.data.currentPassword, row.password_hash)) return res.status(400).json({ message: "Mevcut parola hatalı." });
  if (parsed.data.currentPassword === parsed.data.newPassword) return res.status(400).json({ message: "Yeni parola mevcut paroladan farklı olmalıdır." });
  const current = cookieToken(req);
  transaction(() => {
    db.prepare("UPDATE users SET password_hash=?,password_changed_at=CURRENT_TIMESTAMP,must_change_password=0 WHERE id=?").run(hashPassword(parsed.data.newPassword), req.user.id);
    db.prepare("UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL").run(req.user.id);
    // Bu oturum açık kalır, diğer cihazlardaki oturumlar kapatılır.
    db.prepare("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL AND token_hash<>?").run(req.user.id, current ? tokenHash(current) : "");
    audit(req.user.id, "PASSWORD_CHANGED", "user", req.user.id, null, { otherSessionsClosed: true }, req.ip, req.correlationId);
  });
  res.json({ message: "Parolanız değiştirildi. Diğer cihazlardaki oturumlarınız kapatıldı." });
});

const allow =
  (...roles: AppUser["role"][]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(req.user.role) && !responsibleOperation(req)) {
      audit(
        req.user.id,
        "ACCESS_DENIED",
        "route",
        req.path,
        null,
        { method: req.method },
        req.ip,
        req.correlationId,
      );
      return res
        .status(403)
        .json({ message: "Bu işlem için yetkiniz bulunmuyor." });
    }
    next();
  };

app.post("/api/auth/logout", (req, res) => {
  const token = cookieToken(req);
  if (token)
    db.prepare(
      "UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=?",
    ).run(tokenHash(token));
  res.setHeader(
    "set-cookie",
    sessionCookie("", 0),
  );
  res.json({ message: "Oturum kapatıldı." });
});
app.get("/api/auth/devices", (req, res) =>
  res.json(
    db
      .prepare(
        `SELECT id,device_name deviceName,ip_address ipAddress,user_agent userAgent,last_seen_at lastSeenAt,created_at createdAt,expires_at expiresAt FROM auth_sessions WHERE user_id=? AND revoked_at IS NULL AND expires_at>CURRENT_TIMESTAMP ORDER BY last_seen_at DESC`,
      )
      .all(req.user.id),
  ),
);
app.delete("/api/auth/devices/:id", (req, res) => {
  db.prepare(
    "UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?",
  ).run(Number(req.params.id), req.user.id);
  res.json({ message: "Cihaz oturumu kapatıldı." });
});
app.post("/api/auth/2fa/setup", (req, res) => {
  const enabled=db.prepare("SELECT two_factor_enabled FROM users WHERE id=?").get(req.user.id) as {two_factor_enabled:number};
  if(enabled.two_factor_enabled)return res.status(409).json({message:"İki aşamalı doğrulama zaten etkin. Mevcut güvenlik anahtarı değiştirilmedi."});
  const secret = b32encode(randomBytes(20));
  db.prepare(
    "UPDATE users SET totp_secret=?,two_factor_enabled=0 WHERE id=?",
  ).run(secret, req.user.id);
  res.json({
    secret,
    otpauthUrl: `otpauth://totp/Celmak:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=Celmak`,
  });
});
app.post("/api/auth/2fa/enable", (req, res) => {
  const code = z.string().length(6).safeParse(req.body.code);
  const row = db
    .prepare("SELECT totp_secret FROM users WHERE id=?")
    .get(req.user.id) as { totp_secret: string | null };
  if (
    !code.success ||
    !row.totp_secret ||
    !verifyTotp(row.totp_secret, code.data)
  )
    return res.status(400).json({ message: "Doğrulama kodu geçersiz." });
  db.prepare("UPDATE users SET two_factor_enabled=1 WHERE id=?").run(
    req.user.id,
  );
  audit(
    req.user.id,
    "TWO_FACTOR_ENABLED",
    "user",
    req.user.id,
    null,
    null,
    req.ip,
    req.correlationId,
  );
  res.json({ message: "İki aşamalı doğrulama etkinleştirildi." });
});
app.post("/api/auth/passkey/register/options", async (req, res) => {
  const credentials = db
    .prepare(
      "SELECT credential_id id,transports FROM passkey_credentials WHERE user_id=?",
    )
    .all(req.user.id) as { id: string; transports: string | null }[];
  const options = await generateRegistrationOptions({
    rpName: "Çelmak Satış Yönetimi",
    rpID,
    userName: req.user.email,
    userDisplayName: req.user.name,
    attestationType: "none",
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
    excludeCredentials: credentials.map((x) => ({
      id: x.id,
      transports: x.transports ? JSON.parse(x.transports) : undefined,
    })),
  });
  db.prepare(
    "INSERT INTO auth_challenges (user_id,challenge,purpose,expires_at) VALUES (?,?,'REGISTER',datetime('now','+5 minutes'))",
  ).run(req.user.id, options.challenge);
  res.json(options);
});
app.post("/api/auth/passkey/register/verify", async (req, res) => {
  const challenge = db
    .prepare(
      "SELECT * FROM auth_challenges WHERE user_id=? AND purpose='REGISTER' AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP ORDER BY id DESC LIMIT 1",
    )
    .get(req.user.id) as { id: number; challenge: string } | undefined;
  if (!challenge)
    return res
      .status(400)
      .json({ message: "Passkey kayıt isteğinin süresi dolmuş." });
  try {
    const verification = await verifyRegistrationResponse({
      response: req.body,
      expectedChallenge: challenge.challenge,
      expectedOrigin,
      expectedRPID: rpID,
    });
    if (!verification.verified || !verification.registrationInfo)
      return res.status(400).json({ message: "Passkey kaydı doğrulanamadı." });
    const credential = verification.registrationInfo.credential;
    transaction(() => {
      db.prepare(
        "INSERT INTO passkey_credentials (user_id,credential_id,public_key,counter,transports,device_name) VALUES (?,?,?,?,?,?)",
      ).run(
        req.user.id,
        credential.id,
        Buffer.from(credential.publicKey).toString("base64"),
        credential.counter,
        JSON.stringify(credential.transports || []),
        req.body.deviceName || "Passkey",
      );
      db.prepare(
        "UPDATE auth_challenges SET used_at=CURRENT_TIMESTAMP WHERE id=?",
      ).run(challenge.id);
    });
    audit(
      req.user.id,
      "PASSKEY_REGISTERED",
      "user",
      req.user.id,
      null,
      { credentialId: credential.id },
      req.ip,
      req.correlationId,
    );
    res.json({ verified: true, message: "Passkey kaydedildi." });
  } catch (error) {
    res
      .status(400)
      .json({
        message:
          error instanceof Error ? error.message : "Passkey kayıt hatası.",
      });
  }
});
app.get("/api/delegations", allow("ADMIN"), (_req, res) =>
  res.json(
    db
      .prepare(
        `SELECT d.id,d.start_date startDate,d.end_date endDate,d.scope,d.active,fu.name fromUser,tu.name toUser FROM delegations d JOIN users fu ON fu.id=d.from_user_id JOIN users tu ON tu.id=d.to_user_id ORDER BY d.id DESC`,
      )
      .all(),
  ),
);
app.post("/api/delegations", allow("ADMIN"), (req, res) => {
  const parsed = z
    .object({
      fromUserId: z.number().int().positive(),
      toUserId: z.number().int().positive(),
      startDate: z.string().date(),
      endDate: z.string().date(),
      scope: z.string().default("APPROVAL"),
    })
    .safeParse(req.body);
  if (!parsed.success || parsed.data.fromUserId === parsed.data.toUserId)
    return res.status(400).json({ message: "Vekâlet bilgileri geçersiz." });
  const result = db
    .prepare(
      "INSERT INTO delegations (from_user_id,to_user_id,start_date,end_date,scope,created_by) VALUES (?,?,?,?,?,?)",
    )
    .run(
      parsed.data.fromUserId,
      parsed.data.toUserId,
      parsed.data.startDate,
      parsed.data.endDate,
      parsed.data.scope,
      req.user.id,
    );
  res
    .status(201)
    .json({
      id: Number(result.lastInsertRowid),
      message: "Vekâlet tanımlandı.",
    });
});

app.get("/api/session", (req, res) => {
  const users = db
    .prepare(
      "SELECT id, name, role, email FROM users WHERE active = 1 ORDER BY id",
    )
    .all();
  const security = db
    .prepare(
      "SELECT two_factor_enabled twoFactorEnabled,(SELECT COUNT(*) FROM passkey_credentials WHERE user_id=users.id) passkeyCount FROM users WHERE id=?",
    )
    .get(req.user.id);
  res.json({ currentUser: req.user, users:marketAccessOf(req.user)==='ALL'?users:users.filter(u=>u.id===req.user.id), security });
});

// Uygulama içi bildirimler (üst çubuktaki zil): okunmamış sayısı, son bildirimler ve
// kullanıcıya atanmış bekleyen onay sayısı (Onaylar menüsündeki rozet).
app.get("/api/notifications", (req, res) => {
  const items = notificationFeed(req.user.id,30,req.user.permissions,req.user);
  const unread = (db.prepare(`SELECT COUNT(*) n FROM notifications n WHERE n.user_id=? AND n.read_at IS NULL AND ${visibleNotificationSql()} AND ${marketNotificationSql(marketAccessOf(req.user))}`).get(req.user.id) as { n: number }).n;
  const pendingApprovals = (db.prepare(`SELECT COUNT(*) n FROM approvals a JOIN sales s ON a.entity_type='SALE' AND s.id=a.entity_id JOIN customers c ON c.id=s.customer_id WHERE (a.assigned_to=? OR ${supervisesApprovals(req)?1:0}=1) AND a.status='PENDING' AND ${customerScope(req)}`).get(req.user.id) as { n: number }).n;
  res.json({ unread, pendingApprovals, items });
});
app.post("/api/notifications/read", (req, res) => {
  const parsed = z.object({ ids: z.array(z.number().int().positive()).max(200).optional() }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ message: "Geçersiz istek." });
  if (parsed.data.ids?.length) {
    const mark = db.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=? AND read_at IS NULL");
    transaction(() => { for (const id of parsed.data.ids!) mark.run(id, req.user.id); });
  } else {
    db.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE user_id=? AND read_at IS NULL").run(req.user.id);
  }
  res.json({ message: "Bildirimler okundu olarak işaretlendi." });
});

app.get("/api/admin/users",allow("ADMIN"),(_req,res)=>{
  const users=db.prepare(`SELECT id,name,role,email,active,responsibility_scope responsibilityScope,must_change_password mustChangePassword,
    (SELECT MAX(created_at) FROM auth_sessions s WHERE s.user_id=users.id) lastLoginAt FROM users ORDER BY active DESC,name`).all() as {id:number;name:string;role:AppUser["role"];email:string;active:number;mustChangePassword:number;lastLoginAt:string|null}[];
  res.json({permissions:permissionKeys,users:users.map(user=>({...user,active:Boolean(user.active),mustChangePassword:Boolean(user.mustChangePassword),permissions:permissionsFor(user)}))});
});

const roleEnum = z.enum(["ADMIN", "SALES", "ACCOUNTING", "SHIPPING", "AUDITOR"]);
const userFields = {
  name: z.string().trim().min(3, "Ad soyad en az 3 karakter olmalıdır.").max(120),
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta yazın.").max(160),
  role: roleEnum,
  responsibilityScope:z.enum(["ALL","FOREIGN","SPARE_PART"]).default("ALL"),
};
const emailTaken = (email: string, exceptId = 0) =>
  Boolean(db.prepare("SELECT 1 FROM users WHERE lower(email)=lower(?) AND id<>?").get(email, exceptId));
const activeAdminCount = (exceptId = 0) =>
  (db.prepare("SELECT COUNT(*) n FROM users WHERE role='ADMIN' AND active=1 AND id<>?").get(exceptId) as { n: number }).n;

app.post("/api/admin/users", allow("ADMIN"), (req, res) => {
  const parsed = z.object({ ...userFields, password: passwordRule }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || "Kullanıcı bilgileri geçersiz." });
  const input = parsed.data;
  if(input.responsibilityScope!=="ALL"&&input.role!=="SALES")return res.status(400).json({message:"Sorumluluk profili yalnızca satış rolüne atanabilir."});
  if (emailTaken(input.email)) return res.status(409).json({ message: "Bu e-posta adresiyle kayıtlı bir kullanıcı var." });
  // Parola her zaman burada belirlenir; boş parolalı kullanıcı açılışta demo parolası alırdı.
  const id = transaction(() => {
    const result = db.prepare("INSERT INTO users (name,role,email,active,password_hash,password_changed_at,must_change_password,responsibility_scope) VALUES (?,?,?,1,?,CURRENT_TIMESTAMP,1,?)")
      .run(input.name, input.role, input.email, hashPassword(input.password),input.responsibilityScope);
    const newId = Number(result.lastInsertRowid);
    audit(req.user.id, "USER_CREATED", "user", newId, null, { name: input.name, email: input.email, role: input.role }, req.ip, req.correlationId);
    return newId;
  });
  res.status(201).json({ id, message: `${input.name} kullanıcısı oluşturuldu. İlk girişte geçici parolasını değiştirmesi istenecek.` });
});

app.put("/api/admin/users/:id", allow("ADMIN"), (req, res) => {
  const parsed = z.object({ ...userFields, active: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || "Kullanıcı bilgileri geçersiz." });
  const id = Number(req.params.id);
  const previous = db.prepare("SELECT id,name,email,role,active,responsibility_scope responsibilityScope FROM users WHERE id=?").get(id) as { id: number; name: string; email: string; role: AppUser["role"]; active: number; responsibilityScope:string } | undefined;
  if (!previous) return res.status(404).json({ message: "Kullanıcı bulunamadı." });
  const input = parsed.data;
  if(input.responsibilityScope!=="ALL"&&input.role!=="SALES")return res.status(400).json({message:"Sorumluluk profili yalnızca satış rolüne atanabilir."});
  if (id === req.user.id && !input.active) return res.status(409).json({ message: "Kendi hesabınızı pasife alamazsınız." });
  if (id === req.user.id && input.role !== "ADMIN") return res.status(409).json({ message: "Kendi yöneticilik rolünüzü kaldıramazsınız; başka bir yönetici yapmalıdır." });
  if (previous.role === "ADMIN" && previous.active && (input.role !== "ADMIN" || !input.active) && activeAdminCount(id) === 0)
    return res.status(409).json({ message: "Sistemde en az bir aktif yönetici kalmalıdır." });
  if (emailTaken(input.email, id)) return res.status(409).json({ message: "Bu e-posta adresi başka bir kullanıcıda kayıtlı." });
  transaction(() => {
    db.prepare("UPDATE users SET name=?,email=?,role=?,active=?,responsibility_scope=? WHERE id=?").run(input.name, input.email, input.role, input.active ? 1 : 0,input.responsibilityScope, id);
    // Rol değişince eski rolün özel ekran yetkileri temizlenir; yeni rolün varsayılanları geçerli olur.
    if (input.role !== previous.role) {
      db.prepare("DELETE FROM user_permissions WHERE user_id=?").run(id);
      db.prepare("UPDATE users SET permissions_configured=0 WHERE id=?").run(id);
    }
    if (!input.active || input.active!==Boolean(previous.active) || input.email !== previous.email || input.role !== previous.role || input.responsibilityScope!==previous.responsibilityScope) {
      db.prepare("UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL").run(id);
      db.prepare("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL").run(id);
    }
    audit(req.user.id, "USER_UPDATED", "user", id, previous, input, req.ip, req.correlationId, req.user);
  });
  res.json({ message: `${input.name} kullanıcısı güncellendi.${!input.active && previous.active ? " Hesap pasife alındı ve açık oturumları kapatıldı." : ""}` });
});

app.post("/api/admin/users/:id/password", allow("ADMIN"), (req, res) => {
  const parsed = z.object({ password: passwordRule }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || "Parola geçersiz." });
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(409).json({ message: "Kendi parolanızı Güvenlik ekranından değiştirin." });
  const target = db.prepare("SELECT id,name FROM users WHERE id=?").get(id) as { id: number; name: string } | undefined;
  if (!target) return res.status(404).json({ message: "Kullanıcı bulunamadı." });
  transaction(() => {
    db.prepare("UPDATE users SET password_hash=?,password_changed_at=CURRENT_TIMESTAMP,must_change_password=1 WHERE id=?").run(hashPassword(parsed.data.password), id);
    db.prepare("UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL").run(id);
    db.prepare("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL").run(id);
    audit(req.user.id, "USER_PASSWORD_RESET", "user", id, null, { by: req.user.id }, req.ip, req.correlationId);
  });
  res.json({ message: `${target.name} için geçici parola belirlendi. Açık oturumları kapatıldı; ilk girişte parolasını değiştirmesi istenecek.` });
});
app.put("/api/admin/users/:id/permissions",allow("ADMIN"),(req,res)=>{
  const parsed=z.object({permissions:z.array(z.enum(permissionKeys)).max(permissionKeys.length).transform(values=>Array.from(new Set(values)))}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:"Yetki seçimi geçersiz."});
  const target=db.prepare("SELECT id,name,role,responsibility_scope responsibilityScope FROM users WHERE id=?").get(Number(req.params.id)) as {id:number;name:string;role:AppUser["role"];responsibilityScope:string}|undefined;
  if(!target)return res.status(404).json({message:"Kullanıcı bulunamadı."});
  if(target.responsibilityScope!=="ALL")return res.status(409).json({message:"Bu hesabın yetkileri sorumluluk profiliyle yönetilir. Kullanıcı bilgilerini düzenleyerek profili değiştirin."});
  if(target.role==="ADMIN")return res.status(409).json({message:"Yönetici hesapları bütün modüllere erişir."});
  const before=permissionsFor(target);
  transaction(()=>{db.prepare("DELETE FROM user_permissions WHERE user_id=?").run(target.id);const add=db.prepare("INSERT INTO user_permissions (user_id,permission,granted_by) VALUES (?,?,?)");for(const permission of parsed.data.permissions)add.run(target.id,permission,req.user.id);db.prepare("UPDATE users SET permissions_configured=1 WHERE id=?").run(target.id);audit(req.user.id,"USER_PERMISSIONS_UPDATED","user",target.id,{permissions:before},{permissions:parsed.data.permissions},req.ip,req.correlationId)});
  res.json({message:`${target.name} kullanıcısının ekran yetkileri güncellendi.`,permissions:parsed.data.permissions});
});

const moduleForPath=(path:string):PermissionKey|undefined=>{
  if(path==="/dashboard")return "DASHBOARD";
  if(path.includes("/reconciliations")||path.endsWith("/ledger")||path.endsWith("/advance-balance")||path.startsWith("/receipts")||path.startsWith("/exchange-rates"))return "RECEIPTS";
  if(path.endsWith("/shipment-plan"))return "SHIPMENTS";
  if(path.startsWith("/customers"))return "CUSTOMERS";
  if(path.startsWith("/export-")||path.startsWith("/product-images")||path.startsWith("/quotes")||path.startsWith("/products")||path.startsWith("/sales")||path.startsWith("/reports"))return "SALES";
  if(path.startsWith("/instruments"))return "INSTRUMENTS";
  if(path.startsWith("/approvals"))return "APPROVALS";
  if(path.startsWith("/shipments")||path.startsWith("/shipment-plans"))return "SHIPMENTS";
  if(path.startsWith("/e-documents"))return "EDOCUMENTS";
  if(path.startsWith("/audit-logs"))return "AUDIT";
};
app.use("/api",(req,res,next)=>{const permission=moduleForPath(req.path);const supportingRead=req.method==="GET"&&((permission==="CUSTOMERS"&&(["SALES","RECEIPTS","SHIPMENTS"].some(x=>req.user.permissions.includes(x))||(req.path==="/customers"&&req.user.permissions.includes("INSTRUMENTS"))))||(permission==="SALES"&&((req.path==="/sales"&&req.user.permissions.includes("EDOCUMENTS")) || (/^\/sales\/\d+\/(?:detail|responsibility|change-history)$/.test(req.path)&&req.user.permissions.includes("APPROVALS")))));if(!permission||req.user.permissions.includes(permission)||supportingRead)return next();audit(req.user.id,"MODULE_ACCESS_DENIED","route",req.path,null,{permission,method:req.method},req.ip,req.correlationId);return res.status(403).json({message:"Bu ekran için yöneticiniz tarafından yetki verilmemiş."})});

app.use("/api",companyMiddleware(db));
app.use("/api",enforceResponsibility);

// Always compute due alerts from the current unpaid ledger plan, in Istanbul time.
function agroScope(req:Request,alias='c'){
  return req.query.leadSource==='AGRO'?`${alias}.is_agro=1`:req.query.leadSource==='OTHER'?`${alias}.is_agro=0`:'1=1';
}
function customerScope(req: Request, alias = "c") {
  return `(${req.query.scope === "ALL" ? "1=1" : `${alias}.is_test=${req.query.scope === "TEST" ? 1 : 0}`}) AND (${marketScope(req,alias)}) AND (${agroScope(req,alias)}) AND (${responsibleCustomerSql(req.user,alias)})`;
}

app.use('/api',(req,res,next)=>{
 if(req.query.leadSource&&!['ALL','AGRO','OTHER'].includes(String(req.query.leadSource)))return res.status(400).json({message:'Cari edinme kaynağı filtresi geçersiz.'});
 if(req.method==='GET'&&((req.query.market&&!['ALL','DOMESTIC','FOREIGN'].includes(String(req.query.market)))||(req.query.orderKind&&!['ALL','MACHINE','SPARE_PART'].includes(String(req.query.orderKind)))))return res.status(400).json({message:'Bölge veya sipariş türü filtresi geçersiz.'});
 next();
});
registerWorkspace(app,db,customerScope);
registerAgroReport(app,db,customerScope);
registerPartsCatalog(app,allow);
registerQuotes(app);
registerProductTechnical(app);
registerExportDocuments(app);
registerForeignCollection(app,allow);

app.put("/api/customers/:id/test-status", allow("ADMIN", "SALES", "ACCOUNTING"), (req,res)=>{
  const parsed=z.object({isTest:z.boolean()}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:"Test durumu geçersiz."});
  const id=Number(req.params.id);
  const previous=db.prepare("SELECT id,is_test isTest,active FROM customers WHERE id=?").get(id);
  if(!previous)return res.status(404).json({message:"Cari bulunamadı."});
  const linked=db.prepare(`SELECT c.name FROM instrument_movements im
    JOIN negotiable_instruments n ON n.id=im.instrument_id
    JOIN customers c ON c.id=CASE WHEN n.customer_id=? THEN im.counterparty_customer_id ELSE n.customer_id END
    WHERE im.movement_kind='ENDORSEMENT' AND n.status='ENDORSED' AND im.id=(SELECT MAX(latest.id) FROM instrument_movements latest WHERE latest.instrument_id=n.id AND latest.movement_kind='ENDORSEMENT')
      AND (n.customer_id=? OR im.counterparty_customer_id=?) AND c.is_test<>? LIMIT 1`).get(id,id,id,Number(parsed.data.isTest)) as {name:string}|undefined;
  if(linked)return res.status(409).json({message:`Bu carinin ${linked.name} ile devam eden bir çek cirosu var. Gerçek ve test hesaplarını karıştırmamak için önce ciro sonucunu kontrol edin; test durumları aynı olmalıdır.`});
  transaction(()=>{
    db.prepare("UPDATE customers SET is_test=? WHERE id=?").run(Number(parsed.data.isTest),id);
    audit(req.user.id,"CUSTOMER_TEST_STATUS_CHANGED","customer",id,previous,parsed.data,req.ip,req.correlationId);
  });
  res.json({message:"Test durumu güncellendi."});
});

app.get("/api/payment-alerts", (req, res) => {
  if (!["SALES", "RECEIPTS"].some(p => req.user.permissions.includes(p))) return res.status(403).json({message:"Tahsilat uyarılarına erişim yetkiniz yok."});
  const today = istanbulToday();
  const items = db.prepare(`SELECT ps.id,s.id saleId,s.number saleNumber,c.id customerId,c.name customerName,
    ps.due_date dueDate,ps.foreign_label foreignLabel,ps.foreign_percent foreignPercent,ps.foreign_method foreignMethod,ps.foreign_condition foreignCondition,ps.expected_collection_date expectedCollectionDate,ps.collection_note collectionNote,ps.due_basis dueBasis,ps.base_date baseDate,ps.term_days termDays,ps.currency,ps.payment_type paymentType,ROUND(ps.amount-ps.paid_amount,2) remaining,
    ROUND((ps.amount-ps.paid_amount)*ps.exchange_rate,2) tryAmount
    FROM payment_schedules ps JOIN sales s ON s.id=ps.sale_id JOIN customers c ON c.id=s.customer_id
    WHERE s.status IN ('APPROVED','COMPLETED') AND c.active=1 AND ${customerScope(req)} AND ${orderScope(req)} AND ${companyBalanceSql("c")}>0.009
      AND ps.sequence_no>0 AND ps.status NOT IN ('PAID','CANCELLED') AND ps.amount-ps.paid_amount>0.009
      AND ps.due_date<>'' AND ps.due_date<=? AND (
        ps.payment_type IN ('CASH','CREDIT_CARD','BANK_TRANSFER','OPEN_ACCOUNT') OR
        (ps.payment_type IN ('CHECK','PROMISSORY_NOTE') AND NOT EXISTS (
          SELECT 1 FROM negotiable_instruments n WHERE n.payment_schedule_id=ps.id AND n.status NOT IN ('PLANNED','CANCELLED')
        ))
      ) ORDER BY ps.due_date,c.name,ps.id`).all(today) as {id:number;saleId:number;saleNumber:string;customerId:number;customerName:string;dueDate:string;currency:string;paymentType:string;remaining:number;tryAmount:number}[];
  const due = items.filter(x=>x.dueDate===today);
  const overdue = items.filter(x=>x.dueDate<today);
  res.json({today,checkedAt:new Date().toISOString(),items,dueCount:due.length,overdueCount:overdue.length,dueTotal:due.reduce((sum,x)=>sum+x.tryAmount,0),overdueTotal:overdue.reduce((sum,x)=>sum+x.tryAmount,0)});
});

const saleFulfillmentSql = `CASE WHEN NOT EXISTS(SELECT 1 FROM sale_items si WHERE si.sale_id=s.id AND si.quantity>COALESCE((SELECT SUM(shi.quantity) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status='DELIVERED'),0)+ABS(si.quantity)*1.7763568394002505e-15) THEN 'DELIVERED'
    WHEN EXISTS(SELECT 1 FROM shipments sh WHERE sh.sale_id=s.id AND sh.status='DELIVERED') THEN 'PARTIAL'
    WHEN EXISTS(SELECT 1 FROM shipments sh WHERE sh.sale_id=s.id AND sh.status<>'CANCELLED') THEN 'PLANNED' ELSE 'NOT_SHIPPED' END`;

app.get("/api/dashboard", (req, res) => {
  const totals = db
    .prepare(
      `SELECT
    (SELECT ROUND(COALESCE(SUM(${companyBalanceSql("c")}),0),2) FROM customers c WHERE c.active=1 AND ${companyBalanceSql("c")}>0.009 AND ${buyerCustomerSql()} AND ${customerScope(req)}) receivables,
    (SELECT COUNT(*) FROM approvals a JOIN sales s ON a.entity_type='SALE' AND s.id=a.entity_id JOIN customers c ON c.id=s.customer_id WHERE a.status='PENDING' AND (a.assigned_to=? OR ${supervisesApprovals(req)?1:0}=1) AND ${customerScope(req)} AND ${orderScope(req)}) pendingApprovals,
    (SELECT COUNT(*) FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.status='PENDING_APPROVAL' AND ${customerScope(req)} AND ${orderScope(req)}) pendingSales,
    (SELECT ROUND(COALESCE(SUM(ROUND(grand_total*exchange_rate,2)),0),2) FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.status IN ('APPROVED','COMPLETED') AND ${customerScope(req)} AND ${orderScope(req)}) approvedSales`,
    )
    .get(req.user.id);
  const recent = db
    .prepare(
      `SELECT s.company,s.id, s.number, s.status, s.grand_total grandTotal, s.currency, s.exchange_rate exchangeRate, s.order_kind orderKind,COALESCE(s.approval_required,1) approvalRequired, s.created_at createdAt, COALESCE(s.order_date,date(s.created_at)) orderDate,
    c.id customerId,c.name customerName, u.name createdBy,c.is_foreign isForeign,c.country,
    ${saleFulfillmentSql} fulfillmentStatus
    FROM sales s JOIN customers c ON c.id=s.customer_id JOIN users u ON u.id=s.created_by
    WHERE ${customerScope(req)} AND ${orderScope(req)} ORDER BY ${orderSortSql(req.query.sort)} LIMIT 6`,
    )
    .all();
  const notifications = notificationFeed(req.user.id,6,req.user.permissions,req.user);
  res.json({ totals, recent, notifications });
});


app.get('/api/customers/foreign-catalog/status',(_req,res)=>{
 const saved=db.prepare("SELECT value FROM system_settings WHERE key='foreign.catalog.initialized.v1'").get();
 const counts=db.prepare(`SELECT COUNT(*) total,SUM(CASE WHEN c.active=1 THEN 1 ELSE 0 END) active FROM customer_catalog_imports m JOIN customers c ON c.id=m.customer_id WHERE c.is_test=0 AND c.is_foreign=1`).get();
 res.json({initialized:!!saved,total:Number(counts?.total||0),active:Number(counts?.active||0),review:saved?JSON.parse(String(saved.value)).skipped||[]:[]});
});
app.post("/api/customers/foreign-catalog/import", allow("ADMIN"), (req,res)=>{
 const result=transaction(()=>syncForeignCatalog(req));res.json(result);
});


// Person buyers use the same customer ledger and payment workflows as companies.
app.post("/api/sales/person-buyer",allow("ADMIN","SALES"),(req,res)=>{
 const parsed=z.object({name:z.string().trim().min(2).max(180),phone:z.string().trim().max(30).default(""),address:z.string().trim().max(300).default(""),isTest:z.boolean().default(false)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({message:"Ad soyad en az 2 karakter olmalı; telefon ve adresi kontrol edin."});
 const p=parsed.data;
 const result=transaction(()=>{
   const matches=db.prepare(`SELECT id,name,phone,active,is_test isTest FROM customers WHERE customer_kind='PERSON' AND ${responsibleCustomerSql(req.user,"customers")}`).all().filter(c=>normalizeSearch(String(c.name))===normalizeSearch(p.name)&&String(c.phone||"").replace(/[^+0-9]/g,"")===p.phone.replace(/[^+0-9]/g,""));
   if(matches.length)return {matches};
   const created=insertCustomer(customerSchema.parse({name:p.name,phone:p.phone,address:p.address,tags:["CUSTOMER"],isForeign:req.user.responsibilityScope==="FOREIGN"}),req,"PERSON_BUYER");
   db.prepare("UPDATE customers SET customer_kind='PERSON',is_test=? WHERE id=?").run(p.isTest?1:0,created.id);
   audit(req.user.id,"CUSTOMER_UPDATED","customer",created.id,null,{customerKind:"PERSON",isTest:p.isTest},req.ip,req.correlationId);
   return {id:created.id};
 });
 if('matches' in result)return res.status(409).json({message:"Bu ad ve telefonla kayıtlı bir şahıs alıcı var. Mevcut alıcıyı seçin; pasif kayıtsa cari detayını kontrol edin.",matches:result.matches});
 res.status(201).json(result);
});

app.get("/api/customers", (req, res) => {
  res.json(
    db
      .prepare(
        `SELECT id, code, name, tax_number taxNumber, phone, email, city,
    payment_term_days paymentTermDays, risk_limit riskLimit, ${companyBalanceSql()} balance, active, is_test isTest,is_foreign isForeign,is_agro isAgro,country,customer_kind customerKind, code_source codeSource,
    external_system externalSystem, external_id externalId, note, district, address,
    EXISTS(SELECT 1 FROM account_transactions at WHERE at.company=current_company() AND at.customer_id=customers.id AND at.transaction_type='OPENING_BALANCE') hasOpeningBalance,
    (SELECT GROUP_CONCAT(tag) FROM customer_tags ct WHERE ct.customer_id=customers.id) tags FROM customers WHERE ${req.query.status === "INACTIVE" ? "active=0" : req.query.status === "ACTIVE" ? "active=1" : req.query.includeInactive === "true" ? "1=1" : "active=1"} AND ${customerScope(req,"customers")} ORDER BY name`,
      )
      .all(),
  );
});

const customerSchema = z.object({
  name: z.string().trim().min(2).max(180),
  code: z.string().trim().min(2).max(40).optional(),
  taxNumber: z.string().trim().max(40).optional(),
  isForeign: z.boolean().optional(),
  isAgro: z.boolean().optional(),
  country: z.string().trim().max(80).optional(),
  taxOffice: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().email().optional().or(z.literal("")),
  city: z.string().trim().max(80).optional(),
  district: z.string().trim().max(80).optional(),
  address: z.string().trim().max(300).optional(),
  paymentTermDays: z.number().int().min(0).max(365).default(30),
  riskLimit: z.number().min(0).default(0),
  codeSource: z.enum(["AUTO", "MANUAL", "EXTERNAL"]).default("AUTO"),
  externalSystem: z.string().trim().max(40).optional(),
  externalId: z.string().trim().max(80).optional(),
  tags: z.array(z.enum(["CUSTOMER","SUPPLIER","DEALER"])).min(1).default(["CUSTOMER"]),
  note: z.string().trim().max(1000).optional(),
});
type CustomerInput = z.infer<typeof customerSchema>;

/** Cari kartını ve türlerini yazar; çağıran taraf transaction içinde çağırmalıdır. */
function insertCustomer(input: CustomerInput, req: {user:{id:number|null};ip?:string;correlationId:string}, source = "FORM") {
  const temporary = `TMP-${randomUUID()}`;
  const inserted = db
    .prepare(
      `INSERT INTO customers (code,name,tax_number,phone,email,city,district,address,payment_term_days,risk_limit,code_source,external_system,external_id,note,tax_office,is_foreign,country)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      input.codeSource === "AUTO" ? temporary : input.code!,
      input.name,
      input.taxNumber || null,
      input.phone || null,
      input.email || null,
      input.city || null,
      input.district || null,
      input.address || null,
      input.paymentTermDays,
      input.riskLimit,
      input.codeSource,
      input.externalSystem || null,
      input.externalId || null,
      input.note || null,
      input.taxOffice || null,
      input.isForeign ? 1 : 0,
      input.isForeign ? input.country || null : "Türkiye",
    );
  const id = Number(inserted.lastInsertRowid);
  db.prepare("UPDATE customers SET is_agro=? WHERE id=?").run(input.isAgro?1:0,id);
  // Imported/manual codes may already use a number unrelated to the row ID.
  // The caller holds the write transaction; reserve an unused code without
  // renumbering any existing customer or changing historical links.
  let code = input.code!;
  if (input.codeSource === "AUTO") {
    let sequence = id;
    const occupied = db.prepare("SELECT 1 FROM customers WHERE code=?");
    do { code = `MUS-${String(sequence++).padStart(6, "0")}`; } while (occupied.get(code));
  }
  if (input.codeSource === "AUTO") db.prepare("UPDATE customers SET code=? WHERE id=?").run(code, id);
  const addTag = db.prepare("INSERT INTO customer_tags (customer_id,tag) VALUES (?,?)");
  for (const tag of input.tags) addTag.run(id, tag);
  audit(req.user.id, "CUSTOMER_CREATED", "customer", id, null, { ...input, code, source }, req.ip, req.correlationId);
  return { id, code };
}

const foreignCatalogMarker='foreign.catalog.initialized.v1';
function syncForeignCatalog(actor:{user:{id:number|null};ip?:string;correlationId:string}){
 const result=importForeignCustomers(db,
  entry=>insertCustomer(customerSchema.parse({name:entry.name,isForeign:true,country:entry.country,tags:[entry.isDealer?'DEALER':'CUSTOMER']}),actor,'FOREIGN_CATALOG').id,
  (customer,entry)=>{
   const country=entry.country||(customer.country==='Türkiye'?null:customer.country);
   if(customer.is_foreign===1&&customer.country===country)return;
   db.prepare('UPDATE customers SET is_foreign=1,country=? WHERE id=?').run(country,customer.id);
   audit(actor.user.id,'CUSTOMER_UPDATED','customer',customer.id,customer,{isForeign:true,country,source:'FOREIGN_CATALOG'},actor.ip,actor.correlationId);
  });
 db.prepare('INSERT INTO system_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(foreignCatalogMarker,JSON.stringify({at:new Date().toISOString(),skipped:result.skipped}));
 return result;
}
/** A one-time catalogue preparation, never a per-request or every-boot restoration. */
export function initializeForeignCatalog(){
 if(db.prepare('SELECT key FROM system_settings WHERE key=?').get(foreignCatalogMarker))return null;
 return transaction(()=>syncForeignCatalog({user:{id:null},correlationId:'foreign-catalog-initialization-v1'}));
}
if(process.env.CELMAK_IN_PROCESS_TEST!=='true')initializeForeignCatalog();

app.post(
  "/api/customers",
  allow("ADMIN", "SALES", "ACCOUNTING"),
  (req, res) => {
    const parsed = customerSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ message: "Müşteri bilgileri eksik veya geçersiz." });
    const input = parsed.data;
    if (!input.isForeign && (input.taxNumber?.length || 0) > 11) return res.status(400).json({message:"Yurt içi vergi numarası en fazla 11 karakter olabilir."});
    if (input.codeSource !== "AUTO" && !input.code)
      return res
        .status(400)
        .json({
          message:
            "Manuel veya ERP kaynaklı müşteri için müşteri kodu zorunludur.",
        });
    if (
      input.codeSource === "EXTERNAL" &&
      (!input.externalSystem || !input.externalId)
    )
      return res
        .status(400)
        .json({
          message:
            "ERP kaynaklı müşteri için kaynak sistem ve harici kayıt numarası zorunludur.",
        });
    try {
      const result = transaction(() => insertCustomer(input, req));
      res
        .status(201)
        .json({ ...result, message: "Müşteri başarıyla oluşturuldu." });
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE"))
        return res
          .status(409)
          .json({
            message: "Bu müşteri kodu veya harici kayıt zaten kullanılıyor.",
          });
      throw error;
    }
  },
);

// Excel / CSV'den toplu cari açma. Aynı adla kayıtlı cari ve dosyadaki tekrarlar atlanır;
// geçerli satırlar tek işlemde (hepsi ya da hiçbiri) otomatik cari koduyla açılır.
const customerImportSchema = z.object({
  tags: z.array(z.enum(["CUSTOMER", "SUPPLIER", "DEALER"])).min(1),
  paymentTermDays: z.number().int().min(0).max(365).default(30),
  riskLimit: z.number().min(0).default(0),
  rows: z
    .array(customerSchema.pick({ name: true, city: true, district: true, address: true, phone: true, taxNumber: true, taxOffice: true, email: true, note: true }))
    .min(1)
    .max(2000),
});
const customerNameKey = (name: string) => name.replace(/\s+/g, " ").trim().toLocaleUpperCase("tr-TR");
app.post("/api/customers/import", allow("ADMIN", "SALES", "ACCOUNTING"), (req, res) => {
  const parsed = customerImportSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const rowIndex = issue?.path[0] === "rows" && typeof issue.path[1] === "number" ? issue.path[1] + 1 : undefined;
    const fieldNames: Record<string, string> = { name: "Firma adı", city: "İl", district: "İlçe", address: "Adres", phone: "Telefon", taxNumber: "Vergi no", email: "E-posta", note: "Not" };
    const field = issue?.path[2] ? fieldNames[String(issue.path[2])] || String(issue.path[2]) : undefined;
    return res.status(400).json({ message: rowIndex ? `${rowIndex}. satır${field ? ` (${field})` : ""} geçersiz veya çok uzun.` : "İçe aktarma bilgileri eksik veya geçersiz." });
  }
  const { tags, paymentTermDays, riskLimit, rows } = parsed.data;
  const existing = new Set((db.prepare("SELECT name FROM customers WHERE active=1").all() as { name: string }[]).map((row) => customerNameKey(row.name)));
  const seen = new Set<string>();
  const created: { row: number; id: number; code: string; name: string }[] = [];
  const skipped: { row: number; name: string; reason: string }[] = [];
  transaction(() => {
    rows.forEach((row, index) => {
      const name = row.name.replace(/\s+/g, " ").trim();
      const key = customerNameKey(name);
      if (existing.has(key)) return skipped.push({ row: index + 1, name, reason: "Bu adla cari zaten kayıtlı" });
      if (seen.has(key)) return skipped.push({ row: index + 1, name, reason: "Dosyada tekrar ediyor" });
      seen.add(key);
      const result = insertCustomer({ ...row, name, tags, paymentTermDays, riskLimit, codeSource: "AUTO" }, req, "EXCEL_IMPORT");
      created.push({ row: index + 1, ...result, name });
    });
  });
  res.status(created.length ? 201 : 200).json({
    created,
    skipped,
    message: `${created.length} cari açıldı${skipped.length ? `, ${skipped.length} satır atlandı` : ""}.`,
  });
});

// Satınalma tedarikçilerini "Tedarikçi" etiketli cari olarak aktarma: önce önizleme, onaydan sonra uygula.
// İstek yalnızca sunucudan gider; anahtar tarayıcıya ve yanıtlara hiç yazılmaz.
const purchasingNotConfigured = "Satınalma bağlantısı ayarlanmamış. Sistem yöneticisinin sunucuda PURCHASING_API_URL ve PURCHASING_API_KEY ayarlarını yapması gerekir.";
async function loadPurchasingSuppliers(res: Response) {
  const config = purchasingConfig();
  if (!config) {
    res.status(503).json({ message: purchasingNotConfigured, configured: false });
    return null;
  }
  try {
    return await fetchPurchasingSuppliers(config);
  } catch (error) {
    if (!(error instanceof PurchasingApiError)) throw error;
    res.status(error.status).json({ message: error.message, configured: true });
    return null;
  }
}
app.get("/api/customers/purchasing-sync/status", allow("ADMIN", "ACCOUNTING"), (_req, res) => {
  const { links } = db.prepare("SELECT COUNT(*) links FROM customer_supplier_links").get() as { links: number };
  res.json({ configured: Boolean(purchasingConfig()), links, message: purchasingConfig() ? undefined : purchasingNotConfigured });
});
app.post("/api/customers/purchasing-sync/preview", allow("ADMIN", "ACCOUNTING"), async (_req, res) => {
  const loaded = await loadPurchasingSuppliers(res);
  if (!loaded) return;
  const items = buildSupplierPlan(db, loaded.suppliers);
  res.json({ items, counts: summarize(items), total: items.length, invalid: loaded.invalid, fetchedAt: new Date().toISOString() });
});
app.post("/api/customers/purchasing-sync/apply", allow("ADMIN", "ACCOUNTING"), async (req, res) => {
  const parsed = purchasingApplySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Uygulanacak tedarikçi seçilmedi veya seçim geçersiz." });
  // Önizlemeye güvenilmez: tedarikçiler yeniden çekilir, plan aynı kurallarla yeniden hesaplanır
  // ve yalnızca kullanıcının onayladığı, önizlemeden bu yana değişmemiş kalemler uygulanır.
  const loaded = await loadPurchasingSuppliers(res);
  if (!loaded) return;
  const result = transaction(() => {
    const plan = buildSupplierPlan(db, loaded.suppliers);
    const applied = applySupplierPlan(db, plan, parsed.data.items, {
      actorId: req.user.id,
      createCustomer: (input) => insertCustomer({ ...input, tags: ["SUPPLIER"], paymentTermDays: 30, riskLimit: 0 }, req, "PURCHASING_SYNC"),
      audit: (action, entityId, oldValue, newValue) => audit(req.user.id, action, "customer", entityId, oldValue, newValue, req.ip, req.correlationId),
    });
    audit(req.user.id, "PURCHASING_SUPPLIERS_SYNCED", "purchasing_sync", "suppliers", null, {
      requested: parsed.data.items.length,
      created: applied.created.map((x) => ({ supplierId: x.supplierId, customerId: x.customerId, code: x.code })),
      updated: applied.updated.map((x) => ({ supplierId: x.supplierId, customerId: x.customerId, fields: x.fields, tagAdded: x.tagAdded, linked: x.linked })),
      skipped: applied.skipped.map((x) => ({ supplierId: x.supplierId, reason: x.reason })),
    }, req.ip, req.correlationId);
    return applied;
  });
  const parts = [`${result.created.length} cari eklendi`, `${result.updated.length} cari güncellendi`];
  if (result.skipped.length) parts.push(`${result.skipped.length} kalem atlandı`);
  res.status(result.created.length ? 201 : 200).json({ ...result, message: `${parts.join(", ")}.` });
});

app.get("/api/customers/:id", (req, res) => {
  const id = Number(req.params.id);
  const customer = db
    .prepare(
      `SELECT id,code,name,tax_number taxNumber,phone,email,city,payment_term_days paymentTermDays,
    risk_limit riskLimit,${companyBalanceSql()} balance,active,is_test isTest,is_foreign isForeign,is_agro isAgro,country,customer_kind customerKind,code_source codeSource,external_system externalSystem,external_id externalId,created_at createdAt,note,district,address,tax_office taxOffice,
    (SELECT GROUP_CONCAT(tag) FROM customer_tags ct WHERE ct.customer_id=customers.id) tags
    FROM customers WHERE id=?`,
    )
    .get(id);
  if (!customer)
    return res.status(404).json({ message: "Müşteri bulunamadı." });
  const sales = db
    .prepare(
      `SELECT s.company,s.id,s.number,s.status,s.order_kind orderKind,COALESCE(s.approval_required,1) approvalRequired,s.payment_method paymentMethod,s.grand_total grandTotal,s.currency,s.exchange_rate exchangeRate,s.instrument_type instrumentType,s.instrument_count instrumentCount,s.created_at createdAt,COALESCE(s.order_date,date(s.created_at)) orderDate,
    c.id customerId,c.name customerName,c.code customerCode,u.name createdBy,
    (SELECT COALESCE(SUM(si.quantity),0) FROM sale_items si WHERE si.sale_id=s.id) totalQuantity
    FROM sales s JOIN customers c ON c.id=s.customer_id JOIN users u ON u.id=s.created_by WHERE s.customer_id=? AND ${responsibleSaleSql(req.user)} ORDER BY ${orderSortSql(undefined)}`,
    )
    .all(id);
  const schedules = db
    .prepare(
      `SELECT ps.id,ps.sale_id saleId,s.number saleNumber,ps.sequence_no sequenceNo,ps.payment_type paymentType,
    ps.due_date dueDate,ps.foreign_label foreignLabel,ps.foreign_percent foreignPercent,ps.foreign_method foreignMethod,ps.foreign_condition foreignCondition,ps.expected_collection_date expectedCollectionDate,ps.collection_note collectionNote,ps.due_basis dueBasis,ps.base_date baseDate,ps.term_days termDays,ps.account_amount accountAmount,ps.amount,ps.paid_amount paidAmount,ROUND(MAX(0,ps.amount-ps.paid_amount),2) remainingAmount,s.status saleStatus,ps.currency,ps.exchange_rate exchangeRate,ps.status FROM payment_schedules ps JOIN sales s ON s.id=ps.sale_id WHERE s.customer_id=? AND ${responsibleSaleSql(req.user)} ORDER BY ps.due_date`,
    )
    .all(id);
  const instruments = db
    .prepare(
      `SELECT id,number,instrument_type instrumentType,due_date dueDate,amount,currency,status,current_holder currentHolder
    FROM negotiable_instruments WHERE company=current_company() AND customer_id=? AND (sale_id IS NULL OR sale_id IN (SELECT s.id FROM sales s WHERE ${responsibleSaleSql(req.user)})) ORDER BY due_date`,
    )
    .all(id);
  const shipments = db
    .prepare(
      `SELECT sh.company,s.issuer_snapshot issuerSnapshot,sh.id,sh.number,sh.status,sh.planned_date plannedDate,sh.actual_date actualDate,sh.sale_id saleId,s.number saleNumber,
    (SELECT COALESCE(SUM(quantity),0) FROM shipment_items WHERE shipment_id=sh.id) totalQuantity
    FROM shipments sh JOIN sales s ON s.id=sh.sale_id WHERE sh.customer_id=? AND ${responsibleSaleSql(req.user)} ORDER BY sh.id DESC`,
    )
    .all(id);
  const stats = db
    .prepare(
      `SELECT
    (SELECT COUNT(*) FROM sales WHERE company=current_company() AND customer_id=? AND status IN ('APPROVED','COMPLETED')) approvedSales,
    (SELECT COALESCE(SUM(grand_total*exchange_rate),0) FROM sales WHERE company=current_company() AND customer_id=? AND status IN ('APPROVED','COMPLETED')) salesTryTotal,
    (SELECT COUNT(*) FROM negotiable_instruments WHERE company=current_company() AND customer_id=? AND status NOT IN ('COLLECTED','CANCELLED','ENDORSED','ASSIGNED')) openInstruments,
    (SELECT COUNT(*) FROM shipments WHERE company=current_company() AND customer_id=? AND status NOT IN ('DELIVERED','CANCELLED')) openShipments`,
    )
    .get(id, id, id, id);
  if(isResponsible(req.user)&&stats){stats.approvedSales=sales.filter(x=>['APPROVED','COMPLETED'].includes(String(x.status))).length;stats.salesTryTotal=sales.filter(x=>['APPROVED','COMPLETED'].includes(String(x.status))).reduce((sum,x)=>sum+Number(x.grandTotal)*Number(x.exchangeRate),0);stats.openShipments=shipments.filter(x=>!['DELIVERED','CANCELLED'].includes(String(x.status))).length;stats.openInstruments=instruments.filter(x=>!['COLLECTED','CANCELLED','ENDORSED','ASSIGNED'].includes(String(x.status))).length;}
  const groups=shipmentQuantityGroups(db,"sh.customer_id=?",[id]);
  const companyBalances={CELMAK:Number(db.prepare('SELECT balance FROM customers WHERE id=?').get(id)?.balance||0),CELPA:Number(db.prepare("SELECT ROUND(COALESCE(SUM(debit-credit),0),2) balance FROM account_transactions WHERE customer_id=? AND company='CELPA'").get(id)?.balance||0)};
  res.json({ customer,company:currentCompany(),companyBalances, stats, sales, schedules, instruments, shipments:shipments.map(row=>({...row,quantities:groups.get(Number(row.id))||[]})) });
});

// Açılış bakiyesi (devir) aktarımı: eski sistemden gelen borç / avans bakiyelerini cariye işler.
// Tutar > 0 → cari bize borçlu (borç kaydı), tutar < 0 → carinin avansı var (alacak kaydı).
// Her cariye yalnızca bir açılış bakiyesi girilebilir; sistemde olmayan cariler bu sırada açılır.
const openingBalanceSchema = z.object({
  date: z.string().date(),
  currency: z.enum(["TRY", "USD", "EUR"]).default("TRY"),
  exchangeRate: z.number().positive().default(1),
  tags: z.array(z.enum(["CUSTOMER", "SUPPLIER", "DEALER"])).min(1).default(["DEALER"]),
  paymentTermDays: z.number().int().min(0).max(365).default(30),
  rows: z
    .array(
      z.object({
        customerId: z.number().int().positive().optional(),
        name: z.string().trim().min(2).max(180),
        amount: z.number().refine((v) => Number.isFinite(v) && Math.abs(v) < 1e11, "Tutar geçersiz."),
        lastDate: z.string().date().optional(),
        note: z.string().trim().max(500).optional(),
      }),
    )
    .min(1)
    .max(3000),
});
app.post("/api/customers/opening-balances", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = openingBalanceSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const rowIndex = issue?.path[0] === "rows" && typeof issue.path[1] === "number" ? issue.path[1] + 1 : undefined;
    return res.status(400).json({ message: rowIndex ? `${rowIndex}. satır geçersiz: ${issue.message}` : "Açılış bakiyesi bilgileri eksik veya geçersiz." });
  }
  const input = parsed.data;
  if (input.currency === "TRY" && input.exchangeRate !== 1) return res.status(400).json({ message: "TL işlemlerde kur 1 olmalıdır." });
  const activeById = new Map((db.prepare("SELECT id,code,name FROM customers WHERE active=1").all() as { id: number; code: string; name: string }[]).map((c) => [c.id, c]));
  const activeByName = new Map([...activeById.values()].map((c) => [customerNameKey(c.name), c]));
  // Aynı cariye düşen satırlar toplanır (ör. dosyada iki satır aynı cariye eşlendiyse).
  type Group = { customerId?: number; name: string; amount: number; notes: string[]; lastDate?: string; rows: number[] };
  const groups = new Map<string, Group>();
  for (const [index, row] of input.rows.entries()) {
    if (row.customerId && !activeById.has(row.customerId)) return res.status(400).json({ message: `${index + 1}. satırdaki cari bulunamadı veya silinmiş.` });
    const existing = row.customerId ? activeById.get(row.customerId) : activeByName.get(customerNameKey(row.name));
    const key = existing ? `id:${existing.id}` : `new:${customerNameKey(row.name)}`;
    const group = groups.get(key) || { customerId: existing?.id, name: existing?.name || row.name.replace(/\s+/g, " ").trim(), amount: 0, notes: [], rows: [] };
    group.amount += row.amount;
    if (row.note) group.notes.push(row.note);
    if (row.lastDate && (!group.lastDate || row.lastDate > group.lastDate)) group.lastDate = row.lastDate;
    group.rows.push(index + 1);
    groups.set(key, group);
  }
  const hasOpening = db.prepare("SELECT 1 FROM account_transactions WHERE company=current_company() AND customer_id=? AND transaction_type='OPENING_BALANCE'");
  const created: { id: number; code: string; name: string }[] = [];
  const posted: { id: number; code: string; name: string; amount: number }[] = [];
  const skipped: { name: string; rows: number[]; reason: string }[] = [];
  transaction(() => {
    for (const group of groups.values()) {
      const amount = Number(group.amount.toFixed(2));
      let customer = group.customerId ? activeById.get(group.customerId)! : undefined;
      if (customer && Math.abs(amount) >= 0.01 && hasOpening.get(customer.id)) {
        skipped.push({ name: customer.name, rows: group.rows, reason: "Bu cariye daha önce açılış bakiyesi girilmiş" });
        continue;
      }
      if (!customer) {
        const result = insertCustomer(
          { name: group.name, tags: input.tags, paymentTermDays: input.paymentTermDays, riskLimit: 0, codeSource: "AUTO", note: group.notes.join(" · ").slice(0, 1000) || undefined },
          req,
          "OPENING_BALANCE_IMPORT",
        );
        customer = { id: result.id, code: result.code, name: group.name };
        created.push(customer);
      }
      if (Math.abs(amount) < 0.01) continue;
      const tryAmount = Number((Math.abs(amount) * input.exchangeRate).toFixed(2));
      const details = [group.lastDate ? `son işlem ${group.lastDate.split("-").reverse().join(".")}` : "", ...group.notes].filter(Boolean).join(" · ");
      postLedger({
        customerId: customer.id,
        type: "OPENING_BALANCE",
        date: input.date,
        description: `Açılış bakiyesi (devir)${details ? ` · ${details}` : ""}`.slice(0, 300),
        debit: amount > 0 ? tryAmount : 0,
        credit: amount < 0 ? tryAmount : 0,
        currency: input.currency,
        foreignAmount: Math.abs(amount),
        rate: input.exchangeRate,
        sourceType: "OPENING_BALANCE",
        sourceId: customer.id,
        actorId: req.user.id,
      });
      audit(req.user.id, "OPENING_BALANCE_POSTED", "customer", customer.id, null, { amount, currency: input.currency, exchangeRate: input.exchangeRate, date: input.date, rows: group.rows }, req.ip, req.correlationId);
      posted.push({ ...customer, amount });
    }
  });
  const debit = posted.filter((p) => p.amount > 0).reduce((sum, p) => sum + p.amount, 0);
  const credit = posted.filter((p) => p.amount < 0).reduce((sum, p) => sum - p.amount, 0);
  res.status(posted.length || created.length ? 201 : 200).json({
    created,
    posted,
    skipped,
    totals: { debit: Number(debit.toFixed(2)), credit: Number(credit.toFixed(2)) },
    message: `${posted.length} cariye açılış bakiyesi işlendi${created.length ? `, ${created.length} yeni cari açıldı` : ""}${skipped.length ? `, ${skipped.length} cari atlandı` : ""}.`,
  });
});

// Cari kartı güncelleme. Cari kodu ve kod kaynağı değişmez (siparişlere/entegrasyonlara bağlı).
const customerUpdateSchema = customerSchema.omit({ code: true, codeSource: true, externalSystem: true, externalId: true });
app.put("/api/customers/:id", allow("ADMIN", "SALES", "ACCOUNTING"), (req, res) => {
  const parsed = customerUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Cari bilgileri eksik veya geçersiz." });
  const id = Number(req.params.id);
  const previous = db.prepare(`SELECT name,tax_number taxNumber,tax_office taxOffice,phone,email,city,district,address,payment_term_days paymentTermDays,risk_limit riskLimit,note,is_foreign isForeign,is_agro isAgro,country,
    (SELECT GROUP_CONCAT(tag) FROM customer_tags ct WHERE ct.customer_id=customers.id) tags FROM customers WHERE id=? AND active=1`).get(id);
  if (!previous) return res.status(404).json({ message: "Cari bulunamadı." });
  const input = parsed.data;
  const isForeign = input.isForeign ?? !!previous.isForeign;
  if(!isForeign&&db.prepare("SELECT id FROM account_transactions WHERE customer_id=? AND company='CELPA' LIMIT 1").get(id))return res.status(409).json({message:'ÇELPA finansal geçmişi olan ortak cari yurt içi olarak değiştirilemez.'});
  const country = isForeign ? (input.country ?? (previous.isForeign ? previous.country : null)) : "Türkiye";
  if (!isForeign && (input.taxNumber?.length || 0) > 11) return res.status(400).json({message:"Yurt içi vergi numarası en fazla 11 karakter olabilir."});
  transaction(() => {
    db.prepare('UPDATE customers SET is_foreign=?,country=? WHERE id=?').run(isForeign?1:0,country||null,id);
    if(input.isAgro!==undefined)db.prepare("UPDATE customers SET is_agro=? WHERE id=?").run(input.isAgro?1:0,id);
    db.prepare(`UPDATE customers SET name=?,tax_number=?,tax_office=?,phone=?,email=?,city=?,district=?,address=?,payment_term_days=?,risk_limit=?,note=? WHERE id=?`)
      .run(input.name, input.taxNumber || null, input.taxOffice || null, input.phone || null, input.email || null, input.city || null, input.district || null, input.address || null, input.paymentTermDays, input.riskLimit, input.note || null, id);
    db.prepare("DELETE FROM customer_tags WHERE customer_id=?").run(id);
    const addTag = db.prepare(`INSERT INTO customer_tags (customer_id,tag) VALUES (?,?)`);
    for (const tag of new Set(input.tags)) addTag.run(id, tag);
    audit(req.user.id, "CUSTOMER_UPDATED", "customer", id, previous, input, req.ip, req.correlationId);
  });
  res.json({ message: "Cari bilgileri güncellendi." });
});

// Cari silme: kayıt pasife alınır (listelerden kalkar), geçmiş siparişler, cari hareketleri ve
// raporlar korunur. Açık bakiye veya sürmekte olan iş varsa silinmez; neden kullanıcıya söylenir.
app.delete("/api/customers/:id", allow("ADMIN"), (req, res) => {
  const id = Number(req.params.id);
  const customer = db.prepare(`SELECT id,code,name,${companyBalanceSql()} balance FROM customers WHERE id=? AND active=1`).get(id) as { id: number; code: string; name: string; balance: number } | undefined;
  if (!customer) return res.status(404).json({ message: "Cari bulunamadı." });
  const open = db.prepare(`SELECT
    (SELECT COUNT(*) FROM sales WHERE customer_id=? AND status IN ('DRAFT','PENDING_APPROVAL','REVISION_REQUESTED')) openOrders,
    (SELECT COUNT(*) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.customer_id=? AND s.status IN ('APPROVED','COMPLETED')
      AND si.quantity > COALESCE((SELECT SUM(shi.quantity) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status<>'CANCELLED'),0)) unshippedLines,
    (SELECT COUNT(*) FROM negotiable_instruments WHERE company=current_company() AND customer_id=? AND status NOT IN ('COLLECTED','CANCELLED','ENDORSED','ASSIGNED','RETURNED')) openInstruments,
    (SELECT COUNT(*) FROM shipments WHERE customer_id=? AND status NOT IN ('DELIVERED','CANCELLED')) openShipments`).get(id, id, id, id) as { openOrders: number; unshippedLines: number; openInstruments: number; openShipments: number };
  const reasons: string[] = [];
  if(db.prepare("SELECT company FROM account_transactions WHERE customer_id=? GROUP BY company HAVING ABS(SUM(debit-credit))>=0.01").all(id).length&&Math.abs(customer.balance)<0.01)reasons.push("Diğer şirket hesabında açık bakiye var");
  if (Math.abs(customer.balance) >= 0.01) reasons.push(`${Math.abs(customer.balance).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL ${customer.balance > 0 ? "alacak" : "borç / avans"} bakiyesi var`);
  if (open.openOrders) reasons.push(`${open.openOrders} taslak veya onay bekleyen sipariş var`);
  if (open.unshippedLines) reasons.push("onaylı siparişte sevk edilmemiş ürün var");
  if (open.openInstruments) reasons.push(`${open.openInstruments} açık çek / senet var`);
  if (open.openShipments) reasons.push(`${open.openShipments} tamamlanmamış sevkiyat var`);
  if (reasons.length) return res.status(409).json({ message: `${customer.name} silinemez: ${reasons.join("; ")}. Önce bunları kapatın.`, reasons });
  db.prepare("UPDATE customers SET active=0 WHERE id=?").run(id);
  audit(req.user.id, "CUSTOMER_DELETED", "customer", id, { code: customer.code, name: customer.name, active: 1 }, { active: 0 }, req.ip, req.correlationId);
  res.json({ message: `${customer.name} carisi silindi. Geçmiş sipariş ve hareketleri raporlarda korunur.` });
});

app.put('/api/customers/:id/agro-source',allow('ADMIN','SALES','ACCOUNTING'),(req,res)=>{
 const parsed=z.object({isAgro:z.boolean(),expectedIsAgro:z.boolean()}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({message:'Agro kaynak seçimi geçersiz.'});
 const id=Number(req.params.id),before=db.prepare('SELECT id,is_agro isAgro FROM customers WHERE id=?').get(id) as {id:number;isAgro:number}|undefined;
 if(!before)return res.status(404).json({message:'Cari bulunamadı.'});
 if(Boolean(before.isAgro)!==parsed.data.expectedIsAgro)return res.status(409).json({message:'Cari kaynak bilgisi değişti; sayfayı yenileyin.'});
 transaction(()=>{
  db.prepare('UPDATE customers SET is_agro=? WHERE id=?').run(parsed.data.isAgro?1:0,id);
  audit(req.user.id,'CUSTOMER_AGRO_SOURCE_CHANGED','customer',id,{isAgro:Boolean(before.isAgro)},{isAgro:parsed.data.isAgro},req.ip,req.correlationId);
 });
 res.json({message:'Cari edinme kaynağı güncellendi; geçmiş finansal tutarlar değişmedi.',isAgro:parsed.data.isAgro});
});

app.put("/api/customers/:id/note", allow("ADMIN", "SALES", "ACCOUNTING"), (req, res) => {
  const parsed = z.object({ note: z.string().trim().max(1000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Not en fazla 1000 karakter olabilir." });
  const id = Number(req.params.id);
  const previous = db.prepare("SELECT note FROM customers WHERE id=? AND active=1").get(id) as { note: string | null } | undefined;
  if (!previous) return res.status(404).json({ message: "Cari bulunamadı." });
  db.prepare("UPDATE customers SET note=? WHERE id=?").run(parsed.data.note || null, id);
  audit(req.user.id, "CUSTOMER_NOTE_UPDATED", "customer", id, previous, parsed.data, req.ip, req.correlationId);
  res.json({ message: "Cari notu kaydedildi." });
});

app.get("/api/account-activity", allow("ADMIN","SALES","ACCOUNTING","AUDITOR"), (req,res)=>{
  if(req.user.role!=="ADMIN"&&!req.user.permissions?.includes("CUSTOMERS"))return res.status(403).json({message:"Cari hareketlerini görüntüleme yetkiniz bulunmuyor."});
  const isoDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>{const date=new Date(value+"T12:00:00Z");return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;});
  const parsed=z.object({scope:z.enum(["REAL","TEST","ALL"]).default("REAL"),market:z.enum(["ALL","DOMESTIC","FOREIGN"]).default("ALL"),orderKind:z.enum(["ALL","MACHINE","SPARE_PART"]).default("ALL"),customerId:z.coerce.number().int().positive().optional(),from:isoDate.optional(),to:isoDate.optional(),kind:z.enum(["ALL","ACCOUNT","SHIPMENT","INSTRUMENT"]).optional(),method:z.enum(["ALL","CASH","CREDIT_CARD","BANK_TRANSFER","CHECK","PROMISSORY_NOTE","REFUND"]).optional(),search:z.string().max(100).optional(),format:z.enum(["CSV"]).optional(),page:z.coerce.number().int().min(1).max(1000000).default(1)}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({message:"Hareket filtreleri geçersiz."});
  if(parsed.data.from&&parsed.data.to&&parsed.data.from>parsed.data.to)return res.status(400).json({message:"Başlangıç tarihi bitiş tarihinden sonra olamaz."});
  if(parsed.data.customerId&&!db.prepare("SELECT id FROM customers WHERE id=?").get(parsed.data.customerId))return res.status(404).json({message:"Cari bulunamadı."});
  const report=accountActivity(db,{...parsed.data,customerPredicate:`(${responsibleCustomerSql(req.user,"customers")}) AND (${agroScope(req,"customers")})`},parsed.data.format==="CSV");
  if(parsed.data.format==="CSV"){
    const fields=["date","customerCode","customerName","kind","description","method","debit","credit","runningBalance","saleNumber","shipmentNumber","instrumentNumber","quantity","unit","unitPrice","shipmentValue","currency","shipmentTryValue","status","createdBy","createdByEmail","country","isForeign","orderKind"];
    const cell=(value:unknown):CsvCell=>value==null?null:typeof value==="number"||typeof value==="string"?value:String(value);
    const csv=makeCsv(["Tarih","Cari kodu","Cari","Hareket türü","Açıklama","Ödeme yöntemi","Borç TL","Alacak TL","Cari bakiyesi TL","Sipariş","Sevkiyat","Evrak","Miktar","Birim","Sipariş birim fiyatı","Sevk değeri","Para birimi","Sevk değeri TL","Durum","İşlemi yapan","Güncel hesap e-postası","Ülke","Bölge","Sipariş türü","Veri kapsamı (REAL/TEST/ALL)","İşlem şirketi"],report.rows.map(row=>[...fields.map(field=>field==="isForeign"?(row.isForeign?"Yurt dışı":"Yurt içi"):field==="orderKind"?(row.orderKind==="MACHINE"?"Ana mamul":row.orderKind==="SPARE_PART"?"Yedek parça":"Siparişe bağlı değil"):cell(row[field])),parsed.data.scope,currentCompany()]));
    res.setHeader("Content-Disposition",'attachment; filename="cari-hesap-sevkiyat-hareketleri.csv"');
    return res.type("text/csv; charset=utf-8").send(csv);
  }
  res.json(report);
});

// A narrow, read-only customer history; this does not grant receipt creation or correction.
app.get("/api/customers/:id/account-history",(req,res)=>{
  if(!canReadCustomerHistory(req.user))return res.status(403).json({message:"Cari finansal geçmişini görüntüleme yetkiniz bulunmuyor."});
  const id=Number(req.params.id);if(!db.prepare("SELECT id FROM customers WHERE id=?").get(id))return res.status(404).json({message:"Cari bulunamadı."});
  res.json({transactions:linkedAccountTransactions(id,req)});
});

app.get("/api/customers/:id/ledger", (req, res) => {
  const id = Number(req.params.id);
  const customer = db
    .prepare(
      `SELECT id,code,name,${companyBalanceSql()} balance,risk_limit riskLimit FROM customers WHERE id=?`,
    )
    .get(id);
  if (!customer)
    return res.status(404).json({ message: "Müşteri bulunamadı." });
  const transactions=linkedAccountTransactions(id,req);
  const reconciliations = db
    .prepare(
      "SELECT id,statement_date statementDate,system_balance systemBalance,declared_balance declaredBalance,difference,status,note,created_at createdAt FROM reconciliations WHERE company=current_company() AND customer_id=? ORDER BY id DESC",
    )
    .all(id);
  const schedules=db.prepare(`SELECT ps.id,ps.sale_id saleId,s.number saleNumber,ps.sequence_no sequenceNo,ps.payment_type paymentType,ps.due_date dueDate,ps.foreign_label foreignLabel,ps.foreign_percent foreignPercent,ps.foreign_method foreignMethod,ps.foreign_condition foreignCondition,ps.expected_collection_date expectedCollectionDate,ps.collection_note collectionNote,ps.due_basis dueBasis,ps.base_date baseDate,ps.term_days termDays,ps.account_amount accountAmount,ps.amount,ps.paid_amount paidAmount,ROUND(ps.amount-ps.paid_amount,2) remainingAmount,ps.currency,ps.exchange_rate exchangeRate,ps.status,
    n.id instrumentId,n.number instrumentNumber,n.status instrumentStatus,n.issuer,n.serial_number serialNumber,n.bank_name bankName
    FROM payment_schedules ps JOIN sales s ON s.id=ps.sale_id LEFT JOIN negotiable_instruments n ON n.payment_schedule_id=ps.id AND n.status<>'CANCELLED'
    WHERE s.customer_id=? AND ${responsibleSaleSql(req.user)} AND s.status IN ('APPROVED','COMPLETED') AND ps.sequence_no>0 AND ps.status NOT IN ('PAID','CANCELLED') ORDER BY ps.due_date,ps.id`).all(id);
  // Düzeltilebilir avans kayıtları: vadeye bağlı olmayan tahsilatlar ve açılış bakiyesi (devir).
  const advanceReceipts=db.prepare(`SELECT r.id,COALESCE(r.sale_id,(SELECT ps.sale_id FROM payment_schedules ps WHERE ps.id=r.payment_schedule_id)) saleId,r.number,r.method,r.receipt_date receiptDate,r.account_amount accountAmount,r.amount,r.currency,r.exchange_rate exchangeRate,r.try_amount tryAmount,r.reference,r.note,u.name createdBy
    FROM receipts r LEFT JOIN users u ON u.id=r.created_by WHERE r.company=current_company() AND r.customer_id=? AND r.status='COMPLETED' AND r.payment_schedule_id IS NULL ORDER BY r.receipt_date DESC,r.id DESC`).all(id);
  const opening=openingBalanceOf(id);
  const receipts=db.prepare(`SELECT r.id,COALESCE(r.sale_id,(SELECT ps.sale_id FROM payment_schedules ps WHERE ps.id=r.payment_schedule_id)) saleId,r.number,r.method,r.receipt_date receiptDate,r.account_amount accountAmount,r.amount,r.currency,r.exchange_rate exchangeRate,r.try_amount tryAmount,r.status,r.note,r.reference,r.payment_schedule_id paymentScheduleId,u.name createdBy,u.email createdByEmail FROM receipts r LEFT JOIN users u ON u.id=r.created_by WHERE r.company=current_company() AND r.customer_id=? ORDER BY r.receipt_date DESC,r.id DESC`).all(id);
  res.json({ customer, transactions, reconciliations, schedules:schedules.map(row=>({...row,canManage:canManageLinkedSale(req.user,row.saleId)})),advanceReceipts:advanceReceipts.map(row=>({...row,canEdit:canManageLinkedSale(req.user,row.saleId)})),opening,receipts:receipts.map(row=>({...row,canEdit:canManageLinkedSale(req.user,row.saleId)})) });
});

/** Carinin açılış bakiyesi (devir) ve düzeltmelerinin net tutarı; işaret: + borç, − avans. */
function openingBalanceOf(customerId: number) {
  const first = db.prepare("SELECT transaction_date date,currency,exchange_rate rate FROM account_transactions WHERE company=current_company() AND customer_id=? AND transaction_type='OPENING_BALANCE'").get(customerId) as
    { date: string; currency: string | null; rate: number | null } | undefined;
  if (!first) return null;
  const net = db.prepare("SELECT COALESCE(SUM(debit-credit),0) n FROM account_transactions WHERE company=current_company() AND customer_id=? AND transaction_type IN ('OPENING_BALANCE','OPENING_BALANCE_ADJUSTMENT')").get(customerId) as { n: number };
  const rate = first.rate || 1;
  return { date: first.date, currency: first.currency || "TRY", exchangeRate: rate, amount: Number((net.n / rate).toFixed(2)), tryAmount: Number(net.n.toFixed(2)) };
}

// Eski dönem: cari kartından tek cariye elle devir bakiyesi ve siparişe bağlı olmayan eski çek / senetler.
app.get("/api/customers/:id/legacy", allow("ADMIN", "ACCOUNTING", "AUDITOR"), (req, res) => {
  const customerId = Number(req.params.id);
  const customer = db.prepare(`SELECT id,name,${companyBalanceSql()} balance,active FROM customers WHERE id=?`).get(customerId) as { id: number; name: string; balance: number; active: number } | undefined;
  if (!customer) return res.status(404).json({ message: "Cari bulunamadı." });
  const instruments = db.prepare(`SELECT n.id,n.number,n.instrument_type instrumentType,n.issuer,n.serial_number serialNumber,n.bank_name bankName,n.issue_date issueDate,n.due_date dueDate,
      n.amount,n.currency,n.exchange_rate exchangeRate,n.try_amount tryAmount,n.status,n.current_holder currentHolder,lm.movement_date receivedDate,lm.note,
      EXISTS(SELECT 1 FROM account_transactions t WHERE t.source_type='LEGACY_INSTRUMENT' AND t.source_id=n.id) includedInOpening
    FROM negotiable_instruments n JOIN instrument_movements lm ON lm.instrument_id=n.id AND lm.movement_kind='LEGACY_INTAKE'
    WHERE n.company=current_company() AND n.customer_id=? ORDER BY n.due_date,n.id`).all(customerId);
  res.json({ customer: { id: customer.id, name: customer.name, balance: customer.balance, active: customer.active }, opening: openingBalanceOf(customerId), instruments });
});

const singleOpeningSchema = z.object({
  amount: z.number().finite().multipleOf(0.01).refine((v) => Math.abs(v) >= 0.01 && Math.abs(v) < 1e11, "Tutar geçersiz."),
  currency: z.enum(["TRY", "USD", "EUR"]).default("TRY"),
  exchangeRate: z.number().positive().default(1),
  date: z.string().date(),
  note: z.string().trim().max(300).optional(),
});
app.post("/api/customers/:id/opening-balance", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = singleOpeningSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Eski dönem bakiyesi için tutar, tarih ve para birimi zorunludur." });
  const input = parsed.data;
  if (input.currency === "TRY" && input.exchangeRate !== 1) return res.status(400).json({ message: "TL işlemlerde kur 1 olmalıdır." });
  if (input.date > istanbulToday()) return res.status(400).json({ message: "Devir tarihi bugünden ileri olamaz." });
  const customerId = Number(req.params.id);
  const customer = db.prepare("SELECT id,name FROM customers WHERE id=? AND active=1").get(customerId) as { id: number; name: string } | undefined;
  if (!customer) return res.status(404).json({ message: "Cari bulunamadı veya pasif." });
  try {
    transaction(() => {
      if (db.prepare("SELECT 1 FROM account_transactions WHERE company=current_company() AND customer_id=? AND transaction_type='OPENING_BALANCE'").get(customerId))
        throw new Error("Bu cariye daha önce eski dönem bakiyesi girilmiş. Tutar yanlışsa Düzelt ile değiştirin.");
      const tryAmount = Number((Math.abs(input.amount) * input.exchangeRate).toFixed(2));
      postLedger({ customerId, type: "OPENING_BALANCE", date: input.date, description: `Açılış bakiyesi (devir)${input.note ? ` · ${input.note}` : ""}`.slice(0, 300),
        debit: input.amount > 0 ? tryAmount : 0, credit: input.amount < 0 ? tryAmount : 0, currency: input.currency, foreignAmount: Math.abs(input.amount), rate: input.exchangeRate,
        sourceType: "OPENING_BALANCE", sourceId: customerId, actorId: req.user.id });
      audit(req.user.id, "OPENING_BALANCE_POSTED", "customer", customerId, null, { ...input, manual: true }, req.ip, req.correlationId);
    });
  } catch (error) { return res.status(409).json({ message: error instanceof Error ? error.message : "Eski dönem bakiyesi kaydedilemedi." }); }
  res.status(201).json({ message: `${customer.name} carisine eski dönem ${input.amount > 0 ? "borcu" : "avansı"} işlendi.` });
});

const legacyInstrumentSchema = z.object({
  instrumentType: z.enum(["CHECK", "PROMISSORY_NOTE"]),
  amount: z.number().positive().multipleOf(0.01).max(1e11),
  currency: z.enum(["TRY", "USD", "EUR"]).default("TRY"),
  exchangeRate: z.number().positive().default(1),
  issuer: z.string().trim().min(2).max(160),
  serialNumber: z.string().trim().min(1).max(80),
  bankName: z.string().trim().max(120).optional().transform((v) => v || undefined),
  issueDate: z.string().date(),
  dueDate: z.string().date(),
  receivedDate: z.string().date(),
  balanceEffect: z.enum(["INCLUDED_IN_OPENING", "REDUCE_BALANCE"]),
  note: z.string().trim().max(500).optional().transform((v) => v || undefined),
});
app.post("/api/customers/:id/legacy-instruments", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = legacyInstrumentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Evrak türü, tutar, keşideci / borçlu, seri no ve tarihler zorunludur." });
  const input = parsed.data;
  const customerId = Number(req.params.id);
  const label = input.instrumentType === "CHECK" ? "Çek" : "Senet";
  if (input.instrumentType === "CHECK" && !input.bankName) return res.status(400).json({ message: "Çek için banka adı zorunludur." });
  if (input.currency === "TRY" && input.exchangeRate !== 1) return res.status(400).json({ message: "TL işlemlerde kur 1 olmalıdır." });
  if (input.receivedDate > istanbulToday()) return res.status(400).json({ message: "Teslim alma tarihi bugünden ileri olamaz." });
  if (input.dueDate < input.issueDate) return res.status(400).json({ message: `${label} vadesi düzenleme tarihinden önce olamaz.` });
  const customer = db.prepare("SELECT id,name FROM customers WHERE id=? AND active=1").get(customerId) as { id: number; name: string } | undefined;
  if (!customer) return res.status(404).json({ message: "Cari bulunamadı veya pasif." });
  let created: { id: number; number: string };
  try {
    created = transaction(() => {
      const duplicate = input.instrumentType === "CHECK"
        ? db.prepare("SELECT number FROM negotiable_instruments WHERE company=current_company() AND instrument_type='CHECK' AND lower(trim(serial_number))=lower(?) AND lower(trim(bank_name))=lower(?) AND lower(trim(issuer))=lower(?)").get(input.serialNumber, input.bankName ?? "", input.issuer)
        : db.prepare("SELECT number FROM negotiable_instruments WHERE company=current_company() AND instrument_type='PROMISSORY_NOTE' AND customer_id=? AND lower(trim(serial_number))=lower(?) AND lower(trim(issuer))=lower(?)").get(customerId, input.serialNumber, input.issuer);
      if (duplicate) throw new Error(`Bu ${label.toLowerCase()} zaten kayıtlı (${(duplicate as { number: string }).number}).`);
      const tryAmount = Number((input.amount * input.exchangeRate).toFixed(2));
      const inserted = db.prepare(`INSERT INTO negotiable_instruments (company,number,instrument_type,customer_id,due_date,amount,currency,exchange_rate,try_amount,status,current_holder,issuer,serial_number,bank_name,issue_date,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?,'IN_PORTFOLIO','Çelmak',?,?,?,?,?)`)
        .run(`TMP-LEGACY-${randomUUID()}`, input.instrumentType, customerId, input.dueDate, input.amount, input.currency, input.exchangeRate, tryAmount, input.issuer, input.serialNumber, input.bankName ?? null, input.issueDate, req.user.id);
      const id = Number(inserted.lastInsertRowid);
      const number = `EVR-ESK-${input.instrumentType === "CHECK" ? "C" : "S"}-${String(id).padStart(6, "0")}`;
      db.prepare("UPDATE negotiable_instruments SET number=? WHERE id=?").run(number, id);
      db.prepare("INSERT INTO instrument_movements (instrument_id,from_status,to_status,counterparty,movement_date,note,created_by,movement_kind) VALUES (?,'PLANNED','IN_PORTFOLIO','Çelmak',?,?,?,'LEGACY_INTAKE')")
        .run(id, input.receivedDate, input.note ?? null, req.user.id);
      // Teslim kaydı her zaman yazılır: karşılıksız / iade / tahsil akışları bu kayda bakarak müşteri borcunu doğru açar veya kapatır.
      postLedger({ customerId, type: "INSTRUMENT_RECEIVED", date: input.receivedDate, description: `${number} eski dönem ${label.toLowerCase()}i teslim alındı · ${input.serialNumber}`.slice(0, 300),
        credit: tryAmount, currency: input.currency, foreignAmount: input.amount, rate: input.exchangeRate, sourceType: "INSTRUMENT_RECEIVED", sourceId: id, actorId: req.user.id });
      // Devir bakiyesi net girildiyse (evrak zaten düşülmüşse) aynı tutar karşılık satırıyla geri eklenir; cari bakiyesi değişmez.
      if (input.balanceEffect === "INCLUDED_IN_OPENING")
        postLedger({ customerId, type: "LEGACY_INSTRUMENT", date: input.receivedDate, description: `${number} eski dönem ${label.toLowerCase()}i · devir bakiyesinde zaten düşülmüş`.slice(0, 300),
          debit: tryAmount, currency: input.currency, foreignAmount: input.amount, rate: input.exchangeRate, sourceType: "LEGACY_INSTRUMENT", sourceId: id, actorId: req.user.id });
      audit(req.user.id, "LEGACY_INSTRUMENT_RECEIVED", "negotiable_instrument", id, null, { number, customerId, ...input }, req.ip, req.correlationId);
      return { id, number };
    });
  } catch (error) { return res.status(409).json({ message: error instanceof Error ? error.message : "Eski dönem evrakı kaydedilemedi." }); }
  res.status(201).json({ ...created, message: `${created.number} eski dönem ${label.toLowerCase()}i portföye alındı${input.balanceEffect === "REDUCE_BALANCE" ? " ve cari bakiyesinden düşüldü" : "; cari bakiyesi değişmedi"}.` });
});

const receiptSchema = z.object({
  customerId: z.number().int().positive(),
  saleId: z.number().int().positive().optional(),
  paymentScheduleId: z.number().int().positive().optional(),
  method: z.enum(["CASH", "CREDIT_CARD", "BANK_TRANSFER", "CHECK"]),
  receiptDate: z.string().date(),
  overpaymentPolicy:z.literal("CREDIT_BALANCE").optional(),
  amount: z.number().positive().multipleOf(0.01),
  currency: z.enum(["TRY", "USD", "EUR"]),
  exchangeRate: z.number().positive(),
  reference: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
});
app.post("/api/receipts", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = receiptSchema.safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({ message: "Tahsilat bilgileri eksik veya geçersiz." });
  const input = parsed.data;
  const mutation=mutationKey(req,"receipt",input);const previous=previousMutation(req,mutation);if(previous)return res.status(201).json(previous);
  if(input.currency==="TRY" && input.exchangeRate!==1) return res.status(400).json({message:"TL işlemlerde kur 1 olmalıdır."});
  if(input.receiptDate>istanbulToday()) return res.status(400).json({message:"Tahsilat tarihi bugünden ileri olamaz; gelecek ödemeyi vade planına ekleyin."});
  if(input.method==="CHECK") return res.status(400).json({message:"Çek için çek teslim alma ekranını kullanın; çek bilgileri olmadan tahsilat kaydedilemez."});
  if(input.saleId){const linked=db.prepare("SELECT customer_id,status FROM sales WHERE id=?").get(input.saleId) as {customer_id:number;status:string}|undefined;if(!linked||linked.customer_id!==input.customerId||!["APPROVED","COMPLETED"].includes(linked.status))return res.status(400).json({message:"Seçilen sipariş bu cariye ait ve onaylanmış olmalıdır."});}
  const customer = db
    .prepare("SELECT id,name,is_foreign FROM customers WHERE id=? AND active=1")
    .get(input.customerId);
  if (!customer)
    return res.status(404).json({ message: "Müşteri bulunamadı." });
  const schedule=input.paymentScheduleId?db.prepare(`SELECT ps.id,ps.sale_id saleId,ps.account_amount accountAmount,ps.amount,ps.paid_amount paidAmount,ps.currency,ps.status,ps.payment_type paymentType,s.status saleStatus,s.customer_id customerId FROM payment_schedules ps JOIN sales s ON s.id=ps.sale_id WHERE ps.id=?`).get(input.paymentScheduleId) as {id:number;saleId:number;accountAmount:number;amount:number;paidAmount:number;currency:string;status:string;paymentType:string;saleStatus:string;customerId:number}|undefined:undefined;
  if(input.paymentScheduleId&&!schedule)return res.status(404).json({message:"Seçilen vade bulunamadı."});
  if(schedule&&input.saleId&&input.saleId!==schedule.saleId)return res.status(400).json({message:"Sipariş ve ödeme vadesi birbiriyle uyuşmuyor."});
  if(schedule&&!["APPROVED","COMPLETED"].includes(schedule.saleStatus))return res.status(409).json({message:"Onaylanmamış siparişin vadesi tahsil edilemez."});
  if(schedule&&["CHECK","PROMISSORY_NOTE"].includes(schedule.paymentType))return res.status(400).json({message:"Çek/senet tahsilatı evrak hareketi üzerinden yapılmalıdır."});
  if(schedule&&schedule.customerId!==input.customerId)return res.status(400).json({message:"Seçilen vade bu müşteriye ait değil."});
  if(schedule&&["PAID","CANCELLED"].includes(schedule.status))return res.status(409).json({message:"Seçilen vade zaten kapalı."});
  if(schedule&&schedule.currency!==input.currency)return res.status(400).json({message:`Bu vade ${schedule.currency} para birimiyle tahsil edilmelidir.`});
  const scheduleRemaining=schedule?Number((schedule.amount-schedule.paidAmount).toFixed(2)):0;
  if(schedule&&input.amount>scheduleRemaining&&Number(customer.is_foreign))return res.status(400).json({message:"Yurt dışı ödeme planında kalan tutar aşılamaz; ayrı yurt dışı ödeme kurgusunu kullanın."});
  if(schedule&&input.amount>scheduleRemaining&&input.overpaymentPolicy!=="CREDIT_BALANCE")return res.status(400).json({message:`Tahsilat kalan vade tutarını aşamaz. Kalan: ${scheduleRemaining} ${schedule.currency}`});
  const result = transaction(() => {
    const inserted = db
      .prepare(
        `INSERT INTO receipts (company,customer_id,sale_id,payment_schedule_id,method,receipt_date,amount,currency,exchange_rate,try_amount,reference,note,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        input.customerId,
        input.saleId || schedule?.saleId || null,
        input.paymentScheduleId || null,
        input.method,
        input.receiptDate,
        input.amount,
        input.currency,
        input.exchangeRate,
        Number((input.amount * input.exchangeRate).toFixed(2)),
        input.reference || null,
        input.note || null,
        req.user.id,
      );
    const id = Number(inserted.lastInsertRowid);
    const allocation=schedule?receiptAllocation(input.amount,scheduleRemaining,schedule.amount,schedule.accountAmount,Number(db.prepare("SELECT COALESCE(SUM(account_amount-(amount-COALESCE(schedule_amount,amount))),0) n FROM receipts WHERE payment_schedule_id=? AND status='COMPLETED' AND id<>?").get(schedule.id,id)?.n||0)):{scheduleAmount:input.amount,accountAmount:0};
    db.prepare("UPDATE receipts SET account_amount=?,schedule_amount=? WHERE id=?").run(allocation.accountAmount,allocation.scheduleAmount,id);
    const number = `THS-${istanbulToday().slice(0,4)}-${String(id).padStart(6, "0")}`;
    db.prepare("UPDATE receipts SET number=? WHERE id=?").run(number, id);
    postLedger({
      customerId: input.customerId,
      type:
        input.method === "CASH"
          ? "CASH_RECEIPT"
          : input.method === "CREDIT_CARD" ? "CARD_RECEIPT"
          : input.method === "CHECK"
            ? "INSTRUMENT_RECEIPT"
            : "BANK_RECEIPT",
      date: input.receiptDate,
      description: `${number} tahsilat`,
      credit: input.amount * input.exchangeRate,
      currency: input.currency,
      foreignAmount: input.amount,
      rate: input.exchangeRate,
      sourceType: "RECEIPT",
      sourceId: id,
      actorId: req.user.id,
    });
    if (input.paymentScheduleId&&schedule){const newPaid=Number((schedule.paidAmount+allocation.scheduleAmount).toFixed(2));db.prepare("UPDATE payment_schedules SET paid_amount=?,status=CASE WHEN ?>=amount THEN 'PAID' ELSE 'PLANNED' END WHERE id=?").run(newPaid,newPaid,input.paymentScheduleId)}
    audit(
      req.user.id,
      "RECEIPT_CREATED",
      "receipt",
      id,
      null,
      { number, ...input, ...allocation },
      req.ip,
      req.correlationId,
    );
    const response = { id, number, message:allocation.accountAmount>0?`Tahsilat kaydedildi; ${allocation.accountAmount.toLocaleString("tr-TR")} ${input.currency} cari borç/alacak bakiyesine uygulandı.`:"Tahsilat cariye işlendi." };
    rememberMutation(req,mutation,response);return response;
  });
  res.status(201).json({ ...result, message: "Tahsilat cariye işlendi." });
});

app.post(
  "/api/receipts/:id/reverse",
  allow("ADMIN", "ACCOUNTING"),
  (req, res) => {
    const reason=z.string().trim().min(3).max(300).safeParse(req.body?.reason);
    if(!reason.success)return res.status(400).json({message:"İptal nedeni en az 3 karakter olmalıdır."});
    const receipt = db
      .prepare("SELECT * FROM receipts WHERE company=current_company() AND id=? AND status='COMPLETED'")
      .get(Number(req.params.id)) as
      | {
          id: number;
          number: string;
          method: string;
          customer_id: number;
          try_amount: number;
          currency: string;
          amount: number;
          exchange_rate: number;
          payment_schedule_id: number | null;
          schedule_amount:number|null;
        }
      | undefined;
    if (!receipt)
      return res.status(404).json({ message: "Aktif tahsilat bulunamadı." });
    if(["CHECK","PROMISSORY_NOTE"].includes(receipt.method))return res.status(409).json({message:"Çek/senet tahsilatı normal tahsilat olarak iptal edilemez. Evrak hareketi ve banka kaydı birlikte kontrol edilmelidir."});
    const original=db.prepare("SELECT id FROM account_transactions WHERE company=current_company() AND source_type='RECEIPT' AND source_id=?").get(receipt.id) as {id:number}|undefined;
    if(!original)return res.status(409).json({message:"Tahsilatın cari hareketi bulunamadı; kayıt değiştirilmedi."});
    transaction(() => {
      db.prepare("UPDATE receipts SET status='REVERSED' WHERE id=?").run(
        receipt.id,
      );
      postLedger({
        customerId: receipt.customer_id,
        type: "RECEIPT_REVERSAL",
        date: istanbulToday(),
        description: `${receipt.number} ters kayıt — ${reason.data}`,
        debit: receipt.try_amount,
        currency: receipt.currency,
        foreignAmount: receipt.amount,
        rate: receipt.exchange_rate,
        sourceType: "RECEIPT_REVERSAL",
        sourceId: receipt.id,
        actorId: req.user.id,
        reversalOfId: original.id,
      });
      if (receipt.payment_schedule_id){const schedule=db.prepare('SELECT amount,paid_amount paidAmount FROM payment_schedules WHERE id=?').get(receipt.payment_schedule_id) as {amount:number;paidAmount:number};const newPaid=Math.max(0,Number((schedule.paidAmount-(receipt.schedule_amount??receipt.amount)).toFixed(2)));db.prepare("UPDATE payment_schedules SET paid_amount=?,status=CASE WHEN ?>=amount THEN 'PAID' ELSE 'PLANNED' END WHERE id=?").run(newPaid,newPaid,receipt.payment_schedule_id)}
      audit(
        req.user.id,
        "RECEIPT_REVERSED",
        "receipt",
        receipt.id,
        null,
        { reason: reason.data },
        req.ip,
        req.correlationId,
      );
    });
    res.json({ message: "Tahsilat ters kayıtla iptal edildi." });
  },
);

// Avans / tahsilat düzeltme: kayıt silinmez; eski tahsilat ters kayıtla kapanır, doğru tutarla yenisi açılır.
const receiptCorrectionSchema = z.object({
  method: z.enum(["CASH", "CREDIT_CARD", "BANK_TRANSFER"]),
  receiptDate: z.string().date(),
  amount: z.number().positive().multipleOf(0.01),
  exchangeRate: z.number().positive(),
  reference: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
  reason: z.string().trim().min(3).max(300),
});
app.put("/api/receipts/:id", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = receiptCorrectionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Tutar, tarih ve düzeltme nedeni zorunludur." });
  const input = parsed.data;
  if (input.receiptDate > istanbulToday()) return res.status(400).json({ message: "Tahsilat tarihi bugünden ileri olamaz." });
  const old = db.prepare("SELECT * FROM receipts WHERE company=current_company() AND id=? AND status='COMPLETED'").get(Number(req.params.id)) as
    { id: number; number: string; customer_id: number; sale_id: number | null; payment_schedule_id: number | null; account_amount:number; method: string; receipt_date: string; amount: number; currency: string; exchange_rate: number; try_amount: number } | undefined;
  if (!old) return res.status(404).json({ message: "Aktif tahsilat bulunamadı." });
  if (old.payment_schedule_id) return res.status(409).json({ message: "Vadeye bağlı tahsilat burada düzeltilemez; Tahsilatlar ekranından iptal edip yeniden girin." });
  if (["CHECK","PROMISSORY_NOTE"].includes(old.method)) return res.status(409).json({ message: "Çekle alınan avans Çek ve Senetler ekranından düzeltilir." });
  if (old.currency === "TRY" && input.exchangeRate !== 1) return res.status(400).json({ message: "TL işlemlerde kur 1 olmalıdır." });
  const result = transaction(() => {
    db.prepare("UPDATE receipts SET status='REVERSED' WHERE id=?").run(old.id);
    const original = db.prepare("SELECT id FROM account_transactions WHERE company=current_company() AND source_type='RECEIPT' AND source_id=?").get(old.id) as { id: number } | undefined;
    postLedger({ customerId: old.customer_id, type: "RECEIPT_REVERSAL", date: input.receiptDate, description: `${old.number} düzeltme için ters kayıt · ${input.reason}`.slice(0, 300), debit: old.try_amount, currency: old.currency, foreignAmount: old.amount, rate: old.exchange_rate, sourceType: "RECEIPT_REVERSAL", sourceId: old.id, actorId: req.user.id, reversalOfId: original?.id });
    const tryAmount = Number((input.amount * input.exchangeRate).toFixed(2));
    const inserted = db.prepare(`INSERT INTO receipts (company,customer_id,sale_id,payment_schedule_id,method,receipt_date,amount,currency,exchange_rate,try_amount,reference,note,created_by) VALUES (current_company(),?,?,NULL,?,?,?,?,?,?,?,?,?)`)
      .run(old.customer_id, old.sale_id, input.method, input.receiptDate, input.amount, old.currency, input.exchangeRate, tryAmount, input.reference || null, input.note || null, req.user.id);
    const id = Number(inserted.lastInsertRowid);
    const number = `THS-${input.receiptDate.slice(0, 4)}-${String(id).padStart(6, "0")}`;
    db.prepare("UPDATE receipts SET number=?,account_amount=? WHERE id=?").run(number,old.account_amount===old.amount?input.amount:0,id);
    postLedger({ customerId: old.customer_id, type: input.method === "CASH" ? "CASH_RECEIPT" : input.method === "CREDIT_CARD" ? "CARD_RECEIPT" : "BANK_RECEIPT", date: input.receiptDate, description: `${number} tahsilat (${old.number} düzeltmesi)`, credit: tryAmount, currency: old.currency, foreignAmount: input.amount, rate: input.exchangeRate, sourceType: "RECEIPT", sourceId: id, actorId: req.user.id });
    audit(req.user.id, "RECEIPT_CORRECTED", "receipt", id, { number: old.number, amount: old.amount, receiptDate: old.receipt_date, method: old.method }, { number, ...input }, req.ip, req.correlationId);
    return { id, number };
  });
  res.json({ ...result, message: `${old.number} düzeltildi; yeni kayıt ${result.number}.` });
});

// Açılış bakiyesi (devir) düzeltme: istenen yeni tutar ile mevcut tutar arasındaki fark ayrı satırla işlenir.
const openingCorrectionSchema = z.object({
  amount: z.number().finite().multipleOf(0.01),
  expectedAmount: z.number().finite().multipleOf(0.01).optional(),
  date: z.string().date(),
  reason: z.string().trim().min(3).max(300),
});
app.put("/api/customers/:id/opening-balance", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = openingCorrectionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Yeni tutar, tarih ve düzeltme nedeni zorunludur." });
  const customerId = Number(req.params.id);
  const opening = openingBalanceOf(customerId);
  if (!opening) return res.status(404).json({ message: "Bu carinin açılış bakiyesi yok. Açılış bakiyesi Cariler ekranındaki aktarımla girilir." });
  const input = parsed.data;
  if(input.expectedAmount!==undefined&&Math.abs(input.expectedAmount-opening.amount)>0.005)return res.status(409).json({message:"Açılış bakiyesi başka bir işlemle değişti. Sayfayı yenileyip güncel tutarı kontrol edin; değişikliğiniz kaydedilmedi."});
  if (input.date > istanbulToday()) return res.status(400).json({ message: "Düzeltme tarihi bugünden ileri olamaz." });
  const difference = Number((input.amount - opening.amount).toFixed(2));
  if (Math.abs(difference) < 0.01) return res.status(400).json({ message: "Tutar değişmedi." });
  transaction(() => {
    const inserted = db.prepare("INSERT INTO opening_balance_adjustments (company,customer_id,adjustment_date,previous_amount,new_amount,currency,exchange_rate,reason,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?)")
      .run(customerId, input.date, opening.amount, input.amount, opening.currency, opening.exchangeRate, input.reason, req.user.id);
    const adjustmentId = Number(inserted.lastInsertRowid);
    const tryAmount = Number((Math.abs(difference) * opening.exchangeRate).toFixed(2));
    const fmt = (v: number) => `${v.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${opening.currency}`;
    postLedger({ customerId, type: "OPENING_BALANCE_ADJUSTMENT", date: input.date, description: `Açılış bakiyesi düzeltmesi · ${fmt(opening.amount)} → ${fmt(input.amount)} · ${input.reason}`.slice(0, 300), debit: difference > 0 ? tryAmount : 0, credit: difference < 0 ? tryAmount : 0, currency: opening.currency, foreignAmount: Math.abs(difference), rate: opening.exchangeRate, sourceType: "OPENING_BALANCE_ADJUSTMENT", sourceId: adjustmentId, actorId: req.user.id });
    audit(req.user.id, "OPENING_BALANCE_CORRECTED", "customer", customerId, { amount: opening.amount }, { ...input, difference }, req.ip, req.correlationId);
  });
  res.json({ message: "Açılış bakiyesi düzeltildi; fark cariye işlendi.", difference });
});

// Adjust the available advance with a traceable difference entry, never overwrite the ledger.
app.put("/api/customers/:id/advance-balance",allow("ADMIN","ACCOUNTING"),(req,res)=>{
  const parsed=z.object({amount:z.number().finite().min(0).max(999999999999),expectedBalance:z.number().finite(),reason:z.string().trim().min(3).max(300)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:"Yeni avans tutarı ve en az 3 karakter düzeltme nedeni zorunludur."});
  try {
    transaction(()=>{
      const customer=db.prepare(`SELECT id,${companyBalanceSql()} balance FROM customers WHERE id=? AND active=1`).get(Number(req.params.id)) as {id:number;balance:number}|undefined;
      if(!customer)throw new Error("Cari bulunamadı.");
      if(Math.abs(customer.balance-parsed.data.expectedBalance)>0.005)throw new Error("Cari bakiyesi değişti. Sayfayı yenileyip güncel tutarla tekrar deneyin.");
      const target= -Number(parsed.data.amount.toFixed(2));
      if(customer.balance>0.005 && parsed.data.amount===0)throw new Error("Bu carinin avansı yok, mevcut borcu var. Sıfır avans girişi borcu kapatmaz.");
      const difference=Number((target-customer.balance).toFixed(2));
      if(Math.abs(difference)<0.01)throw new Error("Avans tutarında değişiklik yapılmadı.");
      const entry=db.prepare("INSERT INTO advance_balance_adjustments (company,customer_id,previous_balance,target_balance,reason,created_by) VALUES (current_company(),?,?,?,?,?)").run(customer.id,customer.balance,target,parsed.data.reason,req.user.id);
      const id=Number(entry.lastInsertRowid);
      postLedger({customerId:customer.id,type:"ADVANCE_ADJUSTMENT",date:istanbulToday(),description:`Avans bakiye düzeltmesi: ${parsed.data.reason}`,debit:Math.max(0,difference),credit:Math.max(0,-difference),currency:"TRY",foreignAmount:Math.abs(difference),rate:1,sourceType:"ADVANCE_ADJUSTMENT",sourceId:id,actorId:req.user.id});
      audit(req.user.id,"ADVANCE_BALANCE_ADJUSTED","customer",customer.id,{balance:customer.balance},{balance:target,reason:parsed.data.reason,adjustmentId:id},req.ip,req.correlationId);
    });
    res.json({message:"Avans bakiyesi fark kaydıyla güncellendi."});
  }catch(error){res.status(409).json({message:error instanceof Error?error.message:"Avans düzeltilemedi."});}
});

const reconciliationSchema = z.object({
  statementDate: z.string().date(),
  declaredBalance: z.number(),
  note: z.string().trim().max(500).optional(),
});
app.post(
  "/api/customers/:id/reconciliations",
  allow("ADMIN", "ACCOUNTING"),
  (req, res) => {
    const parsed = reconciliationSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ message: "Mutabakat bilgileri geçersiz." });
    const customer = db
      .prepare(`SELECT ${companyBalanceSql()} balance FROM customers WHERE id=?`)
      .get(Number(req.params.id)) as { balance: number } | undefined;
    if (!customer)
      return res.status(404).json({ message: "Müşteri bulunamadı." });
    const difference = Number(
      (customer.balance - parsed.data.declaredBalance).toFixed(2),
    );
    const status = difference === 0 ? "MATCHED" : "DISPUTED";
    const result = db
      .prepare(
        "INSERT INTO reconciliations (company,customer_id,statement_date,system_balance,declared_balance,difference,status,note,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?)",
      )
      .run(
        Number(req.params.id),
        parsed.data.statementDate,
        customer.balance,
        parsed.data.declaredBalance,
        difference,
        status,
        parsed.data.note || null,
        req.user.id,
      );
    audit(
      req.user.id,
      "RECONCILIATION_CREATED",
      "reconciliation",
      Number(result.lastInsertRowid),
      null,
      { ...parsed.data, difference, status },
      req.ip,
      req.correlationId,
    );
    res
      .status(201)
      .json({
        message:
          status === "MATCHED"
            ? "Mutabakat sağlandı."
            : "Mutabakat farkı kaydedildi.",
        difference,
        status,
      });
  },
);

app.post(
  "/api/exchange-rates/tcmb",
  allow("ADMIN", "ACCOUNTING"),
  async (req, res) => {
    try {
      const response = await fetch("https://www.tcmb.gov.tr/kurlar/today.xml",{signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw new Error(`TCMB ${response.status}`);
      const xml = await response.text();
      const {rateDate,rates}=parseTcmbRates(xml,istanbulToday());
      transaction(()=>{
        for(const rate of rates)db.prepare("INSERT OR REPLACE INTO exchange_rates (currency,rate_date,rate,source) VALUES (?,?,?,?)").run(rate.currency,rateDate,rate.rate,"TCMB");
      });
      res.json({
        message: `${rateDate.split("-").reverse().join(".")} tarihli TCMB döviz satış kurları güncellendi.`,
        rateDate,
        rates,
      });
    } catch (error) {
      const latest = latestExchangeRates(db);
      res
        .status(503)
        .json({
          message:
            "TCMB bağlantısı kurulamadı; son başarılı kurlar döndürüldü.",
          stale: true,
          rates: latest,
          detail: error instanceof Error ? error.message : "Hata",
        });
    }
  },
);

app.get("/api/products", (_req, res) => {
  res.json(
    db
      .prepare(
        `SELECT id, code, name, unit, unit_price unitPrice, minimum_price minimumPrice,
    vat_rate vatRate, stock_quantity stockQuantity, part_category partCategory, inventory_source inventorySource,
    external_id externalId, product_group productGroup, product_subgroup productSubgroup, manufacturer_model manufacturerModel,
    manual_price manualPrice, stock_tracking stockTracking,export_config_only exportConfigOnly,
    CASE WHEN json_valid(technical_json) THEN json_extract(technical_json,'$.hsCode') END technicalHsCode,
    CASE WHEN json_valid(technical_json) THEN json_extract(technical_json,'$.netKg') END technicalNetKg,
    CASE WHEN json_valid(technical_json) THEN json_extract(technical_json,'$.grossKg') END technicalGrossKg,
    (SELECT GROUP_CONCAT(DISTINCT e.model) FROM part_catalog_entries e WHERE e.product_id=products.id) catalogModels,
    (SELECT json_group_array(json_object('dealer',e.dealer_price,'retail',e.retail_price,'source',e.source,'page',e.page,'warning',e.warning)) FROM part_catalog_entries e WHERE e.product_id=products.id) catalogReferences
    FROM products WHERE active=1 AND is_custom=0 ${marketAccessOf(_req.user)==='DOMESTIC'?'AND export_config_only=0':''} ORDER BY CASE WHEN product_group IS NULL THEN 1 ELSE 0 END, product_group, name`,
      )
      .all(),
  );
});

app.get("/api/configuration", (_req, res) => {
  const settings = Object.fromEntries(
    (
      db.prepare("SELECT key,value FROM system_settings").all() as {
        key: string;
        value: string;
      }[]
    ).map((x) => [x.key, x.value]),
  );
  const rates = db
    .prepare(
      "SELECT currency, rate_date rateDate, rate, source FROM exchange_rates ORDER BY rate_date DESC, CASE source WHEN 'TCMB' THEN 0 ELSE 1 END, id DESC",
    )
    .all();
  res.json({
    settings,
    rates,
    currencies: ["TRY", "USD", "EUR"],
    documentDeliveryEnabled: false,
    documentProviders: [
      "NOT_CONFIGURED",
      "LOGO",
      "MIKRO",
      "NETSIS",
      "PRIVATE_INTEGRATOR",
      "GIB_PORTAL_EXPORT",
    ],
  });
});

app.put("/api/configuration/:key", allow("ADMIN"), (req, res) => {
  const allowed: Record<string, string[]> = {
    "inventory.source": ["LOCAL", "LOGO", "MIKRO", "NETSIS", "ERP"],
    "customer.codeMode": ["AUTO", "MANUAL", "EXTERNAL"],
    "edocument.provider": [
      "NOT_CONFIGURED",
      "LOGO",
      "MIKRO",
      "NETSIS",
      "PRIVATE_INTEGRATOR",
      "GIB_PORTAL_EXPORT",
    ],
  };
  const key = String(req.params.key);
  const values = allowed[key];
  if (!values || !values.includes(req.body.value))
    return res.status(400).json({ message: "Ayar değeri geçersiz." });
  const previous = db
    .prepare("SELECT value FROM system_settings WHERE key=?")
    .get(key) as { value: string } | undefined;
  db.prepare(
    `INSERT INTO system_settings(key,value,updated_at) VALUES (?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP`,
  ).run(key, req.body.value);
  audit(
    req.user.id,
    "CONFIGURATION_CHANGED",
    "system_setting",
    key,
    previous,
    { value: req.body.value },
    req.ip,
    req.correlationId,
  );
  res.json({ message: "Sistem ayarı güncellendi." });
});

// External adapters can populate the same product fields once the source API is defined.
const partSchema = z.object({
  code:z.string().trim().min(1).max(80),name:z.string().trim().min(1).max(200),
  partCategory:z.enum(["STANDARD","READY","SEMI_FINISHED","OTHER"]),
  unit:z.string().trim().min(1).max(20),unitPrice:z.number().nonnegative(),
  vatRate:z.number().refine(rate=>[0,10,20].includes(rate)),stockQuantity:z.number().nonnegative(),
});
app.post("/api/products/parts",allow("ADMIN","SALES"),(req,res)=>{
  const parsed=partSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:"Parça bilgilerini kontrol edin. KDV oranı %0, %10 veya %20 olmalıdır."});
  const p=parsed.data;
  if(db.prepare("SELECT id FROM products WHERE code=?").get(p.code))return res.status(409).json({message:"Bu parça kodu zaten kayıtlı."});
  const id=transaction(()=>{
    const result=db.prepare("INSERT INTO products(code,name,unit,unit_price,minimum_price,vat_rate,stock_quantity,part_category,inventory_source) VALUES (?,?,?,?,0,?,?,?,'LOCAL')").run(p.code,p.name,p.unit,p.unitPrice,p.vatRate,p.stockQuantity,p.partCategory);
    audit(req.user.id,"PART_CREATED","product",Number(result.lastInsertRowid),null,p,req.ip,req.correlationId);
    return Number(result.lastInsertRowid);
  });
  res.status(201).json({id});
});

// Katalog dışı ürün: siparişte adı yazılan tek seferlik ürün (ör. "Römork 5 ton, 5 lastikli").
// Ürün kaydı sipariş/sevk/rapor için oluşur ama katalog listelerinde görünmez.
const customProductSchema = z.object({
  name: z.string().trim().min(3).max(180),
  orderKind: z.enum(["MACHINE", "SPARE_PART"]),
  productGroup: z.string().trim().min(1).max(160).optional(),
  productSubgroup: z.string().trim().min(1).max(160).optional(),
  unit: z.string().trim().min(1).max(20).default("ADET"),
  vatRate: z.number().refine((rate) => [0, 10, 20].includes(rate), "KDV oranı %0, %10 veya %20 olmalıdır."),
});
app.post("/api/products/custom", allow("ADMIN", "SALES"), (req, res) => {
  const parsed = customProductSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Ürün adı en az 3 karakter olmalıdır." });
  const p = parsed.data;
  if(p.productSubgroup&&!p.productGroup)return res.status(400).json({message:"Alt kategori için önce kategori seçin."});
  if(p.productGroup){
    if(p.orderKind!=="MACHINE")return res.status(400).json({message:"Ana mamul kategorisi yedek parçaya atanamaz."});
    const found=db.prepare("SELECT id FROM products WHERE active=1 AND is_custom=0 AND part_category='MACHINE' AND product_group=?"+(p.productSubgroup?" AND product_subgroup=?":"")+" LIMIT 1").get(p.productGroup,...(p.productSubgroup?[p.productSubgroup]:[]));
    if(!found)return res.status(400).json({message:"Seçilen kategori veya alt kategori katalogda bulunamadı."});
  }
  const partCategory = p.orderKind === "MACHINE" ? "MACHINE" : "OTHER";
  const product = transaction(() => {
    const result = db.prepare(`INSERT INTO products (code,name,unit,unit_price,minimum_price,vat_rate,stock_quantity,part_category,inventory_source,manual_price,stock_tracking,is_custom,product_group,product_subgroup)
      VALUES (?,?,?,0,0,?,0,?,'LOCAL',1,0,1,?,?)`).run(`TMP-${randomUUID()}`, p.name, p.unit, p.vatRate, partCategory, p.productGroup||null, p.productSubgroup||null);
    const id = Number(result.lastInsertRowid);
    const code = `OZL-${String(id).padStart(6, "0")}`;
    db.prepare("UPDATE products SET code=? WHERE id=?").run(code, id);
    audit(req.user.id, "CUSTOM_PRODUCT_CREATED", "product", id, null, { ...p, code }, req.ip, req.correlationId);
    return { id, code, name: p.name, unit: p.unit, unitPrice: 0, minimumPrice: 0, vatRate: p.vatRate, stockQuantity: 0, partCategory, inventorySource: "LOCAL", manualPrice: 1, stockTracking: 0, isCustom: 1, productGroup:p.productGroup||null, productSubgroup:p.productSubgroup||null };
  });
  res.status(201).json(product);
});

const saleSchema = z.object({
  quoteConversionReason:z.string().trim().min(3).max(500).optional(),
  quoteId:z.number().int().positive().optional(),
  quoteRevision:z.number().int().positive().optional(),
  company:z.enum(["CELMAK","CELPA"]).optional(),
  foreignPaymentTerms: foreignTermsSchema.optional(),
  immediateShipment: z.boolean().default(false),
  recipientName: z.string().trim().min(2).max(120).optional(),
  formName: z.string().trim().min(1).max(100).optional(),
  orderKind: z.enum(["MACHINE", "SPARE_PART"]).default("MACHINE"),
  advanceAmount: z.number().min(0).multipleOf(0.01).default(0),
  customerId: z.number().int().positive(),
  paymentMethod: z.enum(["CASH", "TERM", "CHECK", "MIXED", "CREDIT_CARD", "SPLIT"]),
  cardInstallments: z.number().int().min(1).max(12).optional(),
  paymentTermDays: z.number().int().min(0).max(365),
  downPayment: z.number().min(0).multipleOf(0.01),
  overpaymentPolicy: z.literal("CREDIT_BALANCE").optional(),
  shortfallPolicy: z.enum(["USE_ADVANCE","OPEN_ACCOUNT"]).optional(),
  approvalAssigneeId: z.number().int().positive().optional(),
  currency: z.enum(["TRY", "USD", "EUR"]).default("TRY"),
  exchangeRate: z.number().positive().default(1),
  instrumentType: z.enum(["CHECK", "PROMISSORY_NOTE"]).optional(),
  instrumentCount: z.number().int().min(0).max(24).default(0),
  termInstallmentCount: z.number().int().min(1).max(24).default(1),
  firstDueDate: z.string().date().optional(),
  dueIntervalDays: z.number().int().min(1).max(365).optional(),
  /** Sipariş tarihi; geçmiş tarihli sipariş için. Boşsa bugün. */
  orderDate: z.string().date().optional(),
  note: z.string().max(4500).optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        trailerConfig: trailerSchema,
        quantity: z.number().positive(),
        // KDV DAHİL birim fiyat: kullanıcı faturadaki son fiyatı girer, KDV içinden ayrılır.
        unitPrice: z.number().positive(),
        vatRate: z.number().refine((rate) => [0, 10, 20].includes(rate), "KDV oranı %0, %10 veya %20 olmalıdır."),
      }),
    )
    .min(1),
  paymentSchedule: z.array(z.object({
    paymentType: z.enum(["CASH", "CREDIT_CARD", "BANK_TRANSFER", "OPEN_ACCOUNT", "CHECK", "PROMISSORY_NOTE"]).optional(),
    dueDate: z.string().date(),
    amount: z.number().positive().multipleOf(0.01),
  })).min(1).max(24).optional(),
});

app.get("/api/products/:id/detail",(req,res)=>{
 const product=db.prepare('SELECT id,code,name,unit,unit_price unitPrice,minimum_price minimumPrice,vat_rate vatRate,stock_quantity stockQuantity,part_category partCategory,product_group productGroup,product_subgroup productSubgroup,manufacturer_model manufacturerModel,stock_tracking stockTracking,export_config_only exportConfigOnly,manual_price manualPrice,catalog_source catalogSource FROM products WHERE id=?').get(Number(req.params.id));
 if(!product)return res.status(404).json({message:"Ürün bulunamadı."});
 product.catalogReferences=JSON.stringify(db.prepare('SELECT dealer_price dealer,retail_price retail,source,page,warning FROM part_catalog_entries WHERE product_id=? ORDER BY id').all(Number(req.params.id)));
 product.catalogModels=String(db.prepare('SELECT GROUP_CONCAT(DISTINCT model) models FROM part_catalog_entries WHERE product_id=?').get(Number(req.params.id))?.models||'');
 res.json(product);
});

app.get("/api/sales", (req, res) => {
  const filters=z.object({customerId:z.coerce.number().int().positive().optional(),productId:z.coerce.number().int().positive().optional(),productGroup:z.string().min(1).max(160).optional(),orderKind:z.enum(['ALL','MACHINE','SPARE_PART']).optional()}).safeParse(req.query);
  if(!filters.success)return res.status(400).json({message:'Sipariş kayıt filtreleri geçersiz.'});
  const conditions:string[]=[];const values:(number|string)[]=[];
  if(filters.data.customerId){conditions.push('s.customer_id=?');values.push(filters.data.customerId);}
  if(filters.data.productId){conditions.push('EXISTS(SELECT 1 FROM sale_items line WHERE line.sale_id=s.id AND line.product_id=?)');values.push(filters.data.productId);}
  if(filters.data.productGroup){conditions.push("EXISTS(SELECT 1 FROM sale_items line JOIN products p ON p.id=line.product_id WHERE line.sale_id=s.id AND COALESCE(NULLIF(p.product_group,''),'Diğer')=?)");values.push(filters.data.productGroup);}
  if(filters.data.orderKind&&filters.data.orderKind!=="ALL"){conditions.push('s.order_kind=?');values.push(filters.data.orderKind);}

  const sales = db
    .prepare(
      `SELECT s.company,s.id, s.number, s.status, s.foreign_payment_terms foreignPaymentTerms,s.payment_method paymentMethod,
    s.grand_total grandTotal, s.currency, s.exchange_rate exchangeRate, s.instrument_type instrumentType,
    s.instrument_count instrumentCount, s.created_at createdAt, COALESCE(s.order_date,date(s.created_at)) orderDate, s.order_kind orderKind,COALESCE(s.approval_required,1) approvalRequired, c.id customerId,c.name customerName, c.code customerCode,
    u.name createdBy,c.is_foreign isForeign,c.country, ${saleFulfillmentSql} fulfillmentStatus FROM sales s JOIN customers c ON c.id=s.customer_id JOIN users u ON u.id=s.created_by WHERE ${customerScope(req)} AND ${orderScope(req)} ${conditions.length?"AND "+conditions.join(" AND "):""} ORDER BY ${orderSortSql(req.query.sort)}`,
    )
    .all(...values);
  res.json(sales.map(row=>({...row,canManage:canManageLinkedSale(req.user,row.id)})));
});

function saleResponsibility(saleId:number){
 const sale=db.prepare("SELECT s.id,COALESCE(s.responsible_user_id,s.created_by) responsibleUserId,u.name responsibleName,s.order_kind,c.is_foreign FROM sales s JOIN customers c ON c.id=s.customer_id JOIN users u ON u.id=COALESCE(s.responsible_user_id,s.created_by) WHERE s.id=?").get(saleId) as {id:number;responsibleUserId:number;responsibleName:string;order_kind:string;is_foreign:number}|undefined;
 if(!sale)return null;
 const candidates=db.prepare("SELECT id,name,email,market_access marketAccess,responsibility_scope responsibilityScope FROM users WHERE active=1 AND (role='ADMIN' OR (role='SALES' AND ((responsibility_scope='FOREIGN' AND ?=1) OR (responsibility_scope='SPARE_PART' AND ?='SPARE_PART')))) ORDER BY name").all(sale.is_foreign,sale.order_kind).filter(u=>{const m=knownAccountMarket(String(u.email))||String(u.marketAccess);return m==='ALL'||Boolean(sale.is_foreign)===(m==='FOREIGN')});
 return {...sale,candidates};
}
app.get("/api/sales/:id/responsibility",allow("ADMIN","SALES","ACCOUNTING","SHIPPING","AUDITOR"),(req,res)=>{const sale=saleResponsibility(Number(req.params.id));if(!sale)return res.status(404).json({message:"Sipariş bulunamadı."});res.json(sale);});
app.patch('/api/sales/:id/document-details',allow('ADMIN','SALES'),(req,res)=>{
 const input=z.object({formName:z.string().trim().min(1).max(100),expected:z.object({formName:z.string().max(100)})}).safeParse(req.body);
 if(!input.success)return res.status(400).json({message:'Formda görünecek ad soyad ve önceki değer zorunludur.'});
 const id=Number(req.params.id);const result=transaction(()=>{
  const row=db.prepare("SELECT form_name formName,status FROM sales WHERE id=? AND company=current_company()").get(id);
  if(!row)return {status:404,message:'Sipariş bulunamadı.'};
  if(['CANCELLED','REJECTED'].includes(String(row.status)))return {status:409,message:'İptal edilmiş veya reddedilmiş siparişin form bilgisi değiştirilemez.'};
  if(String(row.formName||'')!==input.data.expected.formName)return {status:409,message:'Sipariş formundaki isim başka bir işlemde değişti. Sayfayı yenileyin.'};
  if(String(row.formName||'')===input.data.formName)return {status:200,message:'İsim zaten güncel.'};
  db.prepare('UPDATE sales SET form_name=? WHERE id=?').run(input.data.formName,id);
  audit(req.user.id,'SALE_FORM_NAME_UPDATED','sale',id,{formName:row.formName},{formName:input.data.formName},req.ip,req.correlationId);
  return {status:200,message:'Sipariş formundaki isim güncellendi.'};
 });res.status(result.status).json({message:result.message});
});

app.post("/api/sales/:id/responsibility",allow("ADMIN","SALES"),(req,res)=>{
 if(req.user.role!=="ADMIN"&&!isResponsible(req.user))return res.status(403).json({message:"Sorumluluk atama yetkiniz yok."});
 const parsed=z.object({userId:z.number().int().positive(),expectedUserId:z.number().int().positive()}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({message:"Sorumlu seçimi geçersiz."});
 const saleId=Number(req.params.id),sale=saleResponsibility(saleId);if(!sale)return res.status(404).json({message:"Sipariş bulunamadı."});
 if(sale.responsibleUserId!==parsed.data.expectedUserId)return res.status(409).json({message:"Sipariş sorumlusu değişti. Kaydı yenileyin."});
 if(!sale.candidates.some(x=>x.id===parsed.data.userId))return res.status(403).json({message:"Seçilen kullanıcı bu siparişin sorumluluğunu alamaz."});
 transaction(()=>{const updated=db.prepare('UPDATE sales SET responsible_user_id=? WHERE id=? AND COALESCE(responsible_user_id,created_by)=?').run(parsed.data.userId,saleId,parsed.data.expectedUserId);if(!updated.changes)throw new Error("Sipariş sorumlusu değişti. Kaydı yenileyin.");audit(req.user.id,"SALE_RESPONSIBILITY_CHANGED","sale",saleId,{userId:sale.responsibleUserId},{userId:parsed.data.userId},req.ip,req.correlationId);if(parsed.data.userId!==sale.responsibleUserId){const number=String(db.prepare('SELECT number FROM sales WHERE id=?').get(saleId)?.number);notifyUser(parsed.data.userId,"Sipariş sorumluluğu size aktarıldı",`${number}: ödeme, revizyon ve sevkiyat takibi ${req.user.name} tarafından size aktarıldı.`,`/satislar/${saleId}`);}});
 res.json({message:"Sipariş sorumlusu güncellendi. Finansal kayıtlar değişmedi."});
});

// Only restrict the picker; keep users and historical approval assignments intact.
export function selectableApprovalAssignees<T extends { name: string }>(users: T[]): T[] {
  return users.filter(user => user.name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR") === "zafer günday");
}
app.get("/api/approval-assignees", allow("SALES","ADMIN"), (req,res)=>res.json(selectableApprovalAssignees(db.prepare("SELECT id,name,email FROM users WHERE role='ADMIN' AND active=1 AND id<>? ORDER BY name").all(req.user.id) as {id:number;name:string;email:string}[])));

app.get("/api/sales/:id/detail", (req,res)=>{
  const id=Number(req.params.id);const sale=db.prepare(`SELECT s.id,s.number,s.status,s.note,s.company,s.issuer_snapshot issuerSnapshot,(SELECT number FROM quotes WHERE id=s.source_quote_id) sourceQuoteNumber,s.source_quote_id sourceQuoteId,s.source_quote_revision sourceQuoteRevision,s.form_name formName,s.foreign_payment_terms foreignPaymentTerms,s.created_by createdById,COALESCE(s.responsible_user_id,s.created_by) responsibleUserId,c.is_foreign isForeign,COALESCE(s.approval_required,1) approvalRequired,s.order_kind orderKind,s.advance_amount advanceAmount,s.approval_assignee_id approvalAssigneeId,s.instrument_type instrumentType,s.payment_method paymentMethod,s.card_installments cardInstallments,s.overpayment_amount overpaymentAmount,s.overpayment_policy overpaymentPolicy,s.shortfall_amount shortfallAmount,s.shortfall_policy shortfallPolicy,s.subtotal,s.vat_total vatTotal,s.grand_total grandTotal,s.down_payment downPayment,s.currency,s.exchange_rate exchangeRate,s.created_at createdAt,COALESCE(s.order_date,date(s.created_at)) orderDate,s.approved_at approvedAt,c.id customerId,c.code customerCode,c.id customerId,c.name customerName,c.is_test customerIsTest,c.tax_number customerTaxNumber,c.tax_office customerTaxOffice,c.phone customerPhone,c.email customerEmail,c.city customerCity,c.district customerDistrict,c.address customerAddress,u.name createdBy,a.name approvalAssignee FROM sales s JOIN customers c ON c.id=s.customer_id JOIN users u ON u.id=s.created_by LEFT JOIN users a ON a.id=s.approval_assignee_id WHERE s.id=?`).get(id);
  if(!sale)return res.status(404).json({message:"Satış bulunamadı."});
  const items=db.prepare(`SELECT si.id,si.product_id productId,si.trailer_config_json trailerConfigJson,p.code,p.name,p.unit,p.manufacturer_model model,p.product_group productGroup,p.part_category partCategory,p.is_custom isCustom,si.quantity,si.unit_price unitPrice,si.vat_rate vatRate,si.line_total lineTotal,
    (SELECT COALESCE(SUM(shi.quantity),0) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status<>'CANCELLED') shippedQuantity,
    (SELECT COALESCE(SUM(shi.quantity),0) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status='DELIVERED') deliveredQuantity,
    (SELECT COALESCE(SUM(ri.quantity),0) FROM sale_return_items ri WHERE ri.sale_item_id=si.id) returnedQuantity
    FROM sale_items si JOIN products p ON p.id=si.product_id WHERE si.sale_id=?`).all(id);
  const schedule=db.prepare(`SELECT ps.id,ps.sequence_no sequenceNo,ps.payment_type paymentType,ps.due_date dueDate,ps.foreign_label foreignLabel,ps.foreign_percent foreignPercent,ps.foreign_method foreignMethod,ps.foreign_condition foreignCondition,ps.expected_collection_date expectedCollectionDate,ps.collection_note collectionNote,ps.due_basis dueBasis,ps.base_date baseDate,ps.term_days termDays,ps.account_amount accountAmount,ps.amount,ps.paid_amount paidAmount,ps.currency,ps.status,n.id instrumentId,n.number instrumentNumber,n.status instrumentStatus FROM payment_schedules ps LEFT JOIN negotiable_instruments n ON n.payment_schedule_id=ps.id AND n.status<>'CANCELLED' WHERE ps.sale_id=? AND ps.status<>'CANCELLED' ORDER BY ps.sequence_no`).all(id);
  const shipments=db.prepare(`SELECT id,number,status,planned_date plannedDate,actual_date actualDate,dispatch_number dispatchNumber,delivery_address deliveryAddress FROM shipments WHERE sale_id=? ORDER BY id DESC`).all(id);
  const returns=(db.prepare(`SELECT r.id,r.number,r.return_date returnDate,r.reason,r.subtotal,r.vat_total vatTotal,r.grand_total grandTotal,r.currency,u.name createdBy FROM sale_returns r JOIN users u ON u.id=r.created_by WHERE r.sale_id=? ORDER BY r.id DESC`).all(id) as {id:number}[])
    .map(r=>({...r,items:db.prepare(`SELECT ri.quantity,ri.line_total lineTotal,p.name,p.code,p.unit FROM sale_return_items ri JOIN products p ON p.id=ri.product_id WHERE ri.return_id=?`).all(r.id)}));
  const amendments=(db.prepare(`SELECT a.id,a.number,a.amendment_date amendmentDate,a.reason,a.previous_total previousTotal,a.new_total newTotal,a.difference,a.currency,a.settlement,a.settlement_due_date settlementDueDate,a.changes_json changesJson,a.payment_plan_json paymentPlanJson,u.name createdBy FROM sale_amendments a JOIN users u ON u.id=a.created_by WHERE a.sale_id=? ORDER BY a.id DESC`).all(id) as {changesJson:string;paymentPlanJson:string|null}[])
    .map(({changesJson,paymentPlanJson,...rest})=>({...rest,changes:JSON.parse(changesJson),paymentPlan:paymentPlanJson?JSON.parse(paymentPlanJson):null}));
  const revisionRequests=db.prepare(`SELECT r.id,r.status,r.preview_json previewJson,r.created_at createdAt,a.reason decisionReason,u.name requestedBy FROM sale_revision_requests r JOIN users u ON u.id=r.requested_by LEFT JOIN approvals a ON a.revision_request_id=r.id WHERE r.sale_id=? ORDER BY r.id DESC`).all(id).map(({previewJson,...row})=>({...row,preview:JSON.parse(String(previewJson))}));
  sale.implicitPaymentAmount=Number((Number(db.prepare("SELECT COALESCE(SUM(credit-debit),0) n FROM account_transactions WHERE source_type IN ('CASH_SALE','CARD_SALE') AND source_id=?").get(id)?.n||0)/Number(sale.exchangeRate)).toFixed(2));
  sale.advanceAppliedTry=Number((Number(sale.advanceAmount)*Number(sale.exchangeRate)).toFixed(2));
  const approvalHistory=db.prepare(`SELECT a.id,a.status,a.reason,a.requested_at requestedAt,a.decided_at decidedAt,a.decided_by_name decidedBy,a.decided_by_email decidedByEmail,u.name assignedTo,CASE WHEN a.revision_request_id IS NULL THEN 'Sipariş' ELSE 'Revizyon' END kind FROM approvals a LEFT JOIN users u ON u.id=a.assigned_to WHERE a.entity_type='SALE' AND a.entity_id=? ORDER BY a.id DESC`).all(id);
  const exportFiles=req.user.responsibilityScope==='SPARE_PART'?[]:db.prepare(`SELECT DISTINCT f.id,f.number,f.title,EXISTS(SELECT 1 FROM export_file_sales fs WHERE fs.file_id=f.id AND fs.sale_id=?) linkedToOrder FROM export_files f WHERE f.company=current_company() AND (EXISTS(SELECT 1 FROM export_file_sales fs WHERE fs.file_id=f.id AND fs.sale_id=?) OR (f.quote_id=? AND f.quote_revision=? AND f.customer_id=? AND f.currency=?)) ORDER BY f.id DESC`).all(id,id,Number(sale.sourceQuoteId||0),Number(sale.sourceQuoteRevision||0),sale.customerId,sale.currency);
  const exportDocuments=exportFiles.length?db.prepare(`SELECT d.id,d.number,d.type,d.current_revision currentRevision,d.issued_revision issuedRevision,d.status,d.updated_at updatedAt,d.file_id fileId,f.title fileTitle FROM export_documents d JOIN export_files f ON f.id=d.file_id WHERE d.file_id IN (${exportFiles.map(()=>'?').join(',')}) AND f.company=current_company() ORDER BY d.id DESC`).all(...exportFiles.map(f=>f.id)):[];
  const conversion=db.prepare("SELECT new_value,actor_name actor,created_at createdAt FROM audit_logs WHERE entity_type='sale' AND entity_id=? AND action='SALE_FROM_QUOTE' AND record_company=current_company() ORDER BY id DESC LIMIT 1").get(String(id));
  const quoteConversion=conversion?{...JSON.parse(String(conversion.new_value)),actor:conversion.actor,createdAt:conversion.createdAt}:null;
  res.json({sale,quoteConversion,paymentSummary:saleFinancialSummary(db,id),items,schedule,shipments,returns,amendments,revisionRequests,approvalHistory,exportFiles,exportDocuments});
});

// Onaylı sipariş revizyonu (ör. 10 tamburlu yerine 8 tamburlu + 2 silaj).
// Revizyon talebi ayrı saklanır; kalemler ve cari yalnızca ikinci yönetici onayıyla güncellenir.
const saleAmendmentSchema = z.object({
  foreignPaymentTerms:foreignTermsSchema.optional(),
  amendmentDate: z.string().date(),
  reason: z.string().trim().min(3).max(500),
  items: z.array(z.object({
    saleItemId: z.number().int().positive().optional(),
    productId: z.number().int().positive(),
        trailerConfig: trailerSchema,
    quantity: z.number().min(0),
    unitPrice: z.number().min(0),
    vatRate: z.number().refine((rate) => [0, 10, 20].includes(rate), "KDV oranı %0, %10 veya %20 olmalıdır."),
  })).min(1),
  settlement: z.enum(["OPEN_ACCOUNT", "CASH", "CREDIT_CARD", "BANK_TRANSFER", "CHECK", "PROMISSORY_NOTE"]).default("OPEN_ACCOUNT"),
  settlementDueDate: z.string().date().optional(),
  // Verilirse kalan (tahsil edilmemiş, evrakı teslim alınmamış) ödeme planı iptal edilip bu planla değiştirilir.
  // Ör. çekle kapanacak kısım senede veya vadeli havaleye çevrilir. Boş liste: kalan tutar açık cariye kalır.
  overpaymentPolicy: z.literal("CREDIT_BALANCE").optional(),
  paymentPlan: z.array(z.object({
    paymentType: z.enum(["CASH", "CREDIT_CARD", "BANK_TRANSFER", "OPEN_ACCOUNT", "CHECK", "PROMISSORY_NOTE"]),
    dueDate: z.string().date(),
    amount: z.number().positive().multipleOf(0.01),
  })).max(24).optional(),
});

/**
 * Yeni ödeme planının toplamı: siparişin henüz plana bağlanmamış ödenmemiş kısmı.
 * Vadeli/çekli siparişte = yeni toplam − peşinat − avans mahsubu − iadeler − değişmeyen vadeler.
 * Peşin / kredi kartı siparişinde tutar onayda tahsil edildiği için yalnızca açık vadeler + fark planlanır.
 */
function paymentPlanTarget(saleId: number, newTotal: number, replacedIds: number[], fallback: number) {
  const sale = db.prepare("SELECT payment_method paymentMethod,down_payment downPayment,advance_amount advanceAmount,exchange_rate exchangeRate FROM sales WHERE id=?").get(saleId) as { paymentMethod: string; downPayment: number; advanceAmount: number; exchangeRate:number };
  if (["CASH", "CREDIT_CARD"].includes(sale.paymentMethod)) return Number(Math.max(0, fallback).toFixed(2));
  const returned = (db.prepare("SELECT COALESCE(SUM(grand_total),0) n FROM sale_returns WHERE sale_id=?").get(saleId) as { n: number }).n;
  const rows = db.prepare("SELECT id,amount,account_amount accountAmount FROM payment_schedules WHERE sale_id=? AND sequence_no>0 AND status<>'CANCELLED'").all(saleId) as { id: number; amount: number; accountAmount:number }[];
  const fixed = rows.filter((x) => !replacedIds.includes(x.id)).reduce((t, x) => t + x.amount - x.accountAmount, 0);
  const implicitPaid=Number(db.prepare("SELECT COALESCE(SUM(credit-debit),0) n FROM account_transactions WHERE source_type IN ('CASH_SALE','CARD_SALE') AND source_id=?").get(saleId)?.n||0)/sale.exchangeRate;
  return Number(Math.max(0, newTotal - sale.downPayment - sale.advanceAmount - returned - fixed - implicitPaid).toFixed(2));
}

/** Revizyonda yeniden planlanabilecek vadeler: ödenmemiş, evrakı henüz teslim alınmamış satırlar. */
function replaceableSchedules(saleId: number) {
  return db.prepare(`SELECT ps.id,ps.sequence_no sequenceNo,ps.payment_type paymentType,ps.due_date dueDate,ps.foreign_label foreignLabel,ps.foreign_percent foreignPercent,ps.foreign_method foreignMethod,ps.foreign_condition foreignCondition,ps.expected_collection_date expectedCollectionDate,ps.collection_note collectionNote,ps.due_basis dueBasis,ps.base_date baseDate,ps.term_days termDays,ps.amount,n.id instrumentId,n.number instrumentNumber,n.status instrumentStatus
    FROM payment_schedules ps LEFT JOIN negotiable_instruments n ON n.payment_schedule_id=ps.id AND n.status<>'CANCELLED'
    WHERE ps.sale_id=? AND ps.status IN ('PLANNED','INSTRUMENT_CREATED') AND ps.paid_amount<0.005
      AND ps.payment_type IN ('CASH','CREDIT_CARD','BANK_TRANSFER','OPEN_ACCOUNT','CHECK','PROMISSORY_NOTE') AND (n.id IS NULL OR n.status='PLANNED')
    ORDER BY ps.sequence_no`).all(saleId) as { id: number; sequenceNo: number; paymentType: string; dueDate: string; amount: number; instrumentId: number | null; instrumentNumber: string | null; instrumentStatus: string | null }[];
}
function revisionSnapshot(saleId: number) {
  return JSON.stringify({
    sale: db.prepare("SELECT * FROM sales WHERE id=?").get(saleId),
    items: db.prepare("SELECT * FROM sale_items WHERE sale_id=? ORDER BY id").all(saleId),
    schedules: db.prepare("SELECT * FROM payment_schedules WHERE sale_id=? ORDER BY id").all(saleId),
    returns: db.prepare("SELECT * FROM sale_returns WHERE sale_id=? ORDER BY id").all(saleId),
  });
}
// Shared validation runs both when requesting and when approving a revision.
function applySaleRevision(saleId: number, input: z.infer<typeof saleAmendmentSchema>, req: Request, apply: boolean) {
      const sale = db.prepare("SELECT id,number,status,customer_id customerId,created_by createdBy,order_kind orderKind,currency,exchange_rate exchangeRate,grand_total grandTotal,foreign_payment_terms foreignPaymentTerms FROM sales WHERE id=?").get(saleId) as
        { id: number; number: string; status: string; customerId: number; createdBy: number; foreignPaymentTerms?:string|null; orderKind: "MACHINE" | "SPARE_PART"; currency: string; exchangeRate: number; grandTotal: number } | undefined;
      if (!sale) throw new Error("Sipariş bulunamadı.");
      if (!["APPROVED", "COMPLETED"].includes(sale.status)) throw new Error("Yalnızca onaylanmış sipariş revize edilebilir. Taslak siparişi Düzenle ile değiştirin.");
      const existing = db.prepare(`SELECT si.id,si.product_id productId,si.quantity,si.line_total lineTotal,si.vat_rate vatRate,si.trailer_config_json trailerConfigJson,p.name,
          (SELECT COALESCE(SUM(shi.quantity),0) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status<>'CANCELLED') shipped,
          (SELECT COUNT(*) FROM sale_return_items ri WHERE ri.sale_item_id=si.id) returnLines,
          (SELECT COUNT(*) FROM shipment_items shi WHERE shi.sale_item_id=si.id) shipmentLines
        FROM sale_items si JOIN products p ON p.id=si.product_id WHERE si.sale_id=?`).all(saleId) as
        { id: number; productId: number; quantity: number; lineTotal: number; vatRate: number; trailerConfigJson:string|null; name: string; shipped: number; returnLines: number; shipmentLines: number }[];
      const byId = new Map(existing.map((x) => [x.id, x]));
      const existingIds=input.items.flatMap(i=>i.saleItemId?[i.saleItemId]:[]);
      if(new Set(existingIds).size!==existingIds.length)throw new Error('Aynı sipariş kalemi revizyonda bir kez bulunmalıdır.');
      for (const item of input.items) {
        if (item.saleItemId && !byId.has(item.saleItemId)) throw new Error("Revize edilen kalem bu siparişe ait değil.");
        if (item.saleItemId && byId.get(item.saleItemId)!.productId !== item.productId) throw new Error("Mevcut kalemin ürünü değiştirilemez; kalemi çıkarıp yeni ürün ekleyin.");
      }
      for(const item of input.items)if(item.saleItemId&&item.trailerConfig===undefined)item.trailerConfig=trailerInput(byId.get(item.saleItemId)!.trailerConfigJson);
      const kept = input.items.filter((x) => x.quantity > 0);
      if (!kept.length) throw new Error("Siparişte en az bir kalem kalmalıdır. Siparişin tamamı için iade/iptal kullanın.");

      // Sevk edilmiş miktarın altına inilemez; listede olmayan mevcut kalemler çıkarılmış sayılır.
      for (const line of existing) {
        const target = input.items.find((x) => x.saleItemId === line.id);
        const quantity = target ? target.quantity : 0;
        if (quantity + 0.0001 < line.shipped) throw new Error(`${line.name}: ${line.shipped} adet sevk edilmiş; miktar bunun altına indirilemez (azaltmak için iade kullanın).`);
        if (quantity === 0 && line.returnLines) throw new Error(`${line.name}: iade kaydı olan kalem çıkarılamaz.`);
        if (quantity === 0 && line.shipmentLines) throw new Error(`${line.name}: sevkiyat kaydında (iptal edilmiş olsa da) geçtiği için çıkarılamaz; miktarını azaltın.`);
      }
      for (const item of kept) if (item.unitPrice <= 0) throw new Error("Birim fiyat sıfırdan büyük olmalıdır.");
      const foreignOrder=Boolean((db.prepare("SELECT is_foreign FROM customers WHERE id=?").get(sale.customerId) as {is_foreign:number}).is_foreign);
      const priced = priceSaleLines(kept, sale.orderKind, foreignOrder);
      for(const item of priced){const old=byId.get(item.saleItemId||0);if(old&&(old.shipmentLines||old.returnLines)&&old.trailerConfigJson!==item.trailerConfigJson)throw new Error('Sevkiyat veya iade kaydı olan kalemin donanımı değiştirilemez.');}
      const totals = saleTotals(priced,sale.exchangeRate);
      const difference = Number((totals.grandTotal - sale.grandTotal).toFixed(2));
      // Değişiklik özeti (eski / yeni kalemler)
      const changes = [
        ...existing.map((line) => {
          const after = priced.find((x) => x.saleItemId === line.id);
          return { product: line.name, oldQuantity: line.quantity, newQuantity: after?.quantity ?? 0, oldTotal: line.lineTotal, newTotal: after?.lineTotal ?? 0, oldConfig:line.trailerConfigJson,newConfig:after?.trailerConfigJson??null,oldVatRate: line.vatRate, newVatRate: after?.vatRate ?? 0 };
        }),
        ...priced.filter((x) => !x.saleItemId).map((x) => ({ product: x.productName, oldQuantity: 0, newQuantity: x.quantity, oldTotal: 0, newTotal: x.lineTotal, oldConfig:null,newConfig:x.trailerConfigJson,oldVatRate: 0, newVatRate: x.vatRate })),
      ].filter((c) => c.oldQuantity !== c.newQuantity || Math.abs(c.oldTotal - c.newTotal) > 0.009 || c.oldVatRate !== c.newVatRate || c.oldConfig !== c.newConfig);
      if(sale.foreignPaymentTerms&&input.paymentPlan!==undefined)throw new Error('Yurt dışı siparişinde ayrı yurt dışı ödeme koşullarını kullanın.');
      if(input.foreignPaymentTerms&&!sale.foreignPaymentTerms)throw new Error('Eski siparişin ödeme yapısı korunmalı.');
      if(sale.foreignPaymentTerms&&!input.foreignPaymentTerms&&Math.abs(difference)>0.009)throw new Error('Tutar değişikliğinde yurt dışı ödeme planını yeniden kontrol edin.');
      let revisionPlan=input.paymentPlan;
      const replan = revisionPlan !== undefined||input.foreignPaymentTerms!==undefined;
      if (!changes.length && !replan) throw new Error("Siparişte değişiklik yapılmadı.");
      if (!replan && difference > 0.009 && input.settlement !== "OPEN_ACCOUNT" && !input.settlementDueDate) throw new Error("Fark için vade tarihi seçin.");
      // Ödeme planı yeniden düzenleniyorsa: iptal edilecek açık vadeler + fark = yeni planın toplamı.
      const replaced = replan ? replaceableSchedules(saleId) : [];
      const openTotal = Number(replaced.reduce((t, x) => t + x.amount, 0).toFixed(2));
      const planTarget = replan ? paymentPlanTarget(saleId, totals.grandTotal, replaced.map((x) => x.id), openTotal + difference) : 0;
      if(input.foreignPaymentTerms)input.foreignPaymentTerms.remainingOnly=true;
      const exportRevisionRows=input.foreignPaymentTerms?validateForeignPlan(input.foreignPaymentTerms,planTarget,0):null;
      if(exportRevisionRows)revisionPlan=exportRevisionRows.filter(r=>r.amount>0).map(r=>({paymentType:'BANK_TRANSFER',dueDate:r.dueDate,amount:r.amount}));
      const planTotal=Number((revisionPlan||[]).reduce((t,row)=>t+row.amount,0).toFixed(2));
      const accountExcess=replan?Number(Math.max(0,planTotal-planTarget).toFixed(2)):0;
      if (replan) {
        const plan = revisionPlan!;
        const planTotal = Number(plan.reduce((t, x) => t + x.amount, 0).toFixed(2));
        if (plan.length && (Math.round(planTotal * 100) < Math.round(planTarget * 100) || (accountExcess>0 && (foreignOrder||input.overpaymentPolicy!=="CREDIT_BALANCE")))) throw new Error(`Yeni ödeme planının toplamı ${planTarget.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} ${sale.currency} olmalıdır (şu an ${planTotal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })}).`);
        if (!replaced.length && !plan.length && difference <= 0.009) throw new Error("Değiştirilecek açık ödeme planı yok.");
        for (const row of plan) if (!exportRevisionRows && row.dueDate < input.amendmentDate) throw new Error("Yeni vadeler revizyon tarihinden önce olamaz.");
      }

      const preview = { previousTotal: sale.grandTotal, newTotal: totals.grandTotal, difference, currency: sale.currency, reason: input.reason, changes, paymentPlan: revisionPlan?allocateAccountExcess(revisionPlan,planTarget):undefined, accountExcess, orderPaymentTarget:planTarget, overpaymentPolicy:accountExcess>0?input.overpaymentPolicy:null, settlement: input.settlement, settlementDueDate: input.settlementDueDate,
        items: priced.map(x=>({name:x.productName,quantity:x.quantity,unitPrice:x.lineTotal/x.quantity,vatRate:x.vatRate,lineTotal:x.lineTotal})) };
      if (!apply) return { ...preview, number: "", replanned: replan };
      // Kalemleri uygula
      const update = db.prepare("UPDATE sale_items SET quantity=?,unit_price=?,vat_rate=?,line_total=?,trailer_config_json=? WHERE id=?");
      const insert = db.prepare("INSERT INTO sale_items (sale_id,product_id,quantity,unit_price,vat_rate,line_total,trailer_config_json) VALUES (?,?,?,?,?,?,?)");
      const remove = db.prepare("DELETE FROM sale_items WHERE id=?");
      for (const line of existing) if (!priced.some((x) => x.saleItemId === line.id)) remove.run(line.id);
      for (const line of priced) {
        if (line.saleItemId) update.run(line.quantity, line.unitPrice, line.vatRate, line.lineTotal, line.trailerConfigJson, line.saleItemId);
        else insert.run(saleId, line.productId, line.quantity, line.unitPrice, line.vatRate, line.lineTotal, line.trailerConfigJson);
      }
      db.prepare("UPDATE sales SET subtotal=?,vat_total=?,grand_total=? WHERE id=?").run(totals.subtotal, totals.vatTotal, totals.grandTotal, saleId);

      const inserted = db.prepare(`INSERT INTO sale_amendments (company,sale_id,amendment_date,reason,previous_total,new_total,difference,currency,exchange_rate,settlement,settlement_due_date,changes_json,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(saleId, input.amendmentDate, input.reason, sale.grandTotal, totals.grandTotal, difference, sale.currency, sale.exchangeRate, replan ? "REPLAN" : difference > 0.009 ? input.settlement : "NONE", !replan && difference > 0.009 && input.settlement !== "OPEN_ACCOUNT" ? input.settlementDueDate! : null, JSON.stringify(changes), req.user.id);
      const amendmentId = Number(inserted.lastInsertRowid);
      const number = `REV-${input.amendmentDate.slice(0, 4)}-${String(amendmentId).padStart(6, "0")}`;
      db.prepare("UPDATE sale_amendments SET number=? WHERE id=?").run(number, amendmentId);

      // Farkı cariye işle: artış borç, azalış alacak (avans).
      if (Math.abs(difference) >= 0.01) {
        const tryAmount = Number((Math.abs(difference) * sale.exchangeRate).toFixed(2));
        postLedger({ customerId: sale.customerId, type: "SALE_AMENDMENT", date: input.amendmentDate, description: `${sale.number} sipariş revizyonu · ${number}${difference > 0 ? " · ek tutar" : " · tutar düştü"}`, debit: difference > 0 ? tryAmount : 0, credit: difference < 0 ? tryAmount : 0, currency: sale.currency, foreignAmount: Math.abs(difference), rate: sale.exchangeRate, sourceType: "SALE_AMENDMENT", sourceId: amendmentId, actorId: req.user.id });
      }
      const addInstrument = db.prepare(`INSERT INTO negotiable_instruments (company,number,instrument_type,customer_id,sale_id,payment_schedule_id,due_date,amount,currency,exchange_rate,try_amount,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?,?,?,?)`);
      if (replan) {
        if(input.foreignPaymentTerms)db.prepare('UPDATE payment_schedules SET foreign_row=-1 WHERE sale_id=?').run(saleId);
        // Eski açık vadeleri ve henüz teslim alınmamış (planlı) evrakları iptal et.
        for (const row of replaced) {
          db.prepare("UPDATE payment_schedules SET status='CANCELLED' WHERE id=?").run(row.id);
          if (row.instrumentId) {
            db.prepare("UPDATE negotiable_instruments SET status='CANCELLED' WHERE id=?").run(row.instrumentId);
            db.prepare("INSERT INTO instrument_movements (instrument_id,from_status,to_status,counterparty,movement_date,note,created_by) VALUES (?,'PLANNED','CANCELLED',NULL,?,?,?)").run(row.instrumentId, input.amendmentDate, `${number} ile ödeme planı değişti`, req.user.id);
          }
        }
        let sequence = ((db.prepare("SELECT COALESCE(MAX(sequence_no),0) n FROM payment_schedules WHERE sale_id=?").get(saleId) as { n: number }).n);
        for (const [planIndex,row] of allocateAccountExcess(revisionPlan!,planTarget).entries()) {
          sequence += 1;
          const inserted = db.prepare("INSERT INTO payment_schedules (sale_id,sequence_no,payment_type,due_date,amount,currency,exchange_rate) VALUES (?,?,?,?,?,?,?)")
            .run(saleId, sequence, row.paymentType, row.dueDate, row.amount, sale.currency, sale.exchangeRate);
          db.prepare("UPDATE payment_schedules SET account_amount=? WHERE id=?").run(row.accountAmount,Number(inserted.lastInsertRowid));
          if(exportRevisionRows){
            const foreign=exportRevisionRows.filter(r=>r.amount>0)[planIndex],foreignIndex=exportRevisionRows.indexOf(foreign);
            db.prepare('UPDATE payment_schedules SET foreign_label=?,due_basis=?,base_date=?,term_days=?,foreign_row=?,foreign_condition=?,foreign_percent=?,foreign_method=? WHERE id=?').run(foreign.label,foreign.basis,foreign.baseDate,foreign.days,foreignIndex,input.foreignPaymentTerms!.condition,foreign.percent,foreignMethodOf(foreign,input.foreignPaymentTerms!.condition),Number(inserted.lastInsertRowid));
          }
          if (["CHECK", "PROMISSORY_NOTE"].includes(row.paymentType)) {
            const scheduleId = Number(inserted.lastInsertRowid);
            addInstrument.run(`EVR-${input.amendmentDate.slice(0, 4)}-${String(saleId).padStart(6, "0")}-${String(sequence).padStart(2, "0")}`, row.paymentType, sale.customerId, saleId, scheduleId, row.dueDate, row.amount, sale.currency, sale.exchangeRate, Number((row.amount * sale.exchangeRate).toFixed(2)), req.user.id);
            db.prepare("UPDATE payment_schedules SET status='INSTRUMENT_CREATED' WHERE id=?").run(scheduleId);
          }
        }
        // Siparişin ödeme şekli kalan aktif plana göre güncellenir (liste ve formlarda doğru görünsün).
        const active = db.prepare("SELECT payment_type paymentType FROM payment_schedules WHERE sale_id=? AND sequence_no>0 AND status<>'CANCELLED'").all(saleId) as { paymentType: string }[];
        const instrumentRows = active.filter((x) => ["CHECK", "PROMISSORY_NOTE"].includes(x.paymentType));
        const current = db.prepare("SELECT payment_method paymentMethod,down_payment downPayment FROM sales WHERE id=?").get(saleId) as { paymentMethod: string; downPayment: number };
        if (active.length) {
          const types = new Set(active.map(x => x.paymentType));
          const method = types.size > 1 || types.has("CASH") || types.has("CREDIT_CARD") ? "SPLIT" : instrumentRows.length ? (current.downPayment > 0 ? "MIXED" : "CHECK") : "TERM";
          db.prepare("UPDATE sales SET payment_method=?,instrument_type=?,instrument_count=? WHERE id=?").run(method, instrumentRows.length ? instrumentRows[instrumentRows.length - 1].paymentType : null, instrumentRows.length, saleId);
        }
        db.prepare("UPDATE sale_amendments SET payment_plan_json=? WHERE id=?").run(JSON.stringify({ replaced: replaced.map(({ paymentType, dueDate, amount, instrumentNumber }) => ({ paymentType, dueDate, amount, instrumentNumber })), plan: allocateAccountExcess(revisionPlan!,planTarget), accountExcess,orderPaymentTarget:planTarget,overpaymentPolicy:accountExcess>0?"CREDIT_BALANCE":null }), amendmentId);
        const totalExcess=Number(db.prepare("SELECT COALESCE(SUM(account_amount),0) n FROM payment_schedules WHERE sale_id=? AND status<>'CANCELLED'").get(saleId)?.n||0);
        db.prepare("UPDATE sales SET overpayment_amount=?,overpayment_policy=? WHERE id=?").run(totalExcess,totalExcess>0?"CREDIT_BALANCE":null,saleId);
      }
      // Artış için ödeme planı: vadeli havale satırı ya da planlı çek/senet.
      if (!replan && difference > 0.009 && input.settlement !== "OPEN_ACCOUNT") {
        const sequence = ((db.prepare("SELECT COALESCE(MAX(sequence_no),0) n FROM payment_schedules WHERE sale_id=?").get(saleId) as { n: number }).n) + 1;
        const schedule = db.prepare("INSERT INTO payment_schedules (sale_id,sequence_no,payment_type,due_date,amount,currency,exchange_rate) VALUES (?,?,?,?,?,?,?)")
          .run(saleId, sequence, input.settlement, input.settlementDueDate!, difference, sale.currency, sale.exchangeRate);
        if (input.settlement === "CHECK" || input.settlement === "PROMISSORY_NOTE") {
          const scheduleId = Number(schedule.lastInsertRowid);
          addInstrument
            .run(`EVR-${input.amendmentDate.slice(0, 4)}-${String(saleId).padStart(6, "0")}-${String(sequence).padStart(2, "0")}`, input.settlement, sale.customerId, saleId, scheduleId, input.settlementDueDate!, difference, sale.currency, sale.exchangeRate, Number((difference * sale.exchangeRate).toFixed(2)), req.user.id);
          db.prepare("UPDATE payment_schedules SET status='INSTRUMENT_CREATED' WHERE id=?").run(scheduleId);
        }
      }
      if(input.foreignPaymentTerms)db.prepare('UPDATE sales SET foreign_payment_terms=? WHERE id=?').run(JSON.stringify(input.foreignPaymentTerms),saleId);
      if (sale.createdBy !== req.user.id)
        notifyUser(sale.createdBy, "Sipariş revize edildi", `${sale.number} · ${saleCustomerName(saleId)}: ${input.reason} (${req.user.name})`, `/satislar/${saleId}`);
      audit(req.user.id, "SALE_AMENDED", "sale", saleId, { grandTotal: sale.grandTotal, items: existing }, { number, ...input, accountExcess,orderPaymentTarget:planTarget,grandTotal: totals.grandTotal, difference, changes }, req.ip, req.correlationId);
      return { ...preview, number, replanned: replan };
}
app.post("/api/sales/:id/amendments", allow("ADMIN"), (req, res) => {
  const parsed = saleAmendmentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({message:"Revizyon bilgileri geçersiz."});
  if (parsed.data.amendmentDate > istanbulToday()) return res.status(400).json({message:"Revizyon tarihi bugünden ileri olamaz."});
  const saleId = Number(req.params.id);
  try {
    const result = transaction(() => {
      if (db.prepare("SELECT id FROM sale_revision_requests WHERE sale_id=? AND status='PENDING'").get(saleId)) throw new Error("Bu sipariş için zaten onay bekleyen bir revizyon var.");
      const preview = applySaleRevision(saleId, parsed.data, req, false);
      const direct=db.prepare("SELECT COALESCE(approval_required,1) approvalRequired FROM sales WHERE id=?").get(saleId);
      if(direct&&direct.approvalRequired===0)return {...applySaleRevision(saleId,parsed.data,req,true),direct:true};
      const sale = db.prepare("SELECT approval_assignee_id FROM sales WHERE id=?").get(saleId) as {approval_assignee_id:number|null};
      const manager = (sale.approval_assignee_id ? db.prepare("SELECT id FROM users WHERE id=? AND id<>? AND active=1 AND role='ADMIN'").get(sale.approval_assignee_id,req.user.id) : undefined) || db.prepare("SELECT id FROM users WHERE id<>? AND active=1 AND role='ADMIN' ORDER BY id LIMIT 1").get(req.user.id) as {id:number}|undefined;
      if (!manager) throw new Error("Revizyonu onaylayacak farklı bir aktif yönetici bulunamadı.");
      let assignedTo = Number(manager.id);
      const delegate = db.prepare("SELECT u.id FROM delegations d JOIN users u ON u.id=d.to_user_id WHERE d.from_user_id=? AND d.active=1 AND d.scope='APPROVAL' AND date('now','+3 hours') BETWEEN d.start_date AND d.end_date AND u.active=1 AND u.role='ADMIN' AND u.id<>? ORDER BY d.id DESC LIMIT 1").get(assignedTo,req.user.id) as {id:number}|undefined;
      if (delegate) assignedTo=delegate.id;
      if (!permissionsFor({id:assignedTo,role:"ADMIN"}).includes("APPROVALS")) throw new Error("Onay yetkilisi bulunamadı.");
      const inserted=db.prepare("INSERT INTO sale_revision_requests (sale_id,requested_by,payload_json,preview_json,base_snapshot) VALUES (?,?,?,?,?)").run(saleId,req.user.id,JSON.stringify(parsed.data),JSON.stringify(preview),revisionSnapshot(saleId));
      const revisionId=Number(inserted.lastInsertRowid);
      const revisionApproval = db.prepare("INSERT INTO approvals (entity_type,entity_id,requested_by,assigned_to,revision_request_id) VALUES ('SALE',?,?,?,?)").run(saleId,req.user.id,assignedTo,revisionId);
      notifyUser(assignedTo,"Sipariş revizyonu onay bekliyor",`${saleCustomerName(saleId)}: içerik, fiyat veya ödeme planı değişikliği incelemenizi bekliyor.`,"/onaylar",Number(revisionApproval.lastInsertRowid));
      audit(req.user.id,"SALE_REVISION_SUBMITTED","sale",saleId,null,{revisionId,...preview},req.ip,req.correlationId);
      return {revisionId};
    });
    res.status(201).json({...result,message:"direct" in result?"Revizyon uygulandı; cari ve ödeme kayıtları güncellendi.":"Revizyon yönetici onayına gönderildi. Onaylanana kadar mevcut sipariş, cari ve ödeme planı korunur."});
  } catch(error) { res.status(409).json({message:error instanceof Error?error.message:"Revizyon gönderilemedi."}); }
});

const saleReturnSchema = z.object({
  returnDate: z.string().date(),
  reason: z.string().trim().min(3).max(500),
  items: z.array(z.object({ saleItemId: z.number().int().positive(), quantity: z.number().positive() })).min(1),
});
// İade yalnızca sevk edilmiş miktar için yapılabilir; tutar cariye alacak olarak işlenir.
// Stok hareketleri sistemde tutulmadığı için stok miktarına dokunulmaz.
app.post("/api/sales/:id/returns", allow("ADMIN"), (req, res) => {
  const parsed = saleReturnSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "İade tarihi, nedeni ve en az bir ürün miktarı zorunludur." });
  if(parsed.data.returnDate>istanbulToday())return res.status(400).json({message:"İade tarihi bugünden ileri olamaz."});
  const saleId = Number(req.params.id);
  const sale = db.prepare("SELECT id,number,status,customer_id customerId,currency,exchange_rate exchangeRate FROM sales WHERE id=?").get(saleId) as { id: number; number: string; status: string; customerId: number; currency: string; exchangeRate: number } | undefined;
  if (!sale) return res.status(404).json({ message: "Sipariş bulunamadı." });
  if (!["APPROVED", "COMPLETED"].includes(sale.status)) return res.status(409).json({ message: "Yalnızca onaylanmış siparişlerde iade alınabilir." });
  if (new Set(parsed.data.items.map(x => x.saleItemId)).size !== parsed.data.items.length) return res.status(400).json({ message: "Aynı ürün iadede tek satırda olmalıdır." });
  try {
    const result = transaction(() => {
      const lines = parsed.data.items.map(input => {
        const item = db.prepare(`SELECT si.id,si.product_id productId,si.quantity,si.vat_rate vatRate,si.line_total lineTotal,p.name,
          (SELECT COALESCE(SUM(shi.quantity),0) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status='DELIVERED' AND COALESCE(sh.actual_date,sh.planned_date)<=?) shipped,
          (SELECT COALESCE(SUM(ri.quantity),0) FROM sale_return_items ri WHERE ri.sale_item_id=si.id) returned
          FROM sale_items si JOIN products p ON p.id=si.product_id WHERE si.id=? AND si.sale_id=?`).get(parsed.data.returnDate, input.saleItemId, saleId) as { id: number; productId: number; quantity: number; vatRate: number; lineTotal: number; name: string; shipped: number; returned: number } | undefined;
        if (!item) throw new Error("İade edilecek ürün bu siparişte bulunamadı.");
        const returnable = remainingQuantity(item.shipped,item.returned);
        if (input.quantity > returnable) throw new Error(`${item.name}: en fazla ${returnable} adet iade alınabilir (sevk edilen miktar − önceki iadeler).`);
        const lineTotal = Number((item.lineTotal / item.quantity * input.quantity).toFixed(2));
        const lineNet = Number((lineTotal / (1 + item.vatRate / 100)).toFixed(2));
        return { ...item, returnQuantity: input.quantity, lineTotal, lineNet };
      });
      const grandTotal = Number(lines.reduce((s, x) => s + x.lineTotal, 0).toFixed(2));
      if(grandTotal<0.01)throw new Error("İade tutarı en az 0,01 olmalıdır.");
      const subtotal = Number(lines.reduce((s, x) => s + x.lineNet, 0).toFixed(2));
      const inserted = db.prepare(`INSERT INTO sale_returns (company,sale_id,customer_id,return_date,reason,subtotal,vat_total,grand_total,currency,exchange_rate,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?,?,?)`)
        .run(saleId, sale.customerId, parsed.data.returnDate, parsed.data.reason, subtotal, Number((grandTotal - subtotal).toFixed(2)), grandTotal, sale.currency, sale.exchangeRate, req.user.id);
      const returnId = Number(inserted.lastInsertRowid);
      const number = `IAD-${parsed.data.returnDate.slice(0, 4)}-${String(returnId).padStart(6, "0")}`;
      db.prepare("UPDATE sale_returns SET number=? WHERE id=?").run(number, returnId);
      const addLine = db.prepare(`INSERT INTO sale_return_items (return_id,sale_item_id,product_id,quantity,vat_rate,line_net,line_total) VALUES (?,?,?,?,?,?,?)`);
      for (const line of lines) addLine.run(returnId, line.id, line.productId, line.returnQuantity, line.vatRate, line.lineNet, line.lineTotal);
      postLedger({ customerId: sale.customerId, type: "SALE_RETURN", date: parsed.data.returnDate, description: `${sale.number} iade · ${number}`, credit: Number((grandTotal * sale.exchangeRate).toFixed(2)), currency: sale.currency, foreignAmount: grandTotal, rate: sale.exchangeRate, sourceType: "SALE_RETURN", sourceId: returnId, actorId: req.user.id });
      audit(req.user.id, "SALE_RETURN_CREATED", "sale_return", returnId, null, { number, saleId, ...parsed.data, grandTotal }, req.ip, req.correlationId);
      return { id: returnId, number, grandTotal };
    });
    res.status(201).json({ ...result, message: `${result.number} iadesi kaydedildi; ${result.grandTotal.toLocaleString("tr-TR")} ${sale.currency} cariye alacak işlendi.` });
  } catch (error) {
    res.status(400).json({ message: error instanceof Error ? error.message : "İade kaydedilemedi." });
  }
});

// Makine sipariş raporu: hangi cariye/bayiye hangi modelden kaç adet sipariş verildiği.
// Evraksız alacaklar: borcu olan (pozitif bakiyeli) bayi/perakende cariler ve bu borcun
// hangi kısmının vadeli havale, henüz teslim alınmamış çek/senet ya da plansız açık cari olduğu.
app.get("/api/reports/unbacked", (req, res) => {
  const today = istanbulToday();
  const customers = db.prepare(`SELECT c.id,c.code,c.name,c.city,c.phone,${companyBalanceSql("c")} balance,
      (SELECT GROUP_CONCAT(tag) FROM customer_tags ct WHERE ct.customer_id=c.id) tags,
      (SELECT MAX(COALESCE(s.order_date,date(s.created_at))) FROM sales s WHERE s.company=current_company() AND s.customer_id=c.id AND s.status IN ('APPROVED','COMPLETED')) lastOrderDate
    FROM customers c WHERE c.active=1 AND ${customerScope(req)} AND ${companyBalanceSql("c")}>0.009
      AND ${buyerCustomerSql()}
    ORDER BY ${companyBalanceSql("c")} DESC`).all() as { id: number; code: string; name: string; city: string | null; phone: string | null; balance: number; tags: string; lastOrderDate: string | null }[];
  // Açık vadeler: tahsil edilmemiş havale vadeleri ve teslim alınmamış (planlı) çek/senetler.
  const items = db.prepare(`SELECT s.customer_id customerId,s.id saleId,s.number saleNumber,ps.payment_type paymentType,ps.due_date dueDate,ps.foreign_label foreignLabel,ps.foreign_percent foreignPercent,ps.foreign_method foreignMethod,ps.foreign_condition foreignCondition,ps.expected_collection_date expectedCollectionDate,ps.collection_note collectionNote,ps.due_basis dueBasis,ps.base_date baseDate,ps.term_days termDays,
      ROUND(ps.amount-ps.paid_amount,2) remaining,ps.currency,ps.exchange_rate exchangeRate,n.number instrumentNumber,n.status instrumentStatus
    FROM payment_schedules ps JOIN sales s ON s.id=ps.sale_id LEFT JOIN negotiable_instruments n ON n.payment_schedule_id=ps.id AND n.status<>'CANCELLED'
    WHERE s.company=current_company() AND s.status IN ('APPROVED','COMPLETED') AND ps.sequence_no>0 AND ps.status NOT IN ('PAID','CANCELLED') AND ps.amount-ps.paid_amount>0.009
      AND (ps.payment_type IN ('BANK_TRANSFER','OPEN_ACCOUNT') OR n.id IS NULL OR n.status='PLANNED')
    ORDER BY ps.due_date,ps.id`).all() as { customerId: number; saleId: number; saleNumber: string; paymentType: string; dueDate: string; remaining: number; currency: string; exchangeRate: number; instrumentNumber: string | null; instrumentStatus: string | null }[];
  const byCustomer = new Map<number, typeof items>();
  for (const item of items) byCustomer.set(item.customerId, [...(byCustomer.get(item.customerId) || []), item]);
  const rows = customers.map((c) => {
    const open = byCustomer.get(c.id) || [];
    const tryOf = (x: (typeof items)[number]) => Number((x.remaining * x.exchangeRate).toFixed(2));
    const transfers = open.filter((x) => ["CASH", "CREDIT_CARD", "BANK_TRANSFER", "OPEN_ACCOUNT"].includes(x.paymentType)).reduce((t, x) => t + tryOf(x), 0);
    const instruments = open.filter((x) => ["CHECK", "PROMISSORY_NOTE"].includes(x.paymentType)).reduce((t, x) => t + tryOf(x), 0);
    const overdue = open.filter((x) => Boolean(x.dueDate) && x.dueDate < today).reduce((t, x) => t + tryOf(x), 0);
    const planned = transfers + instruments;
    return {
      ...c,
      plannedTransfers: Number(transfers.toFixed(2)),
      pendingInstruments: Number(instruments.toFixed(2)),
      unplanned: Number(Math.max(0, c.balance - planned).toFixed(2)),
      overdue: Number(Math.min(overdue, c.balance).toFixed(2)),
      oldestDueDate: open.filter(x=>x.dueDate).map(x=>x.dueDate).sort()[0] || null,
      items: open.map((x) => ({ ...x, tryAmount: tryOf(x), overdue: Boolean(x.dueDate) && x.dueDate < today })),
    };
  });
  const sum = (key: "balance" | "plannedTransfers" | "pendingInstruments" | "unplanned" | "overdue") => Number(rows.reduce((t, r) => t + r[key], 0).toFixed(2));
  res.json({ today, rows, totals: { balance: sum("balance"), plannedTransfers: sum("plannedTransfers"), pendingInstruments: sum("pendingInstruments"), unplanned: sum("unplanned"), overdue: sum("overdue"), customers: rows.length } });
});

// Informational doubtful receivables are intentionally isolated from financial postings.
const doubtfulSchema=z.object({customerName:z.string().trim().min(1).max(250),amount:z.number().finite().min(0).max(999999999999),note:z.string().trim().max(1000).default(""),market:z.enum(["DOMESTIC","FOREIGN","UNSPECIFIED"]).optional()});
app.get("/api/reports/doubtful",(req,res)=>{
  const rows=db.prepare("SELECT id,customer_name customerName,amount_cents amountCents,note,market,updated_at updatedAt FROM doubtful_receivables WHERE (?='ALL' OR market=?) ORDER BY id").all(String(req.query.market||"ALL"),String(req.query.market||"ALL")) as {id:number;customerName:string;amountCents:number;note:string;updatedAt:string}[];
  res.json({rows:rows.map(({amountCents,...row})=>({...row,amount:amountCents/100})),total:rows.reduce((t,r)=>t+r.amountCents,0)/100});
});
app.post("/api/reports/doubtful",allow("ADMIN","ACCOUNTING","SALES"),(req,res)=>{
  const parsed=doubtfulSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:"Cari adı, geçerli tutar ve açıklamayı kontrol edin."});
  const x=parsed.data;
  const result=db.prepare("INSERT INTO doubtful_receivables(customer_name,amount_cents,note,market) VALUES (?,?,?,?)").run(x.customerName,Math.round(x.amount*100),x.note,x.market||"UNSPECIFIED");
  res.status(201).json({id:Number(result.lastInsertRowid),message:"Bilgi kaydı eklendi."});
});
app.put("/api/reports/doubtful/:id",allow("ADMIN","ACCOUNTING","SALES"),(req,res)=>{
  const parsed=doubtfulSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:"Cari adı, geçerli tutar ve açıklamayı kontrol edin."});
  const x=parsed.data;
  const result=db.prepare("UPDATE doubtful_receivables SET customer_name=?,amount_cents=?,note=?,market=COALESCE(?,market),updated_at=CURRENT_TIMESTAMP WHERE id=?").run(x.customerName,Math.round(x.amount*100),x.note,x.market||null,Number(req.params.id));
  if(!result.changes)return res.status(404).json({message:"Kayıt bulunamadı."});
  res.json({message:"Bilgi kaydı güncellendi."});
});
app.delete("/api/reports/doubtful/:id",allow("ADMIN","ACCOUNTING","SALES"),(req,res)=>{
  const result=db.prepare("DELETE FROM doubtful_receivables WHERE id=?").run(Number(req.params.id));
  if(!result.changes)return res.status(404).json({message:"Kayıt bulunamadı."});
  res.json({message:"Bilgi kaydı listeden çıkarıldı."});
});

app.get(["/api/reports/machine-orders","/api/reports/products"], allow("ADMIN","SALES","ACCOUNTING","AUDITOR"), (req, res) => {
  if(req.user.role!=="ADMIN"&&!req.user.permissions?.includes("SALES"))return res.status(403).json({message:"Sipariş raporunu görüntüleme yetkiniz bulunmuyor."});
  const today=istanbulToday();
  const parsed=z.object({from:z.string().date().optional(),to:z.string().date().optional(),includePending:z.enum(["true","false"]).optional()}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({message:"Rapor tarihleri geçersiz."});
  const from=parsed.data.from||`${today.slice(0,4)}-01-01`;const to=parsed.data.to||today;
  if(from>to)return res.status(400).json({message:"Başlangıç tarihi bitiş tarihinden sonra olamaz."});
  const statuses = req.query.includePending === "true" ? ["APPROVED", "COMPLETED", "PENDING_APPROVAL"] : ["APPROVED", "COMPLETED"];
  const rows = db.prepare(`SELECT c.id customerId,c.code customerCode,c.id customerId,c.name customerName,c.city customerCity,c.is_foreign isForeign,c.is_agro isAgro,c.country,
      EXISTS(SELECT 1 FROM customer_tags ct WHERE ct.customer_id=c.id AND ct.tag='DEALER') isDealer,
      p.id productId,p.code productCode,p.name productName,p.unit,s.order_kind orderKind,p.is_custom isCustom,p.manufacturer_model model,p.product_group productGroup,p.product_subgroup productSubgroup,
      SUM(si.quantity) quantity,
      SUM((SELECT COALESCE(SUM(ri.quantity),0) FROM sale_return_items ri WHERE ri.sale_item_id=si.id)) returnedQuantity,
      SUM((SELECT COALESCE(SUM(shi.quantity),0) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status='DELIVERED')) shippedQuantity,
      ROUND(SUM((si.line_total-(SELECT COALESCE(SUM(ri.line_total),0) FROM sale_return_items ri WHERE ri.sale_item_id=si.id))*s.exchange_rate),2) tryTotal,
      COUNT(DISTINCT s.id) orderCount,GROUP_CONCAT(DISTINCT s.id) saleIds
    FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN products p ON p.id=si.product_id JOIN customers c ON c.id=s.customer_id
    WHERE ${customerScope(req)} AND ${orderScope(req)} ${req.path.endsWith('/machine-orders')?"AND s.order_kind='MACHINE'":''} AND s.status IN (${statuses.map(() => "?").join(",")}) AND COALESCE(s.order_date,date(s.created_at)) BETWEEN ? AND ?
    GROUP BY c.id,p.id,s.order_kind ORDER BY c.name,p.product_group,p.name`).all(...statuses, from, to);
  const configurations=db.prepare(`SELECT si.id saleItemId,si.trailer_config_json trailerConfigJson,s.id saleId,s.number saleNumber,s.currency,s.company,c.id customerId,c.name customerName,p.id productId,p.name productName,si.quantity,
    (SELECT COALESCE(SUM(ri.quantity),0) FROM sale_return_items ri WHERE ri.sale_item_id=si.id) returnedQuantity,
    (SELECT COALESCE(SUM(hi.quantity),0) FROM shipment_items hi JOIN shipments h ON h.id=hi.shipment_id WHERE hi.sale_item_id=si.id AND h.status='DELIVERED') deliveredQuantity,
    si.line_total lineTotal FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN products p ON p.id=si.product_id JOIN customers c ON c.id=s.customer_id
    WHERE ${customerScope(req)} AND ${orderScope(req)} AND si.trailer_config_json IS NOT NULL AND s.status IN (${statuses.map(()=>'?').join(',')}) AND COALESCE(s.order_date,date(s.created_at)) BETWEEN ? AND ? ORDER BY s.id DESC,si.id`).all(...statuses,from,to);
  res.json({ from, to, includePending: statuses.length === 3, rows, configurations });
});

type SaleLineInput = { trailerConfig?:TrailerInput|null; productId: number; quantity: number; unitPrice: number; vatRate: number };
/**
 * Sipariş satırlarını fiyatlar. Girilen birim fiyat KDV DAHİLDİR: satır toplamı girilen tutardır,
 * KDV içinden ayrılır. unit_price sütunu KDV HARİÇ (net) saklanır ki eski kayıtlar ve e-belgeler tutarlı kalsın.
 */
function priceSaleLines<T extends SaleLineInput>(items: T[], orderKind: "MACHINE" | "SPARE_PART", foreignOrder=false) {
  const keys=items.map(i=>trailerKey(i.productId,i.trailerConfig));
  if(new Set(keys).size!==keys.length)throw new Error('Aynı model ve donanımı tek satırda miktarını artırarak ekleyin.');
  return items.map((item) => {
    const product = db.prepare("SELECT * FROM products WHERE id=? AND active=1").get(item.productId) as
      | { id: number; name: string; unit_price: number; vat_rate: number; stock_quantity: number; stock_tracking: number; part_category: string; manufacturer_model:string; export_config_only:number }
      | undefined;
    if (!product) throw new Error("Ürün bulunamadı.");
    if(product.export_config_only&&(!foreignOrder||!item.trailerConfig))throw new Error('Bu römork yalnızca yurt dışı opsiyonlu römork seçimiyle eklenebilir.');
    const trailerConfigJson=item.trailerConfig?snapshotTrailer(item.trailerConfig,product.manufacturer_model,foreignOrder):null;
    if (orderKind === "SPARE_PART" && product.part_category === "MACHINE") throw new Error("Yedek parça siparişinde yalnızca parça seçilebilir.");
    if (orderKind === "MACHINE" && product.part_category !== "MACHINE") throw new Error("Ana mamul siparişinde yalnızca ana mamul seçilebilir.");
    if (product.stock_tracking && items.filter(x=>x.productId===item.productId).reduce((n,x)=>n+x.quantity,0) > product.stock_quantity) throw new Error("Seçilen miktar kullanılabilir stoktan fazla.");
    const vatRate = foreignOrder ? 0 : item.vatRate;
    const divisor = 1 + vatRate / 100;
    const grossUnit = Number(item.unitPrice.toFixed(4));
    const lineTotal = Number((grossUnit * item.quantity).toFixed(2));
    const lineNet = Number((lineTotal / divisor).toFixed(2));
    return { ...item, trailerConfigJson, productName: product.name, unitPrice: Number((grossUnit / divisor).toFixed(4)), vatRate, lineTotal, lineNet };
  });
}
const saleTotals = (lines: { lineNet: number; lineTotal: number }[], exchangeRate=1) => {
  const subtotal = Number(lines.reduce((sum, item) => sum + item.lineNet, 0).toFixed(2));
  const grandTotal = Number(lines.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2));
  if(!Number.isFinite(subtotal)||!Number.isFinite(grandTotal)||grandTotal<0.01||grandTotal>1e12)throw new Error("Sipariş toplamı en az 0,01 olmalı ve işlem sınırını aşmamalıdır.");
  const tryTotal=Number((grandTotal*exchangeRate).toFixed(2));
  if(!Number.isFinite(tryTotal)||tryTotal>1e12)throw new Error("Siparişin TL karşılığı işlem sınırını aşıyor. Tutarı ve döviz kurunu kontrol edin.");
  return { subtotal, grandTotal, vatTotal: Number((grandTotal - subtotal).toFixed(2)) };
};

const saveSale = (req: Request, res: Response) => {
  const editId = req.params.id ? Number(req.params.id) : undefined;
  const previous = editId ? db.prepare("SELECT * FROM sales WHERE id=?").get(editId) as {status:string;created_by:number;number:string;foreign_payment_terms?:string}|undefined : undefined;
  if (editId && !previous) return res.status(404).json({message:"Sipariş bulunamadı."});
  if (previous && (previous.created_by !== req.user.id && req.user.role !== "ADMIN"&&!isResponsible(req.user))) return res.status(403).json({message:"Yalnızca kendi siparişinizi düzenleyebilirsiniz."});
  if (previous && !["DRAFT","REVISION_REQUESTED"].includes(previous.status)) return res.status(409).json({message:"Yalnızca taslak veya düzeltme bekleyen sipariş düzenlenebilir."});
  const parsed = saleSchema.safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({
        message: "Satış bilgileri eksik veya geçersiz.",
        details: parsed.error.flatten(),
      });
  const input = parsed.data;
  if(input.immediateShipment && (input.orderKind!=="SPARE_PART" || !input.recipientName)) return res.status(400).json({message:"Hemen sevk yalnızca yedek parça için kullanılabilir; teslim alan kişiyi girin."});
  const mutation = editId ? null : mutationKey(req,"sale",input);
  const repeated = previousMutation(req,mutation);if(repeated)return res.status(201).json(repeated);
  if (input.orderKind !== "SPARE_PART" && input.approvalAssigneeId && !db.prepare("SELECT id FROM users WHERE id=? AND active=1 AND role='ADMIN' AND id<>?").get(input.approvalAssigneeId,req.user.id)) return res.status(400).json({message:"Geçerli bir onay yetkilisi seçin."});

  const usesInstrument = ["CHECK", "MIXED"].includes(input.paymentMethod);
  if (
    usesInstrument &&
    (!input.instrumentType ||
      input.instrumentCount < 1)
  ) {
    return res
      .status(400)
      .json({
        message:
          "Çek/senet ödemesinde evrak türü ve en az bir vade satırı zorunludur.",
      });
  }
  if (!usesInstrument && input.instrumentCount > 0)
    return res
      .status(400)
      .json({
        message: "Seçilen ödeme yöntemi çek/senet planı desteklemiyor.",
      });
  if (input.currency === "TRY" && input.exchangeRate !== 1)
    return res.status(400).json({ message: "TL işlemlerde kur 1 olmalıdır." });
  const orderDate = input.orderDate ?? istanbulToday();
  if (orderDate > istanbulToday()) return res.status(400).json({ message: "Sipariş tarihi bugünden ileri olamaz." });
  if (orderDate < "2000-01-01") return res.status(400).json({ message: "Sipariş tarihi geçersiz." });
  const customer = db
    .prepare(`SELECT *,${companyBalanceSql()} balance FROM customers WHERE id=? AND active=1`)
    .get(input.customerId) as Record<string, unknown> | undefined;
  if (!customer)
    return res.status(404).json({ message: "Müşteri bulunamadı." });

  if(!customer.is_foreign&&currentCompany()!=='CELMAK')return res.status(400).json({message:'Yurt içi siparişler ÇELMAK adına oluşturulur.'});
  if(input.quoteId){
   if(editId||!input.quoteRevision)return res.status(400).json({message:'Kaynak teklif sürümünü seçin.'});
   try{const source=quoteSource(req,input.quoteId,input.quoteRevision,input.customerId);if(source.quote.order_kind!==input.orderKind)throw new Error('Teklifin ürün türünü koruyun.');const changes=quoteOrderChanges(source.payload,input);if(changes.some(c=>c.requiresReason)&&!input.quoteConversionReason)throw new Error('Tekliften farklı ürün, miktar, fiyat veya koşullar için değişiklik gerekçesi girin.');}catch(e){return res.status(409).json({message:(e as Error).message});}
  }
  if(editId){const oldConfigured=db.prepare('SELECT product_id FROM sale_items WHERE sale_id=? AND trailer_config_json IS NOT NULL').all(editId);if(oldConfigured.some(old=>input.items.some(i=>i.productId===old.product_id&&i.trailerConfig===undefined)))return res.status(400).json({message:'Römork donanımını koruyarak düzenleyin; donanımı kaldırmak için açıkça standart ürün seçin.'});}
  const calculatedItems = priceSaleLines(input.items, input.orderKind, Boolean(customer.is_foreign));
  const { subtotal, grandTotal, vatTotal } = saleTotals(calculatedItems,input.exchangeRate);
  const exportTerms=input.foreignPaymentTerms;
  if(exportTerms)exportTerms.remainingOnly=false;
  if(exportTerms&&!customer.is_foreign)return res.status(400).json({message:"Yurt dışı ödeme koşulu yalnızca yurt dışı carilerde kullanılabilir."});
  if(exportTerms&&(input.paymentMethod!=='TERM'||input.downPayment!==0||input.instrumentCount!==0||input.paymentSchedule?.length))return res.status(400).json({message:"Yurt dışı koşullarını yurt içi ödeme planıyla karıştırmayın; tahsilatı ayrıca kaydedin."});
  if(previous&&previous.foreign_payment_terms&&!exportTerms)return res.status(400).json({message:"Bu siparişin yurt dışı ödeme koşulunu koruyun."});
  const exportRows=exportTerms?validateForeignPlan(exportTerms,grandTotal,input.advanceAmount):null;

  if (Number((input.advanceAmount * input.exchangeRate).toFixed(2)) > Number(Math.max(0, -Number(customer.balance)).toFixed(2))) return res.status(400).json({message:"Kullanılabilir cari avans yetersiz."});
  if (input.advanceAmount > grandTotal) return res.status(400).json({message:"Kullanılacak mevcut avans sipariş tutarını aşamaz."});
  let remainingTotal = Math.max(0, Number((grandTotal - input.downPayment - input.advanceAmount).toFixed(2)));
  const hasPlan = !exportTerms && ["TERM", "CHECK", "MIXED", "SPLIT"].includes(input.paymentMethod) && remainingTotal > 0;
  const plannedTotal = hasPlan ? Number((input.paymentSchedule||[]).reduce((sum,row)=>sum+row.amount,0).toFixed(2)) : 0;
  const shortfallAmount = hasPlan ? Number(Math.max(0,remainingTotal-plannedTotal).toFixed(2)) : 0;
  if (shortfallAmount>0 && !input.shortfallPolicy) return res.status(409).json({code:"SHORTFALL_CONFIRMATION_REQUIRED",shortfallAmount,message:"Eksik tutarı avanstan düşmeyi veya açık cari borcu olarak bırakmayı onaylayın."});
  if (shortfallAmount>0 && input.shortfallPolicy==="USE_ADVANCE") {
    input.advanceAmount=Number((input.advanceAmount+shortfallAmount).toFixed(2));
    if(Number((input.advanceAmount*input.exchangeRate).toFixed(2))>Number(Math.max(0,-Number(customer.balance)).toFixed(2))) return res.status(409).json({message:"Eksik tutarı kapatacak avans yok veya bakiye değişti. Açık cari seçin ya da tutarları düzeltin."});
    remainingTotal=Math.max(0,Number((grandTotal-input.downPayment-input.advanceAmount).toFixed(2)));
  }
  const overpaymentAmount = Number(Math.max(0,input.downPayment + input.advanceAmount + plannedTotal - grandTotal).toFixed(2));
  if (overpaymentAmount > 0 && input.overpaymentPolicy !== "CREDIT_BALANCE") return res.status(409).json({code:"OVERPAYMENT_CONFIRMATION_REQUIRED",overpaymentAmount,message:"Fazla tutarın cariye alacak/avans olarak aktarılmasını onaylayın veya ödeme tutarını düzeltin."});

  if (input.paymentMethod === "SPLIT" && input.paymentSchedule?.some(row => !row.paymentType)) return res.status(400).json({message:"Her ödeme satırının yöntemini seçin."});

  const create = () =>
    transaction(() => {
      if (previous) {
        db.prepare("DELETE FROM payment_schedules WHERE sale_id=?").run(editId!);
        db.prepare("DELETE FROM sale_items WHERE sale_id=?").run(editId!);
        db.prepare(`UPDATE sales SET customer_id=?,payment_method=?,payment_term_days=?,subtotal=?,vat_total=?,grand_total=?,down_payment=?,note=?,currency=?,exchange_rate=?,instrument_type=?,instrument_count=?,approval_assignee_id=?,status='DRAFT' WHERE id=?`).run(input.customerId,input.paymentMethod,input.paymentTermDays,subtotal,vatTotal,grandTotal,input.downPayment,input.note??null,input.currency,input.exchangeRate,input.instrumentType??null,input.instrumentCount,input.approvalAssigneeId??null,editId!);
      }
      const result = previous ? {lastInsertRowid:editId!} : db
        .prepare(
          `INSERT INTO sales
      (company,customer_id, created_by, status, payment_method, payment_term_days, subtotal, vat_total, grand_total, down_payment, note,
       currency, exchange_rate, exchange_rate_date, instrument_type, instrument_count, first_due_date, due_interval_days,approval_assignee_id)
      VALUES (current_company(),?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?, ?, ?, date('now'), ?, ?, ?, ?,?)`,
        )
        .run(
          input.customerId,
          req.user.id,
          input.paymentMethod,
          input.paymentTermDays,
          subtotal,
          vatTotal,
          grandTotal,
          input.downPayment,
          input.note ?? null,
          input.currency,
          input.exchangeRate,
          input.instrumentType ?? null,
          input.instrumentCount,
          input.firstDueDate ?? null,
          input.dueIntervalDays ?? null,
          input.approvalAssigneeId ?? null,
        );
      const saleId = Number(result.lastInsertRowid);
      if(!previous)db.prepare('UPDATE sales SET issuer_snapshot=? WHERE id=?').run(JSON.stringify(companies[currentCompany()]),saleId);
      if(input.quoteId){
        const source=quoteSource(req,input.quoteId,input.quoteRevision!,input.customerId);
        const changes=quoteOrderChanges(source.payload,input);
        if(changes.some(c=>c.requiresReason)&&!input.quoteConversionReason)throw new Error('Tekliften farklı düzenlemelerin gerekçesini girin.');
        completeQuote(req,input.quoteId,input.quoteRevision!,saleId,{reason:input.quoteConversionReason,changes});
        db.prepare('UPDATE sales SET source_quote_id=?,source_quote_revision=? WHERE id=?').run(input.quoteId,input.quoteRevision!,saleId);
      }
      db.prepare('UPDATE sales SET foreign_payment_terms=? WHERE id=?').run(exportTerms?JSON.stringify(exportTerms):null,saleId);
      if(exportRows){
        const add=db.prepare("INSERT INTO payment_schedules (sale_id,sequence_no,payment_type,due_date,amount,currency,exchange_rate,foreign_label,due_basis,base_date,term_days,foreign_row,foreign_condition,foreign_percent,foreign_method) VALUES (?,?,'BANK_TRANSFER',?,?,?,?,?,?,?,?,?,?,?,?)");
        exportRows.forEach((r,i)=>{if(r.amount>0)add.run(saleId,i+1,r.dueDate,r.amount,input.currency,input.exchangeRate,r.label,r.basis,r.baseDate,r.days,i,exportTerms!.condition,r.percent,foreignMethodOf(r,exportTerms!.condition));});
      }
      if(input.formName!==undefined)db.prepare("UPDATE sales SET form_name=? WHERE id=?").run(input.formName,saleId);
      const number = previous?.number ?? `SAT-${istanbulToday().slice(0,4)}-${String(saleId).padStart(6, "0")}`;
      db.prepare("UPDATE sales SET order_kind=?,advance_amount=?,card_installments=?,order_date=?,exchange_rate_date=? WHERE id=?").run(input.orderKind,input.advanceAmount,input.paymentMethod==="CREDIT_CARD"?(input.cardInstallments??1):null,orderDate,orderDate,saleId);
      db.prepare("UPDATE sales SET number=?,overpayment_amount=?,overpayment_policy=?,shortfall_amount=?,shortfall_policy=? WHERE id=?").run(number, overpaymentAmount, overpaymentAmount>0?"CREDIT_BALANCE":null, shortfallAmount, shortfallAmount>0?(input.shortfallPolicy||null):null, saleId);
      const addItem = db.prepare(
        `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, vat_rate, line_total, trailer_config_json) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of calculatedItems)
        addItem.run(
          saleId,
          item.productId,
          item.quantity,
          item.unitPrice,
          item.vatRate,
          item.lineTotal,
          item.trailerConfigJson,
        );
      if (input.downPayment > 0)
        db.prepare(
          `INSERT INTO payment_schedules (sale_id,sequence_no,payment_type,due_date,amount,currency,exchange_rate) VALUES (?,0,'CASH',?,?,?,?)`,
        ).run(saleId, orderDate, input.downPayment, input.currency, input.exchangeRate);
      if (input.paymentMethod === "SPLIT" && remainingTotal > 0) {
        (input.paymentSchedule||[]).forEach((row, index) => {
          db.prepare("INSERT INTO payment_schedules (sale_id,sequence_no,payment_type,due_date,amount,currency,exchange_rate) VALUES (?,?,?,?,?,?,?)").run(saleId,index+1,row.paymentType!,row.dueDate,row.amount,input.currency,input.exchangeRate);
        });
      }
      if (usesInstrument && remainingTotal > 0) {
        const plan = input.paymentSchedule || [];
        const addSchedule = db.prepare(
          `INSERT INTO payment_schedules (sale_id,sequence_no,payment_type,due_date,amount,currency,exchange_rate) VALUES (?,?,?,?,?,?,?)`,
        );
        for (let index = 0; index < plan.length; index++) {
          addSchedule.run(
            saleId,
            index + 1,
            input.instrumentType!,
            plan[index].dueDate,
            plan[index].amount,
            input.currency,
            input.exchangeRate,
          );
        }
      }
      if (!exportTerms && input.paymentMethod === "TERM" && remainingTotal > 0) {
        const plan = input.paymentSchedule || [];
        const addSchedule = db.prepare(
          `INSERT INTO payment_schedules (sale_id,sequence_no,payment_type,due_date,amount,currency,exchange_rate) VALUES (?,?,'OPEN_ACCOUNT',?,?,?,?)`,
        );
        for (let index = 0; index < plan.length; index++) {
          addSchedule.run(
            saleId,
            index + 1,
            plan[index].dueDate,
            plan[index].amount,
            input.currency,
            input.exchangeRate,
          );
        }
      }
      if(!exportTerms&&overpaymentAmount>0){
        const plans=db.prepare("SELECT id,amount FROM payment_schedules WHERE sale_id=? AND sequence_no>0 ORDER BY sequence_no,id").all(saleId) as {id:number;amount:number}[];
        const accountPlanned=Math.min(overpaymentAmount,plans.reduce((sum,r)=>sum+r.amount,0));
        for(const row of allocateAccountExcess(plans,plans.reduce((sum,r)=>sum+r.amount,0)-accountPlanned))db.prepare("UPDATE payment_schedules SET account_amount=? WHERE id=?").run(row.accountAmount,row.id);
      }
      audit(
        req.user.id,
        previous ? "SALE_UPDATED" : "SALE_CREATED",
        "sale",
        saleId,
        previous ?? null,
        { number, ...input, orderDate, subtotal, vatTotal, grandTotal },
        req.ip,
        req.correlationId,
      );
      db.prepare("UPDATE sales SET responsible_user_id=COALESCE(responsible_user_id,?) WHERE id=?").run(req.user.id,saleId);
      if(!previous)db.prepare("UPDATE sales SET approval_required=? WHERE id=?").run(input.orderKind==="SPARE_PART"||Boolean(db.prepare("SELECT is_foreign FROM customers WHERE id=?").get(input.customerId)?.is_foreign)?0:1,saleId);
      if(db.prepare("SELECT approval_required FROM sales WHERE id=?").get(saleId)?.approval_required===0) activateDirectSale(req,saleId);
      if (input.immediateShipment) {
        if(db.prepare("SELECT status FROM sales WHERE id=?").get(saleId)?.status!=="APPROVED")throw new Error("Bu siparişin kayıtlı onay süreci tamamlanmadan elden teslim yapılamaz.");
        const today=istanbulToday();
        const shipment=db.prepare("INSERT INTO shipments (company,sale_id,customer_id,planned_date,delivery_address,status,recipient_name,actual_date,note,created_by) VALUES (current_company(),?,?,?,'Elden teslim','DELIVERED',?,?,'Sipariş sırasında elden teslim',?)").run(saleId,input.customerId,today,input.recipientName!,today,req.user.id);
        const shipmentId=Number(shipment.lastInsertRowid);
        const shipmentNumber=`SVK-${today.slice(0,4)}-${String(shipmentId).padStart(6,"0")}`;
        db.prepare('UPDATE shipments SET number=? WHERE id=?').run(shipmentNumber,shipmentId);
        db.prepare('INSERT INTO shipment_items (shipment_id,sale_item_id,product_id,quantity) SELECT ?,id,product_id,quantity FROM sale_items WHERE sale_id=?').run(shipmentId,saleId);
        audit(req.user.id,"SHIPMENT_CREATED","shipment",shipmentId,null,{number:shipmentNumber,saleId,status:"DELIVERED",recipientName:input.recipientName,immediateShipment:true},req.ip,req.correlationId);
      }
      const response = {
        id: saleId,
        number,
        subtotal,
        vatTotal,
        grandTotal,
        currency: input.currency,
      };
      rememberMutation(req,mutation,response);return response;
    });
  res.status(previous ? 200 : 201).json(create());
};
app.post("/api/sales", allow("SALES", "ADMIN"), saveSale);
app.put("/api/sales/:id", allow("SALES", "ADMIN"), saveSale);

// Dates of export milestones may become known after the order is finalized.
app.put('/api/sales/:id/foreign-payment-dates',allow('ADMIN','SALES','ACCOUNTING'),(req,res)=>{
 const input=z.object({rows:z.array(z.object({id:z.number().int().positive(),baseDate:z.union([z.literal(''),z.string().date()]),expectedBaseDate:z.string(),expectedDueDate:z.string()})).min(1).max(24)}).safeParse(req.body);
 if(!input.success)return res.status(400).json({message:'Ödeme başlangıç tarihlerini kontrol edin.'});
 const id=Number(req.params.id),sale=db.prepare('SELECT foreign_payment_terms terms,status FROM sales WHERE id=?').get(id) as {terms:string|null;status:string}|undefined;
 if(!sale)return res.status(404).json({message:'Sipariş bulunamadı.'});
 if(!sale.terms||!['APPROVED','COMPLETED','DRAFT','REVISION_REQUESTED'].includes(sale.status))return res.status(409).json({message:'Bu siparişin yurt dışı ödeme tarihleri düzenlenemiyor.'});
 if(new Set(input.data.rows.map(r=>r.id)).size!==input.data.rows.length)return res.status(400).json({message:'Aynı ödeme bölümü birden fazla gönderilemez.'});
 try{
  transaction(()=>{
   const terms=foreignTermsSchema.parse(JSON.parse(sale.terms!));
   const oldDates:unknown[]=[],newDates:{id:number;baseDate:string;dueDate:string}[]=[];
   for(const patch of input.data.rows){
    const row=db.prepare("SELECT foreign_row seq,foreign_label label,foreign_method method,foreign_condition condition,due_basis basis,term_days days,base_date baseDate,due_date dueDate,paid_amount paid,status FROM payment_schedules WHERE id=? AND sale_id=? AND foreign_label<>''").get(patch.id,id) as {seq:number;label:string;method:string;condition:string;basis:import('../src/foreignPayments.ts').ForeignBasis;days:number;baseDate:string;dueDate:string;paid:number;status:string}|undefined;
    if(!row||row.status==='CANCELLED'||row.paid>0&&(!!row.baseDate||!patch.baseDate))throw new Error('Tahsilat yapılmış bölümün mevcut tarihi değiştirilemez; yalnızca eksik başlangıç tarihi tamamlanabilir.');
    if(row.baseDate!==patch.expectedBaseDate||row.dueDate!==patch.expectedDueDate)throw new Error('Ödeme tarihleri başka bir işlemde değişti. Ekranı yenileyin.');
    const ruleIssues=foreignRowIssues({percent:100,label:row.label,basis:row.basis,days:row.days,baseDate:patch.baseDate,...(row.method?{method:row.method as import('../src/foreignPayments.ts').ForeignMethod}:{})},(row.condition||'CUSTOM') as import('../src/foreignPayments.ts').ForeignCondition);if(ruleIssues.length)throw new Error(ruleIssues.join(' '));
    const independent=foreignTermsSchema.parse({condition:'CUSTOM',rows:[{percent:100,method:foreignMethodOf({percent:100,label:row.label,basis:row.basis,days:row.days,baseDate:patch.baseDate,...(row.method?{method:row.method as import('../src/foreignPayments.ts').ForeignMethod}:{})},(row.condition||'CUSTOM') as import('../src/foreignPayments.ts').ForeignCondition),label:row.label,basis:row.basis,days:row.days,baseDate:patch.baseDate}]});
    const dueDate=validateForeignPlan(independent,100,0)[0].dueDate;
    oldDates.push({id:patch.id,baseDate:row.baseDate,dueDate:row.dueDate});
    newDates.push({id:patch.id,baseDate:patch.baseDate,dueDate});
    if(row.seq>=0){const term=terms.rows[row.seq];if(!term)throw new Error('Ödeme planı revize edilmiş. Ekranı yenileyin.');term.baseDate=patch.baseDate;}
   }
   const valid=foreignTermsSchema.parse(terms);
   for(const patch of newDates)db.prepare('UPDATE payment_schedules SET base_date=?,due_date=? WHERE id=?').run(patch.baseDate,patch.dueDate,patch.id);
   db.prepare('UPDATE sales SET foreign_payment_terms=? WHERE id=?').run(JSON.stringify(valid),id);
   audit(req.user.id,'FOREIGN_PAYMENT_DATES_UPDATED','sale',id,{terms:JSON.parse(sale.terms!),dates:oldDates},{terms:valid,dates:newDates},req.ip,req.correlationId);
  });
  res.json({message:'Ödeme tarihleri güncellendi. Tahsilat ve bakiye değişmedi.'});
 }catch(error){res.status(409).json({message:error instanceof Error?error.message:'Ödeme tarihleri kaydedilemedi.'});}
});

app.get('/api/reports/foreign-payments',(req,res)=>{
 const conditions=['ADVANCE_100','ADVANCE_50','ADVANCE_30','DEFERRED','BL_TERM','DOCUMENTARY','DP_SIGHT','DA','CUSTOM'];
 const method=String(req.query.method||'ALL');if(method!=='ALL'&&!Object.hasOwn(foreignMethods,method))return res.status(400).json({message:'Ödeme yöntemi filtresi geçersiz.'});
 const condition=String(req.query.condition||'ALL'),state=String(req.query.state||'ALL');
 if(!['ALL',...conditions].includes(condition)||!['ALL','WAITING_DATE','UPCOMING','OVERDUE','PAID','PARTIAL'].includes(state))return res.status(400).json({message:'Ödeme filtresi geçersiz.'});
 const today=istanbulToday();
 const rows=db.prepare(`SELECT ps.id,s.id saleId,s.number saleNumber,c.id customerId,c.name customerName,s.foreign_payment_terms terms,ps.foreign_condition rowCondition,ps.foreign_row planRow,ps.foreign_percent percent,ps.foreign_method rowMethod,ps.expected_collection_date expectedCollectionDate,ps.collection_note collectionNote,ps.foreign_label label,ps.due_date dueDate,ps.base_date baseDate,ps.due_basis basis,ps.term_days days,ps.account_amount accountAmount,ps.amount,ps.paid_amount paidAmount,ROUND(MAX(0,ps.amount-ps.paid_amount),2) remaining,ps.currency FROM payment_schedules ps JOIN sales s ON s.id=ps.sale_id JOIN customers c ON c.id=s.customer_id WHERE s.foreign_payment_terms IS NOT NULL AND ${customerScope(req)} AND ${orderScope(req)} AND s.status IN ('APPROVED','COMPLETED') AND ps.status<>'CANCELLED' ORDER BY ps.due_date='',ps.due_date,s.id,ps.sequence_no`).all() as {terms:string;rowCondition:string;planRow:number;percent:number|null;rowMethod:string;label:string;basis:import('../src/foreignPayments.ts').ForeignBasis;days:number;baseDate:string;dueDate:string;remaining:number;paidAmount:number}[];
 const result=rows.map(({terms,...r})=>{const t=JSON.parse(terms),condition=r.rowCondition||t.condition,row={percent:r.percent??100,label:r.label,basis:r.basis,days:r.days,baseDate:r.baseDate,...(r.rowMethod?{method:r.rowMethod as import('../src/foreignPayments.ts').ForeignMethod}:{})};return {...r,condition,method:foreignMethodOf(row,condition),ruleWarning:foreignRowIssues(row,condition).join(' '),english:r.percent===null?r.label:foreignRowEnglish(row,condition),state:r.remaining<=0.009?'PAID':r.paidAmount>0?'PARTIAL':!r.dueDate?'WAITING_DATE':r.dueDate<today?'OVERDUE':'UPCOMING',overdue:!!r.dueDate&&r.dueDate<today&&r.remaining>0.009};}).filter(r=>(method==='ALL'||r.method===method)&&(condition==='ALL'||r.condition===condition)&&(state==='ALL'||(state==='OVERDUE'?r.overdue:state==='WAITING_DATE'?!r.dueDate&&r.remaining>0.009:state==='UPCOMING'?!!r.dueDate&&r.dueDate>=today&&r.remaining>0.009:r.state===state)));
 res.json({today,rows:result});
});


function postApprovedSale(req: Request, saleId: number, requestedBy: number) {
      const sale = db
        .prepare(
          "SELECT customer_id,exchange_rate,currency,grand_total,down_payment,advance_amount,number,payment_method,COALESCE(order_date,date(created_at)) order_date FROM sales WHERE id=?",
        )
        .get(saleId) as {
        order_date: string;
        customer_id: number;
        exchange_rate: number;
        currency: string;
        grand_total: number;
        down_payment: number;
        advance_amount: number;
        number: string;
        payment_method: string;
      };
      postLedger({
        customerId: sale.customer_id,
        type: "SALE",
        date: sale.order_date,
        description: `${sale.number} satış borcu`,
        debit: sale.grand_total * sale.exchange_rate,
        currency: sale.currency,
        foreignAmount: sale.grand_total,
        rate: sale.exchange_rate,
        sourceType: "SALE",
        sourceId: saleId,
        actorId: req.user.id,
      });
      const appliedDown = Math.min(sale.down_payment, Math.max(0,sale.grand_total-sale.advance_amount));
      const surplusDown = Number(Math.max(0,sale.down_payment-appliedDown).toFixed(2));
      if (appliedDown > 0)
        postLedger({
          customerId: sale.customer_id,
          type: "DOWN_PAYMENT",
          date: sale.order_date,
          description: `${sale.number} peşinat`,
          credit: appliedDown * sale.exchange_rate,
          currency: sale.currency,
          foreignAmount: appliedDown,
          rate: sale.exchange_rate,
          sourceType: "DOWN_PAYMENT",
          sourceId: saleId,
          actorId: req.user.id,
        });
      if (sale.down_payment>0) db.prepare("UPDATE payment_schedules SET paid_amount=amount,status='PAID' WHERE sale_id=? AND sequence_no=0").run(saleId);
      if (surplusDown>0) {
        const extra=db.prepare("INSERT INTO receipts (company,customer_id,sale_id,method,receipt_date,amount,currency,exchange_rate,try_amount,note,created_by) VALUES (current_company(),?,?,'CASH',?,?,?,?,?,?,?)").run(sale.customer_id,saleId,sale.order_date,surplusDown,sale.currency,sale.exchange_rate,Number((surplusDown*sale.exchange_rate).toFixed(2)),`${sale.number} fazla peşinat — cari alacak/avans`,req.user.id);
        const receiptId=Number(extra.lastInsertRowid);
        const receiptNumber=`THS-${sale.order_date.slice(0,4)}-${String(receiptId).padStart(6,"0")}`;
        db.prepare("UPDATE receipts SET number=?,account_amount=amount,schedule_amount=0 WHERE id=?").run(receiptNumber,receiptId);
        postLedger({customerId:sale.customer_id,type:"CASH_RECEIPT",date:sale.order_date,description:`${sale.number} fazla ödeme — cari alacak/avans (${receiptNumber})`,credit:Number((surplusDown*sale.exchange_rate).toFixed(2)),currency:sale.currency,foreignAmount:surplusDown,rate:sale.exchange_rate,sourceType:"RECEIPT",sourceId:receiptId,actorId:req.user.id});
        audit(req.user.id,"SALE_OVERPAYMENT_CREDITED","sale",saleId,null,{receiptId,amount:surplusDown,currency:sale.currency},req.ip,req.correlationId);
      }
      if (sale.payment_method === "CASH" && sale.grand_total - sale.down_payment - sale.advance_amount > 0)
        postLedger({
          customerId: sale.customer_id,
          type: "CASH_RECEIPT",
          date: sale.order_date,
          description: `${sale.number} peşin tahsilat`,
          credit: (sale.grand_total - sale.down_payment - sale.advance_amount) * sale.exchange_rate,
          currency: sale.currency,
          foreignAmount: sale.grand_total - sale.down_payment - sale.advance_amount,
          rate: sale.exchange_rate,
          sourceType: "CASH_SALE",
          sourceId: saleId,
          actorId: req.user.id,
        });
      if (sale.payment_method === "CREDIT_CARD" && sale.grand_total - sale.down_payment - sale.advance_amount > 0)
        postLedger({
          customerId: sale.customer_id,
          type: "CARD_RECEIPT",
          date: sale.order_date,
          description: `${sale.number} kredi kartı tahsilatı`,
          credit: (sale.grand_total - sale.down_payment - sale.advance_amount) * sale.exchange_rate,
          currency: sale.currency,
          foreignAmount: sale.grand_total - sale.down_payment - sale.advance_amount,
          rate: sale.exchange_rate,
          sourceType: "CARD_SALE",
          sourceId: saleId,
          actorId: req.user.id,
        });
      const schedules = db
        .prepare(
          "SELECT * FROM payment_schedules WHERE sale_id=? AND payment_type IN ('CHECK','PROMISSORY_NOTE') AND status='PLANNED' ORDER BY sequence_no",
        )
        .all(saleId) as {
        id: number;
        payment_type: string;
        due_date: string;
        amount: number;
        currency: string;
        exchange_rate: number;
        sequence_no: number;
      }[];
      const addInstrument = db.prepare(`INSERT INTO negotiable_instruments
        (company,number,instrument_type,customer_id,sale_id,payment_schedule_id,due_date,amount,currency,exchange_rate,try_amount,created_by)
        VALUES (current_company(),?,?,?,?,?,?,?,?,?,?,?)`);
      for (const schedule of schedules) {
        const number = `EVR-${istanbulToday().slice(0,4)}-${String(saleId).padStart(6, "0")}-${String(schedule.sequence_no).padStart(2, "0")}`;
        addInstrument.run(
          number,
          schedule.payment_type,
          sale.customer_id,
          saleId,
          schedule.id,
          schedule.due_date,
          schedule.amount,
          schedule.currency,
          schedule.exchange_rate,
          schedule.amount * schedule.exchange_rate,
          requestedBy,
        );
        db.prepare(
          "UPDATE payment_schedules SET status='INSTRUMENT_CREATED' WHERE id=?",
        ).run(schedule.id);
      }
}

function activateDirectSale(req: Request, saleId: number) {
  const credit = db.prepare(`SELECT s.advance_amount amount,s.exchange_rate rate,${companyBalanceSql("c")} balance FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=?`).get(saleId) as {amount:number;rate:number;balance:number};
  if (Number((credit.amount*credit.rate).toFixed(2)) > Number(Math.max(0,-credit.balance).toFixed(2))) throw new Error("Cari avans bakiyesi değişti. Siparişin avans tutarını düzeltin.");
  db.prepare("UPDATE sales SET status='APPROVED',approved_at=CURRENT_TIMESTAMP,approval_assignee_id=NULL WHERE id=?").run(saleId);
  postApprovedSale(req,saleId,req.user.id);
  audit(req.user.id,"DIRECT_SALE_ACTIVATED","sale",saleId,null,{status:"APPROVED",approvalRequired:false},req.ip,req.correlationId);
}

app.post("/api/sales/:id/submit", allow("SALES", "ADMIN"), (req, res) => {
  const id = Number(req.params.id);
  const sale = db.prepare("SELECT * FROM sales WHERE id=?").get(id) as
    | {
        id: number;
        status: string;
        created_by: number;
        number: string;
        grand_total: number;
        currency: string;
        approval_assignee_id:number|null;
        order_kind: string;
        customer_id:number;
        approval_required:number|null;
      }
    | undefined;
  if (!sale) return res.status(404).json({ message: "Satış bulunamadı." });
  if (sale.created_by !== req.user.id && req.user.role !== "ADMIN"&&!isResponsible(req.user))
    return res
      .status(403)
      .json({ message: "Yalnızca kendi satışınızı gönderebilirsiniz." });
  if (!["DRAFT", "REVISION_REQUESTED"].includes(sale.status))
    return res
      .status(409)
      .json({ message: "Bu satış mevcut durumunda onaya gönderilemez." });
  if (sale.approval_required === 0) {
    transaction(() => activateDirectSale(req,id));
    return res.json({message:"Sipariş onay gerektirmeden kaydedildi."});
  }
  let manager = sale.approval_assignee_id?db.prepare("SELECT id FROM users WHERE id=? AND role='ADMIN' AND active=1 AND id<>?").get(sale.approval_assignee_id,req.user.id) as {id:number}|undefined:db
    .prepare(
      "SELECT id FROM users WHERE role='ADMIN' AND active=1 AND id<>? ORDER BY id LIMIT 1",
    )
    .get(req.user.id) as { id: number } | undefined;
  if (!manager)
    return res
      .status(409)
      .json({
        message:
          "İşlemi oluşturan kişiden farklı aktif bir yönetici bulunamadı.",
      });
  const delegate = db
    .prepare(
      "SELECT u.id FROM delegations d JOIN users u ON u.id=d.to_user_id WHERE d.from_user_id=? AND d.active=1 AND d.scope='APPROVAL' AND date('now','+3 hours') BETWEEN d.start_date AND d.end_date AND u.active=1 AND u.role='ADMIN' AND u.id<>? ORDER BY d.id DESC LIMIT 1",
    )
    .get(manager.id,req.user.id) as { id: number } | undefined;
  if (delegate && delegate.id !== req.user.id) manager = delegate;

  transaction(() => {
    db.prepare("UPDATE sales SET status='PENDING_APPROVAL' WHERE id=?").run(id);
    const approval = db
      .prepare(
        `INSERT INTO approvals (entity_type, entity_id, requested_by, assigned_to) VALUES ('SALE', ?, ?, ?)`,
      )
      .run(id, req.user.id, manager.id);
    notifyUser(
      manager.id,
      "Sipariş onayınızı bekliyor",
      `${sale.number} numaralı ${saleCustomerName(id)} siparişi (${moneyText(sale.grand_total, sale.currency)}) ${req.user.name} tarafından onaya gönderildi.`,
      "/onaylar", Number(approval.lastInsertRowid),
    );
    audit(
      req.user.id,
      "SALE_SUBMITTED",
      "sale",
      id,
      { status: sale.status },
      {
        status: "PENDING_APPROVAL",
        approvalId: Number(approval.lastInsertRowid),
      },
      req.ip,
      req.correlationId,
    );
  });
  res.json({ message: "Satış yönetici onayına gönderildi." });
});

app.get("/api/approvals", allow("ADMIN", "AUDITOR"), (req, res) => {
  const approvals = db
    .prepare(
      `SELECT a.id, a.status, a.reason, a.requested_at requestedAt, a.requested_by requestedById, a.decided_at decidedAt,a.decided_by_name decidedBy,a.decided_by_email decidedByEmail,assigned.name assignedTo, a.revision_request_id revisionRequestId, rr.preview_json revisionPreviewJson,
    s.id saleId, s.number saleNumber, s.grand_total grandTotal, s.overpayment_amount overpaymentAmount, s.shortfall_amount shortfallAmount, s.shortfall_policy shortfallPolicy, s.currency, s.exchange_rate exchangeRate, s.payment_method paymentMethod,
    c.id customerId,c.name customerName, ${companyBalanceSql("c")} balance, c.risk_limit riskLimit, u.name requestedBy
    FROM approvals a LEFT JOIN sale_revision_requests rr ON rr.id=a.revision_request_id JOIN sales s ON a.entity_type='SALE' AND s.id=a.entity_id
    JOIN customers c ON c.id=s.customer_id JOIN users u ON u.id=a.requested_by LEFT JOIN users assigned ON assigned.id=a.assigned_to
    WHERE ${customerScope(req)} AND ${orderScope(req)} AND (a.assigned_to=? OR ${supervisesApprovals(req)?1:0}=1) ORDER BY CASE a.status WHEN 'PENDING' THEN 0 ELSE 1 END, a.id DESC`,
    )
    .all(req.user.id);
  res.json(approvals.map(({revisionPreviewJson,...row})=>({...row,canDecide:req.user.role==="ADMIN"&&row.requestedById!==req.user.id&&row.status==="PENDING",revision:revisionPreviewJson?JSON.parse(String(revisionPreviewJson)):null})));
});

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "REVISION_REQUESTED"]),
  reason: z.string().trim().max(500).optional(),
});
app.post("/api/approvals/:id/decision", allow("ADMIN"), (req, res) => {
  const parsed = decisionSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ message: "Karar geçersiz." });
  if (parsed.data.decision !== "APPROVED" && (parsed.data.reason||"").trim().length<3)
    return res
      .status(400)
      .json({ message: "Ret veya düzeltme nedeni en az 3 karakter olmalıdır." });
  const approval = db
    .prepare("SELECT * FROM approvals WHERE id=?")
    .get(Number(req.params.id)) as
    | {
        id: number;
        status: string;
        entity_id: number;
        requested_by: number;
        assigned_to: number;
        revision_request_id: number | null;
      }
    | undefined;
  if (!approval)
    return res.status(404).json({ message: "Onay kaydı bulunamadı." });
  if (approval.requested_by === req.user.id)
    return res
      .status(403)
      .json({
        message:
          "Kendi oluşturduğunuz işlemi onaylayamazsınız. İşlem diğer yöneticiye yönlendirilmelidir.",
      });
  if (approval.assigned_to !== req.user.id && !supervisesApprovals(req))
    return res
      .status(403)
      .json({ message: "Bu onay başka bir yöneticiye atanmış." });
  if (approval.status !== "PENDING")
    return res
      .status(409)
      .json({ message: "Bu onay daha önce sonuçlandırılmış." });

  if (approval.revision_request_id) {
    try {
      transaction(() => {
        const pending = db.prepare("SELECT * FROM sale_revision_requests WHERE id=? AND status='PENDING'").get(approval.revision_request_id!) as {id:number;sale_id:number;payload_json:string;base_snapshot:string}|undefined;
        if (!pending) throw new Error("Revizyon daha önce sonuçlandırıldı.");
        if (parsed.data.decision === "APPROVED") {
          if (revisionSnapshot(pending.sale_id)!==pending.base_snapshot) throw new Error("Sipariş veya ödeme kayıtları değişti. Düzeltme isteyin ve güncel kayıtlarla yeniden onaya gönderin.");
          applySaleRevision(pending.sale_id,saleAmendmentSchema.parse(JSON.parse(pending.payload_json)),req,true);
        }
        db.prepare("UPDATE sale_revision_requests SET status=?,decided_at=CURRENT_TIMESTAMP WHERE id=? AND status='PENDING'").run(parsed.data.decision,pending.id);
        const claimed = db.prepare("UPDATE approvals SET status=?,reason=?,decided_at=CURRENT_TIMESTAMP,decided_by_name=?,decided_by_user_id=?,decided_by_email=? WHERE id=? AND status='PENDING'").run(parsed.data.decision,parsed.data.reason??null,req.user.name,req.user.id,req.user.email,approval.id);
        if(claimed.changes!==1) throw new Error("Bu onay daha önce sonuçlandırılmış.");
        notifyUser(approval.requested_by,"Sipariş revizyon kararı",`${saleCustomerName(pending.sale_id)}: ${parsed.data.decision === "APPROVED"?"Revizyon onaylandı ve uygulandı.":parsed.data.reason}`,`/satislar/${pending.sale_id}`,approval.id);
        audit(req.user.id,"SALE_REVISION_DECIDED","sale",pending.sale_id,null,{revisionId:pending.id,decision:parsed.data.decision,reason:parsed.data.reason},req.ip,req.correlationId);
      });
      return res.json({message:parsed.data.decision==="APPROVED"?"Revizyon onaylandı ve uygulandı.":"Revizyon kararı kaydedildi; mevcut sipariş değişmedi."});
    } catch(error) { return res.status(409).json({message:error instanceof Error?error.message:"Revizyon uygulanamadı."}); }
  }

  if (parsed.data.decision === "APPROVED") {
    const credit = db.prepare(`SELECT s.advance_amount amount,s.exchange_rate rate,${companyBalanceSql("c")} balance FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=?`).get(approval.entity_id) as {amount:number;rate:number;balance:number};
    if (Number((credit.amount * credit.rate).toFixed(2)) > Number(Math.max(0,-credit.balance).toFixed(2))) return res.status(409).json({message:"Cari avans bakiyesi değişti. Sipariş için düzeltme isteyin."});
  }
  const saleStatus =
    parsed.data.decision === "APPROVED"
      ? "APPROVED"
      : parsed.data.decision === "REJECTED"
        ? "REJECTED"
        : "REVISION_REQUESTED";
  transaction(() => {
    const claimed = db.prepare(
      "UPDATE approvals SET status=?, reason=?, decided_at=CURRENT_TIMESTAMP,decided_by_name=?,decided_by_user_id=?,decided_by_email=? WHERE id=? AND status='PENDING'",
    ).run(parsed.data.decision, parsed.data.reason ?? null, req.user.name, req.user.id, req.user.email, approval.id);
    if(claimed.changes!==1) throw new Error("Bu onay daha önce sonuçlandırılmış.");
    db.prepare(
      "UPDATE sales SET status=?, approved_at=CASE WHEN ?='APPROVED' THEN CURRENT_TIMESTAMP ELSE approved_at END WHERE id=?",
    ).run(saleStatus, saleStatus, approval.entity_id);
    if (parsed.data.decision === "APPROVED") {
      const current=db.prepare(`SELECT s.advance_amount amount,s.exchange_rate rate,${companyBalanceSql("c")} balance FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=?`).get(approval.entity_id) as {amount:number;rate:number;balance:number};
      if(Number((current.amount*current.rate).toFixed(2))>Number(Math.max(0,-current.balance).toFixed(2)))throw new Error("Cari avans bakiyesi değişti; siparişin avans tutarını düzeltin.");
      postApprovedSale(req, approval.entity_id, approval.requested_by);
    }
    const title =
      parsed.data.decision === "APPROVED"
        ? "Sipariş onaylandı"
        : parsed.data.decision === "REJECTED"
          ? "Sipariş reddedildi"
          : "Sipariş için düzeltme istendi";
    const decided = db.prepare("SELECT number FROM sales WHERE id=?").get(approval.entity_id) as { number: string } | undefined;
    notifyUser(
      approval.requested_by,
      title,
      `${decided?.number || "Sipariş"} · ${saleCustomerName(approval.entity_id)}: ${parsed.data.reason ?? "İşlem yönetici tarafından onaylandı."} (${req.user.name})`,
      `/satislar/${approval.entity_id}`, approval.id,
    );
    audit(
      req.user.id,
      `APPROVAL_${parsed.data.decision}`,
      "approval",
      approval.id,
      { status: approval.status },
      parsed.data,
      req.ip,
      req.correlationId,
    );
  });
  res.json({ message: "Onay kararı kaydedildi." });
});

app.get(
  "/api/shipments",
  allow("ADMIN", "SALES", "SHIPPING", "ACCOUNTING", "AUDITOR"),
  (req, res) => {
    const parsed=z.object({customerId:z.coerce.number().int().positive().optional(),productId:z.coerce.number().int().positive().optional(),saleId:z.coerce.number().int().positive().optional(),orderFrom:z.string().date().optional(),orderTo:z.string().date().optional()}).safeParse(req.query);
    if(!parsed.success)return res.status(400).json({message:'Sevkiyat kayıt filtreleri geçersiz.'});
    const f=parsed.data;if(f.orderFrom&&f.orderTo&&f.orderFrom>f.orderTo)return res.status(400).json({message:'Sipariş tarih aralığı geçersiz.'});
    const rows = db
        .prepare(
          `SELECT sh.company,s.issuer_snapshot issuerSnapshot,sh.id,sh.number,sh.status,sh.planned_date plannedDate,sh.actual_date actualDate,sh.delivery_address deliveryAddress,
    sh.vehicle_plate vehiclePlate,sh.driver_name driverName,sh.dispatch_number dispatchNumber,sh.recipient_name recipientName,
    s.id saleId,s.number saleNumber,c.id customerId,c.name customerName,c.is_foreign isForeign,c.country,s.order_kind orderKind,
    (SELECT COALESCE(SUM(quantity),0) FROM shipment_items WHERE shipment_id=sh.id) totalQuantity
    FROM shipments sh JOIN sales s ON s.id=sh.sale_id JOIN customers c ON c.id=sh.customer_id WHERE ${customerScope(req)} AND ${orderScope(req)} AND (? IS NULL OR sh.customer_id=?) AND (? IS NULL OR sh.sale_id=?) AND (? IS NULL OR EXISTS(SELECT 1 FROM shipment_items x WHERE x.shipment_id=sh.id AND x.product_id=?)) AND (? IS NULL OR COALESCE(s.order_date,date(s.created_at))>=?) AND (? IS NULL OR COALESCE(s.order_date,date(s.created_at))<=?) ORDER BY sh.planned_date,sh.id DESC`,
        )
        .all(f.customerId??null,f.customerId??null,f.saleId??null,f.saleId??null,f.productId??null,f.productId??null,f.orderFrom??null,f.orderFrom??null,f.orderTo??null,f.orderTo??null);
    const groups=shipmentQuantityGroups(db,customerScope(req));
    res.json(rows.map(row=>({...row,canManage:canManageLinkedSale(req.user,row.saleId),quantities:groups.get(Number(row.id))||[]})));
  },
);

app.get("/api/shipments/:id",allow("ADMIN","SALES","SHIPPING","ACCOUNTING","AUDITOR"),(req,res)=>{
  const id=Number(req.params.id);const shipment=db.prepare(`SELECT sh.company,s.issuer_snapshot issuerSnapshot,sh.id,sh.number,sh.status,sh.planned_date plannedDate,sh.actual_date actualDate,sh.delivery_address deliveryAddress,sh.vehicle_plate vehiclePlate,sh.driver_name driverName,sh.dispatch_number dispatchNumber,sh.recipient_name recipientName,sh.note,s.number saleNumber,c.id customerId,c.name customerName,c.is_test customerIsTest FROM shipments sh JOIN sales s ON s.id=sh.sale_id JOIN customers c ON c.id=sh.customer_id WHERE sh.id=?`).get(id);
  if(!shipment)return res.status(404).json({message:"Sevkiyat bulunamadı."});
  const items=db.prepare(`SELECT shi.id,p.id productId,p.code,p.name,p.unit,si.trailer_config_json trailerConfigJson,shi.quantity FROM shipment_items shi JOIN sale_items si ON si.id=shi.sale_item_id JOIN products p ON p.id=shi.product_id WHERE shi.shipment_id=?`).all(id);res.json({shipment,items});
});

app.get(
  "/api/shipment-plans",
  allow("ADMIN", "SALES", "SHIPPING"),
  (req, res) => {
    const sales = db
      .prepare(
        `SELECT s.id,s.number,c.id customerId,c.name customerName,c.active customerActive,c.city,
    COUNT(si.id) lineCount,SUM(si.quantity) soldQuantity,
    SUM(si.quantity-COALESCE((SELECT SUM(shi.quantity) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status<>'CANCELLED'),0)) remainingQuantity
    FROM sales s JOIN customers c ON c.id=s.customer_id JOIN sale_items si ON si.sale_id=s.id
    WHERE ${customerScope(req)} AND ${orderScope(req)} AND ${isResponsible(req.user)?`COALESCE(s.responsible_user_id,s.created_by)=${req.user.id}`:"1=1"} AND s.status IN ('APPROVED','COMPLETED') GROUP BY s.id HAVING remainingQuantity>0 ORDER BY s.id DESC`,
      )
      .all().map(row=>({...row,remainingQuantity:remainingQuantity(Number(row.soldQuantity),Number(row.soldQuantity)-Number(row.remainingQuantity))})).filter(row=>row.remainingQuantity>0);
    res.json(sales);
  },
);

app.get(
  "/api/sales/:id/shipment-plan",
  allow("ADMIN", "SALES", "SHIPPING"),
  (req, res) => {
    const sale = db
      .prepare(
        `SELECT s.id,s.number,s.status,c.id customerId,c.id customerId,c.name customerName,c.city,c.district,c.address FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=?`,
      )
      .get(Number(req.params.id)) as {status:string}|undefined;
    if (!sale) return res.status(404).json({ message: "Satış bulunamadı." });
    if(!["APPROVED","COMPLETED"].includes(sale.status))return res.status(409).json({message:"Bu sipariş henüz sevkiyata hazır değil. Önce yönetici onayı tamamlanmalıdır."});
    const items = db
      .prepare(
        `SELECT si.id saleItemId,si.trailer_config_json trailerConfigJson,p.id productId,p.code,p.name,p.unit,si.quantity soldQuantity,
    COALESCE((SELECT SUM(shi.quantity) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status<>'CANCELLED'),0) allocatedQuantity,
    si.quantity-COALESCE((SELECT SUM(shi.quantity) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status<>'CANCELLED'),0) remainingQuantity
    FROM sale_items si JOIN products p ON p.id=si.product_id WHERE si.sale_id=?`,
      )
      .all(Number(req.params.id)).map(row=>({...row,allocatedQuantity:Number(Number(row.allocatedQuantity).toPrecision(15)),remainingQuantity:remainingQuantity(Number(row.soldQuantity),Number(row.allocatedQuantity))}));
    res.json({ sale:{...sale,canManage:canManageLinkedSale(req.user,Number(req.params.id))}, items });
  },
);

const shipmentSchema = z.object({
  saleId: z.number().int().positive(),
  plannedDate: z.string().date(),
  deliveryAddress: z.string().trim().min(3).max(300),
  vehiclePlate: z.string().trim().max(20).optional(),
  driverName: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        saleItemId: z.number().int().positive(),
        quantity: z.number().positive(),
      }),
    )
    .min(1),
});
app.post("/api/shipments", allow("ADMIN", "SHIPPING"), (req, res) => {
  const parsed = shipmentSchema.safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({ message: "Sevkiyat bilgileri eksik veya geçersiz." });
  const input = parsed.data;
  const mutation=mutationKey(req,"shipment",input);
  const previous=previousMutation(req,mutation);if(previous)return res.status(201).json(previous);
  if(new Set(input.items.map(x=>x.saleItemId)).size!==input.items.length)return res.status(400).json({message:"Aynı sipariş kalemi sevkiyatta yalnızca bir satırda bulunabilir."});
  const sale = db
    .prepare("SELECT id,customer_id,status FROM sales WHERE id=?")
    .get(input.saleId) as
    { id: number; customer_id: number; status: string } | undefined;
  if (!sale || !["APPROVED", "COMPLETED"].includes(sale.status))
    return res
      .status(409)
      .json({
        message: "Yalnızca onaylanmış satış için sevkiyat oluşturulabilir.",
      });
  const validated = input.items.map((item) => {
    const row = db
      .prepare(
        `SELECT si.id,si.product_id productId,si.quantity,
      COALESCE((SELECT SUM(shi.quantity) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status<>'CANCELLED'),0) allocated
      FROM sale_items si WHERE si.id=? AND si.sale_id=?`,
      )
      .get(item.saleItemId, input.saleId) as
      | { id: number; productId: number; quantity: number; allocated: number }
      | undefined;
    if (!row) throw new Error("Satış ürünü bulunamadı.");
    const remaining=remainingQuantity(row.quantity,row.allocated);
    if (item.quantity > remaining)
      throw new Error(
        `Sevk miktarı kalan miktarı aşıyor. En fazla ${remaining} sevk edilebilir.`,
      );
    return { ...item, productId: row.productId };
  });
  const result = transaction(() => {
    const inserted = db
      .prepare(
        `INSERT INTO shipments (company,sale_id,customer_id,planned_date,delivery_address,vehicle_plate,driver_name,note,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?)`,
      )
      .run(
        input.saleId,
        sale.customer_id,
        input.plannedDate,
        input.deliveryAddress,
        input.vehiclePlate || null,
        input.driverName || null,
        input.note || null,
        req.user.id,
      );
    const id = Number(inserted.lastInsertRowid);
    const number = `SVK-${istanbulToday().slice(0,4)}-${String(id).padStart(6, "0")}`;
    db.prepare("UPDATE shipments SET number=? WHERE id=?").run(number, id);
    const add = db.prepare(
      "INSERT INTO shipment_items (shipment_id,sale_item_id,product_id,quantity) VALUES (?,?,?,?)",
    );
    for (const item of validated)
      add.run(id, item.saleItemId, item.productId, item.quantity);
    audit(
      req.user.id,
      "SHIPMENT_CREATED",
      "shipment",
      id,
      null,
      { number, ...input },
      req.ip,
      req.correlationId,
    );
    const response={ id, number, message:"Sevkiyat planı oluşturuldu." };
    rememberMutation(req,mutation,response);
    return response;
  });
  res.status(201).json({ ...result, message: "Sevkiyat planı oluşturuldu." });
});

const shipmentDetailsSchema=z.object({vehiclePlate:z.string().trim().max(20),driverName:z.string().trim().max(120),dispatchNumber:z.string().trim().max(60),recipientName:z.string().trim().max(120)});
app.patch("/api/shipments/:id/details",allow("ADMIN","SHIPPING"),(req,res)=>{
 const parsed=shipmentDetailsSchema.extend({expected:shipmentDetailsSchema.extend({status:z.string()})}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({message:"Sevkiyat belge bilgileri geçersiz."});
 const id=Number(req.params.id);
 const result=transaction(()=>{
  const row=db.prepare("SELECT status,vehicle_plate vehiclePlate,driver_name driverName,dispatch_number dispatchNumber,recipient_name recipientName FROM shipments WHERE id=?").get(id);
  if(!row)return {code:404,message:"Sevkiyat bulunamadı."};
  if(row.status==='CANCELLED')return {code:409,message:"İptal edilmiş sevkiyatın bilgileri değiştirilemez."};
  const {expected,...values}=parsed.data;
  if(Object.entries(expected).some(([key,value])=>String(row[key]??'').trim()!==value))return {code:409,message:"Sevkiyat başka bir işlemde değişti. Listeyi yenileyip güncel bilgilerle tekrar deneyin."};
  if(row.status==='DELIVERED'&&!values.recipientName)return {code:400,message:"Teslim alan kişi zorunludur."};
  db.prepare("UPDATE shipments SET vehicle_plate=?,driver_name=?,dispatch_number=?,recipient_name=? WHERE id=?").run(values.vehiclePlate||null,values.driverName||null,values.dispatchNumber||null,values.recipientName||null,id);
  audit(req.user.id,"SHIPMENT_DETAILS_UPDATED","shipment",id,row,values,req.ip,req.correlationId);
  return {code:200,message:"İrsaliye ve teslim bilgileri güncellendi."};
 });
 res.status(result.code).json({message:result.message});
});

const shipmentStatusSchema = z.object({
  expected: shipmentDetailsSchema.extend({status:z.string()}).optional(),
  status: z.enum(["DELIVERED", "CANCELLED"]),
  vehiclePlate: z.string().trim().max(20).optional(),
  driverName: z.string().trim().max(120).optional(),
  dispatchNumber: z.string().trim().max(60).optional(),
  recipientName: z.string().trim().max(120).optional(),
  actualDate: z.string().date().optional(),
  note: z.string().trim().max(500).optional(),
});
app.post(
  "/api/shipments/:id/status",
  allow("ADMIN", "SHIPPING"),
  (req, res) => {
    const parsed = shipmentStatusSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ message: "Sevkiyat durumu geçersiz." });
    if(parsed.data.actualDate&&parsed.data.actualDate>istanbulToday())return res.status(400).json({message:"Gerçek teslim tarihi bugünden ileri olamaz."});
    const shipment = db
      .prepare("SELECT *,vehicle_plate vehiclePlate,driver_name driverName,dispatch_number dispatchNumber,recipient_name recipientName FROM shipments WHERE id=?")
      .get(Number(req.params.id)) as
      ({ id: number; status: string; number: string } & Record<string,unknown>) | undefined;
    if (!shipment)
      return res.status(404).json({ message: "Sevkiyat bulunamadı." });
    if(parsed.data.expected&&Object.entries(parsed.data.expected).some(([key,value])=>String(shipment[key]??'').trim()!==value))return res.status(409).json({message:"Sevkiyat bilgileri değişti. Listeyi yenileyip yeniden deneyin."});
    const order = [
      "PLANNED",
      "PREPARING",
      "READY",
      "IN_TRANSIT",
      "PARTIALLY_DELIVERED",
      "DELIVERED",
    ];
    if (["DELIVERED", "CANCELLED"].includes(shipment.status))
      return res
        .status(409)
        .json({ message: "Tamamlanmış sevkiyat değiştirilemez." });
    if (
      parsed.data.status !== "CANCELLED" &&
      order.indexOf(parsed.data.status) < order.indexOf(shipment.status)
    )
      return res
        .status(409)
        .json({ message: "Sevkiyat durumu geriye alınamaz." });
    if (parsed.data.status === "DELIVERED" && !parsed.data.recipientName)
      return res.status(400).json({ message: "Teslim alan kişi zorunludur." });
    db.prepare(
      `UPDATE shipments SET status=?,vehicle_plate=COALESCE(?,vehicle_plate),driver_name=COALESCE(?,driver_name),dispatch_number=COALESCE(?,dispatch_number),recipient_name=COALESCE(?,recipient_name),actual_date=CASE WHEN ?='DELIVERED' THEN ? ELSE actual_date END,note=COALESCE(?,note) WHERE id=?`,
    ).run(
      parsed.data.status,
      parsed.data.vehiclePlate || null,
      parsed.data.driverName || null,
      parsed.data.dispatchNumber || null,
      parsed.data.recipientName || null,
      parsed.data.status,
      parsed.data.actualDate || istanbulToday(),
      parsed.data.note || null,
      shipment.id,
    );
    audit(
      req.user.id,
      "SHIPMENT_STATUS_CHANGED",
      "shipment",
      shipment.id,
      { status: shipment.status },
      parsed.data,
      req.ip,
      req.correlationId,
    );
    res.json({ message: `${shipment.number} durumu güncellendi.` });
  },
);

app.get(
  "/api/instruments",
  allow("ADMIN", "ACCOUNTING", "AUDITOR"),
  (req, res) => {
    res.json(
      db
        .prepare(
          `SELECT n.id,n.number,n.instrument_type instrumentType,n.serial_number serialNumber,n.bank_name bankName,
    n.issuer,n.issue_date issueDate,n.due_date dueDate,n.amount,
    CASE WHEN ps.currency IS NOT NULL AND n.currency<>ps.currency THEN ps.currency ELSE n.currency END currency,
    CASE WHEN ps.exchange_rate IS NOT NULL AND n.currency<>ps.currency THEN ps.exchange_rate ELSE n.exchange_rate END exchangeRate,
    CASE WHEN ps.exchange_rate IS NOT NULL AND n.currency<>ps.currency THEN ROUND(n.amount*ps.exchange_rate,2) ELSE n.try_amount END tryAmount,
    n.status,n.current_holder currentHolder,
    dm.counterparty discountCompany,dm.discount_rate discountRate,dm.fee_amount discountFee,dm.commission_amount discountCommission,dm.tax_amount discountTax,dm.net_amount discountNetAmount,dm.cash_amount discountCashAmount,dm.finance_cost discountFinanceCost,dm.movement_date discountDate,dm.pricing_method discountPricingMethod,dm.annual_rate discountAnnualRate,dm.days_to_maturity discountDays,dm.with_recourse discountWithRecourse,
    em.counterparty endorsementCompany,em.settlement_amount endorsementAmount,em.movement_date endorsementDate,em.document_reference endorsementReference,
    CAST(julianday(n.due_date)-julianday(date('now','+3 hours')) AS INTEGER) daysToDue,
    r.receipt_date collectionDate,r.exchange_rate collectionRate,r.try_amount collectedTryAmount,
    CASE WHEN r.id IS NULL THEN NULL ELSE ROUND(n.amount*(r.exchange_rate-n.exchange_rate),2) END exchangeDifference,
    c.id customerId,c.code customerCode,c.name customerName,s.id saleId,s.number saleNumber,
    EXISTS(SELECT 1 FROM instrument_movements lm WHERE lm.instrument_id=n.id AND lm.movement_kind='LEGACY_INTAKE') legacy FROM negotiable_instruments n JOIN customers c ON c.id=n.customer_id
    LEFT JOIN sales s ON s.id=n.sale_id
    LEFT JOIN payment_schedules ps ON ps.id=n.payment_schedule_id
    LEFT JOIN receipts r ON r.id=(SELECT MAX(r2.id) FROM receipts r2 WHERE r2.customer_id=n.customer_id AND (r2.payment_schedule_id=n.payment_schedule_id OR (n.payment_schedule_id IS NULL AND r2.reference=n.number AND r2.method=n.instrument_type)) AND r2.status='COMPLETED')
    LEFT JOIN instrument_movements dm ON dm.id=(SELECT MAX(im.id) FROM instrument_movements im WHERE im.instrument_id=n.id AND im.discount_rate IS NOT NULL)
    LEFT JOIN instrument_movements em ON em.movement_kind='ENDORSEMENT' AND em.id=(SELECT MAX(im2.id) FROM instrument_movements im2 WHERE im2.instrument_id=n.id AND im2.movement_kind IN ('ENDORSEMENT','ENDORSEMENT_REVERSAL'))
    WHERE n.company=current_company() AND ${customerScope(req)} AND (s.id IS NULL OR (${orderScope(req)})) ORDER BY n.due_date,n.id`,
        )
        .all().map(row=>({...row,canManage:canManageLinkedSale(req.user,row.saleId)})),
    );
  },
);

const instrumentIntakeSchema=z.object({
  customerId:z.number().int().positive(),amount:z.number().positive().multipleOf(0.01),currency:z.enum(["TRY","USD","EUR"]),exchangeRate:z.number().positive(),
  issuer:z.string().trim().min(2).max(160),serialNumber:z.string().trim().min(1).max(80),bankName:z.string().trim().min(2).max(120),issueDate:z.string().date(),dueDate:z.string().date(),note:z.string().trim().max(500).optional()
});
function receiveCheck(input: z.infer<typeof instrumentIntakeSchema>, req: Request, batchId?: number, receivedDate = input.issueDate) {
  if(receivedDate>istanbulToday())throw new Error("Çek teslim tarihi bugünden ileri olamaz. Gelecek çekleri siparişin ödeme planında izleyin.");
  const duplicate = duplicateCheck(db,input);
  if(duplicate) throw new Error(`Çek zaten kayıtlı: ${input.serialNumber}`);
  if(input.currency==="TRY"&&input.exchangeRate!==1) throw new Error("TL işlemlerde kur 1 olmalıdır.");
  if(input.dueDate<input.issueDate) throw new Error("Çek vadesi düzenleme tarihinden önce olamaz.");
  const tryAmount=Number((input.amount*input.exchangeRate).toFixed(2));
  const inserted=db.prepare(`INSERT INTO negotiable_instruments (company,number,instrument_type,customer_id,due_date,amount,currency,exchange_rate,try_amount,status,current_holder,issuer,serial_number,bank_name,issue_date,created_by,check_advance_id) VALUES (current_company(),?,'CHECK',?,?,?,?,?,?,'IN_PORTFOLIO','Çelmak',?,?,?,?,?,?)`).run(randomUUID(),input.customerId,input.dueDate,input.amount,input.currency,input.exchangeRate,tryAmount,input.issuer,input.serialNumber,input.bankName,input.issueDate,req.user.id,batchId??null);
  const id=Number(inserted.lastInsertRowid);
  const number=`EVR-${istanbulToday().slice(0,4)}-S-${String(id).padStart(6,"0")}`;
  db.prepare("UPDATE negotiable_instruments SET number=? WHERE id=?").run(number,id);
  db.prepare(`INSERT INTO instrument_movements (instrument_id,from_status,to_status,counterparty,movement_date,note,created_by) VALUES (?,'PLANNED','IN_PORTFOLIO','Çelmak',?,?,?)`).run(id,receivedDate,input.note||null,req.user.id);
  postLedger({customerId:input.customerId,type:"INSTRUMENT_RECEIVED",date:receivedDate,description:`${number} ${batchId?`BAĞ-${batchId} bağlantı avansı · `:""}çek teslim alındı`,credit:tryAmount,currency:input.currency,foreignAmount:input.amount,rate:input.exchangeRate,sourceType:"INSTRUMENT_RECEIVED",sourceId:id,actorId:req.user.id});
  audit(req.user.id,"INSTRUMENT_RECEIVED","negotiable_instrument",id,null,{number,...input,batchId,receivedDate},req.ip,req.correlationId);
  return {id,number};
}
app.post("/api/instruments/intake",allow("ADMIN","ACCOUNTING"),(req,res)=>{
  const parsed=instrumentIntakeSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:"Teslim alınan çek bilgileri eksik veya geçersiz."});
  const input=parsed.data;
  if(!db.prepare("SELECT id FROM customers WHERE id=? AND active=1").get(input.customerId))return res.status(404).json({message:"Müşteri bulunamadı."});
  const result=transaction(()=>receiveCheck(input,req));
  res.status(201).json({...result,message:`${result.number} portföye alındı ve müşteri carisinden düşüldü.`});
});

const checkAdvanceSchema=z.object({
  requestId:z.string().uuid(),customerId:z.number().int().positive(),
  currency:z.enum(["TRY","USD","EUR"]),exchangeRate:z.number().positive(),
  receivedDate:z.string().date(),targetAmount:z.number().positive().optional(),
  note:z.string().trim().max(500).optional(),
  checks:z.array(instrumentIntakeSchema.pick({amount:true,issuer:true,serialNumber:true,bankName:true,issueDate:true,dueDate:true})).min(1).max(100),
});
app.post("/api/receipts/check-advances",allow("ADMIN","ACCOUNTING"),(req,res)=>{
  const parsed=checkAdvanceSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:"Her çekin tutarı, keşidecisi, banka/seri bilgileri ve tarihleri zorunludur (en fazla 100 çek)."});
  const input=parsed.data;
  const result=transaction(()=>{
    const previous=db.prepare("SELECT id,request_hash requestHash,customer_id customerId,created_by createdBy,total_amount total FROM check_advances WHERE company=current_company() AND request_id=?").get(input.requestId) as {id:number;requestHash:string;customerId:number;createdBy:number;total:number}|undefined;
    const requestHash=createHash("sha256").update(JSON.stringify(input)).digest("hex");
    if(previous){
      if(previous.requestHash!==requestHash)throw new Error("Bu işlem anahtarıyla farklı çek bilgileri kaydedilmiş. Bağlantı geçmişini kontrol edip yeni giriş için ekranı yeniden açın.");
      if(previous.customerId!==input.customerId||previous.createdBy!==req.user.id)throw new Error("İşlem anahtarı başka bir kayda ait.");
      return {id:previous.id,total:previous.total,repeated:true};
    }
    if(!db.prepare("SELECT id FROM customers WHERE id=? AND active=1").get(input.customerId))throw new Error("Müşteri bulunamadı.");
    const total=Number(input.checks.reduce((sum,c)=>sum+c.amount,0).toFixed(2));
    const inserted=db.prepare("INSERT INTO check_advances(company,request_id,customer_id,target_amount,total_amount,currency,exchange_rate,received_date,note,created_by,request_hash) VALUES (current_company(),?,?,?,?,?,?,?,?,?,?)").run(input.requestId,input.customerId,input.targetAmount??null,total,input.currency,input.exchangeRate,input.receivedDate,input.note??null,req.user.id,requestHash);
    const id=Number(inserted.lastInsertRowid);
    for(const check of input.checks)receiveCheck({...check,customerId:input.customerId,currency:input.currency,exchangeRate:input.exchangeRate,note:input.note},req,id,input.receivedDate);
    audit(req.user.id,"CHECK_ADVANCE_CREATED","check_advance",id,null,{...input,total},req.ip,req.correlationId);
    return {id,total,repeated:false};
  });
  res.status(result.repeated?200:201).json({...result,message:`BAĞ-${result.id} bağlantısı kaydedildi. Çek toplamı ${result.total.toLocaleString("tr-TR")} ${input.currency}. Çekler portföyde; banka tahsilatı henüz yapılmadı.`});
});
app.get("/api/receipts/check-advances",(req,res)=>{
  const customerId=Number(req.query.customerId);
  if(!Number.isInteger(customerId)||customerId<=0)return res.status(400).json({message:"Cari seçin."});
  const batches=db.prepare("SELECT id,target_amount targetAmount,total_amount totalAmount,currency,exchange_rate exchangeRate,received_date receivedDate,note FROM check_advances WHERE company=current_company() AND customer_id=? ORDER BY id DESC").all(customerId);
  res.json(batches.map(b=>({...b,checks:db.prepare("SELECT id,number,amount,bank_name bankName,serial_number serialNumber,issuer,issue_date issueDate,due_date dueDate,status FROM negotiable_instruments WHERE company=current_company() AND check_advance_id=? ORDER BY id").all(b.id)})));
});

const discountSchema = z.object({
  company: z.string().trim().min(2).max(160),
  discountRate: z.number().min(0).max(100),
  pricingMethod: z.enum(["DIRECT", "ANNUAL"]).default("DIRECT"),
  commissionAmount: z.number().min(0).default(0),
  taxAmount: z.number().min(0).default(0),
  feeAmount: z.number().min(0).default(0),
  withRecourse: z.boolean().default(true),
  transactionDate: z.string().date(),
  note: z.string().trim().max(500).optional(),
});

const endorsementSchema = z.object({
  counterpartyCustomerId: z.number().int().positive(),
  settlementAmount: z.number().positive(),
  transactionDate: z.string().date(),
  documentReference: z.string().trim().max(100).optional().transform((v) => v || undefined),
  note: z.string().trim().max(500).optional(),
  // Tedarikçide borç yoksa veya yetmiyorsa ciro ancak bu açık onayla kaydedilir; fazlası tedarikçide avansımız olur.
  allowSupplierAdvance: z.boolean().optional(),
});

app.post("/api/instruments/:id/endorse", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = endorsementSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Ciro bilgileri eksik veya geçersiz." });
  if(parsed.data.transactionDate>istanbulToday())return res.status(400).json({message:"Gerçekleşen çek işlemi gelecek tarihle kaydedilemez."});
  const instrument = db.prepare("SELECT * FROM negotiable_instruments WHERE company=current_company() AND id=?").get(Number(req.params.id)) as {id:number;number:string;status:string;amount:number;currency:string;exchange_rate:number;customer_id:number;issuer:string|null;serial_number:string|null;bank_name:string|null;instrument_type:string}|undefined;
  if (!instrument) return res.status(404).json({ message: "Ciro edilecek evrak bulunamadı." });
  if (!["IN_PORTFOLIO","GIVEN_TO_BANK"].includes(instrument.status)) return res.status(409).json({ message: "Yalnızca portföydeki veya bankadan geri alınan aktif evrak ciro edilebilir." });
  if (!instrument.issuer || !instrument.serial_number || (instrument.instrument_type === "CHECK" && !instrument.bank_name)) return res.status(409).json({ message: "Cirodan önce evrak bilgilerini tamamlayın." });
  if (parsed.data.counterpartyCustomerId === instrument.customer_id) return res.status(400).json({ message: "Çeki aldığınız cari ile ciro edeceğiniz cari aynı olamaz." });
  if (parsed.data.settlementAmount > instrument.amount) return res.status(400).json({ message: "Mahsup tutarı çekin nominal tutarını aşamaz." });
  const counterparty = db.prepare(`SELECT c.id,c.name,${companyBalanceSql("c")} balance,EXISTS(SELECT 1 FROM customer_tags ct WHERE ct.customer_id=c.id AND ct.tag='SUPPLIER') is_supplier FROM customers c WHERE c.id=? AND c.active=1`).get(parsed.data.counterpartyCustomerId) as {id:number;name:string;balance:number;is_supplier:number}|undefined;
  if (!counterparty || !counterparty.is_supplier) return res.status(400).json({ message: "Ciro yapılacak cari aktif bir tedarikçi olmalıdır." });
  const sourceScope=db.prepare("SELECT is_test FROM customers WHERE id=?").get(instrument.customer_id) as {is_test:number};
  const targetScope=db.prepare("SELECT is_test FROM customers WHERE id=?").get(counterparty.id) as {is_test:number};
  if(sourceScope.is_test!==targetScope.is_test)return res.status(409).json({message:"Test carisi ile gerçek cari arasında çek cirosu yapılamaz. İki carinin test/gerçek durumu aynı olmalıdır."});
  const settlementTry = Number((parsed.data.settlementAmount * instrument.exchange_rate).toFixed(2));
  const openDebt = Number(Math.max(0, -counterparty.balance).toFixed(2));
  const excess = Number(Math.max(0, settlementTry - openDebt).toFixed(2));
  if (excess > 0 && !parsed.data.allowSupplierAdvance)
    return res.status(409).json({
      code: "SUPPLIER_DEBT_EXCEEDED", openDebt, excess,
      message: openDebt > 0
        ? `Mahsup tutarı açık tedarikçi borcunu aşıyor. En fazla ${openDebt.toFixed(2)} TL kapatılabilir.`
        : `${counterparty.name} carisinde kapatılabilecek açık tedarikçi borcu bulunmuyor.`,
    });
  const reference = parsed.data.documentReference;
  transaction(() => {
    const movement = db.prepare(`INSERT INTO instrument_movements (instrument_id,from_status,to_status,counterparty,movement_date,note,created_by,movement_kind,counterparty_customer_id,settlement_amount,cash_amount,finance_cost,document_reference) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(instrument.id,instrument.status,"ENDORSED",counterparty.name,parsed.data.transactionDate,parsed.data.note||null,req.user.id,"ENDORSEMENT",counterparty.id,parsed.data.settlementAmount,0,0,reference??null);
    db.prepare("UPDATE negotiable_instruments SET status='ENDORSED',current_holder=? WHERE id=?").run(counterparty.name,instrument.id);
    postLedger({customerId:counterparty.id,type:"INSTRUMENT_PAYMENT",date:parsed.data.transactionDate,description:`${instrument.number} ciro ile ${excess > 0 ? (openDebt > 0 ? "borç kapama ve verilen avans" : "verilen avans") : "borç kapama"}${reference ? ` · ${reference}` : ""}`,debit:settlementTry,currency:instrument.currency,foreignAmount:parsed.data.settlementAmount,rate:instrument.exchange_rate,sourceType:"INSTRUMENT_MOVEMENT",sourceId:Number(movement.lastInsertRowid),actorId:req.user.id});
    audit(req.user.id,"INSTRUMENT_ENDORSED","negotiable_instrument",instrument.id,{status:instrument.status},{...parsed.data,counterpartyName:counterparty.name,cashAmount:0,financeCost:0,openDebt,supplierAdvance:excess,movementId:Number(movement.lastInsertRowid)},req.ip,req.correlationId);
  });
  const tl = (v: number) => `${v.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
  res.json({ message: excess > 0
    ? `${instrument.number}, ${counterparty.name} carisine ciro edildi. ${openDebt > 0 ? `${tl(openDebt)} borç kapandı, ` : ""}${tl(excess)} tedarikçide avansımız olarak kaldı.`
    : `${instrument.number}, ${counterparty.name} carisine ciro edildi. ${parsed.data.settlementAmount.toFixed(2)} ${instrument.currency} borç kapatıldı; nakit ve finansman maliyeti oluşmadı.` });
});

// Ciroyu geri alma: çek ciro öncesi durumuna (portföy / banka) döner, tedarikçiye işlenen tutar ters kayıtla kapanır.
// Eski kayıtlar silinmez; müşteri carisi ciroda değişmediği için burada da değişmez.
const endorsementReversalSchema = z.object({
  reason: z.string().trim().min(3).max(300),
  date: z.string().date(),
});
app.post("/api/instruments/:id/endorsement/reverse", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = endorsementReversalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Geri alma tarihi ve en az 3 karakterlik neden zorunludur." });
  const { reason, date } = parsed.data;
  if (date > istanbulToday()) return res.status(400).json({ message: "Ciro geri alma tarihi bugünden ileri olamaz." });
  const instrument = db.prepare("SELECT id,number,status,currency,exchange_rate FROM negotiable_instruments WHERE company=current_company() AND id=?").get(Number(req.params.id)) as { id: number; number: string; status: string; currency: string; exchange_rate: number } | undefined;
  if (!instrument) return res.status(404).json({ message: "Evrak bulunamadı." });
  if (instrument.status !== "ENDORSED") return res.status(409).json({ message: "Yalnızca ciro edilmiş durumdaki evrakın cirosu geri alınabilir. Karşılıksız çıkan veya tahsil edilen evrakta geri alma yapılamaz." });
  const endorsement = db.prepare("SELECT id,from_status fromStatus,movement_date movementDate,movement_kind kind,counterparty,counterparty_customer_id counterpartyId FROM instrument_movements WHERE instrument_id=? AND to_status='ENDORSED' ORDER BY id DESC LIMIT 1").get(instrument.id) as { id: number; fromStatus: string | null; movementDate: string; kind: string | null; counterparty: string | null; counterpartyId: number | null } | undefined;
  if (!endorsement) return res.status(409).json({ message: "Bu evrakın ciro kaydı bulunamadı." });
  if (date < endorsement.movementDate) return res.status(400).json({ message: `Geri alma tarihi ciro tarihinden (${endorsement.movementDate.split("-").reverse().join(".")}) önce olamaz.` });
  const restoreStatus = endorsement.fromStatus === "GIVEN_TO_BANK" ? "GIVEN_TO_BANK" : "IN_PORTFOLIO";
  const restoreHolder = restoreStatus === "GIVEN_TO_BANK"
    ? ((db.prepare("SELECT counterparty FROM instrument_movements WHERE instrument_id=? AND id<? AND to_status='GIVEN_TO_BANK' ORDER BY id DESC LIMIT 1").get(instrument.id, endorsement.id) as { counterparty: string | null } | undefined)?.counterparty ?? null)
    : "Çelmak";
  // Ciroyla tedarikçiye işlenen satır: yeni kayıtlarda hareket numarasıyla, eski kayıtlarda evrak numarasıyla bağlıdır.
  const ledgerRow = endorsement.kind === "ENDORSEMENT" && endorsement.counterpartyId
    ? (db.prepare(`SELECT id,customer_id customerId,debit,currency,foreign_amount foreignAmount,exchange_rate rate FROM account_transactions
        WHERE transaction_type='INSTRUMENT_PAYMENT' AND customer_id=? AND ((source_type='INSTRUMENT_MOVEMENT' AND source_id=?) OR (source_type='INSTRUMENT_ENDORSE' AND source_id=?))
          AND NOT EXISTS (SELECT 1 FROM account_transactions r WHERE r.reversal_of_id=account_transactions.id)
        ORDER BY id DESC LIMIT 1`).get(endorsement.counterpartyId, endorsement.id, instrument.id) as { id: number; customerId: number; debit: number; currency: string; foreignAmount: number; rate: number } | undefined)
    : undefined;
  if (endorsement.kind === "ENDORSEMENT" && endorsement.counterpartyId && !ledgerRow)
    return res.status(409).json({ message: "Ciroya ait tedarikçi cari kaydı bulunamadı; geri alma yapılmadı. Lütfen cari hareketleri kontrol edin." });
  transaction(() => {
    const movement = db.prepare("INSERT INTO instrument_movements (instrument_id,from_status,to_status,counterparty,movement_date,note,created_by,movement_kind,counterparty_customer_id) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(instrument.id, "ENDORSED", restoreStatus, restoreHolder, date, `Ciro geri alındı: ${reason}`, req.user.id, "ENDORSEMENT_REVERSAL", endorsement.counterpartyId);
    const movementId = Number(movement.lastInsertRowid);
    db.prepare("UPDATE negotiable_instruments SET status=?,current_holder=? WHERE id=?").run(restoreStatus, restoreHolder, instrument.id);
    if (ledgerRow) postLedger({ customerId: ledgerRow.customerId, type: "ENDORSEMENT_REVERSAL", date, description: `${instrument.number} cirosu geri alındı · ${reason}`.slice(0, 300), credit: ledgerRow.debit, currency: ledgerRow.currency, foreignAmount: ledgerRow.foreignAmount, rate: ledgerRow.rate, sourceType: "INSTRUMENT_MOVEMENT", sourceId: movementId, actorId: req.user.id, reversalOfId: ledgerRow.id });
    audit(req.user.id, "INSTRUMENT_ENDORSEMENT_REVERSED", "negotiable_instrument", instrument.id, { status: "ENDORSED", endorsementMovementId: endorsement.id, counterparty: endorsement.counterparty }, { status: restoreStatus, reason, date, movementId, reversedLedgerId: ledgerRow?.id ?? null }, req.ip, req.correlationId);
  });
  res.json({ message: `${instrument.number} cirosu geri alındı; evrak ${restoreStatus === "GIVEN_TO_BANK" ? "bankadaki" : "portföydeki"} durumuna döndü.${ledgerRow ? ` ${endorsement.counterparty} carisine işlenen tutar ters kayıtla kapatıldı.` : ""}` });
});

app.post("/api/instruments/:id/discount", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = discountSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Çek kırdırma bilgileri eksik veya geçersiz." });
  if(parsed.data.transactionDate>istanbulToday())return res.status(400).json({message:"Gerçekleşen çek işlemi gelecek tarihle kaydedilemez."});
  const instrument = db.prepare("SELECT * FROM negotiable_instruments WHERE company=current_company() AND id=? AND instrument_type='CHECK'").get(Number(req.params.id)) as {id:number;number:string;status:string;amount:number;currency:string;due_date:string;issuer:string|null;serial_number:string|null;bank_name:string|null}|undefined;
  if (!instrument) return res.status(404).json({ message: "Kırdırılacak çek bulunamadı." });
  if (["COLLECTED","CANCELLED","ENDORSED","ASSIGNED"].includes(instrument.status)) return res.status(409).json({ message: "Tahsil edilmiş, iptal edilmiş veya devredilmiş çek kırılamaz." });
  if (!instrument.issuer || !instrument.serial_number || !instrument.bank_name) return res.status(409).json({ message: "Kırdırmadan önce keşideci, seri no ve banka bilgilerini tamamlayın." });
  const daysToMaturity=Math.max(0,Math.ceil((new Date(`${instrument.due_date}T12:00:00`).getTime()-new Date(`${parsed.data.transactionDate}T12:00:00`).getTime())/86400000));
  const discountAmount = Number((instrument.amount * parsed.data.discountRate / 100 * (parsed.data.pricingMethod==="ANNUAL"?daysToMaturity/360:1)).toFixed(2));
  const netAmount = Number((instrument.amount - discountAmount - parsed.data.commissionAmount - parsed.data.taxAmount - parsed.data.feeAmount).toFixed(2));
  if (netAmount <= 0) return res.status(400).json({ message: "Kesinti ve masraflar çek tutarından küçük olmalıdır." });
  transaction(() => {
    db.prepare(`INSERT INTO instrument_movements (instrument_id,from_status,to_status,counterparty,movement_date,discount_rate,fee_amount,commission_amount,tax_amount,net_amount,pricing_method,annual_rate,days_to_maturity,with_recourse,note,created_by,movement_kind,settlement_amount,cash_amount,finance_cost) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(instrument.id,instrument.status,"ASSIGNED",parsed.data.company,parsed.data.transactionDate,parsed.data.discountRate,parsed.data.feeAmount,parsed.data.commissionAmount,parsed.data.taxAmount,netAmount,parsed.data.pricingMethod,parsed.data.pricingMethod==="ANNUAL"?parsed.data.discountRate:null,daysToMaturity,parsed.data.withRecourse?1:0,parsed.data.note||null,req.user.id,"DISCOUNT",instrument.amount,netAmount,discountAmount+parsed.data.commissionAmount+parsed.data.taxAmount+parsed.data.feeAmount);
    db.prepare(`INSERT INTO treasury_transactions (instrument_id,transaction_type,transaction_date,currency,gross_amount,bank_amount,discount_amount,commission_amount,tax_amount,other_fee_amount,counterparty,created_by) VALUES (?,'CHECK_DISCOUNT',?,?,?,?,?,?,?,?,?,?)`).run(instrument.id,parsed.data.transactionDate,instrument.currency,instrument.amount,netAmount,discountAmount,parsed.data.commissionAmount,parsed.data.taxAmount,parsed.data.feeAmount,parsed.data.company,req.user.id);
    db.prepare("UPDATE negotiable_instruments SET status='ASSIGNED',current_holder=? WHERE id=?").run(parsed.data.company,instrument.id);
    audit(req.user.id,"INSTRUMENT_DISCOUNTED","negotiable_instrument",instrument.id,{status:instrument.status},{...parsed.data,daysToMaturity,discountAmount,netAmount},req.ip,req.correlationId);
  });
  res.json({ message: `${instrument.number} çeki ${parsed.data.company} firmasında kırdırıldı. Net tutar: ${netAmount}`, discountAmount, netAmount });
});

const instrumentDetailSchema = z.object({
  issuer: z.string().trim().min(2).max(160),
  serialNumber: z.string().trim().min(1).max(80),
  bankName: z.string().trim().max(120).optional(),
  issueDate: z.string().date(),
});
app.put("/api/instruments/:id", allow("ADMIN", "ACCOUNTING"), (req, res) => {
  const parsed = instrumentDetailSchema.safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({ message: "Evrak detayları eksik veya geçersiz." });
  const instrument = db
    .prepare("SELECT * FROM negotiable_instruments WHERE company=current_company() AND id=?")
    .get(Number(req.params.id)) as
    | {
        id: number;
        instrument_type: string;
        status: string;
        issuer: string | null;
        serial_number: string | null;
        bank_name: string | null;
        issue_date: string | null;
        due_date: string;
      }
    | undefined;
  if (!instrument)
    return res.status(404).json({ message: "Kıymetli evrak bulunamadı." });
  if (
    ["COLLECTED", "CANCELLED", "ENDORSED", "ASSIGNED"].includes(
      instrument.status,
    )
  )
    return res
      .status(409)
      .json({
        message:
          "Tamamlanmış veya devredilmiş evrakın detayları değiştirilemez.",
      });
  if (instrument.instrument_type === "CHECK" && !parsed.data.bankName)
    return res
      .status(400)
      .json({ message: "Çek kaydında banka seçimi zorunludur." });
  if(parsed.data.issueDate>instrument.due_date)return res.status(400).json({message:"Evrak düzenleme tarihi vadesinden sonra olamaz."});
  if(instrument.instrument_type==="CHECK" && duplicateCheck(db,{...parsed.data,bankName:parsed.data.bankName||""},instrument.id))return res.status(409).json({message:"Aynı keşideci, banka ve seri numarasıyla başka bir çek zaten kayıtlı."});
  db.prepare(
    "UPDATE negotiable_instruments SET issuer=?,serial_number=?,bank_name=?,issue_date=? WHERE id=?",
  ).run(
    parsed.data.issuer,
    parsed.data.serialNumber,
    parsed.data.bankName || null,
    parsed.data.issueDate,
    instrument.id,
  );
  audit(
    req.user.id,
    "INSTRUMENT_DETAILS_UPDATED",
    "negotiable_instrument",
    instrument.id,
    {
      issuer: instrument.issuer,
      serialNumber: instrument.serial_number,
      bankName: instrument.bank_name,
      issueDate: instrument.issue_date,
    },
    parsed.data,
    req.ip,
    req.correlationId,
  );
  res.json({ message: "Evrak detayları kaydedildi." });
});

const movementSchema = z.object({
  status: z.enum([
    "IN_PORTFOLIO",
    "GIVEN_TO_BANK",
    "COLLECTED",
    "BOUNCED",
    "PROTESTED",
    "RETURNED",
    "ENDORSED",
    "ASSIGNED",
    "CANCELLED",
  ]),
  counterparty: z.string().trim().max(160).optional(),
  movementDate: z.string().date(),
  exchangeRate: z.number().positive().optional(),
  note: z.string().trim().max(500).optional(),
});

app.post(
  "/api/instruments/:id/movements",
  allow("ADMIN", "ACCOUNTING"),
  (req, res) => {
    const parsed = movementSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ message: "Kıymetli evrak hareketi geçersiz." });
    const instrument = db
      .prepare("SELECT * FROM negotiable_instruments WHERE company=current_company() AND id=?")
      .get(Number(req.params.id)) as
      | {
          id: number;
          status: string;
          currency: string;
          exchange_rate: number;
          number: string;
          issuer: string | null;
          serial_number: string | null;
          bank_name: string | null;
          instrument_type: "CHECK" | "PROMISSORY_NOTE";
          payment_schedule_id: number | null;
          amount: number;
          customer_id: number;
          sale_id: number | null;
        }
      | undefined;
    if(parsed.data.movementDate>istanbulToday())return res.status(400).json({message:"Gerçekleşen evrak hareketi gelecek tarihle kaydedilemez."});
    if (!instrument)
      return res.status(404).json({ message: "Kıymetli evrak bulunamadı." });
    const failure=["BOUNCED","PROTESTED","RETURNED"].includes(parsed.data.status);
    const discount=db.prepare("SELECT with_recourse FROM instrument_movements WHERE instrument_id=? AND movement_kind='DISCOUNT' ORDER BY id DESC LIMIT 1").get(instrument.id) as {with_recourse:number}|undefined;
    const canReportFailure=failure&&(instrument.status==="ENDORSED"||(instrument.status==="ASSIGNED"&&discount?.with_recourse===1));
    if (["COLLECTED", "CANCELLED", "ENDORSED", "ASSIGNED"].includes(instrument.status)&&!canReportFailure)
      return res
        .status(409)
        .json({
          message: "Tamamlanmış evrak üzerinde yeni hareket yapılamaz.",
        });
    if(parsed.data.status===instrument.status)return res.status(409).json({message:"Evrak zaten bu durumda; mükerrer hareket kaydedilmedi."});
    if (
      !instrument.issuer ||
      !instrument.serial_number ||
      (instrument.instrument_type === "CHECK" && !instrument.bank_name)
    )
      return res
        .status(409)
        .json({
          message:
            "İşlemden önce keşideci/borçlu, seri numarası ve çek için banka bilgilerini tamamlayın.",
        });
    if (
      ["ENDORSED", "ASSIGNED"].includes(parsed.data.status) &&
      !parsed.data.counterparty
    )
      return res
        .status(400)
        .json({
          message:
            "Ciro/temlik işleminde devredilen kişi veya kurum zorunludur.",
        });
    if (
      parsed.data.status === "COLLECTED" &&
      instrument.currency !== "TRY" &&
      !parsed.data.exchangeRate
    )
      return res
        .status(400)
        .json({
          message:
            "Dövizli evrak tahsilatında gerçekleşen tahsilat kuru zorunludur.",
        });
    if(instrument.currency==="TRY"&&parsed.data.exchangeRate!==undefined&&parsed.data.exchangeRate!==1)return res.status(400).json({message:"TL evrak tahsilatında kur 1 olmalıdır."});
    transaction(() => {
      const wasReceived=!!db.prepare("SELECT 1 FROM account_transactions WHERE company=current_company() AND source_type='INSTRUMENT_RECEIVED' AND source_id=?").get(instrument.id);
      const movement=db.prepare(
        `INSERT INTO instrument_movements (instrument_id,from_status,to_status,counterparty,movement_date,exchange_rate,note,created_by) VALUES (?,?,?,?,?,?,?,?)`,
      ).run(
        instrument.id,
        instrument.status,
        parsed.data.status,
        parsed.data.counterparty ?? null,
        parsed.data.movementDate,
        parsed.data.exchangeRate ?? null,
        parsed.data.note ?? null,
        req.user.id,
      );
      const movementId=Number(movement.lastInsertRowid);
      const creditBalance=(db.prepare(`SELECT COALESCE(SUM(credit-debit),0) n FROM account_transactions WHERE company=current_company() AND customer_id=? AND ((source_type IN ('INSTRUMENT_RECEIVED','INSTRUMENT_BOUNCED','FX_INSTRUMENT') AND source_id=?) OR (source_type='INSTRUMENT_MOVEMENT' AND source_id IN (SELECT id FROM instrument_movements WHERE instrument_id=?)))`).get(instrument.customer_id,instrument.id,instrument.id) as {n:number}).n;
      if(wasReceived && creditBalance<0.005 && ["IN_PORTFOLIO","COLLECTED"].includes(parsed.data.status))postLedger({customerId:instrument.customer_id,type:"INSTRUMENT_RECOVERED",date:parsed.data.movementDate,description:`${instrument.number} yeniden teslim alındı / tahsil edildi`,credit:Number((instrument.amount*instrument.exchange_rate).toFixed(2)),currency:instrument.currency,foreignAmount:instrument.amount,rate:instrument.exchange_rate,sourceType:"INSTRUMENT_MOVEMENT",sourceId:movementId,actorId:req.user.id});
      db.prepare(
        "UPDATE negotiable_instruments SET status=?,current_holder=? WHERE id=?",
      ).run(
        parsed.data.status,
        parsed.data.counterparty ?? null,
        instrument.id,
      );
      if (parsed.data.status === "IN_PORTFOLIO" && !wasReceived) {
        postLedger({customerId:instrument.customer_id,type:"INSTRUMENT_RECEIVED",date:parsed.data.movementDate,description:`${instrument.number} çek/senet teslim alındı`,credit:instrument.amount*instrument.exchange_rate,currency:instrument.currency,foreignAmount:instrument.amount,rate:instrument.exchange_rate,sourceType:"INSTRUMENT_RECEIVED",sourceId:instrument.id,actorId:req.user.id});
        if(instrument.payment_schedule_id) db.prepare("UPDATE payment_schedules SET status='PAID',paid_amount=amount WHERE id=?").run(instrument.payment_schedule_id);
      }
      if (parsed.data.status === "COLLECTED" && instrument.payment_schedule_id)
        db.prepare("UPDATE payment_schedules SET status='PAID',paid_amount=amount WHERE id=?").run(
          instrument.payment_schedule_id,
        );
      if (parsed.data.status === "COLLECTED") {
        const collectionRate =
          parsed.data.exchangeRate || instrument.exchange_rate;
        const tryAmount = instrument.amount * collectionRate;
        db.prepare(`INSERT OR IGNORE INTO treasury_transactions (instrument_id,transaction_type,transaction_date,currency,gross_amount,bank_amount,counterparty,created_by) VALUES (?,'CHECK_COLLECTION',?,?,?,?,?,?)`).run(instrument.id,parsed.data.movementDate,instrument.currency,instrument.amount,instrument.amount,instrument.bank_name,req.user.id);
        const receiptResult = db
          .prepare(
            `INSERT INTO receipts (company,customer_id,sale_id,payment_schedule_id,method,receipt_date,amount,currency,exchange_rate,try_amount,reference,created_by) VALUES (current_company(),?,?,?,?,?,?,?,?,?,?,?)`,
          )
          .run(
            instrument.customer_id,
            instrument.sale_id,
            instrument.payment_schedule_id,
            instrument.instrument_type,
            parsed.data.movementDate,
            instrument.amount,
            instrument.currency,
            collectionRate,
            tryAmount,
            instrument.number,
            req.user.id,
          );
        const receiptId = Number(receiptResult.lastInsertRowid);
        const receiptNumber = `THS-${istanbulToday().slice(0,4)}-${String(receiptId).padStart(6, "0")}`;
        db.prepare("UPDATE receipts SET number=? WHERE id=?").run(
          receiptNumber,
          receiptId,
        );
        const exchangeDifference = Number(
          (
            instrument.amount *
            (collectionRate - instrument.exchange_rate)
          ).toFixed(2),
        );
        if (!wasReceived && exchangeDifference !== 0)
          postLedger({
            customerId: instrument.customer_id,
            type: "EXCHANGE_DIFFERENCE",
            date: parsed.data.movementDate,
            description: `${instrument.number} kur farkı`,
            debit: exchangeDifference > 0 ? exchangeDifference : 0,
            credit: exchangeDifference < 0 ? Math.abs(exchangeDifference) : 0,
            currency: "TRY",
            foreignAmount: 0,
            rate: 1,
            sourceType: "FX_INSTRUMENT",
            sourceId: instrument.id,
            actorId: req.user.id,
          });
        if (!wasReceived) postLedger({customerId:instrument.customer_id,type:"INSTRUMENT_RECEIVED",date:parsed.data.movementDate,description:`${instrument.number} tahsil edildi`,credit:tryAmount,currency:instrument.currency,foreignAmount:instrument.amount,rate:collectionRate,sourceType:"INSTRUMENT_RECEIVED",sourceId:instrument.id,actorId:req.user.id});
        audit(
          req.user.id,
          "EXCHANGE_DIFFERENCE_CALCULATED",
          "negotiable_instrument",
          instrument.id,
          null,
          { collectionRate, exchangeDifference },
          req.ip,
          req.correlationId,
        );
      }
      if (["BOUNCED","PROTESTED","RETURNED","CANCELLED"].includes(parsed.data.status) && wasReceived && creditBalance>0.005) {
        postLedger({customerId:instrument.customer_id,type:parsed.data.status==="BOUNCED"?"INSTRUMENT_BOUNCED":"INSTRUMENT_REVERSED",date:parsed.data.movementDate,description:`${instrument.number} evrak tahsil edilemedi / iade edildi; müşteri borcu yeniden açıldı`,debit:Number(creditBalance.toFixed(2)),currency:instrument.currency,foreignAmount:instrument.amount,rate:instrument.exchange_rate,sourceType:"INSTRUMENT_MOVEMENT",sourceId:movementId,actorId:req.user.id});
        const endorsement=db.prepare("SELECT counterparty_customer_id,settlement_amount FROM instrument_movements WHERE instrument_id=? AND movement_kind='ENDORSEMENT' ORDER BY id DESC LIMIT 1").get(instrument.id) as {counterparty_customer_id:number;settlement_amount:number}|undefined;
        if(instrument.status==="ENDORSED"&&endorsement?.counterparty_customer_id) postLedger({customerId:endorsement.counterparty_customer_id,type:"INSTRUMENT_PAYMENT_REVERSED",date:parsed.data.movementDate,description:`${instrument.number} karşılıksız; ciro ile kapatılan tedarikçi borcu yeniden açıldı`,credit:endorsement.settlement_amount*instrument.exchange_rate,currency:instrument.currency,foreignAmount:endorsement.settlement_amount,rate:instrument.exchange_rate,sourceType:"INSTRUMENT_MOVEMENT",sourceId:movementId,actorId:req.user.id});
        if(instrument.payment_schedule_id) db.prepare("UPDATE payment_schedules SET status='PLANNED',paid_amount=0 WHERE id=?").run(instrument.payment_schedule_id);
      }
      audit(
        req.user.id,
        "INSTRUMENT_STATUS_CHANGED",
        "negotiable_instrument",
        instrument.id,
        { status: instrument.status },
        { ...parsed.data },
        req.ip,
        req.correlationId,
      );
    });
    res.json({ message: `${instrument.number} durumu güncellendi.` });
  },
);

app.get(
  "/api/e-documents",
  allow("ADMIN", "ACCOUNTING", "SHIPPING", "AUDITOR"),
  (req, res) => {
    res.json(
      db
        .prepare(
          `SELECT e.id,e.document_type documentType,e.source_type sourceType,e.source_id sourceId,e.provider,
    e.external_id externalId,e.uuid,e.document_number documentNumber,e.status,e.error_message errorMessage,e.created_at createdAt,
    COALESCE(s.number,sh.number) sourceNumber FROM e_documents e LEFT JOIN sales s ON e.source_type='SALE' AND s.id=e.source_id LEFT JOIN shipments sh ON e.source_type='SHIPMENT' AND sh.id=e.source_id JOIN customers c ON c.id=COALESCE(s.customer_id,sh.customer_id) LEFT JOIN sales fs ON fs.id=COALESCE(s.id,sh.sale_id) WHERE ${customerScope(req)} AND ${orderScope(req,"fs")} ORDER BY e.id DESC`,
        )
        .all(),
    );
  },
);

const documentSchema = z.object({
  documentType: z.enum(["E_INVOICE", "E_ARCHIVE", "E_DISPATCH"]),
  sourceType: z.enum(["SALE", "SHIPMENT"]),
  sourceId: z.number().int().positive(),
});
app.post(
  "/api/e-documents",
  allow("ADMIN", "ACCOUNTING", "SHIPPING"),
  (req, res) => {
    const parsed = documentSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ message: "e-Belge talebi geçersiz." });
    const input=parsed.data;
    const source=input.sourceType==="SALE"?db.prepare("SELECT status FROM sales WHERE id=?").get(input.sourceId):db.prepare("SELECT status FROM shipments WHERE id=?").get(input.sourceId);
    if(!source)return res.status(404).json({message:"Belgeye kaynak olan sipariş/sevkiyat bulunamadı."});
    if(input.sourceType==="SALE"&&!["APPROVED","COMPLETED"].includes(String(source.status)))return res.status(409).json({message:"Belge talebi için sipariş önce onaylanmalıdır."});
    if(source.status==="CANCELLED")return res.status(409).json({message:"İptal edilen kayda belge oluşturulamaz."});
    if(db.prepare("SELECT id FROM e_documents WHERE document_type=? AND source_type=? AND source_id=?").get(input.documentType,input.sourceType,input.sourceId))return res.status(409).json({message:"Bu kayıt için aynı türde belge talebi zaten var. Mevcut talebi kontrol edin."});
    const provider = (
      db
        .prepare(
          "SELECT value FROM system_settings WHERE key='edocument.provider'",
        )
        .get() as { value: string }
    ).value;
    if (provider === "NOT_CONFIGURED")
      return res
        .status(409)
        .json({
          message:
            "e-Belge sağlayıcısı henüz yapılandırılmadı. Logo, Mikro, Netsis veya özel entegratör seçilmelidir.",
        });
    return res.status(501).json({code:"EDOCUMENT_INTEGRATION_UNAVAILABLE",message:"Bu sürümde gerçek e-Belge gönderim bağlantısı bulunmuyor. Sağlayıcı seçmek bağlantıyı etkinleştirmez. Resmî belgeyi mevcut entegratörünüzde düzenleyin; sevk formunu Sevkiyatlar ekranından alabilirsiniz."});
  },
);

// Record history inherits the same market, company and responsibility boundaries as record reads.
app.get(['/api/customers/:id/change-history','/api/sales/:id/change-history'],(req,res)=>{
 const customer=req.path.startsWith('/api/customers/');const id=Number(req.params.id);
 if(!Number.isSafeInteger(id)||id<=0)return res.status(400).json({message:'Kayıt numarası geçersiz.'});
 if(customer&&!canReadCustomerHistory(req.user))return res.status(403).json({message:'Genel cari geçmişini görüntüleme yetkiniz bulunmuyor.'});
 const row=customer?db.prepare(`SELECT c.id FROM customers c WHERE c.id=? AND ${responsibleCustomerSql(req.user)} AND c.is_test=0`).get(id):db.prepare(`SELECT s.id FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=? AND ${responsibleSaleSql(req.user)} AND ${responsibleCustomerSql(req.user)} AND c.is_test=0`).get(id);
 if(!row)return res.status(404).json({message:'Kayıt bulunamadı.'});
 const records=db.prepare(`SELECT id,action,actor_name actor,actor_email actorEmail,created_at createdAt,COALESCE(change_reason,CASE WHEN json_valid(new_value) THEN json_extract(new_value,'$.reason') END) reason,change_confirmed confirmed,old_value,new_value FROM audit_logs WHERE entity_type=? AND entity_id=? AND COALESCE(record_company,'CELMAK')=current_company() ORDER BY id DESC LIMIT 100`).all(customer?'customer':'sale',String(id));
 const parse=(value:unknown)=>{try{const parsed=value?JSON.parse(String(value)):null;return changeFields(parsed);}catch{return {};}};
 res.json(records.map(x=>({id:x.id,action:x.action,actor:x.actor,actorEmail:x.actorEmail,createdAt:x.createdAt,reason:x.reason,confirmed:x.confirmed,before:parse(x.old_value),after:parse(x.new_value)})));
});

app.get("/api/audit-logs", allow("ADMIN","AUDITOR"), (req, res) => {
  if(req.user.role!=="ADMIN"&&!req.user.permissions?.includes("AUDIT"))return res.status(403).json({message:"İşlem geçmişini görüntüleme yetkiniz bulunmuyor."});
  const parsed=z.object({withMeta:z.enum(["true"]).optional(),format:z.enum(["CSV"]).optional(),page:z.coerce.number().int().positive().max(1000000).default(1),search:z.string().max(100).optional(),from:z.string().date().optional(),to:z.string().date().optional()}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({message:"İşlem geçmişi filtreleri geçersiz."});
  const input=parsed.data;if(input.from&&input.to&&input.from>input.to)return res.status(400).json({message:"Başlangıç tarihi bitiş tarihinden sonra olamaz."});
  db.function("audit_search",{deterministic:true},value=>normalizeSearch(String(value??"")));
  const conditions:string[]=[];const values:(string|number)[]=[];
  for(const word of normalizeSearch(input.search||"").split(/\s+/).filter(Boolean)){
    conditions.push("audit_search(l.action||' '||l.entity_type||' '||COALESCE(l.entity_id,'')||' '||COALESCE(l.actor_name,u.name,'Sistem')||' '||COALESCE(l.actor_email,u.email,'')||' '||COALESCE(l.correlation_id,'')||' '||COALESCE(l.change_reason,'')) LIKE ?");values.push('%'+word+'%');
  }
  if(input.from){conditions.push("date(l.created_at,'+3 hours')>=?");values.push(input.from);}
  if(input.to){conditions.push("date(l.created_at,'+3 hours')<=?");values.push(input.to);}
  const where=conditions.length?' WHERE '+conditions.join(' AND '):'';
  const source=' FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_id';
  const total=(db.prepare('SELECT COUNT(*) count'+source+where).get(...values) as {count:number}).count;
  const page=Math.min(input.page,Math.max(1,Math.ceil(total/100)));
  const items=db.prepare(`SELECT l.id,l.action,l.entity_type entityType,l.entity_id entityId,l.ip_address ipAddress,l.correlation_id correlationId,l.created_at createdAt,COALESCE(l.change_reason,CASE WHEN json_valid(l.new_value) THEN json_extract(l.new_value,'$.reason') END) changeReason,l.change_confirmed changeConfirmed,COALESCE(l.actor_name,u.name) actor,COALESCE(l.actor_email,u.email) actorEmail,
    CASE WHEN l.actor_email IS NOT NULL THEN 'RECORDED' WHEN u.email IS NOT NULL THEN 'CURRENT' ELSE 'NONE' END actorEmailSource`+source+where+' ORDER BY l.id DESC'+(input.format==='CSV'?'':' LIMIT 100 OFFSET ?')).all(...values,...(input.format==='CSV'?[]:[(page-1)*100]));
  if(input.format==='CSV'){
    const csv=makeCsv(['Kayıt no','Tarih / Türkiye saati','Kullanıcı','E-posta','E-posta kaynağı','İşlem','Kayıt türü','Kayıt','Takip no','Değişiklik gerekçesi'],items.map(item=>[item.id,new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'medium',timeZone:'Europe/Istanbul'}).format(new Date(String(item.createdAt).replace(' ','T')+'Z')),item.actor||'Sistem',item.actorEmail,item.actorEmailSource==='RECORDED'?'İşlem anındaki e-posta':item.actorEmailSource==='CURRENT'?'Güncel hesap e-postası':'E-posta bulunmuyor',item.action,item.entityType,item.entityId,item.correlationId,item.changeReason] as CsvCell[]));
    return res.setHeader('Content-Disposition','attachment; filename="celmak-islem-gecmisi.csv"').type('text/csv; charset=utf-8').send(csv);
  }
  const linkedItems=items.map(item=>({...item,target:auditRecordLink(String(item.entityType),item.entityId,req.user.permissions)}));
  res.json(input.withMeta?{items:linkedItems,total,page,pageSize:100}:linkedItems);
});

// Tek servisli dağıtımda derlenmiş arayüzü (dist/) sun. API dışındaki tüm
// yollar istemci tarafı yönlendirme için index.html'e düşer.
const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist");
if (existsSync(clientDir)) {
  app.use(express.static(clientDir));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(resolve(clientDir, "index.html"));
  });
}

app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
  void _next;
  const message = error instanceof Error ? error.message : "Beklenmeyen hata";
  console.error(req.correlationId, error);
  res.status(400).json({ message, correlationId: req.correlationId });
});

const port = Number(process.argv[2] || process.env.PORT || 3001);
if (process.env.CELMAK_IN_PROCESS_TEST !== "true") app.listen(port, "0.0.0.0", () =>
  console.log(`Çelmak API 0.0.0.0:${port} adresinde çalışıyor.`),
);
