import { PixelRatio } from "react-native";

import type { Photo } from "@/shared/trip";

/**
 * Trip photos are Unsplash images, hotlinked (never uploaded). When
 * `EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT` is set they're optimized through the
 * ImageKit web proxy (needs a "Web Proxy" origin on that endpoint); otherwise,
 * or if ImageKit fails, Unsplash's own CDN resizes them.
 */
const imagekitEndpoint = process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/$/, "");

export type ImageSource = "imagekit" | "unsplash";

export const defaultImageSource: ImageSource = imagekitEndpoint ? "imagekit" : "unsplash";

/**
 * ImageKit transform for a `w` × `h` pixel image cropped around the subject.
 * AVIF is requested explicitly: `f-auto` relies on the `Accept` header, and
 * without one ImageKit serves JPEG (~2.5x larger). expo-image decodes AVIF on
 * iOS. Quality is ImageKit's default (80, set in the dashboard).
 */
const imagekitTransform = (w: number, h: number) => `w-${w},h-${h},fo-auto,f-avif`;

/** Size in physical pixels, capped at 3x and rounded to 10px so URLs cache well. */
const px = (points: number) => Math.round((points * Math.min(PixelRatio.get(), 3)) / 10) * 10;

export function photoUri(photo: Photo, size: { width: number; height: number }, source: ImageSource): string {
  const w = px(size.width);
  const h = px(size.height);
  if (source === "imagekit" && imagekitEndpoint) {
    // The web proxy takes the source URL without its query string.
    const sourceUrl = photo.url.split("?")[0];
    return `${imagekitEndpoint}/${sourceUrl}?tr=${imagekitTransform(w, h)}`;
  }
  const join = photo.url.includes("?") ? "&" : "?";
  return `${photo.url}${join}w=${w}&h=${h}&fit=crop&crop=entropy&auto=format&q=75`;
}

/**
 * A user-uploaded cover (stored in ImageKit) at exactly the size shown,
 * cropped around the subject.
 */
export function customCoverUri(url: string, size: { width: number; height: number }): string {
  return `${url}?tr=${imagekitTransform(px(size.width), px(size.height))}`;
}
