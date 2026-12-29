import { useEffect } from "react";

const VALID_ACCENTS = [
  "#38BFA9",
  "#60A5FA",
  "#A78BFA",
  "#F472B6",
  "#F59E0B",
  "#34D399",
];

export default function useTheme(preferences) {
  const theme = preferences?.theme || "dark";

  const accentColor = VALID_ACCENTS.includes(
    preferences?.accentColor
  )
    ? preferences.accentColor
    : "#38BFA9";

  useEffect(() => {
    const root = document.documentElement;

    const mediaQuery = window.matchMedia(
      "(prefers-color-scheme: dark)"
    );

    const applyTheme = () => {
      const resolvedTheme =
        theme === "system"
          ? mediaQuery.matches
            ? "dark"
            : "light"
          : theme === "light"
            ? "light"
            : "dark";

      root.dataset.theme = resolvedTheme;

      root.style.setProperty(
        "--accent",
        accentColor
      );

      root.style.colorScheme = resolvedTheme;
    };

    applyTheme();

    if (theme === "system") {
      mediaQuery.addEventListener(
        "change",
        applyTheme
      );
    }

    return () => {
      mediaQuery.removeEventListener(
        "change",
        applyTheme
      );

      delete root.dataset.theme;

      root.style.removeProperty("--accent");
      root.style.removeProperty("color-scheme");
    };
  }, [theme, accentColor]);
}