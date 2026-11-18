import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";

import { defaultImageSource, type ImageSource, photoUri } from "@/lib/images";
import "@/lib/interop";
import type { Photo } from "@/shared/trip";

const fallbackGradient = { backgroundImage: "linear-gradient(135deg, #0A84FF 0%, #2E5BFF 55%, #AF52DE 100%)" };

/**
 * An Unsplash photo sized for `width` × `height` points, with a blurhash
 * placeholder. Falls back from ImageKit to Unsplash's CDN on error, and to a
 * brand gradient when there's no photo.
 */
export function TripPhoto({
  photo,
  width,
  height,
  className,
}: {
  photo: Photo | null;
  width: number;
  height: number;
  className?: string;
}) {
  const [source, setSource] = useState<ImageSource>(defaultImageSource);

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
        if (source === "imagekit") setSource("unsplash");
      }}
      className={className}
    />
  );
}
