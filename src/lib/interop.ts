import { GlassView } from "expo-glass-effect";
import { Image } from "expo-image";
import { cssInterop } from "nativewind";

cssInterop(Image, { className: "style" });
cssInterop(GlassView, { className: "style" });
