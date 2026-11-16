import { useColorScheme } from "nativewind";

import { dark, light } from "@/lib/theme-colors";

/** Resolves a theme token (e.g. "primary") to an rgb() string for native props that can't take className. */
export function useThemeColor(name: string): string {
  const { colorScheme } = useColorScheme();
  const channels = (colorScheme === "dark" ? dark : light)[name] ?? "0 0 0";
  return `rgb(${channels.split(" ").join(", ")})`;
}
