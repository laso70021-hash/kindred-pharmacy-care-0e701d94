import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
/** Window rows inside the existing bounded product browser, including variable-height labels. */
export function VirtualProductGrid<T>({
  items,
  scrollElement,
  renderItem,
}: {
  items: T[];
  scrollElement: RefObject<HTMLElement | null>;
  renderItem: (item: T) => ReactNode;
}) {
  const columns = () =>
    typeof window === "undefined"
      ? 3
      : window.innerWidth >= 1280
        ? 4
        : window.innerWidth >= 640
          ? 3
          : 2;
  const [cols, setCols] = useState(columns);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (scrollElement.current) scrollElement.current.scrollTop = 0;
    setReady(true);
  }, [scrollElement]);
  useEffect(() => {
    const resize = () => setCols(columns());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const virtual = useVirtualizer({
    enabled: ready && items.length > 80,
    count: Math.ceil(items.length / cols),
    getScrollElement: () => scrollElement.current,
    estimateSize: () => 164,
    measureElement: (element) => element.getBoundingClientRect().height || 164,
    overscan: 2,
    initialRect: { width: 800, height: 500 },
  });
  useEffect(() => {
    virtual.measure();
  }, [cols, virtual]);
  if (items.length <= 80)
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
        {items.map(renderItem)}
      </div>
    );
  return (
    <div style={{ height: virtual.getTotalSize(), width: "100%", position: "relative" }}>
      {virtual.getVirtualItems().map((row) => (
        <div
          key={row.key}
          data-index={row.index}
          ref={virtual.measureElement}
          className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            paddingBottom: 10,
            transform: `translateY(${row.start}px)`,
          }}
        >
          {items.slice(row.index * cols, (row.index + 1) * cols).map(renderItem)}
        </div>
      ))}
    </div>
  );
}
