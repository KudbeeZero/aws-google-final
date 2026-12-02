import React from "react";

/** Shimmer placeholder. Use instead of a spinner when the shape of the content is known. */
export const Skeleton: React.FC<{ className?: string }> = ({ className = "h-4 w-full" }) => (
  <div aria-hidden="true" className={`cm-skeleton ${className}`} />
);
