import type { HTMLAttributes } from "react";

export function ClayLogo({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`clay-logo ${className}`.trim()} {...props} aria-label="Clay Prospector">
      <span className="clay-mark" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </span>
      <span className="clay-wordmark">clay</span>
      <span className="clay-product-name">Prospector</span>
    </div>
  );
}
