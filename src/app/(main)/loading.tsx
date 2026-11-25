import Image from "next/image";

export default function Loading() {
  return (
    <div className="route-loading" aria-busy="true" aria-label="Caricamento">
      <div className="route-loading-top">
        <Image
          className="route-loading-logo"
          src="/birre-logo.png"
          alt=""
          width={28}
          height={28}
        />
        <span className="route-loading-shimmer" />
      </div>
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
