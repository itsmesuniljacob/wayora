import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import { useApi } from "@/lib/api";
import type { MeDto, TripDto, TripInput } from "@/shared/trip";

export const queryKeys = {
  me: ["me"] as const,
  trip: (id: string) => ["trips", id] as const,
};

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
      return poll && focused && (!status || status === "pending" || status === "generating") ? POLL_MS : false;
    },
  });
}

export function useCreateTrip() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TripInput) => api<{ tripId: string }>("/api/trips", { method: "POST", body: input }),
    // Quota changes whether the request succeeded (used) or was refused (fresh reset time).
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.me }),
  });
}
