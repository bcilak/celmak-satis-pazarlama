import {marketNotificationSql} from './marketAccess.ts';
import {marketAccessOf,type MarketAccess} from '../src/marketAccess.ts';
import {visibleNotificationSql} from "./realDataOnly.ts";
import {permittedRecordTarget,type ResponsibilityScope} from "./responsibility.ts";
import { db } from "./database.ts";
import { recordLink } from "../src/recordLinks.ts";

type Notice = {
  id: number;
  user_id: number;
  title: string;
  message: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
  approval_id: number | null;
};
type Approval = {
  id: number;
  status: string;
  entity_id: number;
  revision_request_id: number | null;
  decided_at: string | null;
  actor: string | null;
  number: string;
};

/** Resolve a notification against its approval cycle, never against a later revision. */
export function notificationFeed(
  userId: number,
  limit: number,
  permissions: readonly string[] = ["SALES"],
  user:{marketAccess?:MarketAccess;id:number;responsibilityScope?:ResponsibilityScope}={id:userId},
) {
  const rows = db
    .prepare(
      `SELECT * FROM notifications n WHERE n.user_id=? AND ${visibleNotificationSql()} AND ${marketNotificationSql(marketAccessOf(user))} ORDER BY n.id DESC LIMIT ?`,
    )
    .all(userId, limit) as Notice[];
  return rows.map((n) => {
    const select = `SELECT a.*,s.number,COALESCE(a.decided_by_name,u.name) actor FROM approvals a JOIN sales s ON s.id=a.entity_id LEFT JOIN users u ON u.id=a.assigned_to WHERE a.entity_type='SALE'`;
    let approval = n.approval_id
      ? (db
          .prepare(
            select + " AND a.id=? AND (a.assigned_to=? OR a.requested_by=?)",
          )
          .get(n.approval_id, userId, userId) as Approval | undefined)
      : undefined;
    // Legacy requests contain an order number. Exact request timestamp and recipient
    // prevent attributing a notification to another approval cycle.
    if (!approval && !n.approval_id && /onay.*bekliyor/i.test(n.title)) {
      const number = n.message.match(/SAT-\d{4}-\d+/)?.[0];
      if (number) {
        const matches = db
          .prepare(
            select + " AND s.number=? AND a.assigned_to=? AND a.requested_at=?",
          )
          .all(number, userId, n.created_at) as Approval[];
        if (matches.length === 1) approval = matches[0];
      }
    }
    if (
      !approval &&
      !n.approval_id &&
      /^(Satış|Sipariş) onaylandı$/.test(n.title)
    ) {
      const matches = db
        .prepare(
          select +
            " AND a.requested_by=? AND a.decided_at=? AND a.status='APPROVED'",
        )
        .all(userId, n.created_at) as Approval[];
      if (matches.length === 1) approval = matches[0];
    }
    let title = n.title,
      message = n.message;
    if (approval) {
      const subject = approval.revision_request_id
        ? "Sipariş revizyonu"
        : "Sipariş";
      const label =
        approval.status === "APPROVED"
          ? "onaylandı"
          : approval.status === "REJECTED"
            ? "reddedildi"
            : approval.status === "REVISION_REQUESTED"
              ? "için düzeltme istendi"
              : "onayınızı bekliyor";
      title = `${subject} ${label}`;
      // Old request wording must not continue to claim that a completed task is pending.
      if (approval.status !== "PENDING" && /onay.*bekliyor/i.test(n.title))
        message = `${approval.number}: Onay süreci sonuçlandı.`;
    } else if (/onay.*bekliyor/i.test(n.title)) {
      title = "Geçmiş onay talebi";
      message = `${n.message} Güncel onay durumu bu eski bildirimle kesin olarak eşleştirilemedi. Onaylar ekranından kontrol edin.`;
    }
    // A sale may be identified even when the historical approval cycle is ambiguous.
    const saleNumber = n.message.match(/SAT-\d{4}-\d+/)?.[0];
    const linkedId = n.link?.match(/^\/satislar\/(\d+)(?:\/|$)/)?.[1];
    const sale = approval
      ? { id: approval.entity_id }
      : linkedId
        ? db.prepare("SELECT id FROM sales WHERE id=?").get(Number(linkedId))
        : saleNumber
          ? db.prepare("SELECT id FROM sales WHERE number=?").get(saleNumber)
          : undefined;
    const link = permittedRecordTarget(user,sale ? recordLink("sale", sale.id, permissions) : null);
    return {
      ...n,
      title,
      message,
      link,
      saleId: sale?.id ?? null,
      readAt: n.read_at,
      createdAt: n.created_at,
      approvalStatus: approval?.status ?? null,
      decisionBy: approval?.decided_at ? approval.actor : null,
      decidedAt: approval?.decided_at ?? null,
    };
  });
}
