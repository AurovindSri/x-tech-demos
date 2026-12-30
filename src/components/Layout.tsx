import { Link, Outlet } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";

export function Layout() {
  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span>
            <strong>Tech Demo Lab</strong>
            <small>Ideas you can try</small>
          </span>
        </Link>
        <ThemeToggle />
      </header>
      <Outlet />
      <footer className="site-footer">
        <p>
          Every demo is a simulation that runs in your browser. Nothing here calls a model, a
          cluster, or a search API.
        </p>
      </footer>
    </div>
  );
}
