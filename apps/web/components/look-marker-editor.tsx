"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { LookItem, Product } from "@outfynd/domain";
import { Field } from "./ui";

const bounded = (value: number) => Math.max(0, Math.min(1, value));

export default function LookMarkerEditor({
  image,
  items,
  products,
  onChange,
}: {
  image: string;
  items: LookItem[];
  products: Pick<Product, "id" | "name">[];
  onChange: (item: LookItem) => void;
}) {
  const [selectedId, setSelectedId] = useState(items[0]?.productId || "");
  const dragging = useRef<string | null>(null);
  const selected =
    items.find((item) => item.productId === selectedId) || items[0];
  const name = (id: string) =>
    products.find((product) => product.id === id)?.name || "Tagged piece";

  function place(event: PointerEvent<HTMLDivElement>, productId: string) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    onChange({
      productId,
      x: bounded((event.clientX - rect.left) / rect.width),
      y: bounded((event.clientY - rect.top) / rect.height),
    });
  }

  return (
    <section
      className="look-marker-editor"
      aria-label="Position product markers"
    >
      <h3>Place your product rings</h3>
      <p className="small-note" id="marker-editor-help">
        Choose a piece, then tap its spot on the photo or drag its ring. Focus a
        ring and use the arrow keys to move it; hold Shift for bigger steps.
      </p>
      {selected ? (
        <Field label="Piece to position">
          <select
            value={selected.productId}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {items.map((item, index) => (
              <option key={item.productId} value={item.productId}>
                {index + 1}. {name(item.productId)}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <p className="small-note">Tag a piece above to place its ring.</p>
      )}
      <div
        className="marker-placement-canvas"
        onPointerDown={(event) => {
          if (!selected || !event.isPrimary || event.button !== 0) return;
          const target = (
            event.target as HTMLElement
          ).closest<HTMLButtonElement>("[data-marker-product]");
          const id = target?.dataset.markerProduct || selected.productId;
          setSelectedId(id);
          dragging.current = id;
          event.currentTarget.setPointerCapture(event.pointerId);
          // Selecting a ring preserves its position until it is dragged.
          if (!target) place(event, id);
        }}
        onPointerMove={(event) => {
          if (dragging.current) place(event, dragging.current);
        }}
        onPointerUp={() => {
          dragging.current = null;
        }}
        onPointerCancel={() => {
          dragging.current = null;
        }}
        onLostPointerCapture={() => {
          dragging.current = null;
        }}
      >
        <img
          src={image}
          alt="Outfit photo with editable product rings"
          draggable={false}
        />
        {items.map((item, index) => (
          <button
            key={item.productId}
            type="button"
            className="placement-marker"
            data-marker-product={item.productId}
            style={{ left: item.x * 100 + "%", top: item.y * 100 + "%" }}
            aria-label={"Position " + name(item.productId)}
            aria-pressed={selected?.productId === item.productId}
            aria-describedby="marker-editor-help"
            onClick={() => setSelectedId(item.productId)}
            onKeyDown={(event) => {
              const direction = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              }[event.key];
              if (!direction) return;
              event.preventDefault();
              const step = event.shiftKey ? 0.05 : 0.01;
              setSelectedId(item.productId);
              onChange({
                ...item,
                x: bounded(
                  Math.round((item.x + direction[0] * step) * 10000) / 10000,
                ),
                y: bounded(
                  Math.round((item.y + direction[1] * step) * 10000) / 10000,
                ),
              });
            }}
          >
            {index + 1}
          </button>
        ))}
      </div>
      {selected && (
        <div className="form-grid marker-position-fields">
          <Field label="Horizontal position (%)">
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={Math.round(selected.x * 100)}
              onChange={(event) =>
                onChange({
                  ...selected,
                  x: bounded(Number(event.target.value) / 100),
                })
              }
            />
          </Field>
          <Field label="Vertical position (%)">
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={Math.round(selected.y * 100)}
              onChange={(event) =>
                onChange({
                  ...selected,
                  y: bounded(Number(event.target.value) / 100),
                })
              }
            />
          </Field>
        </div>
      )}
    </section>
  );
}
