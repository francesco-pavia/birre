import Image from "next/image";
import Link from "next/link";

/** Compact Home shortcut to the photo board, beside the Cronache journal. */
export function BachecaLink() {
  return (
    <Link
      href="/bacheca"
      className="bacheca-icon"
      aria-label="Apri la Bacheca delle Memorie"
      title="Bacheca delle Memorie"
      data-sfx="bacheca"
    >
      <Image
        className="bacheca-icon-image"
        src="/bacheca-icon.webp"
        alt=""
        width={256}
        height={256}
        priority
      />
      <span className="bacheca-icon-label" aria-hidden="true">BACHECA</span>
    </Link>
  );
}
