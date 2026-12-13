import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import "@fontsource-variable/inter";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/caveat/latin-500.css";
import "./style.css";
import { Landing } from "./Landing";
import { PublicForm } from "./Response";
const Workspace = lazy(() => import("./Workspace"));
const Docs = lazy(() => import("./Docs"));
const route = location.pathname;
createRoot(document.getElementById("root")!).render(
  <Suspense fallback={<p role="status">Loading…</p>}>
    {route === "/" ? (
      <Landing />
    ) : route === "/docs" ? (
      <Docs />
    ) : route.startsWith("/f/") ? (
      <PublicForm id={route.slice(3)} />
    ) : (
      <Workspace />
    )}
  </Suspense>,
);
