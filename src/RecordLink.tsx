import {BusinessNavLink as NavLink} from "./BusinessFilterControls";
import type {ReactNode} from "react";
import {NavigationUser,useNavigationUser} from "./navigationUser";
import { recordLink } from "./recordLinks";
import type { User } from "./types";

export function RecordNavigationProvider({
  user,
  children,
}: {
  user: User;
  children: ReactNode;
}) {
  return (
    <NavigationUser.Provider value={user}>{children}</NavigationUser.Provider>
  );
}
/** Named records remain readable when the current account cannot open their module. */
export function RecordLink({
  kind,
  id,
  children,
}: {
  kind: string;
  id: unknown;
  children: ReactNode;
}) {
  const user = useNavigationUser();
  const permissions =
    user?.role === "ADMIN"
      ? [
          "SALES",
          "CUSTOMERS",
          "SHIPMENTS",
          "INSTRUMENTS",
          "RECEIPTS",
          "APPROVALS",
        ]
      : user?.permissions || [];
  const to = recordLink(kind, id, permissions);
  return to ? (
    <NavLink
      className="record-link"
      to={to}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </NavLink>
  ) : (
    <>{children}</>
  );
}
