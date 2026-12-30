"use client";
import { useMarket } from "./market-context";
import { useState } from "react";
import { Check, ShoppingBag, X } from "lucide-react";
import {
  reviewPhotoFit,
  type AIGarment,
  type PhotoFitChoice,
} from "@outfynd/domain";
import { useApp } from "./context";
import { Primary } from "./ui";

export default function PhotoFitReview({
  choices,
  garments,
  selected,
  onRemove,
  onReview,
  onClear,
}: {
  choices: PhotoFitChoice[];
  garments: AIGarment[];
  selected: string[];
  onRemove: (garmentId: string) => void;
  onReview: (choice: PhotoFitChoice) => void;
  onClear: () => void;
}) {
  const { money } = useMarket();
  const { data, send, go, refresh } = useApp(),
    [error, setError] = useState("");
  const review = reviewPhotoFit(choices, data.products, data.bag);
  const remaining = selected.filter(
    (id) => !choices.some((choice) => choice.garmentId === id),
  ).length;
  return (
    <section className="ai-fit-review" aria-label="Your photo fit">
      <div className="between">
        <div>
          <span className="eyebrow">PUT IT TOGETHER</span>
          <h4>Your photo fit</h4>
        </div>
        <span className="ai-fit-count" role="status" aria-atomic="true">
          {choices.length} chosen
        </span>
      </div>
      {!choices.length ? (
        <div className="fynd-empty-fit">
          <ShoppingBag size={24} aria-hidden="true" />
          <p>
            Choose a listing and size for each piece you want. “Use in my fit”
            keeps it here while you compare the rest.
          </p>
          <span>One piece or the whole look. You decide.</span>
        </div>
      ) : (
        <>
          <p className="fynd-size-assurance">
            <Check size={14} aria-hidden="true" />
            Every selected size was confirmed by you.
          </p>
          <ul className="ai-fit-items">
            {review.rows.map(({ choice, product, variant, issue }) => {
              const garment = garments.find(
                  (garment) => garment.id === choice.garmentId,
                ),
                piece =
                  garments.findIndex(
                    (garment) => garment.id === choice.garmentId,
                  ) + 1;
              return (
                <li key={choice.garmentId}>
                  {product && <img src={product.image} alt="" />}
                  <div>
                    <small>
                      Piece {piece} · {garment?.category}
                    </small>
                    <b>{product?.name || "Selected piece unavailable"}</b>
                    <span>
                      {variant?.size || "Size unavailable"}
                      {product ? " · " + product.colour : ""}
                    </span>
                    <strong>{money(choice.price)}</strong>
                    {issue && (
                      <p className="ai-fit-issue" role="alert">
                        {issue === "price_changed"
                          ? "Price changed to " +
                            money(product!.price) +
                            ". Review it again."
                          : issue === "quantity_limit"
                            ? "Your bag can contain up to 10 of this size."
                            : issue === "insufficient_stock"
                              ? "There is not enough stock for these choices and the units already in your bag."
                              : "This listing or size is no longer available. Choose another piece."}
                      </p>
                    )}
                    <button
                      type="button"
                      className="text-button"
                      aria-label={"Change piece " + piece + " selection"}
                      onClick={() => {
                        setError("");
                        onReview(choice);
                      }}
                    >
                      Change
                    </button>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={
                      "Remove " +
                      (product?.name || "unavailable piece") +
                      " from photo fit"
                    }
                    onClick={() => {
                      setError("");
                      onRemove(choice.garmentId);
                    }}
                  >
                    <X size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="ai-fit-subtotal">
            <span>Selected pieces total</span>
            <b data-testid="photo-fit-subtotal">{money(review.subtotal)}</b>
          </div>
          <p className="small-note">
            {remaining
              ? remaining +
                " more " +
                (remaining === 1 ? "piece is" : "pieces are") +
                " still to choose. You can add only the pieces chosen above. "
              : ""}
            Delivery is calculated in your bag.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Primary
            disabled={!review.canAdd}
            onClick={async () => {
              if (!review.canAdd) return;
              setError("");
              const result = await send({
                action: "addBag",
                items: review.items,
              });
              if (result) {
                onClear();
                go("/bag");
              } else {
                await refresh();
                setError(
                  "The fit could not be added. Review current prices and stock before trying again.",
                );
              }
            }}
          >
            Add {choices.length} chosen{" "}
            {choices.length === 1 ? "piece" : "pieces"} to bag
            <ShoppingBag size={17} />
          </Primary>
        </>
      )}
    </section>
  );
}
