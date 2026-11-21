import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import { useApi } from "@/lib/api";
import type { MeDto, TripDto, TripInput, TripStatus, TripSummaryDto } from "@/shared/trip";

export const queryKeys = {
  me: ["me"] as const,
  tripList: ["trips", "list"] as const,
  trip: (id: string) => ["trips", id] as const,
};

const isInProgress = (status: TripStatus | undefined) => status === "pending" || status === "generating";

/** Profile + generation quota. */
export function useMe() {
  const api = useApi();
  return useQuery({ queryKey: queryKeys.me, queryFn: () => api<MeDto>("/api/me") });
}

const POLL_MS = 2000;

/**
 * A single trip. With `poll`, refetches every 2s while the screen is focused and
 * the trip is still pending or generating.
 */
export function useTrip(id: string, { poll = false } = {}) {
  const api = useApi();
  const focused = useIsFocused();
  return useQuery({
    queryKey: queryKeys.trip(id),
    queryFn: () => api<TripDto>(`/api/trips/${id}`),
    staleTime: poll ? 0 : 30_000,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return poll && focused && (!status || isInProgress(status)) ? POLL_MS : false;
    },
  });
}

const LIST_POLL_MS = 5000;

/**
 * The user's trips, favorites first. Refetches every 5s while the screen is
 * focused and any trip is still pending or generating.
 */
export function useTripList() {
  const api = useApi();
  const focused = useIsFocused();
  return useQuery({
    queryKey: queryKeys.tripList,
    queryFn: async () => (await api<{ trips: TripSummaryDto[] }>("/api/trips")).trips,
    refetchInterval: (query) =>
      focused && query.state.data?.some((trip) => isInProgress(trip.status)) ? LIST_POLL_MS : false,
  });
}

export function useCreateTrip() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TripInput) => api<{ tripId: string }>("/api/trips", { method: "POST", body: input }),
    // Quota changes whether the request succeeded (used) or was refused (fresh reset time).
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tripList });    },
  });
}

/**
 * Deletes a trip and refreshes the list. The trip's own cache entry is left to
 * expire once its screen closes; removing it while the screen is still open
 * would make it refetch the deleted trip (404).
 */
export function useDeleteTrip() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<null>(`/api/trips/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tripList });
    },
  });
}
