type Account = { responsibilityScope?:string; role: string; permissions?: readonly string[] };
export const canOpenModule = (user: Account, permission: string) =>
  user.role === "ADMIN" || !!user.permissions?.includes(permission);
export const canCreateOrder = (user: Account) =>
  ["ADMIN", "SALES"].includes(user.role) && canOpenModule(user, "SALES");
export const isResponsible = (user:Account)=>!!user.responsibilityScope&&user.responsibilityScope!=="ALL";
export const canManageFinance=(user:Account)=>["ADMIN","ACCOUNTING"].includes(user.role)||isResponsible(user);
export const canManageShipments=(user:Account)=>["ADMIN","SHIPPING"].includes(user.role)||isResponsible(user);
export const canCreateShipment = (user: Account) =>
  canManageShipments(user) && canOpenModule(user, "SHIPMENTS");
