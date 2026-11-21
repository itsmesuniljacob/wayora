import { Alert } from "react-native";

import { useDeleteTrip } from "@/hooks/use-trips";

/**
 * Asks for native confirmation, then deletes the trip. `onDeleted` runs after
 * the server confirms (e.g. to leave the screen); failures show an alert.
 */
export function useConfirmDeleteTrip(onDeleted: () => void) {
  const deleteTrip = useDeleteTrip();

  const confirmDelete = (tripId: string, title: string) => {
    Alert.alert(`Delete “${title}”?`, "This permanently deletes the trip and its itinerary. This can’t be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteTrip.mutate(tripId, {
            onSuccess: onDeleted,
            onError: (error) => {
              Alert.alert("Couldn’t delete trip", error.message);
            },
          });
        },
      },
    ]);
  };

  return { confirmDelete, deleting: deleteTrip.isPending };
}
