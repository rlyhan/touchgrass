// Drops everything cached for the signed-in user, on logout or when a different user signs in.
import { queryClient } from "@/lib/query-client"
import { clearTodoStore } from "@/lib/to-do/to-do-store"

export function clearUserData(): void {
  // Bumps the to-do generation so mutations still in flight don't write into the next user's cache.
  clearTodoStore()
  queryClient.clear()
}
