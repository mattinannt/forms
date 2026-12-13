import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, Menu, ArrowUpRight } from "lucide-react";
export const repo = "https://github.com/mattinannt/forms";
export function Brand() {
  return (
    <a className="brand" href="/">
      <img src="/logo.svg" width="36" height="36" alt="" />
      Forms
    </a>
  );
}
export function Git() {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.2.8-.6v-2.2c-3.3.8-4-1.4-4-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.3 1.8 1.3 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6A4.6 4.6 0 0 1 5.7 8.7c-.1-.3-.5-1.6.1-3.3 0 0 1-.3 3.4 1.3a11 11 0 0 1 6 0c2.3-1.6 3.3-1.3 3.3-1.3.7 1.7.3 3 .1 3.3a4.6 4.6 0 0 1 1.3 3.2c0 4.6-2.8 5.6-5.5 6 .5.4.9 1.2.9 2.4v3c0 .4.2.7.8.6A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}
export function Header() {
  const [open, toggle] = useState(false);
  return (
    <header className="wrap top">
      <Brand />
      <nav className={open ? "open" : ""}>
        <a href="/#features">Features</a>
        <a href="/#templates">Templates</a>
        <a href="/docs">Docs</a>
        <a href={repo}>
          <Git /> GitHub <ArrowUpRight size={14} />
        </a>
      </nav>
      <div className="row">
        <a className="signin" href="/login">
          Sign in
        </a>
        <a className="btn" href="/signup">
          Get started
        </a>
        <button
          type="button"
          className="icon mobile"
          aria-label="Navigation"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="wrap">
      <Brand />
      <a href="/docs">Documentation</a>
      <a href={repo}>Source code</a>
      <a href={repo + "/blob/main/LICENSE"}>AGPL-3.0</a>
    </footer>
  );
}
export function ErrorNote({ error }: { error: string }) {
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null;
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="between">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
