export default function Loading() {
  return (
    <div className="route-loading" aria-busy="true" aria-label="Caricamento">
      <div className="skeleton-heading">
        <span className="skeleton-line skeleton-short" />
        <span className="skeleton-line skeleton-title" />
      </div>
      <div className="skeleton-card skeleton-hero" />
      <div className="skeleton-grid">
        <div className="skeleton-card" />
        <div className="skeleton-card" />
      </div>
      <div className="skeleton-grid">
        <div className="skeleton-card skeleton-tall" />
        <div className="skeleton-card skeleton-tall" />
      </div>
    </div>
  );
}
