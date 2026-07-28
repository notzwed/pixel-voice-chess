import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type PropsWithChildren
} from "react";

export interface RouterLocation {
  pathname: string;
  state: unknown;
}

export interface NavigateOptions {
  replace?: boolean;
  state?: unknown;
}

export type NavigateFunction = (to: string, options?: NavigateOptions) => void;

interface RouterContextValue {
  location: RouterLocation;
  navigate: NavigateFunction;
}

const RouterContext = createContext<RouterContextValue | null>(null);

const appBase =
  import.meta.env.BASE_URL === "/"
    ? ""
    : import.meta.env.BASE_URL.replace(/\/$/, "");

export function withAppBase(pathname: string): string {
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${appBase}${normalized}` || "/";
}

function currentLocation(): RouterLocation {
  const browserPath = window.location.pathname;
  const pathname =
    appBase && (browserPath === appBase || browserPath.startsWith(`${appBase}/`))
      ? browserPath.slice(appBase.length) || "/"
      : browserPath;
  return {
    pathname,
    state: window.history.state as unknown
  };
}

export function BrowserRouter({ children }: PropsWithChildren): React.JSX.Element {
  const [location, setLocation] = useState<RouterLocation>(currentLocation);

  useEffect(() => {
    const onPopState = (): void => setLocation(currentLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback<NavigateFunction>((to, options = {}) => {
    const target = new URL(to, window.location.origin);
    if (target.origin !== window.location.origin) {
      throw new Error("External navigation is not allowed by the app router.");
    }
    const browserTarget = `${withAppBase(target.pathname)}${target.search}${target.hash}`;
    if (options.replace) {
      window.history.replaceState(options.state ?? null, "", browserTarget);
    } else {
      window.history.pushState(options.state ?? null, "", browserTarget);
    }
    setLocation(currentLocation());
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const value = useMemo(() => ({ location, navigate }), [location, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useNavigate(): NavigateFunction {
  const context = useContext(RouterContext);
  if (!context) throw new Error("useNavigate must be used inside BrowserRouter");
  return context.navigate;
}

export function useLocation(): RouterLocation {
  const context = useContext(RouterContext);
  if (!context) throw new Error("useLocation must be used inside BrowserRouter");
  return context.location;
}

export function useParams(): { roomId?: string } {
  const { pathname } = useLocation();
  const match = pathname.match(/^\/play\/([^/]+)\/?$/);
  if (!match?.[1]) return {};
  try {
    return { roomId: decodeURIComponent(match[1]) };
  } catch {
    return {};
  }
}

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

export function Link({
  to,
  onClick,
  target,
  children,
  ...props
}: LinkProps): React.JSX.Element {
  const navigate = useNavigate();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      target === "_blank"
    ) {
      return;
    }
    event.preventDefault();
    navigate(to);
  };
  return (
    <a {...props} href={withAppBase(to)} target={target} onClick={handleClick}>
      {children}
    </a>
  );
}
