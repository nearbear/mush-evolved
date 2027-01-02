// A terminal's card: the title bar (its name over a cosmetic login, with the icon beside that), which stays put, then the terminal's own
// content, which scrolls (a tabbed terminal's panels scroll under its tabs instead). The game puts it in the room view's panel
// (TerminalOverlay). TerminalFrame adds a × and the gold outline, for the design kit's stand-ins.
// Pure props, no game state, so the design kit can show it on its own: the overlay works out the login (terminalLogin in
// terminalUsername.ts). Terminals supply only their body.

import { type ReactNode, useRef } from "react";
import { useTranslation } from "react-i18next";
import { TabOutline } from "./TabOutline.tsx";
import { useTabRowHeight } from "./useTabRowHeight.ts";
import type { TerminalLogin } from "./terminalUsername.ts";
import "./dialogs.css";
import "./terminal.css";

interface CardProps {
  /** The terminal's name, already translated. */
  name: string;
  /** The equipment type: picks the icon and corner art (terminal.css's `.terminal-<type>`). */
  type: string;
  login: TerminalLogin;
  /** Buttons on the title row. */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function TerminalCard({ name, type, login, actions, className = "", children }: CardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useTabRowHeight(cardRef);
  return (
    <div ref={cardRef} className={`cut-card terminal-card outlined-card terminal-${type.toLowerCase()} ${className}`}>
      <div className="terminal-top">
        <header className="dialog-header terminal-header terminal-frame-header">
          <div className="terminal-title-row">
            <h2 className="terminal-title">{name}</h2>
            {actions}
          </div>
          <span className="terminal-icon" aria-hidden="true" />
          <LoginBanner login={login} />
        </header>
      </div>
      <div className="terminal-body">{children}</div>
    </div>
  );
}

/** Put it inside a `.terminal-popup.kit-panel`, which TabOutline measures. */
export function TerminalFrame({ onClose, ...card }: Omit<CardProps, "actions" | "className"> & { onClose: () => void }) {
  const { t } = useTranslation();
  const close = <button type="button" className="dialog-header-close" aria-label={t(($) => $.terminal.close)} onClick={onClose} />;
  return (
    <>
      <TerminalCard {...card} actions={close} className="cut-top" />
      <TabOutline shape="cut" line=".terminal-body" />
    </>
  );
}

/** Purely cosmetic. */
function LoginBanner({ login: { user, access } }: { login: TerminalLogin }) {
  const { t } = useTranslation();
  return (
    <pre className="terminal-login" aria-hidden="true">
      {"> "}
      {t(($) => $.terminal.login.user, { user })}
      {"\n> "}
      {access === "hacked"
        ? t(($) => $.terminal.login.hacked, { user })
        : access === "limited"
          ? t(($) => $.terminal.login.limited, { user })
          : t(($) => $.terminal.login.granted, { user })}
    </pre>
  );
}
