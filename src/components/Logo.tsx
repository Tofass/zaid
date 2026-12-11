import { brand } from "@/config/brand";

/** The brand mark (EZ monogram) with the two-weight wordmark. Sized by the font size of its parent. */
export default function Logo() {
  return (
    <span className="logo">
      <svg className="logo__mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <rect width="32" height="32" rx="7" fill="var(--color-accent)" />
        <path fill="var(--color-accent-ink)" d="M5 9h8.5v3H8v2.5h4.5v3H8V20h5.5v3H5zM18 9h9.2v2.6L21.9 20H27v3h-9.2v-2.6L23.1 12H18z" />
        <rect x="14.4" y="14.5" width="2.6" height="3" fill="var(--color-signal)" />
      </svg>
      <span className="logo__text"><b>{brand.lead}</b><span className="logo__tail"> {brand.tail}</span></span>
    </span>
  );
}
