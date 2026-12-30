"use client";
import { MoneyInput } from "./regional-inputs";
import { useMarket } from "./market-context";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Sparkles,
  RefreshCw,
  Check,
  LockKeyhole,
  ArrowUpRight,
  ShoppingBag,
  ScanLine,
  Ruler,
} from "lucide-react";
import {
  photoFitDraftSchema,
  type PhotoFitChoice,
  type AIAnalysis,
  type Region,
} from "@outfynd/domain";
import { useApp } from "./context";
import { CheckLabel, Field, Modal, Primary } from "./ui";
import PhotoFitReview from "./photo-fit-review";
import PriceTicket from "./price-ticket";
type SearchRequest = { id: string; regions: Region[] };
export default function AIPhotoAssistant({
  mediaId,
  fixture,
  image,
  initialAnalysisId,
  onStarted,
  searchRequest,
  reviewedRegions,
  onApply,
}: {
  mediaId?: string;
  fixture?: string;
  image: string;
  initialAnalysisId?: string;
  onStarted: (id: string) => void;
  searchRequest?: SearchRequest;
  reviewedRegions: Region[];
  onApply: (regions: Region[], analysisId: string) => void;
}) {
  const { money, currency } = useMarket();
  const priceId = useId();
  const { data, signIn, go } = useApp();
  const [available, setAvailable] = useState<boolean | null>(null),
    [analysis, setAnalysis] = useState<AIAnalysis | null>(null),
    [starting, setStarting] = useState(false),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [activeId, setActiveId] = useState(""),
    [size, setSize] = useState(""),
    [budget, setBudget] = useState(""),
    [city, setCity] = useState(""),
    [colour, setColour] = useState(""),
    [productId, setProductId] = useState<string>(),
    [fitChoices, setFitChoices] = useState<PhotoFitChoice[]>([]);
  const source = [data.user?.id || "guest", mediaId || fixture || ""].join(":"),
    sourceRef = useRef(source),
    autoStarted = useRef(""),
    reviewStarted = useRef(""),
    hydratedAnalysis = useRef(""),
    draftOwner = useRef(data.user?.id);
  sourceRef.current = source;
  draftOwner.current = data.user?.id;
  useEffect(() => {
    const controller = new AbortController();
    setAvailable(null);
    setAnalysis(null);
    setError("");
    setSelected([]);
    setActiveId("");
    setProductId(undefined);
    setStarting(false);
    setSize("");
    setColour("");
    setFitChoices([]);
    hydratedAnalysis.current = "";
    void fetch("/api/ai/analyses", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((body) => setAvailable(!!body.available))
      .catch(() => {});
    return () => controller.abort();
  }, [source]);
  const accept = useCallback((body: AIAnalysis) => {
    setAnalysis(body);
    if (body.status === "completed" && body.result) {
      if (hydratedAnalysis.current !== body.id) {
        const ids = body.result.garments.map((g) => g.id);
        let wanted = ids,
          choices: PhotoFitChoice[] = [];
        try {
          const stored = photoFitDraftSchema.safeParse(
            JSON.parse(
              sessionStorage.getItem(
                "outfynd-photo-fit-" + draftOwner.current + "-" + body.id,
              ) || "null",
            ),
          );
          if (stored.success) {
            wanted = stored.data.selected.filter((id) => ids.includes(id));
            choices = stored.data.choices.filter((choice) =>
              wanted.includes(choice.garmentId),
            );
          }
        } catch {
          /* An unavailable local draft never blocks shopping. */
        }
        setSelected(wanted);
        setFitChoices(choices);
        setActiveId(
          body.result.garments.find(
            (g) =>
              wanted.includes(g.id) &&
              !choices.some((choice) => choice.garmentId === g.id),
          )?.id ||
            ids[0] ||
            "",
        );
        hydratedAnalysis.current = body.id;
      }
    }
  }, []);
  useEffect(() => {
    if (!initialAnalysisId) return;
    const controller = new AbortController();
    void fetch("/api/ai/analyses/" + initialAnalysisId, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        if (!controller.signal.aborted) accept(body);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [initialAnalysisId, source, accept]);
  const analysisId = analysis?.id,
    analysisStatus = analysis?.status;
  const fitDraftKey =
    analysisId && data.user
      ? "outfynd-photo-fit-" + data.user.id + "-" + analysisId
      : undefined;
  useEffect(() => {
    if (
      !fitDraftKey ||
      analysisStatus !== "completed" ||
      hydratedAnalysis.current !== analysisId
    )
      return;
    try {
      sessionStorage.setItem(
        fitDraftKey,
        JSON.stringify({ choices: fitChoices, selected }),
      );
    } catch {
      /* Keep the in-memory selection if storage is unavailable. */
    }
  }, [fitDraftKey, analysisStatus, analysisId, fitChoices, selected]);
  useEffect(() => {
    if (
      !analysisId ||
      !analysisStatus ||
      !["queued", "running"].includes(analysisStatus)
    )
      return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch("/api/ai/analyses/" + analysisId, {
            signal: controller.signal,
            cache: "no-store",
          }),
          body = await res.json();
        if (!res.ok) throw new Error(body.error);
        if (controller.signal.aborted) return;
        accept(body);
        if (["queued", "running"].includes(body.status))
          timer = setTimeout(poll, 1200);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load the analysis. Retry or use manual tags.",
          );
          setAnalysis((previous) =>
            previous ? { ...previous, status: "failed" } : previous,
          );
        }
      }
    };
    timer = setTimeout(poll, 600);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [analysisId, analysisStatus, source, accept]);
  const analyse = useCallback(
    async (regions?: Region[]) => {
      if (!data.user) {
        signIn();
        return;
      }
      setStarting(true);
      setError("");
      setAnalysis(null);
      const currentSource = source;
      try {
        const res = await fetch("/api/ai/analyses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...(mediaId ? { mediaId } : { fixture }),
              ...(regions
                ? {
                    regions: regions.map(
                      ({ id, category, x, y, width, height }) => ({
                        id,
                        category,
                        x,
                        y,
                        width,
                        height,
                      }),
                    ),
                  }
                : {}),
            }),
          }),
          body = await res.json();
        if (!res.ok) throw new Error(body.error);
        if (sourceRef.current !== currentSource) return;
        setAnalysis({
          id: body.id,
          status: "queued",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        onStarted(body.id);
      } catch (err) {
        if (sourceRef.current === currentSource)
          setError(
            err instanceof Error
              ? err.message
              : "Analysis could not start. Use manual tags or retry.",
          );
      } finally {
        if (sourceRef.current === currentSource) setStarting(false);
      }
    },
    [data.user, signIn, source, mediaId, fixture, onStarted],
  );
  useEffect(() => {
    if (
      !mediaId ||
      !data.user ||
      available !== true ||
      initialAnalysisId ||
      autoStarted.current === source
    )
      return;
    autoStarted.current = source;
    void analyse();
  }, [mediaId, data.user, available, initialAnalysisId, source, analyse]);
  useEffect(() => {
    if (!searchRequest || reviewStarted.current === searchRequest.id) return;
    reviewStarted.current = searchRequest.id;
    void analyse(searchRequest.regions);
  }, [searchRequest, analyse]);
  const working =
      starting ||
      (!!analysis && ["queued", "running"].includes(analysis.status)),
    garments =
      analysis?.status === "completed" ? analysis.result?.garments || [] : [],
    active = garments.find((g) => g.id === activeId) || garments[0];
  const hasPieces = analysis?.status === "completed" && garments.length > 0;
  const remainingChoices = selected.filter(
    (id) => !fitChoices.some((choice) => choice.garmentId === id),
  ).length;
  const currentStep = !hasPieces
    ? 0
    : fitChoices.length > 0 && remainingChoices === 0
      ? 2
      : 1;
  const changeActive = (id: string) => {
    setActiveId(id);
    setSize("");
    setColour("");
  };
  const candidates = (active?.matches || []).flatMap((match) => {
    const product = data.products.find((p) => p.id === match.productId);
    return product && product.variants.some((v) => v.stock - v.reserved > 0)
      ? [product]
      : [];
  });
  const sizes = [
    ...new Set(
      candidates.flatMap((p) =>
        p.variants.filter((v) => v.stock - v.reserved > 0).map((v) => v.size),
      ),
    ),
  ];
  const matches = candidates.filter(
    (p) =>
      (!size ||
        p.variants.some((v) => v.size === size && v.stock - v.reserved > 0)) &&
      (!budget || p.price <= Number(budget) * 100) &&
      (!city || p.city === city) &&
      (!colour || p.colour === colour),
  );
  function chooseForFit(productId: string, variantId: string, price: number) {
    if (!active) return;
    setFitChoices((choices) => [
      ...choices.filter((choice) => choice.garmentId !== active.id),
      { garmentId: active.id, productId, variantId, price },
    ]);
    setSelected((ids) => (ids.includes(active.id) ? ids : [...ids, active.id]));
    const next = garments.find(
      (g) =>
        g.id !== active.id &&
        selected.includes(g.id) &&
        !fitChoices.some((choice) => choice.garmentId === g.id),
    );
    if (next) changeActive(next.id);
    else
      requestAnimationFrame(() =>
        document.querySelector(".ai-fit-review")?.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "auto"
            : "smooth",
          block: "center",
        }),
      );
  }
  function apply() {
    if (!analysis?.result) return;
    onApply(
      analysis.result.garments
        .filter((g) => selected.includes(g.id))
        .map((g) => {
          const previous = reviewedRegions.find(
            (r) => r.id === g.id && r.category === g.category,
          );
          return {
            id: g.id,
            category: g.category,
            colour: previous?.colour || g.colour,
            size: previous?.size || "",
            quantity: previous?.quantity || 1,
            x: g.x,
            y: g.y,
            width: g.width,
            height: g.height,
          };
        }),
      analysis.id,
    );
  }
  return (
    <section
      className="ai-photo-assistant"
      aria-label="AI photo assistant"
      data-analysis-id={analysis?.id}
      data-analysis-status={analysis?.status}
    >
      <div className="between fynd-studio-heading">
        <div>
          <span className="eyebrow">YOUR PHOTO STUDIO</span>
          <h3>Fynd the pieces with AI</h3>
        </div>
        <span className="fynd-private-badge">
          <LockKeyhole size={12} />
          Local & private
        </span>
      </div>
      <p>
        Tap a piece in your photo. Explore similar stock, choose your size and
        make it yours. Shop one piece or put several together below.
      </p>
      <ol className="fynd-progress" aria-label="Photo shopping progress">
        {["Find pieces", "Choose sizes", "Review fit"].map((label, index) => (
          <li
            key={label}
            aria-current={index === currentStep ? "step" : undefined}
            data-complete={index < currentStep || undefined}
          >
            <span className="fynd-step-number" aria-hidden="true">
              {index < currentStep ? <Check size={14} /> : `0${index + 1}`}
            </span>
            <span>{label}</span>
          </li>
        ))}
      </ol>
      <div
        className={
          "ai-interactive-layout " +
          (analysis?.status === "completed" ? "has-results" : "")
        }
      >
        <div className="ai-source-panel">
          <div className="fynd-photo-caption">
            <span>Your inspiration</span>
            <span>{mediaId ? "Private upload" : "Demo reference"}</span>
          </div>
          <div className="ai-photo-stage">
            <img src={image} alt="Your reference photo for AI search" />
            {garments.map((garment, index) => (
              <button
                type="button"
                key={garment.id}
                className={
                  "ai-photo-region " +
                  (active?.id === garment.id ? "active" : "")
                }
                aria-label={
                  "Inspect " + garment.category + " piece " + (index + 1)
                }
                aria-pressed={active?.id === garment.id}
                style={{
                  left: garment.x * 100 + "%",
                  top: garment.y * 100 + "%",
                  width: garment.width * 100 + "%",
                  height: garment.height * 100 + "%",
                }}
                onClick={() => changeActive(garment.id)}
              >
                <span>
                  {index + 1} · {garment.category}
                </span>
              </button>
            ))}
            {working && (
              <div className="ai-photo-working">
                <RefreshCw className="ai-spinner" size={24} />
                <b>
                  {analysis?.status === "running"
                    ? "Finding the pieces…"
                    : "Your photo is in the queue…"}
                </b>
              </div>
            )}
          </div>
          <button
            type="button"
            className="secondary"
            disabled={(!mediaId && !fixture) || working || available === false}
            onClick={() => void analyse()}
          >
            {working ? (
              <RefreshCw size={17} className="ai-spinner" />
            ) : (
              <Sparkles size={17} />
            )}{" "}
            {working
              ? analysis?.status === "running"
                ? "Analysing your photo…"
                : "Preparing local analysis…"
              : analysis
                ? "Analyse photo again"
                : "Analyse photo"}
          </button>
          {available === false && (
            <p className="small-note">
              Photo AI is unavailable on this server. You can still crop and tag
              pieces manually.
            </p>
          )}
          {working && (
            <p className="small-note" role="status">
              Your photo stays on this server. The first search also prepares
              the local catalogue; you can keep browsing while it works.
            </p>
          )}
          {(error || analysis?.error) && (
            <p className="form-error" role="alert">
              {error || analysis?.error}
            </p>
          )}
        </div>
        <div className="ai-shopping-panel">
          {!hasPieces && analysis?.status !== "completed" && (
            <div className="fynd-awaiting-results">
              <span className="fynd-awaiting-icon" aria-hidden="true">
                <ScanLine size={29} />
              </span>
              <span className="eyebrow">FROM INSPIRATION TO YOUR FIT</span>
              <h4>
                {working
                  ? "A closer look at your photo."
                  : available === false
                    ? "Your photo, your way."
                    : error || analysis?.error
                      ? "Let’s take another look."
                      : "Your photo. Your possibilities."}
              </h4>
              <p>
                {working
                  ? "Local AI is checking the garments and comparing real seller stock. Review the suggestions when they’re ready."
                  : available === false
                    ? "Local AI is unavailable here. Use the crop and tag tools below to describe your pieces and ask approved sellers."
                    : error || analysis?.error
                      ? "Retry the analysis, or use the crop and tag tools below. Your sizes and final choices are always yours to confirm."
                      : "Analyse the photo, then review the suggested pieces. You choose the listings, the sizes and what goes in your bag."}
              </p>
              <div className="fynd-workspace-promises">
                <span>
                  <ScanLine size={16} /> Review each piece
                </span>
                <span>
                  <Ruler size={16} /> Confirm your sizes
                </span>
                <span>
                  <ShoppingBag size={16} /> Put your fit together
                </span>
              </div>
            </div>
          )}
          {analysis?.status === "completed" && analysis.result && (
            <div className="ai-analysis-results">
              <p className="ai-result-title">
                <Check size={15} />
                Local AI analysis complete · review suggestions
              </p>
              {!garments.length ? (
                <p className="small-note">
                  No clear supported garment regions were found. Draw a crop
                  below and choose “Search these crops with AI”.
                </p>
              ) : (
                <>
                  <div className="ai-piece-list">
                    {garments.map((garment, index) => (
                      <div
                        className={
                          "ai-garment " +
                          (active?.id === garment.id ? "active" : "")
                        }
                        key={garment.id}
                      >
                        <CheckLabel
                          checked={selected.includes(garment.id)}
                          onChange={() => {
                            if (selected.includes(garment.id))
                              setFitChoices((choices) =>
                                choices.filter(
                                  (choice) => choice.garmentId !== garment.id,
                                ),
                              );
                            setSelected((ids) =>
                              ids.includes(garment.id)
                                ? ids.filter((id) => id !== garment.id)
                                : [...ids, garment.id],
                            );
                          }}
                        >
                          <span className="visually-hidden">
                            Include piece {index + 1} · {garment.category}
                          </span>
                        </CheckLabel>
                        <button
                          type="button"
                          className="ai-piece-name"
                          aria-pressed={active?.id === garment.id}
                          onClick={() => changeActive(garment.id)}
                        >
                          <b>
                            Piece {index + 1} · {garment.category}
                          </b>
                          <small>
                            {fitChoices.some(
                              (choice) => choice.garmentId === garment.id,
                            )
                              ? "Listing & size chosen"
                              : garment.colour
                                ? garment.colour + " suggested"
                                : "Colour needs review"}{" "}
                            {!fitChoices.some(
                              (choice) => choice.garmentId === garment.id,
                            ) && " · Size required"}
                          </small>
                        </button>
                      </div>
                    ))}
                  </div>
                  {fitChoices.length > 0 && (
                    <button
                      type="button"
                      className="ai-fit-jump"
                      aria-label="Review your photo fit"
                      onClick={() =>
                        document
                          .querySelector(".ai-fit-review")
                          ?.scrollIntoView({
                            behavior: window.matchMedia(
                              "(prefers-reduced-motion: reduce)",
                            ).matches
                              ? "auto"
                              : "smooth",
                            block: "start",
                          })
                      }
                    >
                      <ShoppingBag size={16} />
                      <span>
                        Your fit · {fitChoices.length}{" "}
                        {fitChoices.length === 1 ? "piece" : "pieces"}
                      </span>
                      <b>
                        {money(
                          fitChoices.reduce(
                            (sum, choice) => sum + choice.price,
                            0,
                          ),
                        )}
                      </b>
                    </button>
                  )}
                  {active && (
                    <div
                      className="ai-stock-results"
                      aria-label={"Similar " + active.category + " results"}
                    >
                      <div className="between">
                        <h4>Fynd your {active.category.toLowerCase()}</h4>
                        <small>
                          {matches.length} in-stock{" "}
                          {matches.length === 1 ? "option" : "options"}
                        </small>
                      </div>
                      <div className="ai-result-filters">
                        <Field label="Filter by size">
                          <select
                            value={size}
                            onChange={(e) => setSize(e.target.value)}
                          >
                            <option value="">All sizes</option>
                            {sizes.map((value) => (
                              <option key={value}>{value}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label={`Maximum item price (${currency})`}>
                          <MoneyInput
                            valueMinor={
                              budget ? Number(budget) * 100 : undefined
                            }
                            onValueChange={(amount) =>
                              setBudget(
                                amount === undefined
                                  ? ""
                                  : String(amount / 100),
                              )
                            }
                            placeholder="Any budget"
                          />
                        </Field>
                        <Field label="Stock location">
                          <select
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                          >
                            <option value="">Any city</option>
                            {[
                              ...new Set(
                                data.products.map((product) => product.city),
                              ),
                            ]
                              .sort()
                              .map((place) => (
                                <option key={place}>{place}</option>
                              ))}
                          </select>
                        </Field>
                        <Field label="Product colour">
                          <select
                            value={colour}
                            onChange={(e) => setColour(e.target.value)}
                          >
                            <option value="">Any colour</option>
                            {[...new Set(candidates.map((p) => p.colour))].map(
                              (value) => (
                                <option key={value}>{value}</option>
                              ),
                            )}
                          </select>
                        </Field>
                      </div>
                      <div className="ai-visual-matches">
                        {matches.map((product) => (
                          <button
                            type="button"
                            key={product.id}
                            className="ai-product-card"
                            aria-label={
                              "Choose " +
                              product.name +
                              " from " +
                              (data.vendors.find(
                                (v) => v.id === product.vendorId,
                              )?.name || product.city)
                            }
                            aria-describedby={`${priceId}-${product.id}`}
                            onClick={() => setProductId(product.id)}
                          >
                            <span className="fynd-product-photo">
                              <img src={product.image} alt={product.name} />
                              <span className="fynd-similar-label">
                                Similar
                              </span>
                              <PriceTicket
                                id={`${priceId}-${product.id}`}
                                amount={product.price}
                                label="Similar item price"
                                compact
                              />
                            </span>
                            <b>{product.name}</b>
                            <small>
                              {product.colour} · {product.city}
                            </small>
                            <small>
                              {
                                data.vendors.find(
                                  (v) => v.id === product.vendorId,
                                )?.name
                              }
                            </small>
                            <i>
                              Choose your size <ArrowUpRight size={13} />
                            </i>
                          </button>
                        ))}
                      </div>
                      {!matches.length && (
                        <div className="ai-no-matches">
                          <b>
                            {candidates.length
                              ? "No stock fits these filters yet."
                              : "No comparable catalogue stock yet."}
                          </b>
                          <p>
                            {candidates.length
                              ? "Change your size, price or location filters, or send a private request below."
                              : "Review the crop and category below, then search again or ask approved sellers."}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                  <PhotoFitReview
                    choices={fitChoices}
                    garments={garments}
                    selected={selected}
                    onRemove={(id) => {
                      setFitChoices((choices) =>
                        choices.filter((choice) => choice.garmentId !== id),
                      );
                      setSelected((ids) => ids.filter((value) => value !== id));
                    }}
                    onReview={(choice) => {
                      changeActive(choice.garmentId);
                      if (
                        data.products.some(
                          (product) => product.id === choice.productId,
                        )
                      )
                        setProductId(choice.productId);
                    }}
                    onClear={() => {
                      setFitChoices([]);
                      if (fitDraftKey)
                        try {
                          sessionStorage.removeItem(fitDraftKey);
                        } catch {
                          /* The bag was saved on the server. */
                        }
                    }}
                  />
                  <p className="small-note">
                    Visual suggestions can be wrong. Check each product photo
                    and size chart. Prices and stock come from seller listings;
                    resemblance does not verify identity or fit.
                  </p>
                  <div className="ai-result-actions">
                    <button
                      type="button"
                      className="secondary"
                      disabled={!selected.length}
                      onClick={apply}
                    >
                      Use {selected.length} suggested{" "}
                      {selected.length === 1 ? "piece" : "pieces"}
                    </button>
                    {data.bag.length > 0 && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => go("/bag")}
                      >
                        <ShoppingBag size={16} />
                        View bag
                      </button>
                    )}
                  </div>
                </>
              )}
              <details>
                <summary>How this photo was analysed</summary>
                <p>
                  {analysis.result.regionSource === "reviewed"
                    ? "Your reviewed crops and categories were searched with local image embeddings."
                    : "Local garment detection and image/text embeddings."}{" "}
                  No photo was sent to an external AI service.
                </p>
                <p>
                  {analysis.result.detector}
                  <br />
                  {analysis.result.embeddingModel}
                </p>
              </details>
            </div>
          )}
        </div>
      </div>
      {productId && (
        <AIProductPicker
          key={productId}
          productId={productId}
          requestedSize={size}
          initialVariantId={
            fitChoices.find(
              (choice) =>
                choice.garmentId === active?.id &&
                choice.productId === productId,
            )?.variantId
          }
          onChooseFit={chooseForFit}
          onAdded={() => {
            if (active)
              setFitChoices((choices) =>
                choices.filter((choice) => choice.garmentId !== active.id),
              );
          }}
          close={() => setProductId(undefined)}
        />
      )}
    </section>
  );
}
function AIProductPicker({
  productId,
  requestedSize,
  initialVariantId,
  onChooseFit,
  onAdded,
  close,
}: {
  productId: string;
  requestedSize: string;
  initialVariantId?: string;
  onChooseFit: (productId: string, variantId: string, price: number) => void;
  onAdded: () => void;
  close: () => void;
}) {
  const { money } = useMarket();
  const { data, send, notify } = useApp();
  const product = data.products.find((p) => p.id === productId),
    [variantId, setVariantId] = useState(initialVariantId || ""),
    [error, setError] = useState("");
  const variant = product?.variants.find((v) => v.id === variantId);
  return (
    <Modal title={product?.name || "Piece unavailable"} onClose={close}>
      {product ? (
        <>
          <div className="ai-product-detail">
            <img src={product.image} alt={product.name} />
            <div>
              <span className="eyebrow">VISUALLY SIMILAR</span>
              <h3>{money(product.price)}</h3>
              <p>
                {product.colour} · {product.city}
              </p>
              <p>{data.vendors.find((v) => v.id === product.vendorId)?.name}</p>
            </div>
          </div>
          <p className="small-note">
            Check the item photo. AI resemblance does not verify that it is the
            same product in your inspiration.
          </p>
          <h3>Choose your size</h3>
          <div className="size-options">
            {product.variants.map((v) => (
              <button
                type="button"
                className="chip"
                key={v.id}
                disabled={v.stock - v.reserved <= 0}
                aria-label={product.name + " " + v.size}
                aria-pressed={variantId === v.id}
                onClick={() => {
                  setVariantId(v.id);
                  setError("");
                }}
              >
                {v.size}
                {v.stock - v.reserved <= 0 ? " · Sold out" : ""}
              </button>
            ))}
          </div>
          {requestedSize && !variantId && (
            <p className="small-note">
              You searched for {requestedSize}. Confirm that size on this
              listing to continue.
            </p>
          )}
          <details className="ai-size-chart">
            <summary>Size chart & item details</summary>
            <p>{product.chart}</p>
            <p>
              {product.sizeSystem} · {product.condition}
            </p>
          </details>
          {variant && (
            <p className="small-note">
              {variant.stock - variant.reserved} available in {variant.size}.
              Delivery is quoted in your bag.
            </p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="secondary ai-use-in-fit"
            disabled={!variant || variant.stock - variant.reserved <= 0}
            onClick={() => {
              if (!variant || variant.stock - variant.reserved <= 0) return;
              onChooseFit(product.id, variant.id, product.price);
              close();
            }}
          >
            Use in my fit
            <Check size={17} />
          </button>
          <Primary
            onClick={async () => {
              if (!variant) {
                setError("Choose a size before adding this piece to your bag.");
                return;
              }
              const quantity =
                (data.bag.find((item) => item.variantId === variant.id)
                  ?.quantity || 0) + 1;
              if (
                quantity > 10 ||
                quantity > variant.stock - variant.reserved
              ) {
                setError(
                  "There is not enough stock for another unit in that size. Review your bag quantity.",
                );
                return;
              }
              const result = await send({
                action: "addBag",
                items: [
                  {
                    variantId: variant.id,
                    quantity,
                    expectedPrice: product.price,
                  },
                ],
              });
              if (result) {
                onAdded();
                notify(
                  product.name +
                    " added in " +
                    variant.size +
                    ". Review your bag before checkout.",
                );
                close();
              } else
                setError(
                  "This variant could not be added. Check current stock or try another size.",
                );
            }}
          >
            Add to bag
            <ShoppingBag size={18} />
          </Primary>
        </>
      ) : (
        <p>
          This listing is no longer available. Refresh the search for current
          stock.
        </p>
      )}
    </Modal>
  );
}
