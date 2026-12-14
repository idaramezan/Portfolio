import { useEffect, useState, type ReactNode, type RefObject } from "react";

export default function MobilePurchaseBar({ button, price, label, onAdd, disabled }: {
  button: RefObject<HTMLButtonElement | null>;
  price: ReactNode;
  label: string;
  onAdd: () => void;
  disabled?: boolean;
}) {
  const [outsideViewport, setOutsideViewport] = useState(false);
  useEffect(() => {
    const target = button.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOutsideViewport(!entry.isIntersecting));
    observer.observe(target);
    return () => observer.disconnect();
  }, [button, disabled]);
  if (!outsideViewport || disabled) return null;
  return <div className="mobile-purchase-bar">
    <strong>{price}</strong>
    <button type="button" className="button-primary" onClick={onAdd}>{label}</button>
  </div>;
}
