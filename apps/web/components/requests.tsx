"use client";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Plus,
  Trash2,
  LockKeyhole,
  ArrowUpRight,
  ImagePlus,
} from "lucide-react";
import {
  money,
  lagosDate,
  deliveryQuote,
  type Region,
  type Product,
  type Offer,
  type FitRequest,
} from "@outfynd/domain";
import { useApp } from "./context";
import LookMarkerEditor from "./look-marker-editor";
import AIPhotoAssistant from "./ai-photo-assistant";
import {
  Header,
  Primary,
  Empty,
  Modal,
  DemoNotice,
  Field,
  Status,
  IconButton,
  CheckLabel,
} from "./ui";
const garmentCategories = [
  "Jackets",
  "Tops",
  "Jeans",
  "Trousers",
  "Skirts",
  "Shoes",
  "Bags",
];
const newRegion = (): Region => ({
  id: crypto.randomUUID(),
  category: "Jeans",
  colour: "",
  size: "",
  quantity: 1,
  x: 0.22,
  y: 0.4,
  width: 0.55,
  height: 0.5,
});
export function FindFit() {
  const { data, upload, send, go, signIn, notify } = useApp();
  const [fixture, setFixture] = useState("look-1"),
    [media, setMedia] = useState<{ id: string; url: string } | null>(null),
    [regions, setRegions] = useState<Region[]>([]),
    [active, setActive] = useState(0),
    [reviewError, setReviewError] = useState(""),
    [aiAnalysisId, setAiAnalysisId] = useState<string | undefined>(),
    [photoAnalysisId, setPhotoAnalysisId] = useState<string | undefined>(),
    [searchRequest, setSearchRequest] = useState<{
      id: string;
      regions: Region[];
    }>(),
    [draftLoaded, setDraftLoaded] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try {
      const draft = JSON.parse(
        sessionStorage.getItem("outfynd-request-draft-" + data.user?.id) ||
          "null",
      );
      if (draft) {
        setFixture(draft.fixture);
        setRegions(draft.regions);
        setMedia(draft.media);
        setAiAnalysisId(draft.aiAnalysisId);
        setPhotoAnalysisId(draft.photoAnalysisId);
      } else setRegions([newRegion()]);
    } catch {
      setRegions([newRegion()]);
    }
    setDraftLoaded(true);
  }, [data.user?.id]);
  useEffect(() => {
    if (draftLoaded)
      sessionStorage.setItem(
        "outfynd-request-draft-" + data.user?.id,
        JSON.stringify({
          fixture,
          regions,
          media,
          aiAnalysisId,
          photoAnalysisId,
        }),
      );
  }, [
    fixture,
    regions,
    media,
    aiAnalysisId,
    photoAnalysisId,
    draftLoaded,
    data.user?.id,
  ]);
  const image = media?.url || data.looks.find((l) => l.id === fixture)?.image;
  const update = (patch: Partial<Region>) =>
    setRegions((rs) =>
      rs.map((r, i) => (i === active ? { ...r, ...patch } : r)),
    );
  const r = regions[active];
  return (
    <>
      <Header title="Find my fit" back />
      <div className="page-scroll padded find-fit">
        <div className="find-intro">
          <span className="eyebrow">YOUR INSPIRATION. YOUR VERSION.</span>
          <h2>
            Seen it?
            <br />
            <em>Let’s fynd it.</em>
          </h2>
          <p>
            Upload a photo. Let AI find the pieces, then shop similar stock in
            your size or ask approved sellers.
          </p>
        </div>
        <div className="privacy-note">
          <LockKeyhole size={18} />
          <span>
            Your photo stays private. Sellers receive only the garment regions
            they need.
          </span>
        </div>
        <input
          ref={fileRef}
          className="visually-hidden"
          aria-label="Private reference photograph"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) {
              const result = await upload(file);
              if (result) {
                setMedia(result);
                setFixture("");
                setAiAnalysisId(undefined);
                setPhotoAnalysisId(undefined);
                setSearchRequest(undefined);
                requestAnimationFrame(() =>
                  document
                    .querySelector(".ai-photo-assistant")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                );
                notify(
                  "Photo uploaded privately. AI is finding the pieces; you can also crop and tag them yourself.",
                );
              }
            }
          }}
        />
        <div className="photo-upload-actions">
          <div className="upload-invitation">
            <Camera size={30} />
            <h3>Your next look starts here.</h3>
            <p>A saved outfit, a street-style snap, a little inspiration.</p>
            <button
              className="primary"
              onClick={() => (data.user ? fileRef.current?.click() : signIn())}
            >
              <Camera size={19} />
              Camera / gallery
            </button>
            <small>JPG, PNG or WebP · private to you</small>
          </div>
          {data.demo && (
            <div className="upload-sample">
              <img
                src={
                  data.looks.find((look) => look.id === fixture)?.image ||
                  "/images/look-1.webp"
                }
                alt=""
              />
              <div>
                <span className="eyebrow">A LITTLE INSPIRATION</span>
                <h3>Give it a try.</h3>
                <Field label="Or use an offline fixture">
                  <select
                    value={fixture}
                    onChange={(e) => {
                      setFixture(e.target.value);
                      setMedia(null);
                      setAiAnalysisId(undefined);
                      setPhotoAnalysisId(undefined);
                      setSearchRequest(undefined);
                    }}
                  >
                    {data.looks
                      .filter((l) => /^look-[1-6]$/.test(l.id))
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.creator} · known fixture
                        </option>
                      ))}
                  </select>
                </Field>
              </div>
            </div>
          )}
        </div>
        {image && (
          <AIPhotoAssistant
            image={image}
            initialAnalysisId={photoAnalysisId}
            onStarted={setPhotoAnalysisId}
            searchRequest={searchRequest}
            reviewedRegions={regions}
            mediaId={media?.id}
            fixture={fixture || undefined}
            onApply={(suggestions, id) => {
              setRegions(suggestions);
              setActive(0);
              setReviewError("");
              setAiAnalysisId(id);
              requestAnimationFrame(() =>
                document
                  .querySelector(".region-editor")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" }),
              );
              notify(
                "AI regions applied. Check the crops and colours, then choose every required size.",
              );
            }}
          />
        )}
        {image && (
          <>
            <div
              className="region-editor"
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(
                    0,
                    Math.min(0.98, (e.clientX - rect.left) / rect.width),
                  ),
                  y = Math.max(
                    0,
                    Math.min(0.98, (e.clientY - rect.top) / rect.height),
                  );
                drag.current = { x, y };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const rect = e.currentTarget.getBoundingClientRect(),
                  x = Math.max(
                    0,
                    Math.min(1, (e.clientX - rect.left) / rect.width),
                  ),
                  y = Math.max(
                    0,
                    Math.min(1, (e.clientY - rect.top) / rect.height),
                  ),
                  start = drag.current;
                update({
                  x: Math.min(x, start.x),
                  y: Math.min(y, start.y),
                  width: Math.max(0.01, Math.abs(x - start.x)),
                  height: Math.max(0.01, Math.abs(y - start.y)),
                });
              }}
              onPointerUp={() => {
                drag.current = null;
              }}
            >
              <img
                src={image}
                alt="Private reference. Drag to select a garment region."
                draggable={false}
              />
              {regions.map((region, i) => (
                <div
                  key={region.id}
                  className={"region-box " + (i === active ? "active" : "")}
                  style={{
                    left: region.x * 100 + "%",
                    top: region.y * 100 + "%",
                    width: region.width * 100 + "%",
                    height: region.height * 100 + "%",
                  }}
                >
                  <span>
                    {i + 1} · {region.category}
                  </span>
                </div>
              ))}
            </div>
            <p className="small-note">
              Drag on the photograph to crop the selected piece, or edit the
              region percentages below.{" "}
              {fixture
                ? "Known six-look fixture."
                : aiAnalysisId
                  ? "AI-assisted regions; check every crop, colour and size."
                  : "Manual regions; you can also use local AI suggestions above."}
            </p>
          </>
        )}
        <div className="region-tabs">
          {regions.map((region, i) => (
            <button
              className="chip"
              aria-pressed={i === active}
              key={region.id}
              onClick={() => setActive(i)}
            >
              {i + 1}. {region.category}
            </button>
          ))}
          <button
            className="chip"
            onClick={() => {
              if (regions.length >= 8) return;
              setRegions((rs) => [...rs, newRegion()]);
              setActive(regions.length);
            }}
          >
            <Plus size={15} />
            Piece
          </button>
        </div>
        {r && (
          <section className="surface">
            <div className="between">
              <h3>Piece {active + 1}</h3>
              <button
                className="text-button"
                disabled={regions.length <= 1}
                onClick={() => {
                  setRegions((rs) => rs.filter((_, i) => i !== active));
                  setActive(0);
                }}
              >
                <Trash2 size={15} />
                Remove
              </button>
            </div>
            <div className="form-grid">
              <Field label="Garment">
                <select
                  value={r.category}
                  onChange={(e) =>
                    update({
                      category: e.target.value as Region["category"],
                      size: "",
                    })
                  }
                >
                  {garmentCategories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Colour">
                <input
                  value={r.colour}
                  onChange={(e) => update({ colour: e.target.value })}
                  placeholder="Dark denim"
                />
              </Field>
              <Field label="Size, with system">
                <input
                  value={r.size}
                  onChange={(e) => update({ size: e.target.value })}
                  placeholder="W34 / L32 or EU 42"
                  required
                />
              </Field>
              <Field label="Quantity">
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={r.quantity}
                  onChange={(e) => update({ quantity: Number(e.target.value) })}
                />
              </Field>
            </div>
            <details>
              <summary>Precise region controls</summary>
              <div className="region-numbers">
                {(["x", "y", "width", "height"] as const).map((key) => (
                  <Field key={key} label={key + " (%)"}>
                    <input
                      type="number"
                      min={key === "width" || key === "height" ? 1 : 0}
                      max={100}
                      step={1}
                      value={Math.round(r[key] * 100)}
                      onChange={(e) =>
                        update({ [key]: Number(e.target.value) / 100 })
                      }
                    />
                  </Field>
                ))}
              </div>
            </details>
          </section>
        )}
        <button
          type="button"
          className="secondary ai-refine-button"
          disabled={!regions.length}
          onClick={() => {
            setSearchRequest({ id: crypto.randomUUID(), regions });
            document
              .querySelector(".ai-photo-assistant")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          Search these crops with AI
        </button>
        <div className="request-section-intro">
          <span className="eyebrow">NEED SOMETHING DIFFERENT?</span>
          <h3>Ask sellers to fynd it</h3>
          <p>
            Confirm your pieces and sizes, then send a private request within
            your budget.
          </p>
        </div>
        <form
          className="request-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const missing = regions.findIndex((region) => !region.size.trim());
            if (missing >= 0) {
              setActive(missing);
              setReviewError(
                `Choose a size for piece ${missing + 1} (${regions[missing].category}) before continuing.`,
              );
              return;
            }
            setReviewError("");
            const f = new FormData(e.currentTarget);
            const result = await send({
              action: "createRequest",
              ...(media
                ? { mediaId: media.id }
                : { fixture: fixture as "look-1" }),
              regions,
              aiAnalysisId,
              budget: Number(f.get("budget")) * 100,
              city: f.get("city") as "Lagos" | "Ibadan",
              deadline: new Date(
                String(f.get("deadline")) + ":00+01:00",
              ).toISOString(),
              intent: f.get("intent") as "Budget recreation",
              preference: f.get("preference") as "similar" | "exact",
              scope: f.get("scope") as "Selected pieces",
            });
            if (result) {
              sessionStorage.removeItem(
                "outfynd-request-draft-" + data.user?.id,
              );
              go("/requests");
            }
          }}
        >
          <div className="form-grid">
            <Field label="Maximum merchandise spend (₦)">
              <input
                name="budget"
                type="number"
                min={1000}
                required
                defaultValue={50000}
                step={500}
              />
            </Field>
            <Field label="Your city">
              <select name="city" defaultValue={data.user?.city || "Lagos"}>
                <option>Lagos</option>
                <option>Ibadan</option>
              </select>
            </Field>
            <Field label="Need it by (Lagos time)">
              <input
                name="deadline"
                type="datetime-local"
                required
                defaultValue={new Date(
                  new Date(data.now).getTime() + 7 * 86400000 + 3600000,
                )
                  .toISOString()
                  .slice(0, 16)}
              />
            </Field>
            <Field label="Your version">
              <select name="intent">
                {[
                  "Budget recreation",
                  "Upgrade my look",
                  "Locally made",
                  "As pictured",
                ].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </Field>
            <Field label="Match preference">
              <select name="preference">
                <option value="similar">Similar is welcome</option>
                <option value="exact">Exact identity only</option>
              </select>
            </Field>
            <Field label="Request scope">
              <select name="scope">
                <option>Selected pieces</option>
                <option>Full look</option>
              </select>
            </Field>
          </div>
          <p className="small-note">
            Your maximum spend and identity stay private. Matching checks your
            confirmed category, colour, size and available stock. Delivery is
            quoted separately.
          </p>
          <DemoNotice>
            Local visual suggestions support your reviewed tags. Product
            identity and fit still need confirmation.
          </DemoNotice>
          {reviewError && (
            <p className="form-error" role="alert">
              {reviewError}
            </p>
          )}
          <Primary type="submit" disabled={!regions.length || !image}>
            Fynd my pieces
            <ArrowUpRight size={20} />
          </Primary>
        </form>
      </div>
    </>
  );
}
export function Requests() {
  const { data, send, go } = useApp();
  const [sort, setSort] = useState("value"),
    [counter, setCounter] = useState<Offer | null>(null);
  return (
    <>
      <Header title="My fit requests" back>
        <IconButton label="New private request" onClick={() => go("/find")}>
          <Plus />
        </IconButton>
      </Header>
      <div className="page-scroll padded requests-page">
        {!data.requests.length ? (
          <Empty
            title="Your inspiration, made possible"
            detail="Start with a private photo. Confirm sizes and compare structured seller offers."
            action="Find my fit"
            path="/find"
          />
        ) : (
          data.requests.map((r) => {
            const offers = data.offers
              .filter((o) => o.requestId === r.id)
              .sort((a, b) =>
                sort === "fastest"
                  ? a.leadHours - b.leadHours
                  : sort === "closest"
                    ? Number(b.kind === "Exact") - Number(a.kind === "Exact")
                    : a.price +
                      deliveryQuote(
                        [data.products.find((p) => p.id === a.productId)!],
                        r.city,
                      ) -
                      b.price -
                      deliveryQuote(
                        [data.products.find((p) => p.id === b.productId)!],
                        r.city,
                      ),
              );
            return (
              <section key={r.id} className="request-card">
                <div className="request-card-head">
                  {(r.mediaId || r.fixture) && (
                    <img
                      src={
                        r.mediaId
                          ? "/api/media/" + r.mediaId
                          : data.looks.find((l) => l.id === r.fixture)?.image
                      }
                      alt="Private reference"
                    />
                  )}
                  <div>
                    <div className="eyebrow">
                      <LockKeyhole size={13} />
                      PRIVATE REQUEST
                    </div>
                    <h2>{r.regions.map((reg) => reg.category).join(" + ")}</h2>
                    <Status>{r.status}</Status>
                    <p>
                      {r.city} · up to {money(r.budget || 0)}
                    </p>
                    <small>Expires {lagosDate(r.expiresAt)}</small>
                  </div>
                </div>
                <div className="request-variants">
                  {r.regions.map((reg) => (
                    <span key={reg.id}>
                      {reg.category} · {reg.size} · {reg.colour || "Any colour"}{" "}
                      × {reg.quantity}
                    </span>
                  ))}
                </div>
                {r.plans && r.plans.length > 0 && (
                  <section className="basket-plans">
                    <h3>Compare the whole basket</h3>
                    <p className="small-note">
                      Merchandise stays within your maximum spend. Delivery is
                      shown separately.
                    </p>
                    {r.plans.map((plan) => (
                      <div className="surface" key={plan.key}>
                        <div className="between">
                          <b>{plan.label}</b>
                          <b>{money(plan.total)}</b>
                        </div>
                        <p className="small-note">
                          {money(plan.subtotal)} merchandise +{" "}
                          {money(plan.delivery)} delivery · {plan.vendors}{" "}
                          sellers · about {plan.leadHours} hours
                        </p>
                        {plan.items.map((item) => {
                          const p = data.products.find(
                            (p) => p.id === item.productId,
                          );
                          return (
                            <p className="small-note" key={item.regionId}>
                              {p?.name} · {p?.colour} ·{" "}
                              {
                                p?.variants.find((v) => v.id === item.variantId)
                                  ?.size
                              }{" "}
                              × {item.quantity}
                            </p>
                          );
                        })}
                        <p className="small-note">{plan.reason}</p>
                        <button
                          className="secondary"
                          onClick={async () => {
                            if (
                              await send({
                                action: "addRequestPlan",
                                id: r.id,
                                key: plan.key,
                                confirm: true,
                              })
                            )
                              go("/bag");
                          }}
                        >
                          Confirm these variants & add basket
                        </button>
                      </div>
                    ))}
                  </section>
                )}
                <div className="request-section-head">
                  <h3>{offers.length} private offers</h3>
                  <select
                    aria-label="Compare offers"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="value">Best delivered value</option>
                    <option value="fastest">Fastest</option>
                    <option value="closest">Closest identity</option>
                  </select>
                </div>
                {offers.map((o) => {
                  const p = data.products.find((p) => p.id === o.productId);
                  return (
                    <div className="offer-card" key={o.id}>
                      <div className="between">
                        <Status>{o.kind}</Status>
                        <span>{o.status}</span>
                      </div>
                      <h3>
                        {p?.name} · {money(o.price)}
                      </h3>
                      <p>
                        {data.vendors.find((v) => v.id === o.vendorId)?.name} ·{" "}
                        {p?.variants.find((v) => v.id === o.variantId)?.size} ·{" "}
                        {o.leadHours}h lead time
                      </p>
                      <p className="small-note">
                        {o.kind === "Exact"
                          ? "Corroborated demo catalogue identity."
                          : "Visual identity is not verified."}{" "}
                        {p && money(deliveryQuote([p], r.city))} delivery ·
                        Expires {lagosDate(o.expiresAt)}
                      </p>
                      {o.evidence.startsWith("demo:") ? (
                        <p className="small-note">
                          Synthetic evidence fixture · no live vendor claim.
                        </p>
                      ) : (
                        <a
                          href={"/api/media/" + o.evidence}
                          target="_blank"
                          rel="noreferrer"
                        >
                          View product evidence
                        </a>
                      )}
                      {["open", "countered"].includes(o.status) && (
                        <div className="offer-actions">
                          <button
                            className="secondary"
                            onClick={() =>
                              void send({
                                action: "offerDecision",
                                id: o.id,
                                decision: "accept",
                              })
                            }
                          >
                            Accept to bag
                          </button>
                          <button
                            className="text-button"
                            onClick={() => setCounter(o)}
                          >
                            Counteroffer
                          </button>
                          <button
                            className="text-button"
                            onClick={() =>
                              void send({
                                action: "offerDecision",
                                id: o.id,
                                decision: "evidence",
                              })
                            }
                          >
                            Request evidence
                          </button>
                          <button
                            className="text-button"
                            onClick={() =>
                              void send({
                                action: "offerDecision",
                                id: o.id,
                                decision: "reject",
                              })
                            }
                          >
                            Reject
                          </button>
                        </div>
                      )}
                      {o.counterPrice && (
                        <p>
                          Counteroffer: {money(o.counterPrice)} · round{" "}
                          {o.rounds}/3
                        </p>
                      )}
                    </div>
                  );
                })}
                {!offers.length && (
                  <p className="muted">
                    Eligible approved sellers have been notified. We’ll keep
                    looking until your request expires.
                  </p>
                )}
                <h3 className="matches-heading">
                  Searchable inventory · {r.matches.length} matches
                </h3>
                {r.matches.length ? (
                  <div className="inventory-matches">
                    {r.matches.map((match) => {
                      const product = data.products.find(
                        (p) => p.id === match.productId,
                      );
                      return (
                        product && (
                          <MatchProduct
                            key={product.id}
                            product={product}
                            label={match.label}
                            reason={match.reason}
                            request={r}
                          />
                        )
                      );
                    })}
                  </div>
                ) : (
                  <p className="muted">
                    No stock matches these manual tags yet. Your request stays
                    open.
                  </p>
                )}
                {r.status === "open" && (
                  <button
                    className="text-button danger-link"
                    onClick={() =>
                      void send({ action: "cancelRequest", id: r.id })
                    }
                  >
                    Cancel private request
                  </button>
                )}
              </section>
            );
          })
        )}
      </div>
      {counter && (
        <Modal
          title="Make a structured counteroffer"
          onClose={() => setCounter(null)}
        >
          <p>
            Your maximum budget remains private. Up to three rounds; vendor
            authorisation always applies.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await send({
                  action: "counterOffer",
                  id: counter.id,
                  price: Number(f.get("price")) * 100,
                })
              )
                setCounter(null);
            }}
          >
            <Field label="Your proposed merchandise price (₦)">
              <input
                name="price"
                type="number"
                min={1}
                step={100}
                defaultValue={counter.price / 100}
                required
              />
            </Field>
            <Primary type="submit">Submit counteroffer</Primary>
          </form>
        </Modal>
      )}
    </>
  );
}
function MatchProduct({
  product: p,
  label,
  reason,
  request,
}: {
  product: Product;
  label: string;
  reason: string;
  request: FitRequest;
}) {
  const { send, go } = useApp();
  const [variant, setVariant] = useState("");
  const withinBudget = p.price <= Number(request.budget);
  return (
    <div className="match-product">
      <img src={p.image} alt={p.name} />
      <div>
        <Status>{label}</Status>
        <h4>{p.name}</h4>
        <b>{money(p.price)}</b>
        <p className="small-note">{reason}</p>
        <p className="small-note">
          {p.city} · {money(p.price + deliveryQuote([p], request.city))} with
          delivery{withinBudget ? "" : " · exceeds merchandise budget"}
        </p>
        <select
          aria-label={"Confirm " + p.name + " size"}
          value={variant}
          onChange={(e) => setVariant(e.target.value)}
        >
          <option value="">Choose your size</option>
          {p.variants.map((v) => (
            <option key={v.id} value={v.id} disabled={v.stock - v.reserved < 1}>
              {v.size}
            </option>
          ))}
        </select>
        <button
          className="text-button"
          disabled={
            !variant ||
            !withinBudget ||
            (request.preference === "exact" && label !== "Catalogue fixture")
          }
          onClick={async () => {
            if (
              await send({
                action: "addBag",
                items: [{ variantId: variant, quantity: 1 }],
              })
            )
              go("/bag");
          }}
        >
          Add confirmed size
          <ArrowUpRight size={15} />
        </button>
      </div>
    </div>
  );
}
export function PostLook() {
  const { data, upload, send, go } = useApp();
  const [media, setMedia] = useState("demo:look-1"),
    [original, setOriginal] = useState(false),
    [tags, setTags] = useState<string[]>([
      "piece-1-1",
      "piece-1-2",
      "piece-1-3",
      "piece-1-4",
    ]);
  const [positions, setPositions] = useState<
    Record<string, { x: number; y: number }>
  >(() =>
    Object.fromEntries(
      (data.looks.find((look) => look.id === "look-1")?.items || []).map(
        (item) => [item.productId, { x: item.x, y: item.y }],
      ),
    ),
  );
  const input = useRef<HTMLInputElement>(null);
  if (data.user?.role !== "creator")
    return (
      <>
        <Header title="Post a look" back />
        <Empty
          title="Share your original style"
          detail="Become a creator from Profile to publish original tagged looks."
          action="Open Profile"
          path="/profile"
        />
      </>
    );
  return (
    <>
      <Header title="Post a look" back />
      <div className="page-scroll padded post-look">
        <p className="eyebrow">ORIGINAL STYLE. SHARED YOUR WAY.</p>
        <h2>Make someone’s next fynd.</h2>
        <p className="muted">
          Public outfit posts are separate from your private photo requests. New
          uploads are reviewed for contact details and payment solicitations.
        </p>
        <input
          ref={input}
          type="file"
          className="visually-hidden"
          aria-label="Original public outfit photo"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) {
              const result = await upload(f);
              if (result) setMedia(result.id);
            }
          }}
        />
        <button className="post-photo" onClick={() => input.current?.click()}>
          <img
            src={
              media.startsWith("demo:")
                ? "/images/" + media.slice(5) + ".webp"
                : "/api/media/" + media
            }
            alt="New outfit post"
          />
          <span>
            <ImagePlus size={20} />
            Upload original photo
          </span>
        </button>
        <DemoNotice>
          Default image is a supplied synthetic fixture for testing creator
          posting.
        </DemoNotice>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const result = await send({
              action: "postLook",
              title: String(f.get("title")),
              caption: String(f.get("caption")),
              style: f.get("style") as "Streetwear",
              mediaId: media,
              items: tags.map((pid) => ({
                productId: pid,
                ...(positions[pid] || { x: 0.5, y: 0.5 }),
              })),
            });
            if (result) go("/");
          }}
        >
          <Field label="Look title">
            <input
              name="title"
              placeholder="Your own kind of everyday"
              required
              minLength={2}
            />
          </Field>
          <Field label="Caption">
            <textarea
              name="caption"
              placeholder="Tell us about the look. Keep contact and payment details off public posts."
            />
          </Field>
          <Field label="Style">
            <select name="style">
              {["Streetwear", "Casual", "Tailored"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <fieldset className="tag-products">
            <legend>Tag the actual pieces · {tags.length}/10</legend>
            {data.products
              .filter((p) => !p.id.includes("ibadan"))
              .map((p) => (
                <CheckLabel
                  key={p.id}
                  checked={tags.includes(p.id)}
                  disabled={!tags.includes(p.id) && tags.length >= 10}
                  onChange={() =>
                    setTags((ts) =>
                      ts.includes(p.id)
                        ? ts.filter((id) => id !== p.id)
                        : [...ts, p.id],
                    )
                  }
                >
                  {p.name} · {money(p.price)}
                </CheckLabel>
              ))}
          </fieldset>
          <LookMarkerEditor
            image={
              media.startsWith("demo:")
                ? "/images/" + media.slice(5) + ".webp"
                : "/api/media/" + media
            }
            items={tags.map((productId) => ({
              productId,
              ...(positions[productId] || { x: 0.5, y: 0.5 }),
            }))}
            products={data.products}
            onChange={(item) =>
              setPositions((current) => ({
                ...current,
                [item.productId]: { x: item.x, y: item.y },
              }))
            }
          />
          <label className="native-check">
            <input
              type="checkbox"
              checked={original}
              onChange={(e) => setOriginal(e.target.checked)}
              required
            />
            I own this original image, or I’m testing the labelled demo fixture.
          </label>
          <Primary type="submit" disabled={!original || !tags.length}>
            Publish tagged look
            <ArrowUpRight size={18} />
          </Primary>
        </form>
      </div>
    </>
  );
}
