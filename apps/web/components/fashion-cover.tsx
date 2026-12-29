"use client";
import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Camera,
  LockKeyhole,
  ScanLine,
} from "lucide-react";
import { available } from "@outfynd/domain";
import { useApp } from "./context";
import PriceTicket from "./price-ticket";

export default function FashionCover() {
  const { data, go } = useApp();
  const priceId = useId();
  const [lookIndex, setLookIndex] = useState(0);
  const [pieceIndex, setPieceIndex] = useState(0);
  const frame = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );
  const looks = data.looks
    .filter((look) =>
      look.items.some((item) =>
        data.products.some(
          (product) =>
            product.id === item.productId &&
            (!product.moderation || product.moderation === "approved"),
        ),
      ),
    )
    .slice(0, 3);
  const look = looks[lookIndex] || looks[0];
  const edition = look ? looks.indexOf(look) : 0;
  const pieces = (look?.items || []).flatMap((item) => {
    const product = data.products.find(
      (value) =>
        value.id === item.productId &&
        (!value.moderation || value.moderation === "approved"),
    );
    return product ? [{ product, x: item.x, y: item.y }] : [];
  });
  const selected = pieces[pieceIndex] || pieces[0];
  function light(event: PointerEvent<HTMLElement>) {
    if (
      event.pointerType !== "mouse" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const element = event.currentTarget,
      bounds = element.getBoundingClientRect();
    const x = Math.max(
      0,
      Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100),
    );
    const y = Math.max(
      0,
      Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100),
    );
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      element.style.setProperty("--cover-light-x", x + "%");
      element.style.setProperty("--cover-light-y", y + "%");
      frame.current = null;
    });
  }
  return (
    <section
      className={"runway-cover " + (!look ? "cover-without-look" : "")}
      aria-labelledby="hub-title"
      onPointerMove={light}
      onPointerLeave={(event) => {
        if (frame.current !== null) cancelAnimationFrame(frame.current);
        frame.current = null;
        event.currentTarget.style.removeProperty("--cover-light-x");
        event.currentTarget.style.removeProperty("--cover-light-y");
      }}
    >
      <div className="cover-atmosphere" aria-hidden="true">
        <span />
        <span />
      </div>
      <div className="cover-topline">
        <span>
          <i />
          THE PHOTO-SHOPPING EXPERIENCE
        </span>
        <span>STYLE IS PERSONAL.</span>
      </div>
      <div className="cover-copy">
        <span className="cover-kicker">
          <span />
          YOUR PHOTO. AI-ASSISTED DISCOVERY.
        </span>
        <h1 id="hub-title">
          See it.
          <br />
          <span>Fynd it.</span>
          <br />
          Wear it.
        </h1>
        <p>
          Bring the photo. Let AI help find the pieces. Make the look yours.
        </p>
        <div className="cover-actions">
          <button className="hub-photo-action" onClick={() => go("/find")}>
            <Camera size={19} aria-hidden="true" />
            Fynd with a photo
            <ArrowUpRight size={18} aria-hidden="true" />
          </button>
          {look && (
            <button
              className="cover-shop-action"
              onClick={() => go("/look/" + look.id)}
            >
              Shop the look
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="cover-assurance">
          <ScanLine size={15} aria-hidden="true" />
          <span>Your photo → similar pieces → your sizes → one bag.</span>
        </div>
      </div>
      {look && (
        <div
          className="cover-scene"
          role="group"
          aria-label={"Featured outfit: " + look.title}
        >
          <div className="cover-portrait">
            <img
              key={look.id}
              src={look.image}
              alt={`${look.creator} wearing ${look.title}`}
              className="cover-photo"
              fetchPriority="high"
            />
            <div className="cover-image-shade" />
            {pieces.map((piece, index) => (
              <button
                key={piece.product.id}
                className="cover-hotspot"
                style={{ left: piece.x * 100 + "%", top: piece.y * 100 + "%" }}
                aria-label={"Inspect " + piece.product.name}
                aria-pressed={selected?.product.id === piece.product.id}
                onClick={() => setPieceIndex(index)}
              >
                <span />
                <span className="cover-hotspot-name">{piece.product.name}</span>
              </button>
            ))}
            <div className="cover-photo-caption">
              <span>{look.style}</span>
              <b>{look.title}</b>
              <span>By {look.creator}</span>
            </div>
          </div>
          <div className="cover-style-stamp" aria-hidden="true">
            <span>YOUR STYLE</span>
            <ArrowUpRight />
            <span>NO RULES.</span>
          </div>
          {selected && (
            <button
              className="cover-piece-card"
              aria-label={"Shop featured " + selected.product.name}
              aria-describedby={priceId}
              onClick={() =>
                go(`/look/${look.id}?piece=${selected.product.id}`)
              }
            >
              <span className="cover-piece-overline">
                <span />
                TAGGED INSPIRATION
                <ArrowUpRight size={15} aria-hidden="true" />
              </span>
              <span className="cover-piece-body">
                <img src={selected.product.image} alt="" />
                <span>
                  <b>{selected.product.name}</b>
                  <PriceTicket
                    id={priceId}
                    amount={selected.product.price}
                    compact
                  />
                </span>
              </span>
              <span className="cover-piece-foot">
                {available(selected.product) > 0
                  ? "Choose your size"
                  : "View availability"}
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </button>
          )}
          {looks.length > 1 && (
            <div
              className="cover-edits"
              role="group"
              aria-label="Choose a featured look"
            >
              {looks.map((value, index) => (
                <button
                  key={value.id}
                  aria-label={"Feature " + value.title}
                  aria-pressed={value.id === look.id}
                  onClick={() => {
                    setLookIndex(index);
                    setPieceIndex(0);
                  }}
                >
                  <img src={value.image} alt="" />
                  <span>{String(index + 1).padStart(2, "0")}</span>
                </button>
              ))}
            </div>
          )}
          <span className="cover-edition">
            {String(edition + 1).padStart(2, "0")}
            <i />
            {String(looks.length).padStart(2, "0")}
          </span>
        </div>
      )}
      <button
        className="cover-scroll"
        onClick={() =>
          document.getElementById("photo-shopping")?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? "auto"
              : "smooth",
            block: "start",
          })
        }
      >
        <ArrowDown size={16} aria-hidden="true" />
        HOW PHOTO SHOPPING WORKS
      </button>
    </section>
  );
}

