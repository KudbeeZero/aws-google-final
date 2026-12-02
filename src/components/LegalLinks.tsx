import React from "react";

// In the native iOS shell the web bundle is served from capacitor://localhost, so the legal pages (served by
// the backend) need the hosted base URL. On the web this is "" and the links are same-origin.
const base = (((import.meta as any).env?.VITE_API_BASE_URL as string | undefined) || "").replace(/\/+$/, "");

export const AWS_DISCLAIMER_SHORT =
  "Independent study aid. Not affiliated with, endorsed by or sponsored by Amazon Web Services. AWS is a trademark of Amazon.com, Inc. or its affiliates.";

/** Privacy, Terms and Support links, plus the AWS non-affiliation line when `disclaimer` is set. */
export const LegalLinks: React.FC<{ disclaimer?: boolean; className?: string }> = ({ disclaimer = false, className = "" }) => (
  <div className={`text-xs text-slate-500 dark:text-slate-400 space-y-1 ${className}`}>
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {[
        ["Privacy Policy", "/privacy"],
        ["Terms of Use", "/terms"],
        ["Support", "/support"],
      ].map(([label, path]) => (
        <a
          key={path}
          href={base + path}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-slate-800 dark:hover:text-slate-200"
        >
          {label}
        </a>
      ))}
    </div>
    {disclaimer && <p>{AWS_DISCLAIMER_SHORT}</p>}
  </div>
);
