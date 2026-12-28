// The app's single TanStack Query cache. Hooks pass it explicitly, so no provider is needed yet.
// Defaults match the old hand-written stores: load once, keep forever, no retries, no background refetching.
import { QueryClient } from "@tanstack/react-query"

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: Infinity, gcTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false },
  },
})
