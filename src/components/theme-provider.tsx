import { useColorScheme, vars } from "nativewind";
import { type ReactNode, useMemo } from "react";
import { View } from "react-native";

import { darkVars, lightVars } from "@/lib/theme-colors";

// Applies the light or dark palette as CSS variables. Follows the system
// appearance; every color utility (bg-canvas, text-ink, ...) resolves from these.
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { colorScheme } = useColorScheme();
  const style = useMemo(
    () => vars(colorScheme === "dark" ? darkVars : lightVars),
    [colorScheme],
  );

  return (
    <View className="flex-1" style={style}>
      {children}
    </View>
  );
}
