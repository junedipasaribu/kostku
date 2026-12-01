"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type Theme = "dark" | "light";
type ThemeContextValue = {
  theme: Theme;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => undefined,
});

function applyDocumentTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

function readGuestTheme(): Theme {
  return window.localStorage.getItem("kostku-theme") === "light" ? "light" : "dark";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("dark");
  const userId = useRef<string | null>(null);

  const hydratePreferences = useCallback(async () => {
    let sessionUser: { id?: string; preferredTheme?: string | null } | null = null;
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (response.ok && payload.user && typeof payload.user === "object") sessionUser = payload.user;
    } catch {
      // Guest preferences remain available when the session endpoint cannot be reached.
    }

    if (sessionUser?.id) {
      userId.current = sessionUser.id;
      const accountTheme = window.localStorage.getItem(`kostku-theme:${sessionUser.id}`);
      window.localStorage.removeItem("kostku-background");
      window.localStorage.removeItem(`kostku-background:${sessionUser.id}`);
      const nextTheme: Theme = sessionUser.preferredTheme === "light" || sessionUser.preferredTheme === "dark"
        ? sessionUser.preferredTheme
        : accountTheme === "light" ? "light" : accountTheme === "dark" ? "dark" : "dark";
      setTheme(nextTheme);
      applyDocumentTheme(nextTheme);
      return;
    }

    userId.current = null;
    window.localStorage.removeItem("kostku-background");
    const guestTheme = readGuestTheme();
    setTheme(guestTheme);
    applyDocumentTheme(guestTheme);
  }, []);

  useEffect(() => {
    const handleSessionChanged = () => { void hydratePreferences(); };
    void hydratePreferences();
    window.addEventListener("kostku:session-changed", handleSessionChanged);
    return () => window.removeEventListener("kostku:session-changed", handleSessionChanged);
  }, [hydratePreferences]);

  const saveTheme = useCallback((nextTheme: Theme) => {
    setTheme(nextTheme);
    applyDocumentTheme(nextTheme);

    const activeUserId = userId.current;
    if (activeUserId) {
      const themeKey = `kostku-theme:${activeUserId}`;
      window.localStorage.setItem(themeKey, nextTheme);
      window.localStorage.removeItem("kostku-background");
      window.localStorage.removeItem(`kostku-background:${activeUserId}`);
      void fetch("/api/auth/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: nextTheme }),
      }).catch(() => undefined);
      return;
    }

    window.localStorage.setItem("kostku-theme", nextTheme);
    window.localStorage.removeItem("kostku-background");
  }, []);

  const toggleTheme = useCallback(() => {
    saveTheme(theme === "dark" ? "light" : "dark");
  }, [saveTheme, theme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
