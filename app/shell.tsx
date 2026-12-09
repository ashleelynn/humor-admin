import type { ReactNode } from "react";
import { AdminNav } from "./admin-nav";
import { ToastProvider } from "./toast";

export function Shell({
  email,
  title,
  lede,
  wide,
  children,
}: {
  email: string;
  title: string;
  lede?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <ToastProvider>
      <div className={wide ? "page is-wide" : "page"}>
        <AdminNav email={email} />
        <main>
          <div className="page-head">
            <h1>{title}</h1>
            {lede && <p className="muted">{lede}</p>}
          </div>
          {children}
        </main>
      </div>
    </ToastProvider>
  );
}
