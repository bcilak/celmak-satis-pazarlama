type Account = { role: string; permissions?: readonly string[] };
export const canOpenModule = (user: Account, permission: string) =>
  user.role === "ADMIN" || !!user.permissions?.includes(permission);
export const canCreateOrder = (user: Account) =>
  ["ADMIN", "SALES"].includes(user.role) && canOpenModule(user, "SALES");
export const canCreateShipment = (user: Account) =>
  ["ADMIN", "SHIPPING"].includes(user.role) && canOpenModule(user, "SHIPMENTS");
