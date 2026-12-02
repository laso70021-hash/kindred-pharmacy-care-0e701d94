import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { enterPosMode } from "@/lib/pos-mode";
import "./pos-workstation.css";

/** Render outside the workspace shell so administrator banners cannot occupy the till. */
export function PosMode({ children }: { children: ReactNode }) {
  const [container] = useState(() => document.createElement("div"));
  useLayoutEffect(() => {
    container.className = "pos-focus-mode font-sans antialiased";
    const background = Array.from(document.body.children).filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement && !["SCRIPT", "STYLE"].includes(element.tagName),
    );
    const previous = background.map((element) => ({ element, inert: element.inert }));
    const overflow = document.body.style.overflow;
    document.body.appendChild(container);
    previous.forEach(({ element }) => {
      element.inert = true;
    });
    document.body.style.overflow = "hidden";
    const leave = enterPosMode();
    container.querySelector<HTMLInputElement>("input")?.focus();
    return () => {
      leave();
      previous.forEach(({ element, inert }) => {
        element.inert = inert;
      });
      document.body.style.overflow = overflow;
      container.remove();
    };
  }, [container]);
  return createPortal(<main aria-label="POS mode">{children}</main>, container);
}
