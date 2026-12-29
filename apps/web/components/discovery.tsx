"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  Heart,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { available, type Product, type Look } from "@outfynd/domain";
import { useApp } from "./context";
import { useMarket } from "./market-context";
import { CountryButton, PriceNote } from "./market-provider";
import {
  BagButton,
  Empty,
  Field,
  Header,
  IconButton,
  Modal,
  Primary,
} from "./ui";
import { MoneyInput } from "./regional-inputs";
import { AppMenuButton } from "./app-menu-context";
import FashionCover, { PhotoShoppingStory } from "./fashion-cover";

function publicPieces(products: Product[]) {
  return products.filter(
    (product) => !product.moderation || product.moderation === "approved",
  );
}
export function PieceCard({ product }: { product: Product }) {
  const { data, go } = useApp();
  const { money } = useMarket();
  const vendor = data.vendors.find((value) => value.id === product.vendorId);
  return (
    <article className="catalogue-card">
      <button
        aria-label={`View ${product.name} from ${vendor?.name || "the seller"}`}
        onClick={() => go("/product/" + product.id)}
      >
        <div className="catalogue-photo">
          <img src={product.image} alt={product.name} loading="lazy" />
          {available(product) < 1 && <span>Currently unavailable</span>}
        </div>
        <div className="catalogue-caption">
          <span>
            {product.category} · {product.colour}
          </span>
          <h3>{product.name}</h3>
          <p>{vendor?.name}</p>
          <b>{money(product.price)}</b>
        </div>
      </button>
    </article>
  );
}
function OutfitCard({ look }: { look: Look }) {
  const { data, send, go } = useApp();
  const { money } = useMarket();
  return (
    <article
      className="home-look-card look-slide"
      aria-label={`${look.creator}’s look`}
    >
      <div className="photo-canvas">
        <img
          className="look-photo"
          src={look.image}
          alt={`${look.creator} · ${look.title}`}
          loading="lazy"
        />
        {look.items.map((item) => {
          const product = data.products.find(
            (value) => value.id === item.productId,
          );
          return (
            product && (
              <button
                className="product-marker"
                style={{ left: item.x * 100 + "%", top: item.y * 100 + "%" }}
                aria-label={"Shop " + product.name}
                key={product.id}
                onClick={() => go(`/look/${look.id}?piece=${product.id}`)}
              >
                <span />
                <span className="marker-label">
                  {product.name} · {money(product.price)}
                </span>
              </button>
            )
          );
        })}
        <div className="outfit-social">
          <IconButton
            label="Like look"
            pressed={data.liked.includes(look.id)}
            className={data.liked.includes(look.id) ? "is-liked" : ""}
            onClick={() =>
              void send({ action: "social", kind: "liked", targetId: look.id })
            }
          >
            <Heart size={19} />
          </IconButton>
          <IconButton
            label="Save look"
            pressed={data.saved.includes(look.id)}
            className={data.saved.includes(look.id) ? "is-saved" : ""}
            onClick={() =>
              void send({ action: "social", kind: "saved", targetId: look.id })
            }
          >
            <Bookmark size={19} />
          </IconButton>
        </div>
      </div>
      <div className="look-footer">
        <div className="creator-strip">
          <button
            className="outfit-creator"
            aria-label={`View ${look.creator}’s profile`}
            onClick={() => go("/creators/" + look.creatorId)}
          >
            <b>{look.creator}</b>
            <span>{look.style}</span>
          </button>
          <button
            className="follow-button"
            aria-label={"Follow " + look.creator}
            aria-pressed={data.following.includes(look.creatorId)}
            onClick={() =>
              void send({
                action: "social",
                kind: "following",
                targetId: look.creatorId,
              })
            }
          >
            {data.following.includes(look.creatorId) ? "Following" : "Follow"}
          </button>
        </div>
        <h3>{look.title}</h3>
        <button className="fit-cta" onClick={() => go("/look/" + look.id)}>
          Get this fit <span>·</span> {money(look.total)}
          <ArrowUpRight size={16} />
        </button>
      </div>
    </article>
  );
}
export function HomeHub() {
  const { data, go } = useApp();
  const [search, setSearch] = useState("");
  const products = publicPieces(data.products);
  const featured = products
    .filter((product) => available(product) > 0)
    .slice(0, 4);
  const categories = [
    ...new Set(products.map((product) => product.category)),
  ].slice(0, 6);
  return (
    <>
      <header className="hub-header">
        <div>
          <AppMenuButton />
          <CountryButton compact />
        </div>
        <button
          className="hub-wordmark"
          aria-label="outfynd home"
          onClick={() => go("/")}
        >
          <img src="/brand/wordmark.svg?v=2" alt="outfynd" />
        </button>
        <div>
          <IconButton label="Saved" onClick={() => go("/saved")}>
            <Bookmark size={20} />
          </IconButton>
          <BagButton />
        </div>
      </header>
      <div className="page-scroll home-hub runway-home">
        <FashionCover />
        <div className="runway-ribbon" aria-hidden="true">
          <span>SEE IT.</span>
          <i>✳</i>
          <span>FYND IT.</span>
          <i>✳</i>
          <span>WEAR IT.</span>
          <i>✳</i>
          <span>MAKE IT YOURS.</span>
          <i>✳</i>
          <span>SEE IT.</span>
        </div>
        <section
          className="home-discovery-tools"
          id="home-discovery"
          aria-labelledby="home-search-title"
        >
          <div>
            <span className="eyebrow">A WORLD OF INDIVIDUAL STYLE</span>
            <h2 id="home-search-title">
              Your taste.
              <br />
              <span>Your terms.</span>
            </h2>
          </div>
          <div className="home-search-wrap">
            <p>Know what you’re looking for? Make your move.</p>
            <form
              className="hub-search"
              onSubmit={(event) => {
                event.preventDefault();
                go(
                  "/shop" +
                    (search.trim()
                      ? "?q=" + encodeURIComponent(search.trim())
                      : ""),
                );
              }}
            >
              <Search size={21} aria-hidden="true" />
              <input
                aria-label="Search pieces, colours or sellers"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search pieces, colours or sellers"
                type="search"
              />
              <button type="submit" aria-label="Search pieces">
                <ArrowRight size={21} />
              </button>
            </form>
          </div>
        </section>
        <section
          className="hub-section hub-categories"
          aria-labelledby="categories-title"
        >
          <div className="hub-section-heading">
            <h2 id="categories-title">Follow your instinct.</h2>
            <button onClick={() => go("/shop")}>
              Shop everything
              <ArrowUpRight size={16} />
            </button>
          </div>
          <div className="category-tiles">
            {categories.map((category) => {
              const product = products.find(
                (value) => value.category === category,
              )!;
              return (
                <button
                  key={category}
                  onClick={() =>
                    go("/shop?category=" + encodeURIComponent(category))
                  }
                >
                  <img src={product.image} alt="" loading="lazy" />
                  <span>{category}</span>
                  <ArrowUpRight size={15} />
                </button>
              );
            })}
          </div>
        </section>
        <section className="hub-section" aria-labelledby="pieces-title">
          <div className="hub-section-heading">
            <div>
              <span className="eyebrow">THE PIECES THAT MAKE IT PERSONAL</span>
              <h2 id="pieces-title">
                Good pieces.
                <br />
                <em>Great possibilities.</em>
              </h2>
            </div>
            <button onClick={() => go("/shop")}>
              View all pieces
              <ArrowUpRight size={16} />
            </button>
          </div>
          <div className="hub-piece-grid">
            {featured.map((product) => (
              <PieceCard key={product.id} product={product} />
            ))}
          </div>
          {!featured.length && (
            <Empty
              title="New pieces are on their way"
              detail="Explore looks or return when sellers add available stock."
            />
          )}
        </section>
        <PhotoShoppingStory />
        <section className="hub-section" aria-labelledby="outfits-title">
          <div className="hub-section-heading">
            <div>
              <span className="eyebrow">GOOD LOOKS, WORTH A CLOSER LOOK</span>
              <h2 id="outfits-title">
                Good style
                <br />
                <em>is contagious.</em>
              </h2>
            </div>
            <button onClick={() => go("/explore")}>
              Discover outfits
              <ArrowUpRight size={16} />
            </button>
          </div>
          <div className="hub-outfit-grid">
            {data.looks.slice(0, 6).map((look) => (
              <OutfitCard key={look.id} look={look} />
            ))}
          </div>
          {!data.looks.length && (
            <Empty
              title="Your next inspiration is on its way"
              detail="Browse individual pieces while creators prepare their next looks."
            />
          )}
        </section>
        <section className="hub-bottom-note runway-signoff">
          <span>INDEPENDENT SELLERS. INDIVIDUAL STYLE.</span>
          <p>
            Your next
            <br />
            <em>“where’s that from?”</em>
          </p>
          <button onClick={() => go("/find")}>
            Start with a photo
            <ArrowUpRight size={17} />
          </button>
        </section>
      </div>
    </>
  );
}

