"use client";
import { useMarket } from "./market-context";
export { Profile, Orders, OrderDetail, Activity } from "./account";
export { FindFit, Requests, PostLook } from "./requests";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Heart,
  Bookmark,
  Check,
  Plus,
  Minus,
  ArrowUpRight,
  ChevronRight,
  ShoppingBag,
  SlidersHorizontal,
  Bell,
  ShieldCheck,
  Truck,
  Flag,
  ScanLine,
  FolderPlus,
  Repeat2,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import {
  deliveryQuote,
  available,
  type Look,
  type Product,
  type City,
  type DeliveryAddress,
  deliveryAddressText,
} from "@outfynd/domain";
import { useApp } from "./context";
import SavedCollections from "./saved-collections";
import { RepostEditor } from "./creator-profile";
import { CountryButton, PriceNote } from "./market-provider";
import { MoneyInput, LocationFields } from "./regional-inputs";
import { useCheckoutQuote } from "./checkout-pricing";
import { AddressEditor, AddressDetails } from "./delivery-addresses";
import {
  accountingCurrency,
  formatMoney,
} from "../../../packages/domain/src/international";
import {
  Header,
  BagButton,
  IconButton,
  Primary,
  Empty,
  Modal,
  DemoNotice,
  SearchBox,
  Status,
  Field,
} from "./ui";
const categories = ["All", "Streetwear", "Casual", "Tailored"];
function Avatar({ look }: { look: Look }) {
  return (
    <span
      className="avatar"
      style={{
        backgroundImage: `url(${look.image})`,
        backgroundPosition: `${look.face[0] * 100}% 2%`,
      }}
    />
  );
}
function socialAction(kind: "liked" | "saved" | "following", targetId: string) {
  return { action: "social" as const, kind, targetId };
}
export function HomeFeed() {
  const { money } = useMarket();
  const { data, go, send } = useApp();
  const [following, setFollowing] = useState(false),
    [current, setCurrent] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const looks = data.looks.filter(
    (l) => !following || data.following.includes(l.postedById || l.creatorId),
  );
  const selected = looks[current] || looks[0];
  useEffect(() => {
    if (ref.current) {
      const i = Number(sessionStorage.getItem("outfynd-feed-index") || 0);
      ref.current.scrollTop = i * ref.current.clientHeight;
    }
  }, []);
  return (
    <>
      <div className="home-stage">
        <h1 className="visually-hidden">Discover shoppable looks</h1>
        <div className="home-stream">
          <header className="home-header">
            <div className="home-search">
              <IconButton label="Search looks" onClick={() => go("/explore")}>
                <Search />
              </IconButton>
              <CountryButton compact />
            </div>
            <button
              className="home-wordmark"
              aria-label="outfynd home"
              onClick={() =>
                ref.current?.scrollTo({ top: 0, behavior: "smooth" })
              }
            >
              <img src="/brand/wordmark.svg?v=2" alt="outfynd" />
            </button>
            <BagButton />
          </header>
          <div className="feed-area">
            <div className="feed-tabs">
              <button
                aria-pressed={!following}
                onClick={() => {
                  setFollowing(false);
                  setCurrent(0);
                }}
              >
                For you
              </button>
              <button
                aria-pressed={following}
                onClick={() => {
                  setFollowing(true);
                  setCurrent(0);
                }}
              >
                Following
              </button>
            </div>
            <div
              className="look-feed"
              ref={ref}
              onScroll={(e) => {
                const el = e.currentTarget;
                const i = Math.round(el.scrollTop / el.clientHeight);
                setCurrent(i);
                sessionStorage.setItem("outfynd-feed-index", String(i));
              }}
            >
              {looks.length ? (
                looks.map((look, index) => (
                  <article
                    className="look-slide"
                    key={look.id}
                    aria-label={`${look.creator}’s look`}
                  >
                    <div
                      className="photo-blur"
                      style={{ backgroundImage: `url(${look.image})` }}
                    />
                    <div className="photo-canvas">
                      <img
                        className="look-photo"
                        src={look.image}
                        alt={`${look.creator} wearing ${look.items
                          .map(
                            (i) =>
                              data.products.find((p) => p.id === i.productId)
                                ?.name,
                          )
                          .filter(Boolean)
                          .join(", ")}`}
                        loading={index === 0 ? "eager" : "lazy"}
                      />
                      {look.items.map((item) => {
                        const p = data.products.find(
                          (p) => p.id === item.productId,
                        );
                        return (
                          p && (
                            <button
                              key={p.id}
                              className="product-marker"
                              style={{
                                left: item.x * 100 + "%",
                                top: item.y * 100 + "%",
                              }}
                              aria-label={"Shop " + p.name}
                              onClick={() =>
                                go(`/look/${look.id}?piece=${p.id}`)
                              }
                            >
                              <span />
                              <span className="marker-label">
                                {p.name} · {money(p.price)}
                              </span>
                            </button>
                          )
                        );
                      })}
                    </div>
                    <div className="look-shade" />
                    <div className="feed-actions">
                      <IconButton
                        label="Like look"
                        pressed={data.liked.includes(look.id)}
                        className={
                          data.liked.includes(look.id) ? "is-liked" : ""
                        }
                        onClick={() =>
                          void send(socialAction("liked", look.id))
                        }
                      >
                        <Heart />
                      </IconButton>
                      <IconButton
                        label="Save look"
                        pressed={data.saved.includes(look.id)}
                        className={
                          data.saved.includes(look.id) ? "is-saved" : ""
                        }
                        onClick={() =>
                          void send(socialAction("saved", look.id))
                        }
                      >
                        <Bookmark />
                      </IconButton>
                    </div>
                    <div className="look-footer">
                      <div className="creator-strip">
                        <button
                          className="creator-profile-link"
                          aria-label={"View " + look.creator + "’s profile"}
                          onClick={() => go("/creators/" + look.creatorId)}
                        >
                          <Avatar look={look} />
                          <span>
                            <b>{look.creator}</b>
                            <span>
                              {look.city} ·{" "}
                              {look.originalId
                                ? "Reposted by " + look.postedBy
                                : look.style}
                            </span>
                          </span>
                        </button>
                        <button
                          className="follow-button"
                          aria-label={"Follow " + look.creator}
                          aria-pressed={data.following.includes(look.creatorId)}
                          onClick={() =>
                            void send(socialAction("following", look.creatorId))
                          }
                        >
                          {data.following.includes(look.creatorId)
                            ? "Following"
                            : "Follow"}
                        </button>
                      </div>
                      <button
                        className="primary fit-cta"
                        onClick={() => go("/look/" + look.id)}
                      >
                        Get this fit <span>·</span> {money(look.total)}
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <Empty
                  title="Find your people"
                  detail="Follow a creator from For you to see their outfits here."
                  action="Explore creators"
                />
              )}
            </div>
            {looks.length > 1 && (
              <div className="feed-dots">
                {looks.map((l, i) => (
                  <button
                    key={l.id}
                    aria-label={"Show " + l.creator + "’s look"}
                    aria-current={current === i ? "true" : undefined}
                    onClick={() =>
                      ref.current?.scrollTo({
                        top: i * ref.current.clientHeight,
                        behavior: "smooth",
                      })
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
        {selected && (
          <aside className="fit-sidebar" aria-label="Current look details">
            <div className="eyebrow">
              <span className="status-dot" />
              STYLE, EVERYWHERE
            </div>
            <h2>
              Good style.
              <br />
              <em>Great fynds.</em>
            </h2>
            <p className="muted">
              Individual style. Looks you love. Discover the pieces that make a
              look yours, from independent sellers.
            </p>
            <button className="editorial-fynd" onClick={() => go("/find")}>
              <ScanLine size={20} />
              Fynd a look from a photo
              <ArrowUpRight size={20} />
            </button>
            <div className="fit-sidebar-look">
              <span className="eyebrow">
                ON {selected.creator.toUpperCase()}
              </span>
              <h3>{selected.title}</h3>
              <div className="fit-mini-list">
                {selected.items.map((i) => {
                  const p = data.products.find((p) => p.id === i.productId);
                  return (
                    p && (
                      <button
                        key={p.id}
                        onClick={() =>
                          go("/look/" + selected.id + "?piece=" + p.id)
                        }
                      >
                        <img src={p.image} alt="" />
                        <span>
                          {p.name}
                          <small>{p.colour}</small>
                        </span>
                        <b>{money(p.price)}</b>
                        <ArrowUpRight size={17} />
                      </button>
                    )
                  );
                })}
              </div>
            </div>
            <div className="edit-pagination">
              <span>
                THE LOOKBOOK <b>{String(current + 1).padStart(2, "0")}</b> /{" "}
                {String(looks.length).padStart(2, "0")}
              </span>
              <div>
                <IconButton
                  label="Previous look"
                  disabled={current === 0}
                  onClick={() =>
                    ref.current?.scrollTo({
                      top: (current - 1) * ref.current.clientHeight,
                      behavior: "smooth",
                    })
                  }
                >
                  <ArrowLeft size={19} />
                </IconButton>
                <IconButton
                  label="Next look"
                  disabled={current >= looks.length - 1}
                  onClick={() =>
                    ref.current?.scrollTo({
                      top: (current + 1) * ref.current.clientHeight,
                      behavior: "smooth",
                    })
                  }
                >
                  <ArrowRight size={19} />
                </IconButton>
              </div>
            </div>
            <p className="small-note">
              Curated looks. Independent sellers. Your point of view.
              <br />
              Local demo · fictional inventory and prices.
            </p>
          </aside>
        )}
      </div>
    </>
  );
}
export function Explore({
  query,
  saved = false,
}: {
  query: { get: (key: string) => string | null };
  saved?: boolean;
}) {
  const { money, currency } = useMarket();
  const { data, send, go } = useApp(),
    router = useRouter();
  const [filter, setFilter] = useState(false);
  const [organiseLookId, setOrganiseLookId] = useState<string | null>(null);
  const q = query.get("q") || "",
    cat = query.get("cat") || "All",
    size = query.get("size") || "",
    budget = query.get("budget") || "",
    stock = query.get("stock") === "yes",
    collectionId = saved ? query.get("collection") || "" : "";
  const collection = data.collections.find((item) => item.id === collectionId);
  const scroller = useRef<HTMLDivElement>(null);
  const update = (values: Record<string, string>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({
      q,
      cat,
      size,
      budget,
      stock: stock ? "yes" : "",
      collection: collectionId,
      ...values,
    }))
      if (v && v !== "All") params.set(k, v);
    router.replace(
      (saved ? "/saved" : "/explore") +
        (params.size ? "?" + params.toString() : ""),
      { scroll: false },
    );
  };
  useEffect(() => {
    const el = scroller.current;
    const key = "scroll:" + (saved ? "saved:" + collectionId : "explore");
    if (el) el.scrollTop = Number(sessionStorage.getItem(key) || 0);
    return () => {
      if (el) sessionStorage.setItem(key, String(el.scrollTop));
    };
  }, [saved, collectionId]);
  const looks = [...data.looks]
    .sort((a, b) => {
      const order = [
        "look-2",
        "look-3",
        "look-4",
        "look-5",
        "look-6",
        "look-1",
      ];
      return order.indexOf(a.id) - order.indexOf(b.id);
    })
    .filter(
      (l) =>
        (!saved || data.saved.includes(l.id)) &&
        (!collectionId || !!collection?.lookIds.includes(l.id)) &&
        (cat === "All" || l.style === cat) &&
        q
          .toLowerCase()
          .split(/\s+/)
          .every((s) =>
            (l.tags + " " + l.creator + " " + l.city).toLowerCase().includes(s),
          ) &&
        (!budget || l.total <= Number(budget) * 100) &&
        (!size ||
          l.items.some((i) =>
            data.products
              .find((p) => p.id === i.productId)
              ?.variants.some((v) =>
                v.size.toLowerCase().includes(size.toLowerCase()),
              ),
          )) &&
        (!stock ||
          l.items.every((i) => {
            const p = data.products.find((p) => p.id === i.productId);
            return p && available(p) > 0;
          })),
    );
  return (
    <>
      <Header title={saved ? "Saved" : "Explore"} />
      <p className="collection-intro">
        {saved
          ? "Your taste, all in one place. Come back to the looks you love."
          : "A little inspiration. A whole new way to wear it."}
      </p>
      {saved && (
        <SavedCollections
          selectedId={collectionId}
          onSelect={(id) => update({ collection: id })}
          organiseLookId={organiseLookId}
          onCloseOrganise={() => setOrganiseLookId(null)}
        />
      )}
      {!saved && (
        <div className="explore-controls">
          <SearchBox value={q} onChange={(value) => update({ q: value })} />
          <div className="category-row">
            {categories.map((c) => (
              <button
                key={c}
                className="chip"
                aria-pressed={c === cat}
                onClick={() => update({ cat: c })}
              >
                {c}
              </button>
            ))}
            <IconButton
              label="Size, budget and availability filters"
              onClick={() => setFilter(true)}
              className={size || budget || stock ? "filter-active" : ""}
            >
              <SlidersHorizontal size={19} />
            </IconButton>
          </div>
          {(size || budget || stock || q) && (
            <div className="filter-summary">
              <span>
                {looks.length} looks
                {budget ? " · under " + money(Number(budget) * 100) : ""}
                {size ? " · " + size : ""}
              </span>
              <button
                onClick={() =>
                  update({ q: "", cat: "All", size: "", budget: "", stock: "" })
                }
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      )}
      <div className="page-scroll explore-scroll" ref={scroller}>
        {looks.length ? (
          <>
            <div className="explore-grid">
              {looks.map((look, i) => (
                <article className="look-tile" key={look.id}>
                  <button
                    className="tile-open"
                    aria-label={"Open " + look.creator + "’s look"}
                    onClick={() => go("/look/" + look.id)}
                  >
                    <img
                      src={look.image}
                      alt={look.creator + " · " + look.title}
                      loading={i < 2 ? "eager" : "lazy"}
                    />
                    <div className="tile-caption">
                      <span className="tile-category">
                        {look.style} · {look.city}
                      </span>
                      <strong>{look.title}</strong>
                      <span>
                        {look.creator} <b>{money(look.total)}</b>{" "}
                        <ArrowUpRight size={17} />
                      </span>
                    </div>
                  </button>
                  <IconButton
                    label={"Save " + look.creator + "’s look"}
                    pressed={data.saved.includes(look.id)}
                    className={data.saved.includes(look.id) ? "is-saved" : ""}
                    onClick={() => void send(socialAction("saved", look.id))}
                  >
                    <Bookmark size={23} />
                  </IconButton>
                  {saved && (
                    <IconButton
                      label={"Organise " + look.creator + "’s look"}
                      className="organise-look"
                      onClick={() => setOrganiseLookId(look.id)}
                    >
                      <FolderPlus size={19} />
                    </IconButton>
                  )}
                </article>
              ))}
            </div>
            {q && (
              <button
                className="secondary save-search"
                onClick={() =>
                  void send({ action: "social", kind: "search", targetId: q })
                }
              >
                <Bell size={17} />
                Save this search & restock alerts
              </button>
            )}
          </>
        ) : (
          <Empty
            title={
              collectionId
                ? collection
                  ? "Make room for inspiration"
                  : "Collection unavailable"
                : saved
                  ? "Your next great fynd starts here"
                  : "No looks just yet"
            }
            detail={
              collectionId
                ? collection
                  ? "Use Add looks to choose from your saved outfits."
                  : "This private collection is unavailable for this account."
                : saved
                  ? "Tap the bookmark on any look to keep it here."
                  : "Try a different style, size or budget."
            }
          />
        )}
        <div className="explore-end">
          <span>Made for your kind of style.</span>
          <img src="/brand/icon.svg" alt="" />
        </div>
      </div>
      {filter && (
        <Modal title="Make it your fit" onClose={() => setFilter(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              update({
                size: String(f.get("size") || ""),
                budget: f.get("budget")
                  ? String(Number(f.get("budget")) / 100)
                  : "",
                stock: f.get("stock") ? "yes" : "",
              });
              setFilter(false);
            }}
          >
            <Field label="Size">
              <input
                name="size"
                placeholder="M, W34 or EU 45"
                defaultValue={size}
              />
            </Field>
            <Field label={`Maximum look budget (${currency})`}>
              <MoneyInput
                name="budget"
                defaultMinor={budget ? Number(budget) * 100 : undefined}
                placeholder="Any budget"
              />
            </Field>
            <label className="native-check">
              <input name="stock" type="checkbox" defaultChecked={stock} />
              Only in-stock looks
            </label>
            <Primary type="submit">Show my fynds</Primary>
          </form>
        </Modal>
      )}
    </>
  );
}
type Selection = { included: boolean; productId: string; variantId: string };
export function ShopLook({
  id,
  single,
}: {
  id: string;
  single: string | null;
}) {
  const { money } = useMarket();
  const { data, go, send, notify } = useApp();
  const look = data.looks.find((l) => l.id === id);
  const [selections, setSelections] = useState<Selection[]>(
      () =>
        look?.items.map((i) => ({
          included: !single || single === i.productId,
          productId: i.productId,
          variantId: "",
        })) || [],
    ),
    [error, setError] = useState(""),
    [full, setFull] = useState(false),
    [repost, setRepost] = useState(false),
    [alternatives, setAlternatives] = useState<number | null>(null);
  const update = (index: number, patch: Partial<Selection>) =>
    setSelections((s) =>
      s.map((i, j) => (j === index ? { ...i, ...patch } : i)),
    );
  if (!look)
    return (
      <>
        <Header title="Look unavailable" back />
        <Empty
          title="This look has moved on"
          detail="Explore more looks from independent creators."
        />
      </>
    );
  const products = selections.map((s) =>
    data.products.find((p) => p.id === s.productId),
  );
  const selected = selections.filter((s) => s.included);
  const sum = selections.reduce(
    (n, s, i) => n + (s.included ? products[i]?.price || 0 : 0),
    0,
  );
  const shipping = deliveryQuote(
    products.filter((p, i) => p && selections[i].included) as Product[],
    data.user?.city || "",
  );
  const add = async () => {
    if (!selected.length) {
      setError("Choose at least one piece.");
      return;
    }
    const missing = selections.findIndex((s) => s.included && !s.variantId);
    if (missing >= 0) {
      setError("Choose a size for " + products[missing]?.name + ".");
      document
        .getElementById("piece-row-" + missing)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    const result = await send({
      action: "addBag",
      items: selected.map((s) => ({
        variantId: s.variantId,
        quantity: 1,
        lookId: look.id,
      })),
    });
    if (result) go("/bag");
  };
  return (
    <>
      <Header title="Shop the look" back />
      <div className="page-scroll shop-scroll">
        <button
          className="shop-reference"
          aria-label="See full outfit"
          onClick={() => setFull(true)}
        >
          <img src={look.image} alt={look.creator + "’s full look"} />
          <span>
            <ScanLine size={18} />
            See the look
          </span>
        </button>
        <div className="look-attribution">
          <button
            className="text-button"
            onClick={() => go("/creators/" + look.creatorId)}
          >
            Original by{" "}
            {data.creators.find((profile) => profile.id === look.creatorId)
              ?.name || look.creator}
            <ArrowUpRight size={13} />
          </button>
          {look.originalId && (
            <button
              className="text-button"
              onClick={() => go("/creators/" + look.postedById)}
            >
              Reposted by {look.postedBy}
            </button>
          )}
          {look.creatorId !== data.user?.id && (
            <button className="text-button" onClick={() => setRepost(true)}>
              <Repeat2 size={14} />
              Repost this look
            </button>
          )}
        </div>
        {look.repostCaption && (
          <p className="look-repost-caption">{look.repostCaption}</p>
        )}
        <div className="shop-intro">
          <span>Make the look your own.</span>
          <button
            onClick={() =>
              setSelections((s) =>
                s.map((i) => ({ ...i, included: !s.every((x) => x.included) })),
              )
            }
          >
            {selections.every((s) => s.included) ? "Clear all" : "Select all"}
          </button>
        </div>
        <div className="shop-pieces">
          {selections.map((s, i) => {
            const p = products[i];
            if (!p) return null;
            const vendor = data.vendors.find((v) => v.id === p.vendorId);
            return (
              <article
                id={"piece-row-" + i}
                className={
                  "shop-piece " +
                  (!s.included ? "excluded" : "") +
                  " " +
                  (error && s.included && !s.variantId ? "needs-size" : "")
                }
                key={i}
              >
                <button
                  className="product-thumb"
                  aria-label={(s.included ? "Remove " : "Include ") + p.name}
                  aria-pressed={s.included}
                  onClick={() => update(i, { included: !s.included })}
                >
                  <img src={p.image} alt={p.name} />
                  <span className="selection-tick">
                    {s.included ? <Check size={15} /> : <Plus size={15} />}
                  </span>
                </button>
                <div className="piece-details">
                  <div className="piece-heading">
                    <h2>{p.name}</h2>
                    <b>{money(p.price)}</b>
                  </div>
                  <p className="piece-meta">
                    {p.colour} <span>·</span>{" "}
                    {available(p) > 0 ? "In stock" : "Unavailable"}
                  </p>
                  {s.included && (
                    <div
                      className="size-options"
                      aria-label={"Size for " + p.name}
                    >
                      {p.variants.map((v) => (
                        <button
                          key={v.id}
                          disabled={v.stock - v.reserved < 1}
                          aria-label={p.name + " " + v.size}
                          aria-pressed={s.variantId === v.id}
                          onClick={() => {
                            update(i, { variantId: v.id });
                            setError("");
                          }}
                        >
                          {v.size}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="vendor-inline">
                    <span>
                      {vendor?.name} · {p.city}
                    </span>
                    <button onClick={() => setAlternatives(i)}>
                      Alternatives
                      <ChevronRight size={13} />
                    </button>
                  </div>
                  <details className="size-chart">
                    <summary>Size chart · {p.sizeSystem}</summary>
                    <p>{p.chart}</p>
                    {data.user?.measurements && (
                      <p>
                        Your saved measurements: {data.user.measurements}.
                        Compare these with the garment chart and confirm a size.
                      </p>
                    )}
                  </details>
                </div>
              </article>
            );
          })}
        </div>
        <p className="source-note">
          Product images are supplied demo references. Confirm actual product
          and size-label evidence before dispatch.
        </p>
        <div className="delivery-preview">
          <Truck size={18} />
          <div>
            <b>One basket, all your pieces.</b>
            <span>
              {data.user?.city ? (
                <>
                  Consolidated delivery to {data.user.city} from{" "}
                  {money(shipping)}. Final availability and quote at review.
                </>
              ) : (
                "Choose your country and delivery address at checkout."
              )}
            </span>
          </div>
        </div>
      </div>
      <section className="purchase-footer">
        <div className="total-row">
          <span>
            {selected.length} {selected.length === 1 ? "piece" : "pieces"}
          </span>
          <b data-testid="shop-subtotal">{money(sum)}</b>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Primary onClick={() => void add()} disabled={!selected.length}>
          <ShoppingBag size={23} />
          Add to bag
        </Primary>
      </section>
      {repost && <RepostEditor look={look} onClose={() => setRepost(false)} />}
      {full && (
        <Modal title={look.creator + "’s look"} onClose={() => setFull(false)}>
          <img className="full-look" src={look.image} alt={look.title} />
          <button
            className="text-button"
            onClick={() =>
              void send({
                action: "ticket",
                type: "Report look",
                targetId: look.id,
                reason: "Please review this look for policy compliance.",
              })
            }
          >
            <Flag size={16} />
            Report this look
          </button>
        </Modal>
      )}
      {alternatives !== null && (
        <Modal title="Fynd your version" onClose={() => setAlternatives(null)}>
          <p className="muted">
            Compare actual sizes, seller and delivered cost. Similar pieces are
            labelled.
          </p>
          <div className="alternatives">
            {data.products
              .filter((p) => p.category === products[alternatives]?.category)
              .map((p) => {
                const exact = p.identity === products[alternatives]?.identity;
                return (
                  <button
                    key={p.id}
                    className={
                      "alternative " +
                      (selections[alternatives].productId === p.id
                        ? "chosen"
                        : "")
                    }
                    onClick={() => {
                      update(alternatives, {
                        productId: p.id,
                        variantId: "",
                        included: true,
                      });
                      setAlternatives(null);
                      notify(
                        "Vendor changed. Choose your size for this piece.",
                      );
                    }}
                  >
                    <img src={p.image} alt={p.name} />
                    <div>
                      <Status>
                        {exact ? "Same demo catalogue item" : "Similar"}
                      </Status>
                      <b>{p.name}</b>
                      <span>
                        {data.vendors.find((v) => v.id === p.vendorId)?.name} ·{" "}
                        {p.city}
                      </span>
                      <span>
                        {money(p.price)} +{" "}
                        {money(deliveryQuote([p], data.user?.city || ""))}{" "}
                        delivery
                      </span>
                      <small>
                        {available(p)} units · {p.prepHours}h preparation
                      </small>
                    </div>
                    <ChevronRight size={18} />
                  </button>
                );
              })}
          </div>
        </Modal>
      )}
    </>
  );
}
export function Bag({ review }: { review: boolean }) {
  const market = useMarket();
  const { money, country: marketCountry } = market;
  const { data, send, go } = useApp();
  const defaultAddress = data.addresses.find((value) => value.isDefault);
  const initialSavedAddress = useRef(defaultAddress);
  const [selectedAddress, setSelectedAddress] =
    useState<DeliveryAddress | null>(defaultAddress || null);
  const [savingAddress, setSavingAddress] = useState(false);
  const currentAddress = data.addresses.find(
    (value) => value.id === selectedAddress?.id,
  );
  const staleAddress =
    !!selectedAddress &&
    (!currentAddress || currentAddress.version !== selectedAddress.version);
  const [city, setCity] = useState<City>(
      defaultAddress?.city || data.user?.city || "",
    ),
    [deliveryCountry, setDeliveryCountry] = useState(
      defaultAddress?.country || data.user?.country || marketCountry,
    ),
    [mode, setMode] = useState("consolidated"),
    [address, setAddress] = useState(
      defaultAddress ? deliveryAddressText(defaultAddress) : "",
    ),
    [negotiation, setNegotiation] = useState<{
      before: number;
      after: number;
      savings: number;
      sharing: string;
    } | null>(null);
  const bag = data.bag,
    subtotal = bag.reduce(
      (n, b) => n + (b.negotiatedPrice ?? b.price) * b.quantity,
      0,
    ),
    delivery = deliveryQuote(
      bag.map((b) => b.product),
      city,
      mode,
    ),
    crossBorder = bag.some(
      (item) => (item.product.country || "NG") !== deliveryCountry,
    ),
    changed = bag.filter(
      (b) => b.price !== b.product.price || b.version !== b.product.version,
    );
  const nativeBilling =
    market.currency !== accountingCurrency && !data.serviceFlags?.payments;
  const pricing = useCheckoutQuote({
    bag,
    country: deliveryCountry,
    city,
    deliveryMode: mode,
    currency: market.currency,
    savedAddressId: selectedAddress?.id,
    addressVersion: selectedAddress?.version,
    addressText: address,
  });
  const quote = nativeBilling ? pricing.quote : null;
  const invoiceMoney = (amount: number) =>
    quote
      ? formatMoney(amount, quote.currency, market.locale)
      : data.serviceFlags?.payments
        ? market.sourceMoney(amount)
        : money(amount);
  useEffect(() => {
    if (!initialSavedAddress.current)
      setAddress(
        localStorage.getItem("outfynd-address-" + data.user?.id) || "",
      );
  }, [data.user?.id]);
  function chooseAddress(value: DeliveryAddress | null) {
    setSelectedAddress(value);
    setAddress(value ? deliveryAddressText(value) : "");
    if (value) {
      setDeliveryCountry(value.country);
      setCity(value.city);
    }
  }
  const checkout = async () => {
    if (
      address.trim().length < 3 ||
      market.changing ||
      !market.ready ||
      staleAddress ||
      (nativeBilling && !quote)
    )
      return;
    if (!selectedAddress)
      localStorage.setItem("outfynd-address-" + data.user?.id, address);
    const fingerprint =
      bag
        .map(
          (b) =>
            b.id +
            ":" +
            b.variantId +
            ":" +
            b.quantity +
            ":" +
            b.version +
            ":" +
            b.negotiatedPrice,
        )
        .join("|") +
      city +
      deliveryCountry +
      mode +
      market.currency +
      (selectedAddress
        ? selectedAddress.id + ":" + selectedAddress.version
        : address);
    const stored = sessionStorage.getItem("checkout-fingerprint");
    let key = sessionStorage.getItem("checkout-key");
    if (stored !== fingerprint || !key) {
      key = crypto.randomUUID();
      sessionStorage.setItem("checkout-key", key);
      sessionStorage.setItem("checkout-fingerprint", fingerprint);
    }
    const result = await send({
      action: "checkout",
      key,
      city,
      country: deliveryCountry,
      address: selectedAddress ? "Saved delivery address" : address,
      ...(selectedAddress
        ? {
            savedAddressId: selectedAddress.id,
            addressVersion: selectedAddress.version,
          }
        : {}),
      deliveryMode: mode as "consolidated" | "split" | "station",
      ...(quote ? { billingCurrency: quote.currency, quoteId: quote.id } : {}),
    });
    if (result?.id) go("/orders/" + result.id);
  };
  return (
    <>
      <Header title={review ? "Review order" : "My bag"} back bag={false} />
      <div className="page-scroll bag-scroll">
        {!bag.length ? (
          <Empty
            title="Room for your next fynd"
            detail="Choose a look, pick your pieces and confirm your sizes."
          />
        ) : (
          <>
            <div className="bag-items">
              {bag.map((b) => (
                <article className="bag-item" key={b.id}>
                  <img src={b.product.image} alt={b.product.name} />
                  <div>
                    <div className="piece-heading">
                      <h2>{b.product.name}</h2>
                      <b>
                        {money((b.negotiatedPrice ?? b.price) * b.quantity)}
                      </b>
                    </div>
                    <p className="piece-meta">
                      {b.product.colour} ·{" "}
                      {
                        data.vendors.find((v) => v.id === b.product.vendorId)
                          ?.name
                      }
                    </p>
                    <label className="bag-size-label">
                      Size
                      <select
                        aria-label={"Size for " + b.product.name}
                        value={b.variantId}
                        onChange={(e) =>
                          void send({
                            action: "updateBag",
                            id: b.id,
                            variantId: e.target.value,
                            quantity: b.quantity,
                          })
                        }
                      >
                        {b.product.variants.map((v) => (
                          <option
                            key={v.id}
                            value={v.id}
                            disabled={v.stock - v.reserved < b.quantity}
                          >
                            {v.size}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="quantity-row">
                      <div className="quantity-control">
                        <button
                          aria-label={
                            "Decrease " + b.product.name + " quantity"
                          }
                          onClick={() =>
                            void send({
                              action: "updateBag",
                              id: b.id,
                              quantity: b.quantity - 1,
                            })
                          }
                        >
                          <Minus size={14} />
                        </button>
                        <span>{b.quantity}</span>
                        <button
                          aria-label={
                            "Increase " + b.product.name + " quantity"
                          }
                          onClick={() =>
                            void send({
                              action: "updateBag",
                              id: b.id,
                              quantity: b.quantity + 1,
                            })
                          }
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <button
                        className="text-button"
                        onClick={() =>
                          void send({
                            action: "updateBag",
                            id: b.id,
                            quantity: 0,
                          })
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {changed.length > 0 && (
              <div className="change-alert" role="alert">
                <b>Review updated prices</b>
                {changed.map((b) => (
                  <p key={b.id}>
                    {b.product.name}: {money(b.price)} →{" "}
                    {money(b.product.price)}
                  </p>
                ))}
                <button
                  className="secondary"
                  onClick={() => void send({ action: "approveBag" })}
                >
                  Approve these changes
                </button>
              </div>
            )}
            {review ? (
              <form
                id="order-review"
                className="review-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void checkout();
                }}
              >
                <h2>Your delivery</h2>
                <PriceNote total={subtotal + delivery} />
                {crossBorder && (
                  <p className="delivery-unavailable" role="status">
                    A cross-border delivery quote is required for these
                    listings. Choose sellers in your delivery country;
                    international checkout is not available for this basket yet.
                  </p>
                )}
                {data.addresses.length > 0 && (
                  <Field label="Saved delivery address">
                    <select
                      value={selectedAddress?.id || ""}
                      onChange={(event) =>
                        chooseAddress(
                          data.addresses.find(
                            (value) => value.id === event.target.value,
                          ) || null,
                        )
                      }
                    >
                      <option value="">Enter a different address</option>
                      {selectedAddress && !currentAddress && (
                        <option value={selectedAddress.id}>
                          Removed address
                        </option>
                      )}
                      {data.addresses.map((value) => (
                        <option value={value.id} key={value.id}>
                          {value.label} · {value.city}
                          {value.isDefault ? " · Default" : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {selectedAddress ? (
                  <div className="checkout-address">
                    <AddressDetails address={selectedAddress} />
                    {staleAddress && (
                      <p role="alert">
                        {currentAddress
                          ? "This saved address changed. Load its latest details to continue."
                          : "This saved address was removed. Choose another address to continue."}
                      </p>
                    )}
                    <div className="inline-links">
                      {staleAddress && currentAddress && (
                        <button
                          type="button"
                          onClick={() => chooseAddress(currentAddress)}
                        >
                          Use updated address
                        </button>
                      )}
                      <button type="button" onClick={() => chooseAddress(null)}>
                        Enter a different address
                      </button>
                      <button type="button" onClick={() => go("/addresses")}>
                        Manage addresses
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <LocationFields
                      country={deliveryCountry}
                      city={city}
                      onCountryChange={(value) => {
                        setDeliveryCountry(value);
                        setCity("");
                      }}
                      onCityChange={setCity}
                    />
                    <Field
                      label={
                        mode === "station"
                          ? "Pickup station / recipient reference"
                          : "Delivery address"
                      }
                    >
                      <textarea
                        required
                        minLength={3}
                        maxLength={500}
                        value={address}
                        placeholder="Address lines and delivery instructions"
                        autoComplete="street-address"
                        onChange={(e) => setAddress(e.target.value)}
                      />
                    </Field>
                    <button
                      type="button"
                      className="text-button address-save-link"
                      onClick={() => setSavingAddress(true)}
                    >
                      Save an address for next time
                      <Plus size={16} />
                    </button>
                  </>
                )}
                <fieldset className="delivery-options">
                  <legend>Choose how it arrives</legend>
                  {[
                    {
                      id: "consolidated",
                      name: "Together, in one delivery",
                      detail:
                        "Multi-pickup route · 2–4 days in city; 3–5 days across cities",
                    },
                    {
                      id: "split",
                      name: "Split delivery",
                      detail: "Each seller dispatches separately",
                    },
                    {
                      id: "station",
                      name: "Pickup station",
                      detail:
                        "Demo collection point · confirmed during fulfilment",
                    },
                  ].map((o) => (
                    <label key={o.id}>
                      <input
                        type="radio"
                        name="delivery"
                        value={o.id}
                        checked={mode === o.id}
                        onChange={() => setMode(o.id)}
                      />
                      <span>
                        <b>{o.name}</b>
                        <small>{o.detail}</small>
                      </span>
                      <b>
                        {money(
                          deliveryQuote(
                            bag.map((b) => b.product),
                            city,
                            o.id,
                          ),
                        )}
                      </b>
                    </label>
                  ))}
                </fieldset>
                {nativeBilling && (
                  <section
                    className="checkout-quote"
                    aria-label="Confirmed checkout currency"
                  >
                    <span className="eyebrow">YOUR CHECKOUT CURRENCY</span>
                    <h2>Make it {market.currency}.</h2>
                    <p>
                      Confirm a five-minute demo total before placing your
                      order. No money moves.
                    </p>
                    {quote ? (
                      <p role="status">
                        <b>
                          {quote.currency}{" "}
                          {formatMoney(
                            quote.total,
                            quote.currency,
                            market.locale,
                          )}
                        </b>{" "}
                        confirmed until {market.localDate(quote.expiresAt)}.{" "}
                        Reference rate dated {quote.rateDate}. Original listing
                        total: {accountingCurrency}{" "}
                        {market.sourceMoney(quote.sourceTotal)}.
                      </p>
                    ) : (
                      <p role="status">
                        {pricing.expired
                          ? "Your total expired. Confirm a fresh total to continue."
                          : "Your total will be calculated by outfynd for this bag and delivery."}
                      </p>
                    )}
                    {pricing.error && <p role="alert">{pricing.error}</p>}
                    <button
                      type="button"
                      className="secondary"
                      disabled={
                        pricing.pending ||
                        staleAddress ||
                        changed.length > 0 ||
                        crossBorder ||
                        !city.trim() ||
                        market.changing
                      }
                      onClick={() => void pricing.refresh()}
                    >
                      {pricing.pending
                        ? "Confirming total…"
                        : `${quote ? "Refresh" : "Confirm"} total in ${market.currency}`}
                    </button>
                  </section>
                )}
                {data.serviceFlags?.payments &&
                  market.currency !== accountingCurrency && (
                    <p className="region-price-note">
                      The connected payment provider bills this order in{" "}
                      {accountingCurrency}. The exact billing total is shown
                      below.
                    </p>
                  )}
                <div className="cost-breakdown">
                  <p>
                    <span>
                      Merchandise · {bag.reduce((n, b) => n + b.quantity, 0)}{" "}
                      pieces
                    </span>
                    <b>{invoiceMoney(quote?.subtotal ?? subtotal)}</b>
                  </p>
                  <p>
                    <span>Delivery</span>
                    <b>{invoiceMoney(quote?.delivery ?? delivery)}</b>
                  </p>
                  <p className="grand-total">
                    <span>
                      {quote
                        ? `Confirmed total · ${quote.currency}`
                        : "Final total"}
                    </span>
                    <b>{invoiceMoney(quote?.total ?? subtotal + delivery)}</b>
                  </p>
                </div>
                <DemoNotice>
                  No money will be charged. Stock is reserved for 15 minutes
                  when you place this demo order.
                </DemoNotice>
              </form>
            ) : (
              <div className="bag-reassurance">
                <ShieldCheck size={22} />
                <div>
                  <b>Your fit. One clear total.</b>
                  <p>
                    Delivery is quoted at review. Each seller confirms your
                    exact variant.
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {bag.length > 0 && (
        <section className="purchase-footer">
          <div className="total-row">
            <span>{review ? "Total with delivery" : "Subtotal"}</span>
            <b data-testid="bag-total">
              {review
                ? invoiceMoney(quote?.total ?? subtotal + delivery)
                : money(subtotal)}
            </b>
          </div>
          {review ? (
            <button
              className="primary"
              type="submit"
              form="order-review"
              disabled={
                changed.length > 0 ||
                crossBorder ||
                !city.trim() ||
                market.changing ||
                !market.ready ||
                staleAddress ||
                (nativeBilling && !quote)
              }
            >
              Place demo order
              <ArrowUpRight size={20} />
            </button>
          ) : (
            <>
              <Primary
                onClick={() => go("/review")}
                disabled={changed.length > 0}
              >
                Review order
                <ArrowUpRight size={20} />
              </Primary>
              <button
                className="negotiate-button"
                onClick={async () => {
                  const r = await send({
                    action: "negotiateBag",
                    accept: false,
                  });
                  if (r?.quote) setNegotiation(r.quote);
                }}
              >
                Negotiate for me
              </button>
            </>
          )}
        </section>
      )}
      {savingAddress && (
        <AddressEditor
          initial={{ country: deliveryCountry, city, address }}
          onClose={() => setSavingAddress(false)}
          onSaved={(saved) => {
            chooseAddress(saved);
            setSavingAddress(false);
          }}
        />
      )}
      {negotiation && (
        <Modal
          title="A better price, for you"
          onClose={() => setNegotiation(null)}
        >
          <p className="muted">One bounded demo round with opted-in sellers.</p>
          <div className="cost-breakdown">
            <p>
              <span>Original merchandise</span>
              <b>{money(negotiation.before)}</b>
            </p>
            <p>
              <span>Revised merchandise</span>
              <b>{money(negotiation.after)}</b>
            </p>
            <p>
              <span>Your actual saving</span>
              <b>{money(negotiation.savings)}</b>
            </p>
          </div>
          <p>{negotiation.sharing}</p>
          <Primary
            onClick={async () => {
              if (await send({ action: "negotiateBag", accept: true }))
                setNegotiation(null);
            }}
          >
            Accept revised prices
          </Primary>
        </Modal>
      )}
    </>
  );
}
