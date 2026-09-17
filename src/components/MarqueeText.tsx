import { useLayoutEffect, useRef, useState, type ElementType } from "react";

interface MarqueeTextProps {
  text: string;
  className: string;
  as?: "h3" | "p";
}

export const MarqueeText = ({ text, className, as: Tag = "p" }: MarqueeTextProps) => {
  const ref = useRef<HTMLElement>(null);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const span = el.querySelector("span");
    if (!span) return;

    const measure = () => {
      const distance = el.clientWidth - span.scrollWidth;
      const isOverflow = distance < -1;
      setOverflows(isOverflow);
      span.style.setProperty("--marquee-distance", isOverflow ? `${distance}px` : "0px");
    };

    measure();
    const fontsReady = document.fonts?.ready.then(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);

    return () => {
      observer.disconnect();
      void fontsReady;
    };
  }, [text]);

  const Component = Tag as ElementType;

  return (
    <Component
      ref={ref}
      className={`${className}${overflows ? " is-overflowing" : ""}`}
      title={text}
    >
      <span>{text}</span>
    </Component>
  );
};
