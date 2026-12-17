import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { reportEncryptionError } from "@/lib/key-reset";

export const queryClient = new QueryClient({
  // Any query or mutation can be the first to need the profile's key.
  queryCache: new QueryCache({ onError: reportEncryptionError }),
  mutationCache: new MutationCache({ onError: reportEncryptionError }),
  defaultOptions: {
    queries: {
      retry: 0,
      refetchOnWindowFocus: false,
      staleTime: Number.POSITIVE_INFINITY,
    },
  },
});