export function Catalogue({
  query,
}: {
  query: { get: (key: string) => string | null };
}) {
  const { data, go } = useApp();
  const market = useMarket();
  const router = useRouter();
  const [filters, setFilters] = useState(false);
  const q = query.get("q") || "",
    category = query.get("category") || "All",
    size = query.get("size") || "",
    sort = query.get("sort") || "featured",
    stock = query.get("stock") === "yes";
  const rawMax = Number(query.get("max"));
  const max =
    query.get("max") && Number.isSafeInteger(rawMax) && rawMax >= 0
      ? rawMax
      : undefined;
  const products = publicPieces(data.products);
  const categories = [
    "All",
    ...new Set(products.map((product) => product.category)),
  ];
  function update(patch: Record<string, string>) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({
      q,
      category,
      size,
      sort,
      stock: stock ? "yes" : "",
      max: max === undefined ? "" : String(max),
      ...patch,
    }))
      if (value && value !== "All" && value !== "featured")
        params.set(key, value);
    router.replace("/shop" + (params.size ? "?" + params.toString() : ""), {
      scroll: false,
    });
  }
  const matches = products
    .filter((product) => {
      const vendor = data.vendors.find(
        (value) => value.id === product.vendorId,
      );
      return (
        (category === "All" || product.category === category) &&
        q
          .toLowerCase()
          .split(/\s+/)
          .every((word) =>
            `${product.name} ${product.category} ${product.colour} ${vendor?.name || ""} ${product.city}`
              .toLowerCase()
              .includes(word),
          ) &&
        (max === undefined || product.price <= max) &&
        (!stock || available(product) > 0) &&
        (!size ||
          product.variants.some(
            (variant) =>
              variant.size.toLowerCase().includes(size.toLowerCase()) &&
              (!stock || variant.stock - variant.reserved > 0),
          ))
      );
    })
    .sort((a, b) =>
      sort === "price-low"
        ? a.price - b.price
        : sort === "price-high"
          ? b.price - a.price
          : sort === "name"
            ? a.name.localeCompare(b.name)
            : 0,
    );
  return (
    <>
      <Header title="Shop" />
      <p className="collection-intro">
        Individual pieces, independent sellers. Find what works for you.
      </p>
      <div className="catalogue-controls">
        <div className="catalogue-search">
          <Search size={19} />
          <input
            type="search"
            aria-label="Search the catalogue"
            placeholder="Search pieces, colours or sellers"
            value={q}
            onChange={(event) => update({ q: event.target.value })}
          />
        </div>
        <label className="catalogue-sort">
          Sort by
          <select
            aria-label="Sort pieces"
            value={sort}
            onChange={(event) => update({ sort: event.target.value })}
          >
            <option value="featured">Featured</option>
            <option value="price-low">Price: low to high</option>
            <option value="price-high">Price: high to low</option>
            <option value="name">Name</option>
          </select>
        </label>
        <button className="secondary" onClick={() => setFilters(true)}>
          <SlidersHorizontal size={17} />
          Filters{(size || max !== undefined || stock) && <Check size={14} />}
        </button>
      </div>
      <div className="catalogue-category-row">
        {categories.map((value) => (
          <button
            className="chip"
            key={value}
            aria-pressed={category === value}
            onClick={() => update({ category: value })}
          >
            {value}
          </button>
        ))}
      </div>
      <div className="page-scroll catalogue-scroll">
        <div className="catalogue-summary">
          <span>
            {matches.length} {matches.length === 1 ? "piece" : "pieces"}
            {size ? " · " + size : ""}
            {max !== undefined ? " · up to " + market.money(max) : ""}
          </span>
          {(q || category !== "All" || size || stock || max !== undefined) && (
            <button
              onClick={() =>
                update({ q: "", category: "All", size: "", stock: "", max: "" })
              }
            >
              Clear filters
            </button>
          )}
        </div>
        <h2 className="visually-hidden">Catalogue pieces</h2>
        <PriceNote />
        {matches.length ? (
          <div className="catalogue-grid">
            {matches.map((product) => (
              <PieceCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <Empty
            title="No pieces match just yet"
            detail="Try a different search, category or size."
            action="Discover outfits"
            path="/explore"
          />
        )}
      </div>
      {filters && (
        <Modal title="Find your pieces" onClose={() => setFilters(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              update({
                size: String(fields.get("size") || ""),
                max: String(fields.get("max") || ""),
                stock: fields.get("stock") ? "yes" : "",
              });
              setFilters(false);
            }}
          >
            <Field label="Size">
              <input
                name="size"
                defaultValue={size}
                placeholder="Your labelled size, for example M or EU 42"
              />
            </Field>
            <Field label={`Maximum item price (${market.currency})`}>
              <MoneyInput name="max" defaultMinor={max} min={0} />
            </Field>
            <label className="catalogue-stock">
              <input type="checkbox" name="stock" defaultChecked={stock} />
              Only show available stock in the selected size
            </label>
            <Primary type="submit">Apply filters</Primary>
            <button
              type="button"
              className="text-button"
              onClick={() => go("/find")}
            >
              Search with a photo instead
              <ArrowUpRight size={15} />
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
