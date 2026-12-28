import {
  commandSchema,
  type Bootstrap,
  type Command,
  type Role,
  type User,
} from "./index";
import { Marketplace, DomainError } from "./service";
export type Portal = "shopper" | "seller";
export const portalCookie = (portal: Portal) =>
  portal === "seller" ? "outfynd_seller_session" : "outfynd_shopper_session";
export function roleAllowed(portal: Portal, role: Role) {
  return (
    portal === "shopper"
      ? ["buyer", "creator"]
      : ["vendor", "admin", "support", "rider", "hub"]
  ).includes(role);
}
const common = new Set<Command["action"]>([
  "signIn",
  "demoLogin",
  "recover",
  "resetPassword",
  "logout",
  "profile",
  "deleteAccount",
  "noticeRead",
  "ticket",
]);
const shopping = new Set<Command["action"]>([
  "saveAddress",
  "deleteAddress",
  "defaultAddress",
  "signUp",
  "becomeCreator",
  "repostLook",
  "social",
  "createCollection",
  "renameCollection",
  "deleteCollection",
  "collectLook",
  "postLook",
  "addBag",
  "updateBag",
  "approveBag",
  "negotiateBag",
  "checkout",
  "payment",
  "cancelOrder",
  "approvePartial",
  "createRequest",
  "cancelRequest",
  "addRequestPlan",
  "counterOffer",
  "offerDecision",
  "receive",
  "dispute",
  "withdrawReward",
]);
const business = new Set<Command["action"]>([
  "sellerSignUp",
  "vendorChallenge",
  "onboardVendor",
  "reviewVendor",
  "listProduct",
  "stock",
  "offer",
  "offerDecision",
  "fulfil",
  "unavailableLine",
  "scan",
  "resolveDispute",
  "advanceClock",
  "payout",
  "reviewTicket",
  "policy",
]);
export function assertPortalCommand(portal: Portal, action: Command["action"]) {
  if (
    !common.has(action) &&
    !(portal === "shopper" ? shopping : business).has(action)
  )
    throw new DomainError("This action is unavailable on this website.", 403);
}
export function portalBootstrap(
  m: Marketplace,
  user: User | null,
  portal: Portal,
): Bootstrap {
  if (user && !roleAllowed(portal, user.role))
    throw new DomainError("This account is unavailable on this website.", 403);
  const data = m.bootstrap(user);
  data.accounts = data.accounts.filter((account) =>
    roleAllowed(portal, account.role),
  );
  if (portal === "seller" && !user) {
    data.looks = [];
    data.creators = [];
    data.products = [];
    data.vendors = [];
  }
  return data;
}
export function executeForPortal(
  m: Marketplace,
  user: User | null,
  input: unknown,
  portal: Portal,
) {
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success)
    throw new DomainError("Check the submitted fields and try again.");
  const command = parsed.data;
  assertPortalCommand(portal, command.action);
  if (user && !roleAllowed(portal, user.role))
    throw new DomainError("This account is unavailable on this website.", 403);
  if (
    command.action === "demoLogin" &&
    !roleAllowed(portal, m.user(command.userId).role)
  )
    throw new DomainError("Choose an account for this website.", 403);
  if (command.action === "recover") {
    const row = m.store.get<{ role: Role }>(
      "SELECT role FROM users WHERE email=?",
      command.email.toLowerCase(),
    );
    if (row && !roleAllowed(portal, row.role))
      return {
        message: "If that account exists, recovery instructions are ready.",
      };
  }
  if (command.action === "resetPassword") {
    const row = m.store.get<{ role: Role }>(
      "SELECT u.role FROM recovery r JOIN users u ON u.id=r.user_id WHERE r.id=?",
      command.token,
    );
    if (row && !roleAllowed(portal, row.role))
      throw new DomainError("Recovery code is invalid or expired.");
  }
  const result = m.execute(user, command);
  if (result.session) {
    const account = m.actor(result.session)!;
    if (!roleAllowed(portal, account.role)) {
      m.store.run("DELETE FROM sessions WHERE token=?", result.session);
      throw new DomainError("Sign in with an account for this website.", 403);
    }
    m.store.run(
      "UPDATE sessions SET portal=? WHERE token=?",
      portal,
      result.session,
    );
  }
  return result;
}
