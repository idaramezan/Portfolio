export function AdminThumbnail({
  src,
  compact = false,
}: {
  src?: string | null;
  compact?: boolean;
}) {
  const size = compact ? 40 : 48;
  return (
    <span className="admin-thumbnail" data-compact={compact || undefined} aria-hidden="true">
      {src && <img src={src} alt="" width={size} height={size} loading="lazy" />}
    </span>
  );
}