export function PhotoShoppingStory() {
  const { data, go } = useApp();
  const inspiration = data.looks[1] || data.looks[0];
  return (
    <section
      className="photo-story"
      id="photo-shopping"
      aria-labelledby="photo-story-title"
    >
      <div className="photo-story-visual" aria-hidden="true">
        <div className="story-orbit" />
        <span className="story-outline-type">FYND</span>
        {inspiration && (
          <div className="story-photo-frame">
            <img src={inspiration.image} alt="" loading="lazy" />
            <span>
              <Camera size={17} />A little inspiration.
            </span>
          </div>
        )}
        <div className="story-glass-note">
          <ScanLine size={26} />
          <span>
            One photo.
            <br />
            <b>So many possibilities.</b>
          </span>
          <ArrowUpRight size={18} />
        </div>
        <span className="story-small-type">
          YOUR CAMERA ROLL HAS POTENTIAL.
        </span>
      </div>
      <div className="photo-story-copy">
        <span className="eyebrow">THE PHOTO-SHOPPING WAY</span>
        <h2 id="photo-story-title">
          That saved photo?
          <br />
          <em>Start there.</em>
        </h2>
        <p>Turn a look you love into pieces you can make your own.</p>
        <ol>
          <li>
            <span>01</span>
            <div>
              <h3>Bring the inspiration.</h3>
              <p>Upload a photo that caught your eye.</p>
            </div>
          </li>
          <li>
            <span>02</span>
            <div>
              <h3>Find your kind of pieces.</h3>
              <p>Review AI suggestions or request private seller offers.</p>
            </div>
          </li>
          <li>
            <span>03</span>
            <div>
              <h3>Make the final call.</h3>
              <p>Confirm sizes and budget, then build one bag.</p>
            </div>
          </li>
        </ol>
        <button className="story-fynd-action" onClick={() => go("/find")}>
          <Camera size={18} aria-hidden="true" />
          Try photo shopping
          <ArrowUpRight size={17} aria-hidden="true" />
        </button>
        <span className="story-privacy">
          <LockKeyhole size={13} aria-hidden="true" />
          Your photo stays private. Suggestions stay yours to review.
        </span>
      </div>
    </section>
  );
}
