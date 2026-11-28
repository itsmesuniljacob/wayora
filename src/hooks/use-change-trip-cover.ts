import * as Sentry from "@sentry/react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";

import { queryKeys } from "@/hooks/use-trips";
import { useApi } from "@/lib/api";
import type { TripDto } from "@/shared/trip";

/** Matches the server's limit; the picker's JPEG compression keeps most photos well under it. */
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Opens the photo library and uploads the chosen photo as the trip's cover.
 * The photo is compressed on the device, then resized again by ImageKit before
 * it's stored; screens request it at their exact size.
 */
export function useChangeTripCover(tripId: string) {
  const api = useApi();
  const queryClient = useQueryClient();

  const upload = useMutation({
    mutationFn: (asset: ImagePicker.ImagePickerAsset) => {
      // The global fetch (expo/fetch) takes Blob parts, not React Native's legacy
      // `{ uri, name, type }` objects; expo-file-system's File is a Blob of the picked file.
      const form = new FormData();
      form.append("file", new File(asset.uri), asset.fileName ?? "cover.jpg");
      return api<{ customCoverUrl: string }>(`/api/trips/${tripId}/cover`, { method: "POST", form });
    },
    onSuccess: ({ customCoverUrl }) => {
      queryClient.setQueryData<TripDto>(queryKeys.trip(tripId), (trip) => (trip ? { ...trip, customCoverUrl } : trip));
      void queryClient.invalidateQueries({ queryKey: queryKeys.tripList });
    },
  });

  const pickAndUpload = async () => {
    // The system photo picker needs no library permission on iOS 14+.
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, exif: false });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;

    if (asset.fileSize && asset.fileSize > MAX_BYTES) {
      // Rejected before any request, so the API client can't log it.
      Sentry.logger.warn("Cover photo too large", { trip_id: tripId, file_size_bytes: asset.fileSize });
      Alert.alert("Photo too large", "Choose a photo under 10 MB.");
      return;
    }
    upload.mutate(asset, {
      onError: (error) => {
        Alert.alert("Couldn’t update the cover", error.message);
      },
    });
  };

  return { pickAndUpload, uploading: upload.isPending };
}
