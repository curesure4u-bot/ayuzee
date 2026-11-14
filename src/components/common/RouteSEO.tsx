import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { DEFAULT_DESCRIPTION, formatPageTitle } from "@/lib/seo.constants";
import { getRouteSEO } from "@/lib/seo.routes";

export const RouteSEO = () => {
  const location = useLocation();

  useEffect(() => {
    const config = getRouteSEO(location.pathname);
    if (!config) return;

    let cancelled = false;
    import("@/lib/seo").then(({ setSEO }) => {
      if (cancelled) return;
      setSEO(
        formatPageTitle(config.title),
        config.description ?? DEFAULT_DESCRIPTION,
        config.canonicalPath ?? location.pathname,
        config,
      );
    });
    return () => { cancelled = true; };
  }, [location.pathname]);

  return null;
};
