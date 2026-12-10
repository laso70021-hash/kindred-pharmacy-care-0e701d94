import { useEffect, useRef, type ReactNode } from "react";
import "./pos-workstation.css";

/** Shared POS rule: bound the workstation to the visible viewport; scroll panes, not the page. */
export function PosWorkstation({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = element.current;
    if (!root) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const viewport = window.visualViewport;
        const bottom = (viewport?.height ?? window.innerHeight) + (viewport?.offsetTop ?? 0);
        const height = Math.max(160, Math.floor(bottom - root.getBoundingClientRect().top - 12));
        if (root.style.getPropertyValue("--pos-height") !== `${height}px`)
          root.style.setProperty("--pos-height", `${height}px`);
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (root.parentElement) observer.observe(root.parentElement);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("scroll", measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("scroll", measure);
    };
  }, []);
  return (
    <div ref={element} className={`pos-workstation ${className}`}>
      {children}
    </div>
  );
}
