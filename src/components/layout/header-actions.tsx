import React, { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

export const HEADER_ACTIONS_ID = "header-actions";

/**
 * Puts a page's own buttons in the top bar, beside its title. Without the app layout around the
 * page, they stay where they are written.
 */
export const HeaderActions: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // undefined: not looked for yet
  const [target, setTarget] = useState<HTMLElement | null | undefined>(undefined);
  useLayoutEffect(() => setTarget(document.getElementById(HEADER_ACTIONS_ID)), []);

  if (target === undefined) return null;
  return target ? createPortal(children, target) : <>{children}</>;
};
