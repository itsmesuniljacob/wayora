import * as Sentry from "@sentry/react-native";
import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";

import { customCoverUri, defaultImageSource, type ImageSource, photoUri } from "@/lib/images";
import "@/lib/interop";
import type { Photo } from "@/shared/trip";

const fallbackGradient = { backgroundImage: "linear-gradient(135deg, #0A84FF 0%, #2E5BFF 55%, #AF52DE 100%)" };

/**
 * A trip photo sized for `width` × `height` points.
 *
 * - `customUrl` (a cover the user uploaded to ImageKit) wins when set; it's
 *   requested at exactly this size with automatic format and quality.
 * - Otherwise the Unsplash `photo`, with a blurhash placeholder, falling back
 *   from ImageKit to Unsplash's CDN on error.
 * - A brand gradient when there's neither (or the custom cover fails to load
 *   and there's no Unsplash photo).
 */
export function TripPhoto({
  photo,
  customUrl = null,
  width,
  height,
  className,
}: {
  photo: Photo | null;
  customUrl?: string | null;
  width: number;
  height: number;
  className?: string;
}) {
  const [source, setSource] = useState<ImageSource>(defaultImageSource);
  const [customFailed, setCustomFailed] = useState(false);

  if (customUrl && !customFailed) {
    return (
      <Image
        // Remount when the cover changes so a failure on the old one doesn't stick.
        key={customUrl}
        source={{ uri: customCoverUri(customUrl, { width, height }) }}
        contentFit="cover"
        transition={200}
        accessibilityLabel="Trip cover photo"
        onError={() => {
          Sentry.logger.warn("Trip photo failed to load", { source: "custom_cover" });
          setCustomFailed(true);
        }}
        className={className}
      />
    );
  }

  if (!photo) {
    return <View className={className} style={fallbackGradient} accessibilityElementsHidden />;
  }

  return (
    <Image
      source={{ uri: photoUri(photo, { width, height }, source) }}
      placeholder={photo.blurHash ? { blurhash: photo.blurHash } : undefined}
      contentFit="cover"
      transition={200}
      accessibilityLabel={photo.alt ?? undefined}
      onError={() => {
        Sentry.logger.warn("Trip photo failed to load", { source });
        if (source === "imagekit") setSource("unsplash");
      }}
      className={className}
    />
  );
}
