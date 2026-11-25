import Image from "next/image";

export default function Loading() {
  return (
    <div className="route-loading" aria-busy="true" aria-label="Caricamento">
      <div className="route-emblem">
        <Image
          className="route-logo"
          src="/birre-logo.png"
          alt=""
          width={72}
          height={72}
        />
      </div>
    </div>
  );
}
