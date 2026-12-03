"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

export default function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [hash, setHash] = useState("");

  useEffect(() => {
    const syncHash = () => setHash(window.location.hash);
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const hasViewportFixedElements =
    pathname.startsWith("/admin/dashboard") ||
    pathname === "/" ||
    pathname.startsWith("/katalog");

  return (
    <div
      key={`${pathname}${hash}`}
      className={`page-transition${hasViewportFixedElements ? " page-transition-fixed" : ""}`}
    >
      {children}
    </div>
  );
}
