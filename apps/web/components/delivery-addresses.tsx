"use client";
import { useState } from "react";
import {
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { type AddressInput, type DeliveryAddress } from "@outfynd/domain";
import { countryName } from "../../../packages/domain/src/international";
import { useApp } from "./context";
import { useMarket } from "./market-context";
import { Header, Modal, Field, Primary } from "./ui";
import { LocationFields } from "./regional-inputs";

export function AddressEditor({
  value,
  initial,
  onSaved,
  onClose,
}: {
  value?: DeliveryAddress;
  initial?: Partial<AddressInput>;
  onSaved: (address: DeliveryAddress) => void;
  onClose: () => void;
}) {
  const { data, send, busy } = useApp();
  const market = useMarket();
  const [country, setCountry] = useState(
    value?.country || initial?.country || data.user?.country || market.country,
  );
  const [city, setCity] = useState(
    value?.city || initial?.city || data.user?.city || "",
  );
  const [failed, setFailed] = useState(false);
  return (
    <Modal
      title={value ? "Edit delivery address" : "Add delivery address"}
      onClose={onClose}
    >
      <p className="muted">
        Save a place for your next fynd. Postal codes and regions are optional;
        enter the details used where you live.
      </p>
      <form
        className="address-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setFailed(false);
          const fields = new FormData(event.currentTarget);
          const str = (key: string) => String(fields.get(key) || "");
          const result = await send({
            action: "saveAddress",
            ...(value ? { id: value.id, version: value.version } : {}),
            label: str("label"),
            recipient: str("recipient"),
            country,
            city,
            address: str("address"),
            region: str("region"),
            postalCode: str("postalCode"),
            makeDefault: fields.get("makeDefault") === "on",
          });
          if (result?.address) onSaved(result.address);
          else setFailed(true);
        }}
      >
        <Field label="Address label">
          <input
            name="label"
            required
            maxLength={40}
            defaultValue={value?.label || initial?.label || ""}
            placeholder="Home, work, somewhere you love"
            autoComplete="off"
          />
        </Field>
        <Field label="Recipient name">
          <input
            name="recipient"
            required
            minLength={1}
            maxLength={100}
            defaultValue={
              value?.recipient || initial?.recipient || data.user?.name || ""
            }
            autoComplete="shipping name"
          />
        </Field>
        <LocationFields
          country={country}
          city={city}
          onCountryChange={(next) => {
            setCountry(next);
            setCity("");
          }}
          onCityChange={setCity}
        />
        <Field label="Address lines">
          <textarea
            name="address"
            required
            minLength={3}
            maxLength={500}
            rows={3}
            defaultValue={value?.address || initial?.address || ""}
            placeholder="Street, building, apartment and delivery instructions"
            autoComplete="shipping street-address"
          />
        </Field>
        <Field label="State, province or region (optional)">
          <input
            key={country + "-region"}
            name="region"
            maxLength={120}
            defaultValue={
              country ===
              (value?.country ||
                initial?.country ||
                data.user?.country ||
                market.country)
                ? value?.region || initial?.region || ""
                : ""
            }
            autoComplete="shipping address-level1"
          />
        </Field>
        <Field label="Postal code (optional)">
          <input
            key={country + "-postal"}
            name="postalCode"
            maxLength={24}
            defaultValue={
              country ===
              (value?.country ||
                initial?.country ||
                data.user?.country ||
                market.country)
                ? value?.postalCode || initial?.postalCode || ""
                : ""
            }
            autoComplete="shipping postal-code"
          />
        </Field>
        <label className="address-default">
          <input
            name="makeDefault"
            type="checkbox"
            disabled={value?.isDefault}
            defaultChecked={value?.isDefault || !data.addresses.length}
          />
          Use as my default delivery address
        </label>
        {failed && (
          <p role="alert" className="small-note">
            The address wasn’t saved. Your details are still here; check the
            message and try again.
          </p>
        )}
        <Primary type="submit" disabled={busy}>
          Save address
          <Check size={18} />
        </Primary>
      </form>
    </Modal>
  );
}

export function AddressDetails({ address }: { address: DeliveryAddress }) {
  return (
    <div className="address-details">
      <b>{address.recipient}</b>
      <p>{address.address}</p>
      <p>
        {[address.city, address.region, address.postalCode]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p>{countryName(address.country)}</p>
    </div>
  );
}

export default function AddressBook() {
  const { data, send, busy, signIn } = useApp();
  const [editor, setEditor] = useState<DeliveryAddress | "new" | null>(null);
  const [removing, setRemoving] = useState<DeliveryAddress | null>(null);
  return (
    <>
      <Header title="Delivery addresses" back />
      <div className="page-scroll padded address-book">
        <section className="address-intro">
          <span className="eyebrow">YOUR PLACES</span>
          <h2>Where your next look lands.</h2>
          <p>
            A familiar place, ready for checkout. Your saved addresses are
            private to your account.
          </p>
        </section>
        {!data.user ? (
          <Primary onClick={signIn}>
            Sign in to save addresses
            <ArrowUpRight size={18} />
          </Primary>
        ) : (
          <>
            <div className="address-book-toolbar">
              <span>{data.addresses.length} of 10 places saved</span>
              <button
                className="secondary"
                disabled={data.addresses.length >= 10 || busy}
                onClick={() => setEditor("new")}
              >
                <Plus size={17} />
                Add address
              </button>
            </div>
            {!data.addresses.length && (
              <div className="address-empty">
                <MapPin size={34} />
                <h3>A place to call yours.</h3>
                <p>
                  Save your first delivery address. It will be ready the next
                  time you check out.
                </p>
              </div>
            )}
            <div className="address-grid">
              {data.addresses.map((address) => (
                <article
                  className="address-card"
                  key={address.id}
                  aria-label={address.label + " address"}
                >
                  <div className="address-card-heading">
                    <h3>
                      <MapPin size={18} />
                      {address.label}
                    </h3>
                    {address.isDefault && (
                      <span className="address-badge">
                        <Check size={12} />
                        Default
                      </span>
                    )}
                  </div>
                  <AddressDetails address={address} />
                  <div className="address-actions">
                    <button
                      disabled={busy}
                      onClick={() => setEditor(address)}
                      aria-label={"Edit " + address.label}
                    >
                      <Pencil size={15} />
                      Edit
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => setRemoving(address)}
                      aria-label={"Remove " + address.label}
                    >
                      <Trash2 size={15} />
                      Remove
                    </button>
                    {!address.isDefault && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          void send({
                            action: "defaultAddress",
                            id: address.id,
                            version: address.version,
                          })
                        }
                        aria-label={
                          "Make " + address.label + " the default address"
                        }
                      >
                        Make default
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <p className="small-note">
              Saving an address checks the entered fields. Delivery availability
              is confirmed at checkout.
            </p>
          </>
        )}
      </div>
      {editor && (
        <AddressEditor
          value={editor === "new" ? undefined : editor}
          onClose={() => setEditor(null)}
          onSaved={() => setEditor(null)}
        />
      )}
      {removing && (
        <Modal
          title="Remove delivery address?"
          onClose={() => setRemoving(null)}
        >
          <p>
            Remove {removing.label} from your saved places? Existing orders keep
            their delivery details.
          </p>
          <Primary
            disabled={busy}
            onClick={async () => {
              if (
                await send({
                  action: "deleteAddress",
                  id: removing.id,
                  version: removing.version,
                })
              ) {
                setRemoving(null);
                document.getElementById("main-content")?.focus();
              }
            }}
          >
            Remove address
            <Trash2 size={17} />
          </Primary>
        </Modal>
      )}
    </>
  );
}
