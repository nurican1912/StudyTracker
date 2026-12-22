import { useEffect, useState } from "react";

export type Route = "timer" | "focuses";

const ROUTES: Route[] = ["timer", "focuses"];

function read(): Route {
  const name = location.hash.slice(1);
  return ROUTES.find((r) => r === name) ?? "timer";
}

export function navigate(route: Route): void {
  location.hash = route;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
