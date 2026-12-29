"use client";
import {
  useEffect,
  useRef,
  useId,
  isValidElement,
  cloneElement,
  type ReactNode,
  type ReactElement,
} from "react";
import {
  ArrowLeft,
  X,
  ShoppingBag,
  ArrowUpRight,
  Search,
  Camera,
  Check,
} from "lucide-react";
import { useApp } from "./context";
import { AppMenuButton } from "./app-menu-context";
export function IconButton({
  label,
  children,
  onClick,
  className = "",
  pressed,
  disabled,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  className?: string;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      className={"icon-button " + className}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function BagButton() {
  const { data, go } = useApp();
  const count = data.bag.reduce((n, b) => n + b.quantity, 0);
  return (
    <IconButton
      label={`Shopping bag${count ? ", " + count + " pieces" : ""}`}
      onClick={() => go("/bag")}
    >
      <ShoppingBag />
      {count > 0 && <span className="bag-count">{count}</span>}
    </IconButton>
  );
}
export function Header({
  title,
  back = false,
  bag = true,
  children,
}: {
  title: string;
  back?: boolean;
  bag?: boolean;
  children?: ReactNode;
}) {
  const app = useApp();
  return (
    <header className="page-header">
      {back && (
        <IconButton label="Back" onClick={app.back}>
          <ArrowLeft />
        </IconButton>
      )}
      {!back && <AppMenuButton className="header-menu-trigger" />}
      <h1>{title}</h1>
      {children}
      {bag && <BagButton />}
    </header>
  );
}
export function Primary({
  children,
  onClick,
  disabled = false,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const { busy } = useApp();
  return (
    <button
      type={type}
      className="primary"
      onClick={onClick}
      disabled={disabled || busy}
    >
      {children}
    </button>
  );
}
export function Empty({
  title,
  detail,
  action = "Explore looks",
  path = "/explore",
}: {
  title: string;
  detail: string;
  action?: string;
  path?: string;
}) {
  const { go } = useApp();
  return (
    <div className="empty">
      <img src="/brand/icon.svg" alt="" />
      <h2>{title}</h2>
      <p>{detail}</p>
      <button className="secondary" onClick={() => go(path)}>
        {action}
        <ArrowUpRight size={18} />
      </button>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    const opener = document.activeElement;
    d?.showModal();
    return () => {
      d?.close();
      const remainingDialog = document.querySelector("dialog[open]");
      if (
        opener instanceof HTMLElement &&
        opener.isConnected &&
        !opener.matches(":disabled") &&
        (!remainingDialog || remainingDialog.contains(opener))
      ) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);
  return (
    <dialog
      className="modal"
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== "Tab" || event.defaultPrevented) return;
        const dialog = event.currentTarget;
        if ((event.target as HTMLElement).closest("dialog") !== dialog) return;
        const controls = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            "button, input, select, textarea, a[href], summary, [tabindex], [contenteditable=true]",
          ),
        ).filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.matches(":disabled") &&
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== "hidden",
        );
        const first = controls[0],
          last = controls.at(-1);
        if (!first || !last) {
          event.preventDefault();
          dialog.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <IconButton label="Close dialog" onClick={onClose}>
          <X />
        </IconButton>
      </header>
      {children}
    </dialog>
  );
}
export function DemoNotice({
  children = "Local demo. Payments, identity checks, delivery and payouts are simulated.",
}: {
  children?: ReactNode;
}) {
  return (
    <p className="demo-notice">
      <span className="status-dot" />
      {children}
    </p>
  );
}
export function SearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { go } = useApp();
  return (
    <div className="search-box">
      <Search size={21} />
      <input
        aria-label="Search looks or pieces"
        placeholder="Search looks or pieces"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        type="search"
      />
      <IconButton label="Search with a photo" onClick={() => go("/find")}>
        <Camera size={22} />
      </IconButton>
    </div>
  );
}
export function Status({ children }: { children: ReactNode }) {
  return <span className="status">{children}</span>;
}
export function CheckLabel({
  checked,
  children,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  children: ReactNode;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="check-label"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
    >
      <span className={"check-box " + (checked ? "checked" : "")}>
        {checked && <Check size={15} />}
      </span>
      {children}
    </button>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {isValidElement(children)
        ? cloneElement(children as ReactElement<Record<string, unknown>>, {
            id,
            "aria-label":
              (children.props as Record<string, unknown>)["aria-label"] ||
              label,
          })
        : children}
    </div>
  );
}
export function dateInput(iso: string) {
  return new Date(iso).toISOString().slice(0, 16);
}
