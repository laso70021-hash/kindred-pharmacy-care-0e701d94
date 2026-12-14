import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
/** Window rows inside the existing bounded product browser, including variable-height labels. */
export function VirtualProductGrid<T>({
  items,
  scrollElement,
  renderItem,
  compact = false,
}: {
  items: T[];
  scrollElement: RefObject<HTMLElement | null>;
  renderItem: (item: T) => ReactNode;
  compact?: boolean;
}) {
  const [cols, setCols] = useState(compact ? 5 : 3);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (scrollElement.current) scrollElement.current.scrollTop = 0;
    setReady(true);
  }, [scrollElement]);
  useEffect(() => {
    const el = scrollElement.current;
    if (!el) return;
    const resize = () => {
      const width = el.clientWidth;
      if (!width) return;
      setCols(
        compact
          ? Math.max(2, Math.min(6, Math.floor(width / 150)))
          : width >= 660
            ? 4
            : width >= 480
              ? 3
              : 2,
      );
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [compact, scrollElement]);
  const gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  const virtual = useVirtualizer({
    enabled: ready && items.length > 80,
    count: Math.ceil(items.length / cols),
    getScrollElement: () => scrollElement.current,
    estimateSize: () => 230,
    measureElement: (element) => element.getBoundingClientRect().height || 230,
    overscan: 2,
    initialRect: { width: 800, height: 500 },
  });
  useEffect(() => {
    virtual.measure();
  }, [cols, virtual]);
  if (items.length <= 80)
    return (
      <div className="grid gap-3" style={{ gridTemplateColumns }}>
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
          className="grid gap-3"
          style={{
            gridTemplateColumns,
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
