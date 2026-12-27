import {companyBalanceSql} from './companyContext.ts';
import {supervisesApprovals} from './approvalAccess.ts';
import {orderScope} from "./businessScope.ts";
import type { Express, Request } from "express";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { normalizeSearch } from "../src/search.ts";
import { businessToday } from "../src/businessDate.ts";

type Scope = (req: Request, alias?: string) => string;
export function registerWorkspace(
  app: Express,
  db: DatabaseSync,
  scope: Scope,
) {
  db.function("workspace_search", { deterministic: true }, (v) =>
    normalizeSearch(String(v ?? "")),
  );
  const can = (req: Request, p: string) =>
    req.user.role === "ADMIN" || req.user.permissions.includes(p);
  app.get("/api/search", (req, res) => {
    const parsed = z
      .object({ q: z.string().trim().min(2).max(100) })
      .safeParse(req.query);
    if (!parsed.success)
      return res
        .status(400)
        .json({ message: "Arama için 2–100 karakter girin." });
    const words = normalizeSearch(parsed.data.q).split(/\s+/).filter(Boolean);
    if (!words.length) return res.json({ groups: [], total: 0 });
    const params = words.map((w) => "%" + w.replace(/[\\%_]/g, "\\$&") + "%");
    const match = (value: string) =>
      words
        .map(() => `workspace_search(${value}) LIKE ? ESCAPE '\\'`)
        .join(" AND ");
    const groups: {
      key: string;
      title: string;
      count: number;
      items: unknown[];
    }[] = [];
    function add(
      key: string,
      title: string,
      source: string,
      condition: string,
      fields: string,
      order: string,
    ) {
      const where = ` WHERE ${scope(req)} AND ${["sales","shipments"].includes(key)?orderScope(req):key==="instruments"&&req.query.orderKind&&req.query.orderKind!=="ALL"?`n.sale_id IN (SELECT s.id FROM sales s WHERE ${orderScope(req)})`:"1=1"} AND ${match(condition)}`;
      const count = (
        db
          .prepare("SELECT COUNT(*) count " + source + where)
          .get(...params) as { count: number }
      ).count;
      const items = db
        .prepare(
          "SELECT " +
            fields +
            " " +
            source +
            where +
            " ORDER BY " +
            order +
            " LIMIT 6",
        )
        .all(...params);
      groups.push({ key, title, count, items });
    }

    if (can(req, "CUSTOMERS"))
      add(
        "customers",
        "Cariler",
        "FROM customers c",
        "c.name||' '||c.code||' '||COALESCE(c.city,'')||' '||COALESCE(c.phone,'')||' '||COALESCE(c.tax_number,'')",
        "c.id,c.name label,c.code description,'/musteriler/'||c.id href,c.is_test isTest,CASE c.active WHEN 1 THEN 'ACTIVE' ELSE 'INACTIVE' END status",
        "c.active DESC,c.name",
      );
    if (can(req, "SALES"))
      add(
        "sales",
        "Siparişler",
        "FROM sales s JOIN customers c ON c.id=s.customer_id",
        "s.number||' '||c.name||' '||c.code",
        "s.id,s.number label,c.name description,'/satislar/'||s.id href,s.status,c.is_test isTest,s.grand_total amount,s.currency",
        "s.id DESC",
      );
    if (can(req, "SHIPMENTS"))
      add(
        "shipments",
        "Sevkiyatlar",
        "FROM shipments sh JOIN customers c ON c.id=sh.customer_id JOIN sales s ON s.id=sh.sale_id",
        "sh.number||' '||s.number||' '||c.name||' '||COALESCE(sh.vehicle_plate,'')",
        "sh.id,sh.number label,c.name||' · '||s.number description,'/sevkiyatlar?kayit='||sh.id href,sh.status,c.is_test isTest",
        "sh.id DESC",
      );
    if (
      can(req, "INSTRUMENTS") &&
      ["ADMIN", "ACCOUNTING", "AUDITOR"].includes(req.user.role)
    )
      add(
        "instruments",
        "Çek ve senetler",
        "FROM negotiable_instruments n JOIN customers c ON c.id=n.customer_id",
        "n.number||' '||c.name||' '||COALESCE(n.serial_number,'')||' '||COALESCE(n.bank_name,'')||' '||COALESCE(n.issuer,'')",
        "n.id,n.number label,c.name||' · '||COALESCE(n.serial_number,'') description,'/kiymetli-evrak?filtre=ALL&ara='||n.number href,n.status,c.is_test isTest,n.amount,n.currency",
        "n.id DESC",
      );
    res.json({ groups, total: groups.reduce((sum, g) => sum + g.count, 0) });
  });
  app.get("/api/workspace", (req, res) => {
    if (
      ![
        "CUSTOMERS",
        "SALES",
        "APPROVALS",
        "SHIPMENTS",
        "RECEIPTS",
        "INSTRUMENTS",
      ].some((p) => can(req, p))
    )
      return res
        .status(403)
        .json({
          message: "İş Merkezi için bir iş modülüne erişim yetkisi gerekir.",
        });
    const parsed = z
      .object({
        days: z.coerce
          .number()
          .refine((d) => [0, 7, 30].includes(d))
          .default(7),
      })
      .safeParse(req.query);
    if (!parsed.success)
      return res
        .status(400)
        .json({ message: "Takip aralığı bugün, 7 gün veya 30 gün olmalıdır." });
    const today = businessToday();
    const until = new Date(
      Date.parse(today + "T12:00:00Z") + parsed.data.days * 86400000,
    )
      .toISOString()
      .slice(0, 10);
    const groups: {
      key: string;
      title: string;
      count: number;
      items: unknown[];
      hint: string;
    }[] = [];
    function add(
      key: string,
      title: string,
      query: string,
      values: SQLInputValue[],
      hint: string,
    ) {
      const count = (
        db
          .prepare("SELECT COUNT(*) count FROM (" + query + ")")
          .get(...values) as { count: number }
      ).count;
      const rows = db.prepare(query + " LIMIT 8").all(...values);
      groups.push({ key, title, count, items: rows, hint });
    }
    if (can(req, "SALES") && ["ADMIN", "SALES"].includes(req.user.role))
      add(
        "drafts",
        "Hazırlanacak siparişler",
        `SELECT s.id,s.number label,c.name description,'/satislar/'||s.id||'/duzenle' href,s.status,c.is_test isTest FROM sales s JOIN customers c ON c.id=s.customer_id WHERE ${scope(req)} AND ${orderScope(req)} AND s.created_by=? AND s.status IN ('DRAFT','REVISION_REQUESTED') ORDER BY s.id DESC`,
        [req.user.id],
        "Size ait taslaklar ve düzeltme istenen siparişler.",
      );
    if (can(req, "APPROVALS") && ["ADMIN", "AUDITOR"].includes(req.user.role))
      add(
        "approvals",
        "Onayınızı bekleyenler",
        `SELECT a.id,s.number label,c.name description,'/onaylar/siparis/'||s.id href,a.status,c.is_test isTest FROM approvals a JOIN sales s ON a.entity_type='SALE' AND s.id=a.entity_id JOIN customers c ON c.id=s.customer_id WHERE ${scope(req)} AND ${orderScope(req)} AND (a.assigned_to=? OR ${supervisesApprovals(req)?1:0}=1) AND a.status='PENDING' ORDER BY a.id`,
        [req.user.id],
        supervisesApprovals(req)?"Size atanan ve ortak yönetim yetkinizle inceleyebileceğiniz onay görevleri.":"Yalnızca size atanan onay görevleri.",
      );
    if (can(req, "SALES") || can(req, "RECEIPTS"))
      add(
        "payments",
        "Vadesi gelen ödemeler",
        `SELECT ps.id,s.number label,c.name description,CASE WHEN ps.due_date<? THEN 'OVERDUE' ELSE 'UPCOMING' END status,ps.due_date date,ROUND(ps.amount-ps.paid_amount,2) amount,ps.currency,c.is_test isTest,${can(req, "RECEIPTS") ? "'/tahsilatlar?customerId='||c.id||'&scheduleId='||ps.id" : "'/satislar/'||s.id"} href FROM payment_schedules ps JOIN sales s ON s.id=ps.sale_id JOIN customers c ON c.id=s.customer_id WHERE ${scope(req)} AND ${orderScope(req)} AND c.active=1 AND ${companyBalanceSql("c")}>0.009 AND s.status IN ('APPROVED','COMPLETED') AND ps.sequence_no>0 AND ps.status NOT IN ('PAID','CANCELLED') AND ps.amount-ps.paid_amount>0.009 AND ps.due_date<>'' AND ps.due_date<=? AND (ps.payment_type NOT IN ('CHECK','PROMISSORY_NOTE') OR NOT EXISTS(SELECT 1 FROM negotiable_instruments n WHERE n.payment_schedule_id=ps.id AND n.status NOT IN ('PLANNED','CANCELLED'))) ORDER BY ps.due_date,ps.id`,
        [today, until],
        "Gecikenler ve seçilen dönemde vadesi gelecek ödemeler. Çek teslimi banka tahsilatı değildir.",
      );
    if (can(req, "SHIPMENTS")) {
      add(
        "planning",
        "Sevk planı bekleyen siparişler",
        `SELECT s.id,s.number label,c.name description,'/sevkiyatlar/yeni?saleId='||s.id href,s.status,c.is_test isTest FROM sales s JOIN customers c ON c.id=s.customer_id WHERE ${scope(req)} AND ${orderScope(req)} AND c.active=1 AND s.status IN ('APPROVED','COMPLETED') AND EXISTS(SELECT 1 FROM sale_items si WHERE si.sale_id=s.id AND si.quantity-COALESCE((SELECT SUM(shi.quantity) FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id WHERE shi.sale_item_id=si.id AND sh.status<>'CANCELLED'),0)>0.000001) ORDER BY COALESCE(s.order_date,date(s.created_at)),s.id`,
        [],
        "En az bir ürünü henüz sevkiyata bağlanmamış siparişler.",
      );
      add(
        "shipments",
        "Teslimatı takip edilecekler",
        `SELECT sh.id,sh.number label,c.name description,'/sevkiyatlar?kayit='||sh.id href,sh.planned_date date,sh.status,c.is_test isTest FROM shipments sh JOIN customers c ON c.id=sh.customer_id WHERE ${scope(req)} AND sh.sale_id IN (SELECT s.id FROM sales s WHERE ${orderScope(req)}) AND sh.status NOT IN ('DELIVERED','CANCELLED') AND sh.planned_date<=? ORDER BY sh.planned_date,sh.id`,
        [until],
        "Seçilen dönemde teslim edilmesi planlanan açık sevkiyatlar.",
      );
    }
    if (
      can(req, "INSTRUMENTS") &&
      ["ADMIN", "ACCOUNTING", "AUDITOR"].includes(req.user.role)
    )
      add(
        "instruments",
        "Bilgileri tamamlanacak evraklar",
        `SELECT n.id,n.number label,c.name description,'/kiymetli-evrak?filtre=ALL&ara='||n.number href,n.status,n.due_date date,c.is_test isTest FROM negotiable_instruments n JOIN customers c ON c.id=n.customer_id WHERE n.company=current_company() AND ${scope(req)} AND (${req.query.orderKind&&req.query.orderKind!=="ALL"?`n.sale_id IN (SELECT s.id FROM sales s WHERE ${orderScope(req)})`:"1=1"}) AND n.status NOT IN ('COLLECTED','CANCELLED','ENDORSED','ASSIGNED') AND (NULLIF(TRIM(n.issuer),'') IS NULL OR NULLIF(TRIM(n.serial_number),'') IS NULL OR (n.instrument_type='CHECK' AND NULLIF(TRIM(n.bank_name),'') IS NULL)) ORDER BY n.due_date,n.id`,
        [],
        "Keşideci, seri numarası veya banka bilgisi eksik olan aktif çek/senetler.",
      );
    res.json({ today, until, groups });
  });
}
