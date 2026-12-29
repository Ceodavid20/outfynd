"use client";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  Boxes,
  ClipboardList,
  FileCheck2,
  LogOut,
  PackageCheck,
  ReceiptText,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Store,
  Truck,
  X,
  Bell,
  PlugZap,
} from "lucide-react";
import type { Bootstrap, Command, CommandResult } from "@outfynd/domain";
import { AppContext } from "../../web/components/context";
import { Field, Primary } from "../../web/components/ui";
import Workspaces, { VendorWorkspace } from "../../web/components/workspaces";
import ConnectedServices from "./connected-services";
import { CountryButton, PriceNote } from "../../web/components/market-provider";
import { LocationFields } from "../../web/components/regional-inputs";
const navigation = [
  { name: "Overview", path: "/", icon: BarChart3 },
  { name: "Inventory", path: "/inventory", icon: Boxes },
  { name: "Requests", path: "/requests", icon: ClipboardList },
  { name: "Offers", path: "/offers", icon: ReceiptText },
  { name: "Fulfilment", path: "/fulfilment", icon: Truck },
  { name: "Returns", path: "/returns", icon: RotateCcw },
  { name: "Payouts", path: "/payouts", icon: PackageCheck },
  { name: "Application", path: "/application", icon: FileCheck2 },
];
export default function SellerApplication() {
  const router = useRouter(),
    path = usePathname();
  const [data, setData] = useState<Bootstrap>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState("");
  const go = useCallback(
    (url: string) =>
      router.push(
        url === "/workspace" ? "/" : url === "/profile" ? "/account" : url,
      ),
    [router],
  );
  const refresh = useCallback(async () => {
    const response = await fetch("/api/state", { cache: "no-store" }),
      body = await response.json();
    if (!response.ok) throw new Error(body.error);
    setData(body);
  }, []);
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
    const timer = setInterval(() => {
      if (document.visibilityState === "visible")
        void refresh().catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6500);
    return () => clearTimeout(timer);
  }, [toast]);
  const send = useCallback(
    async (command: Command): Promise<CommandResult | undefined> => {
      setBusy(true);
      setError("");
      try {
        const res = await fetch("/api/command", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(command),
          }),
          body = await res.json();
        if (!res.ok) {
          if (res.status === 401) router.replace("/login");
          throw new Error(body.error);
        }
        await refresh();
        if (body.message) setToast(body.message);
        if (command.action === "logout") router.replace("/login");
        else if (command.action === "sellerSignUp")
          router.replace("/application");
        else if (command.action === "signIn" || command.action === "demoLogin")
          router.replace("/");
        return body;
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Connection interrupted. Try again.",
        );
      } finally {
        setBusy(false);
      }
    },
    [refresh, router],
  );
  const upload = useCallback(async (file: File) => {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("photo", file);
      const res = await fetch("/api/media", { method: "POST", body: form }),
        body = await res.json();
      if (!res.ok) throw new Error(body.error);
      return body as { id: string; url: string };
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }, []);
  if (!data)
    return (
      <div className="initial">
        <img src="/brand/wordmark.svg?v=2" alt="outfynd" />
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button
              className="secondary"
              onClick={() => void refresh().catch((e) => setError(e.message))}
            >
              Try again
            </button>
          </>
        ) : (
          <span className="loader" aria-label="Loading seller studio" />
        )}
      </div>
    );
  const user = data.user,
    vendor = data.vendors.find((v) => v.ownerId === user?.id),
    active = navigation.find((item) => item.path === path) || navigation[0];
  return (
    <AppContext.Provider
      value={{
        data,
        send,
        go,
        back: () => router.back(),
        notify: setToast,
        upload,
        busy,
        signIn: () => go("/login"),
        refresh,
      }}
    >
      {!user ? (
        <div className="seller-login-site">
          <aside
            className="seller-login-story"
            aria-label="About outfynd sellers"
          >
            <div className="seller-login-region">
              <CountryButton />
            </div>
            <img
              className="seller-story-photo"
              src="/images/look-2.webp"
              alt=""
            />
            <div className="seller-brand">
              <img src="/brand/wordmark.svg?v=2" alt="outfynd" />
              <span>sellers</span>
            </div>
            <div className="seller-story-copy">
              <span className="eyebrow">
                THE INDEPENDENT SELLER’S WORKSPACE
              </span>
              <h1>
                Everything
                <br />
                <em>in good order.</em>
              </h1>
              <p>
                A considered workspace for your next chapter. Keep stock in
                view, find relevant requests and move each order forward.
              </p>
              <div className="seller-story-points">
                <span>
                  <Store size={18} />
                  Your own storefront
                </span>
                <span>
                  <ClipboardList size={18} />
                  Relevant buyer requests
                </span>
                <span>
                  <ShieldCheck size={18} />
                  Payments through outfynd
                </span>
              </div>
            </div>
            <small>Made for independent sellers, wherever you create.</small>
          </aside>
          <main id="main-content" tabIndex={-1} className="seller-login-form">
            <div className="seller-form-inner">
              <span className="eyebrow">OUTFYND SELLER STUDIO</span>
              <SellerAuth data={data} send={send} />
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <p className="seller-login-footnote">
                A dedicated space for your business. Your application is
                reviewed before you can sell.
              </p>
            </div>
          </main>
        </div>
      ) : (
        <div className="seller-shell">
          <aside className="seller-sidebar">
            <button
              className="seller-brand"
              onClick={() => go("/")}
              aria-label="outfynd seller home"
            >
              <img src="/brand/wordmark.svg?v=2" alt="outfynd" />
              <span>sellers</span>
            </button>
            <div className="seller-store-card">
              <span>
                <Store size={20} />
              </span>
              <div>
                <b>{vendor?.name || user.name}</b>
                <small>
                  {vendor?.city || user.city} · {vendor?.status || user.role}
                </small>
              </div>
            </div>
            <span className="seller-nav-label">YOUR WORKSPACE</span>
            <nav aria-label="Seller navigation">
              {user.role === "vendor" ? (
                navigation.map((item) => (
                  <button
                    key={item.path}
                    aria-label={item.name}
                    className={path === item.path ? "active" : ""}
                    aria-current={path === item.path ? "page" : undefined}
                    onClick={() => go(item.path)}
                  >
                    <item.icon size={19} />
                    {item.name}
                    {item.name === "Requests" &&
                      data.requests.filter((r) => r.status === "open").length >
                        0 && (
                        <span className="seller-nav-count">
                          {
                            data.requests.filter((r) => r.status === "open")
                              .length
                          }
                        </span>
                      )}
                  </button>
                ))
              ) : (
                <button
                  className={path === "/" ? "active" : ""}
                  onClick={() => go("/")}
                >
                  <ShieldCheck size={19} />
                  Your assigned workspace
                </button>
              )}
            </nav>
            <div className="seller-sidebar-bottom">
              {["admin", "vendor"].includes(user.role) && (
                <button
                  aria-label="Connected services"
                  onClick={() => go("/services")}
                >
                  <PlugZap size={18} />
                  Connected services
                </button>
              )}
              <button onClick={() => go("/account")}>
                <Settings2 size={18} />
                Business account
              </button>
              <button onClick={() => void send({ action: "logout" })}>
                <LogOut size={18} />
                Sign out
              </button>
              <p>
                Every piece. Every order.
                <br />
                All together.
              </p>
            </div>
          </aside>
          <div className="seller-main">
            <header className="seller-topbar">
              <div>
                <span className="eyebrow">SELLER STUDIO</span>
                <h1>
                  {path === "/account"
                    ? "Business account"
                    : path === "/services"
                      ? "Connected services"
                      : path === "/activity"
                        ? "Notifications"
                        : user.role === "vendor"
                          ? active.name
                          : "Business workspace"}
                </h1>
              </div>
              <div className="seller-topbar-actions">
                <span className="studio-environment">Demo workspace</span>
                <CountryButton />
                <button
                  className="seller-notifications"
                  aria-label="Business notifications"
                  onClick={() => go("/activity")}
                >
                  <Bell size={20} />
                  {data.notices.some((n) => !n.read) && <span />}
                </button>
              </div>
            </header>
            {error && (
              <div className="seller-error" role="alert">
                {error}
                <button aria-label="Dismiss error" onClick={() => setError("")}>
                  <X size={17} />
                </button>
              </div>
            )}
            <main id="main-content" tabIndex={-1} className="seller-content">
              {path === "/services" &&
              ["admin", "vendor"].includes(user.role) ? (
                <ConnectedServices key={user.id} data={data} />
              ) : path === "/account" ? (
                <SellerAccount data={data} send={send} />
              ) : path === "/activity" ? (
                <section className="surface">
                  <h2>Your updates</h2>
                  {data.notices.length ? (
                    data.notices.map((notice) => (
                      <div className="seller-notice" key={notice.id}>
                        <b>{notice.title}</b>
                        <p>{notice.detail}</p>
                      </div>
                    ))
                  ) : (
                    <p className="muted">
                      Your business updates will appear here.
                    </p>
                  )}
                </section>
              ) : user.role === "vendor" ? (
                <VendorWorkspace
                  key={user.id}
                  activeTab={active.name}
                  onTabChange={(tab) =>
                    go(
                      navigation.find((item) => item.name === tab)?.path || "/",
                    )
                  }
                  showTabs={false}
                />
              ) : (
                <Workspaces />
              )}
            </main>
            <footer className="seller-footer">
              <PriceNote />
              outfynd sellers <span>See it. Fynd it. Wear it.</span>
            </footer>
          </div>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {busy && <div className="busy-line" aria-label="Saving" />}
    </AppContext.Provider>
  );
}
function SellerAuth({
  data,
  send,
}: {
  data: Bootstrap;
  send: (command: Command) => Promise<CommandResult | undefined>;
}) {
  const [mode, setMode] = useState<"signin" | "signup" | "recover" | "reset">(
      "signin",
    ),
    [token, setToken] = useState("");
  return (
    <>
      <h2>
        {mode === "signup"
          ? "Make room for growth."
          : mode === "recover"
            ? "Let’s get you back in."
            : mode === "reset"
              ? "Choose a new password."
              : "Welcome to your studio."}
      </h2>
      <p className="muted">
        {mode === "signup"
          ? "Create your seller account to begin your application."
          : mode === "signin"
            ? "Sign in to manage your storefront and orders."
            : "Use the email registered to your business account."}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget),
            str = (name: string) => String(form.get(name) || "");
          const result = await send(
            mode === "signup"
              ? {
                  action: "sellerSignUp",
                  name: str("name"),
                  email: str("email"),
                  password: str("password"),
                  city: str("city"),
                  country: str("country"),
                }
              : mode === "recover"
                ? { action: "recover", email: str("email") }
                : mode === "reset"
                  ? {
                      action: "resetPassword",
                      token,
                      password: str("password"),
                    }
                  : {
                      action: "signIn",
                      email: str("email"),
                      password: str("password"),
                    },
          );
          if (result?.recoveryToken) {
            setToken(result.recoveryToken);
            setMode("reset");
          } else if (result && mode === "reset") setMode("signin");
        }}
      >
        {mode === "signup" && (
          <>
            <Field label="Your business or owner name">
              <input
                name="name"
                autoComplete="organization"
                minLength={2}
                maxLength={70}
                required
              />
            </Field>
            <LocationFields />
          </>
        )}
        {mode !== "reset" && (
          <Field label="Business email">
            <input name="email" type="email" autoComplete="email" required />
          </Field>
        )}
        {mode !== "recover" && (
          <Field label={mode === "reset" ? "New password" : "Password"}>
            <input
              name="password"
              type="password"
              autoComplete={
                mode === "signin" ? "current-password" : "new-password"
              }
              minLength={mode === "signin" ? 1 : 12}
              required
            />
          </Field>
        )}
        <Primary type="submit">
          {mode === "signup"
            ? "Create seller account"
            : mode === "recover"
              ? "Create recovery code"
              : mode === "reset"
                ? "Save new password"
                : "Sign in to seller studio"}
          <ArrowUpRight size={18} />
        </Primary>
      </form>
      <div className="seller-auth-links">
        <button
          onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
        >
          {mode === "signup"
            ? "Already selling? Sign in"
            : "New here? Apply to sell"}
        </button>
        {mode === "signin" && (
          <button onClick={() => setMode("recover")}>Forgot password?</button>
        )}
      </div>
      {mode === "reset" && (
        <p className="small-note">
          A local recovery code is ready for this form. No email was sent.
        </p>
      )}
      {data.demo && (
        <div className="seller-demo-accounts">
          <span className="eyebrow">TRY A LOCAL DEMO</span>
          {data.accounts
            .filter((account) => account.role === "vendor")
            .map((account) => (
              <button
                key={account.id}
                onClick={() =>
                  void send({ action: "demoLogin", userId: account.id })
                }
              >
                <Store size={16} />
                <span>{account.name}</span>
                <ArrowUpRight size={15} />
              </button>
            ))}
          <details>
            <summary>Platform team demos</summary>
            {data.accounts
              .filter((account) => account.role !== "vendor")
              .map((account) => (
                <button
                  key={account.id}
                  onClick={() =>
                    void send({ action: "demoLogin", userId: account.id })
                  }
                >
                  {account.name}
                  <small>{account.role}</small>
                </button>
              ))}
          </details>
        </div>
      )}
    </>
  );
}
function SellerAccount({
  data,
  send,
}: {
  data: Bootstrap;
  send: (command: Command) => Promise<CommandResult | undefined>;
}) {
  const user = data.user!;
  return (
    <>
      <section className="surface seller-account">
        <h2>Your business account</h2>
        <p className="muted">
          {user.role} · {user.city}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await send({
              action: "profile",
              name: String(f.get("name")),
              city: String(f.get("city")),
              country: String(f.get("country")),
              preferences: user.preferences || "",
              measurements: user.measurements || "",
            });
          }}
        >
          <Field label="Account name">
            <input
              name="name"
              defaultValue={user.name}
              required
              minLength={2}
            />
          </Field>
          <LocationFields country={user.country} city={user.city} />
          <Primary type="submit">Save account details</Primary>
        </form>
      </section>
      {data.demo && (
        <section className="surface seller-account">
          <h3>Switch business demo account</h3>
          <p className="muted">
            Synthetic accounts for seller, platform and delivery workflows.
          </p>
          <div className="seller-account-switcher">
            {data.accounts.map((account) => (
              <button
                className="secondary"
                key={account.id}
                onClick={() =>
                  void send({ action: "demoLogin", userId: account.id })
                }
              >
                {account.name}
                <small>{account.role}</small>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
