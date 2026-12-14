import { useEffect, useState, type CSSProperties } from "react";

function sizedUrl(src: string, width: number) {
  if (!src.startsWith("/api/product-images/") || /\.gif(?:\?|$)/i.test(src))
    return src;
  const separator = src.includes("?") ? "&" : "?";
  return `${src}${separator}w=${width}`;
}

export default function ProgressiveImage({
  src,
  alt,
  className = "",
  style,
  priority = false,
  eager = false,
  immediate = false,
  fallbackSources = [],
  sizes = "(max-width: 700px) 92vw, (max-width: 1200px) 50vw, 33vw",
}: {
  src: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  priority?: boolean;
  sizes?: string;
  eager?: boolean;
  immediate?: boolean;
  fallbackSources?: string[];
}) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const source = sourceIndex ? fallbackSources[sourceIndex - 1] ?? src : src;
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [original, setOriginal] = useState(false);
  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    setOriginal(false);
    setSourceIndex(0);
  }, [src]);

  const responsive =
    !original && source.startsWith("/api/product-images/") && !/\.gif(?:\?|$)/i.test(source);
  if (failed) return <span className="absolute inset-0 grid place-items-center p-2 text-center text-xs text-neutral-600" role="img" aria-label={alt}>Image unavailable</span>;

  return (
    <img
      key={source}
      src={responsive ? sizedUrl(source, immediate ? 640 : 1200) : source}
      srcSet={
        responsive
          ? [360, 640, 960, 1200, 1600]
              .map((width) => `${sizedUrl(source, width)} ${width}w`)
              .join(", ")
          : undefined
      }
      sizes={responsive ? sizes : undefined}
      alt={alt}
      className={`progressive-image ${loaded || immediate ? "progressive-image--loaded" : ""} ${className}`.trim()}
      style={style}
      loading={priority || eager ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => {
        if (responsive) setOriginal(true);
        else if (sourceIndex < fallbackSources.length) {
          setOriginal(false);
          setSourceIndex(sourceIndex + 1);
        } else setFailed(true);
      }}
    />
  );
}
