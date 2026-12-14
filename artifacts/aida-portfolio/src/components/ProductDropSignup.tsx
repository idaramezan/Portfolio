import { useState } from "react";
import type { ProductDrop } from "@/hooks/use-product-drops";

export default function ProductDropSignup({ drop, productId, now, locale, country, format }: {
  drop: ProductDrop;
  productId: string;
  now: number;
  locale: "en" | "tr";
  country?: string;
  format?: string;
}) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const tr = locale === "tr";
  if (drop.status === "cancelled")
    return <p>{tr ? "Bu satış ertelendi." : "This release is on hold."}</p>;
  const seconds = Math.max(0, Math.ceil((Date.parse(drop.release_at) - now) / 1000));
  const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
  return (
    <section className="mt-5 border-t border-ink/15 pt-5">
      <p className="eyebrow">{tr ? "YAKINDA SATIŞTA" : "COMING SOON"}</p>
      <p className="mt-2">{tr ? "Satışın başlamasına kalan süre" : "Available to order in"}</p>
      <div role="timer" className="my-3 grid max-w-xs grid-cols-4 gap-2 text-center">
        {values.map((value, index) => (
          <div key={index}>
            <strong className="block font-serif text-2xl tabular-nums">{String(value).padStart(2, "0")}</strong>
            <small>{(tr ? ["GÜN", "SAAT", "DAKİKA", "SANİYE"] : ["DAYS", "HOURS", "MINUTES", "SECONDS"])[index]}</small>
          </div>
        ))}
      </div>
      <time dateTime={drop.release_at}>{new Intl.DateTimeFormat(locale, {
        timeZone: "Europe/Istanbul", year: "numeric", month: "long", day: "numeric",
        hour: "numeric", minute: "2-digit",
      }).format(new Date(drop.release_at))} — {tr ? "İstanbul saati" : "Istanbul time"} (UTC+3)</time>
      {drop.description && <p className="mt-2">{drop.description}</p>}
      <p className="mt-3 font-semibold">{tr ? "Satışı kaçırma." : "Don’t miss the release."}</p>
      {state === "done" ? (
        <p role="status">{tr ? "Artık listemdesin! Satış başladığında sana haber vereceğim." : "You're on the list! I'll let you know as soon as this release becomes available."}</p>
      ) : (
        <form className="mt-4 grid max-w-sm gap-3" onSubmit={async (event) => {
          event.preventDefault();
          if (state === "busy") return;
          setState("busy");
          try {
            const response = await fetch("/api/newsletter", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email, productDropId: drop.id, productId, locale, country, format, consentToStudioLetter: consent }),
            });
            setState(response.ok ? "done" : "error");
          } catch {
            setState("error");
          }
        }}>
          <input className="border border-ink/15 p-3" type="email" required maxLength={254} value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-label={tr ? "E-posta adresin" : "Your email address"}
            placeholder={tr ? "E-posta adresin" : "Your email address"} />
          <p className="text-sm">{tr ? "Bu ürün satışa çıktığında bir e-posta alacaksın." : "We’ll email you when this product is released."}</p>
          <label className="text-sm"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> {tr ? "Atölye haberlerine de abone olmak istiyorum (isteğe bağlı)." : "Also subscribe me to studio news (optional)."}</label>
          <button className="button-primary" disabled={state === "busy"}>{tr ? "Satış başladığında bana haber ver" : "Notify me when it's available"}</button>
          {state === "error" && <p role="alert">{tr ? "Kayıt başarısız. Tekrar dene." : "Signup failed. Please try again."}</p>}
          <small>{tr ? "Spam yok. Sadece önemli duyurular ve ara sıra atölyeden haberler." : "No spam. Just important releases and occasional studio updates."}</small>
        </form>
      )}
    </section>
  );
}
