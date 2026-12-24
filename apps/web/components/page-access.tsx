"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export default function PageAccess() {
  const path = usePathname();
  const previous = useRef(path);
  useEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    const focusMain = () => {
      const main = document.getElementById("main-content");
      if (!main) return false;
      main.focus({ preventScroll: true });
      return document.activeElement === main;
    };
    // A route can mount its main content after its initial data request.
    const observer = new MutationObserver(() => {
      if (focusMain()) observer.disconnect();
    });
    const frame = requestAnimationFrame(() => {
      if (!focusMain())
        observer.observe(document.body, { childList: true, subtree: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [path]);

  return (
    <a
      className="skip-link"
      href="#main-content"
      onClick={(event) => {
        const main = document.getElementById("main-content");
        if (!main) return;
        event.preventDefault();
        main.focus({ preventScroll: true });
        main.scrollIntoView({ block: "start" });
      }}
    >
      Skip to main content
    </a>
  );
}
