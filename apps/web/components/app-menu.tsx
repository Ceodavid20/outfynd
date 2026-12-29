"use client";
import { useId, useState } from "react";
import { Search, type LucideIcon } from "lucide-react";
import { Modal } from "./ui";

export type MenuTone =
  "ink" | "green" | "violet" | "blue" | "rose" | "sand" | "teal" | "orange";
export type AppMenuItem = {
  path: string;
  label: string;
  icon: LucideIcon;
  tone: MenuTone;
  accessibleLabel?: string;
  badge?: number;
  badgeLabel?: string;
};

export function AppTile({
  item,
  active = false,
  onClick,
  opensMenu = false,
  expanded = false,
}: {
  item: AppMenuItem;
  active?: boolean;
  onClick: () => void;
  opensMenu?: boolean;
  expanded?: boolean;
}) {
  const badgeId = useId();
  return (
    <button
      type="button"
      className={"app-tile menu-tone-" + item.tone}
      aria-label={item.accessibleLabel || item.label}
      aria-describedby={item.badge ? badgeId : undefined}
      aria-current={active ? "page" : undefined}
      aria-haspopup={opensMenu ? "dialog" : undefined}
      aria-expanded={opensMenu ? expanded : undefined}
      onClick={onClick}
    >
      <span className="app-icon" aria-hidden="true">
        <item.icon />
        {!!item.badge && (
          <span className="app-badge">
            {item.badge > 99 ? "99+" : item.badge}
          </span>
        )}
      </span>
      <span className="app-name">{item.label}</span>
      {!!item.badge && (
        <span className="visually-hidden" id={badgeId}>
          {item.badge} {item.badgeLabel || "items"}
        </span>
      )}
    </button>
  );
}

export function AppLauncher({
  items,
  active,
  navigate,
  close,
  business = false,
}: {
  items: AppMenuItem[];
  active: (path: string) => boolean;
  navigate: (path: string) => void;
  close: () => void;
  business?: boolean;
}) {
  const [search, setSearch] = useState("");
  const matches = items.filter((item) =>
    `${item.label} ${item.accessibleLabel || ""}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <Modal title={business ? "Business apps" : "Your apps"} onClose={close}>
      <div className="app-launcher">
        <p>
          {business
            ? "Your business, one tap away."
            : "Your style, one tap away."}
        </p>
        <label className="app-menu-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search apps"
            placeholder="Search apps"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              close();
            }}
          />
        </label>
        <nav
          className="app-launcher-grid"
          aria-label={business ? "All business apps" : "All shopper apps"}
        >
          {matches.map((item) => (
            <AppTile
              key={item.path}
              item={item}
              active={active(item.path)}
              onClick={() => {
                close();
                navigate(item.path);
              }}
            />
          ))}
        </nav>
        {!matches.length && (
          <p className="app-menu-empty" role="status">
            No apps match “{search}”. Try another name.
          </p>
        )}
        <p className="app-menu-caption">
          outfynd {business ? "sellers" : "· See it. Fynd it. Wear it."}
        </p>
      </div>
    </Modal>
  );
}
