"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Home,
  Compass,
  Bookmark,
  UserRound,
  Camera,
  Bell,
  Package,
  ArrowUpRight,
  WifiOff,
  RotateCw,
  X,
  ShoppingBag,
  MapPin,
  ClipboardList,
  SquarePlus,
} from "lucide-react";
import type { Bootstrap, Command, CommandResult } from "@outfynd/domain";
import { AppContext } from "./context";
import { Modal, Primary, Field } from "./ui";
import { AppLauncher, AppTile, type AppMenuItem } from "./app-menu";
import { AppMenuContext, AppMenuButton } from "./app-menu-context";
import {
  HomeFeed,
  Explore,
  ShopLook,
  Bag,
  Profile,
  Orders,
  OrderDetail,
  Activity,
  FindFit,
  Requests,
  PostLook,
} from "./consumer";
import CreatorPage from "./creator-profile";
import { LocationFields } from "./regional-inputs";
import { CountryButton } from "./market-provider";
import AddressBook from "./delivery-addresses";
import { Catalogue } from "./discovery";
import ShopperBackdrop from "./shopper-backdrop";
export default function Application() {
  const router = useRouter(),
    path = usePathname(),
    query = useSearchParams();
  const [data, setData] = useState<Bootstrap>(),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(""),
    [fatal, setFatal] = useState(""),
    [auth, setAuth] = useState(false),
    [offline, setOffline] = useState(false),
    [menu, setMenu] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setMenu(false), [path]);
  const notify = useCallback((message: string) => {
    setToast(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 6500);
  }, []);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/state", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setData(body);
      setFatal("");
    } catch (error) {
      setFatal(
        error instanceof Error ? error.message : "Could not load outfynd.",
      );
    }
  }, []);
  useEffect(() => {
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    void refresh();
    const online = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) void refresh();
    };
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine)
        void refresh();
    }, 30000);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
      clearInterval(interval);
    };
  }, [refresh]);
  const go = useCallback(
    (url: string) => {
      router.push(url, { scroll: false });
    },
    [router],
  );
  const send = useCallback(
    async (command: Command): Promise<CommandResult | undefined> => {
      setBusy(true);
      try {
        const res = await fetch("/api/command", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(command),
        });
        const result = await res.json();
        if (!res.ok) {
          if (res.status === 401) setAuth(true);
          throw new Error(result.error);
        }
        await refresh();
        if (result.message) notify(result.message);
        return result;
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : "Connection interrupted. Please retry.",
        );
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [refresh, notify],
  );
  const upload = useCallback(
    async (file: File) => {
      setBusy(true);
      try {
        const form = new FormData();
        form.append("photo", file);
        const res = await fetch("/api/media", { method: "POST", body: form });
        const body = await res.json();
        if (!res.ok) {
          if (res.status === 401) setAuth(true);
          throw new Error(body.error);
        }
        return body as { id: string; url: string };
      } catch (error) {
        notify(error instanceof Error ? error.message : "Photo upload failed.");
      } finally {
        setBusy(false);
      }
    },
    [notify],
  );
  if (!data)
    return (
      <div className="initial">
        <img src="/brand/wordmark.svg?v=2" alt="outfynd" />
        {fatal ? (
          <>
            <p role="alert">{fatal}</p>
            <button className="primary" onClick={() => void refresh()}>
              Try again
            </button>
          </>
        ) : (
          <span className="loader" aria-label="Loading outfynd" />
        )}
      </div>
    );
  const nav: AppMenuItem[] = [
    { path: "/", label: "Home", icon: Home, tone: "ink" },
    { path: "/shop", label: "Shop", icon: ShoppingBag, tone: "green" },
    { path: "/find", label: "Fynd", icon: Camera, tone: "violet" },
    { path: "/explore", label: "Explore", icon: Compass, tone: "blue" },
    { path: "/saved", label: "Saved", icon: Bookmark, tone: "rose" },
    { path: "/profile", label: "Profile", icon: UserRound, tone: "sand" },
  ];
  const bagCount = data.bag.reduce((count, item) => count + item.quantity, 0);
  const personal: AppMenuItem[] = [
    {
      path: "/orders",
      label: "Orders",
      accessibleLabel: "My orders",
      icon: Package,
      tone: "teal",
    },
    {
      path: "/bag",
      label: "Bag",
      accessibleLabel: `Shopping bag${bagCount ? ", " + bagCount + " pieces" : ""}`,
      icon: ShoppingBag,
      tone: "green",
      badge: bagCount,
      badgeLabel: "pieces in your bag",
    },
    {
      path: "/activity",
      label: "Activity",
      icon: Bell,
      tone: "orange",
      badge: data.notices.filter((notice) => !notice.read).length,
      badgeLabel: "unread updates",
    },
    { path: "/addresses", label: "Addresses", icon: MapPin, tone: "ink" },
  ];
  const allApps: AppMenuItem[] = [
    ...nav,
    ...personal,
    {
      path: "/requests",
      label: "My requests",
      icon: ClipboardList,
      tone: "orange",
    },
    ...(data.user?.role === "creator"
      ? [
          {
            path: "/post",
            label: "Post a look",
            icon: SquarePlus,
            tone: "violet",
          } as AppMenuItem,
        ]
      : []),
  ];
  const active = (url: string) =>
    url === "/"
      ? path === "/" || path === "/home"
      : path.startsWith(url) ||
        (url === "/shop" && path.startsWith("/product/"));
  const parts = path.split("/").filter(Boolean);
  const page = parts[0] || "home";
  const back = () => {
    if (window.history.length > 1) router.back();
    else go("/explore");
  };
  return (
    <AppContext.Provider
      value={{
        data,
        send,
        go,
        back,
        notify,
        upload,
        busy,
        signIn: () => setAuth(true),
        refresh,
      }}
    >
      <AppMenuContext.Provider
        value={{ open: () => setMenu(true), expanded: menu }}
      >
        <div
          className={"app shopper-app " + (page === "home" ? "home-app" : "")}
        >
          <ShopperBackdrop />
          <aside className="desktop-rail" aria-label="Shopper navigation">
            <div className="menu-sidebar-top">
              <button
                className="brand-button"
                aria-label="outfynd home"
                onClick={() => go("/")}
              >
                <img src="/brand/wordmark.svg?v=2" alt="outfynd" />
              </button>
              <AppMenuButton />
            </div>
            <span className="menu-eyebrow">YOUR EVERYDAY APPS</span>
            <nav aria-label="Desktop navigation">
              {nav.map((n) => (
                <AppTile
                  key={n.path}
                  item={n}
                  active={active(n.path)}
                  onClick={() => go(n.path)}
                />
              ))}
            </nav>
            <span className="menu-eyebrow">YOUR PERSONAL SPACE</span>
            <nav aria-label="Personal navigation">
              {personal.map((item) => (
                <AppTile
                  key={item.path}
                  item={item}
                  active={active(item.path)}
                  onClick={() => go(item.path)}
                />
              ))}
            </nav>
            <div className="menu-sidebar-footer">
              <CountryButton />
              <button
                className="menu-profile"
                aria-label="Your account"
                onClick={() => go("/profile")}
              >
                <span>{data.user?.name.slice(0, 1) || "o"}</span>
                <div>
                  <b>{data.user?.name.split(" · ")[0] || "Make it yours"}</b>
                  <small>
                    {data.demo ? "Local demo" : "Your personal style"}
                  </small>
                </div>
              </button>
            </div>
          </aside>
          <main
            id="main-content"
            tabIndex={-1}
            className={"main-content page-" + page}
          >
            {offline && (
              <div className="offline">
                <WifiOff size={16} />
                You’re offline. Your bag is safe. Reconnect to continue.
              </div>
            )}
            {fatal && (
              <div className="connection-error" role="alert">
                {fatal}
                <button onClick={() => void refresh()}>
                  <RotateCw size={16} />
                  Retry
                </button>
              </div>
            )}
            {page === "home" ? (
              <HomeFeed />
            ) : page === "shop" ? (
              <Catalogue query={query} />
            ) : page === "explore" ? (
              <Explore query={query} />
            ) : page === "saved" ? (
              <Explore query={query} saved />
            ) : page === "look" ? (
              <ShopLook
                key={path + "?" + query.toString()}
                id={parts[1]}
                single={query.get("piece")}
              />
            ) : page === "product" ? (
              <ShopLook
                key={parts[1]}
                id=""
                single={parts[1]}
                productId={parts[1]}
              />
            ) : page === "bag" || page === "review" ? (
              <Bag key={data.user?.id || "guest"} review={page === "review"} />
            ) : page === "profile" ? (
              <Profile />
            ) : page === "addresses" ? (
              <AddressBook key={data.user?.id || "guest"} />
            ) : page === "creators" ? (
              <CreatorPage key={parts[1]} id={parts[1]} />
            ) : page === "orders" ? (
              parts[1] ? (
                <OrderDetail id={parts[1]} />
              ) : (
                <Orders />
              )
            ) : page === "activity" ? (
              <Activity />
            ) : page === "find" ? (
              <FindFit key={data.user?.id || "guest"} />
            ) : page === "requests" ? (
              <Requests />
            ) : page === "post" ? (
              <PostLook />
            ) : (
              <Explore query={query} />
            )}
          </main>
          {[
            "home",
            "shop",
            "explore",
            "saved",
            "profile",
            "addresses",
            "activity",
            "orders",
            "requests",
            "find",
          ].includes(page) && (
            <nav className="bottom-nav app-dock" aria-label="Main navigation">
              {nav
                .filter((item) => item.path !== "/saved")
                .map((n) => (
                  <AppTile
                    key={n.path}
                    item={n}
                    active={active(n.path)}
                    onClick={() => go(n.path)}
                  />
                ))}
            </nav>
          )}
        </div>
        {menu && (
          <AppLauncher
            items={allApps}
            active={active}
            navigate={go}
            close={() => setMenu(false)}
          />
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
        {auth && (
          <Modal title="Make the look yours" onClose={() => setAuth(false)}>
            <AuthForm data={data} send={send} done={() => setAuth(false)} />
          </Modal>
        )}
      </AppMenuContext.Provider>
    </AppContext.Provider>
  );
}
function AuthForm({
  data,
  send,
  done,
}: {
  data: Bootstrap;
  send: (c: Command) => Promise<CommandResult | undefined>;
  done: () => void;
}) {
  const [mode, setMode] = useState("signin"),
    [token, setToken] = useState("");
  return (
    <>
      <p className="muted">
        Sign in to save looks, make private requests and shop.
      </p>
      {data.demo && (
        <div className="demo-login">
          <span className="eyebrow">LOCAL DEMO</span>
          <button
            className="primary"
            onClick={async () => {
              if (await send({ action: "demoLogin", userId: "david" })) done();
            }}
          >
            Continue as David
            <ArrowUpRight size={19} />
          </button>
        </div>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            str = (k: string) => String(f.get(k) || "");
          const result = await send(
            mode === "recover"
              ? { action: "recover", email: str("email") }
              : mode === "reset"
                ? {
                    action: "resetPassword",
                    token: token || str("token"),
                    password: str("password"),
                  }
                : mode === "signup"
                  ? {
                      action: "signUp",
                      name: str("name"),
                      email: str("email"),
                      password: str("password"),
                      city: str("city"),
                      country: str("country"),
                    }
                  : {
                      action: "signIn",
                      email: str("email"),
                      password: str("password"),
                    },
          );
          if (result) {
            if (result.recoveryToken) {
              setToken(result.recoveryToken);
              setMode("reset");
            } else done();
          }
        }}
      >
        {mode === "signup" && (
          <Field label="Your name">
            <input name="name" required minLength={2} autoComplete="name" />
          </Field>
        )}
        {mode === "signup" && <LocationFields />}
        {mode !== "reset" && (
          <Field label="Email address">
            <input name="email" type="email" required autoComplete="email" />
          </Field>
        )}
        {mode !== "recover" && (
          <Field label={mode === "reset" ? "New password" : "Password"}>
            <input
              name="password"
              type="password"
              minLength={mode === "signin" ? 1 : 12}
              required
              autoComplete={
                mode === "signin" ? "current-password" : "new-password"
              }
            />
          </Field>
        )}
        {token && (
          <p className="small-note">
            Local recovery code created for this session. No email was sent.
          </p>
        )}
        <Primary type="submit">
          {mode === "signup"
            ? "Create account"
            : mode === "recover"
              ? "Create recovery code"
              : mode === "reset"
                ? "Reset password"
                : "Sign in"}
        </Primary>
      </form>
      <div className="inline-links">
        <button
          onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
        >
          {mode === "signup" ? "Already have an account?" : "Create an account"}
        </button>
        <button onClick={() => setMode("recover")}>Forgot password?</button>
      </div>
    </>
  );
}
