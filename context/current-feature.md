# TanStack Query migration

## Summary

Replace the hand-written module stores in `apps/mobile/lib/` with TanStack Query (v5). The stores cache server data and re-implement loading, optimistic updates, rollback and logout clearing by hand; Query provides these. Zustand is out of scope until real client-only global state exists.

## Parent Branch

## Requirements

- **Stage 1 — Lists in the query cache** (done, `a61252d`):
  - Add `@tanstack/react-query` and a shared `queryClient` (`lib/query-client.ts`) with defaults matching the old store: load once, keep forever, no retries, no focus or reconnect refetch.
  - `useTodoList`, `useInProgressList`, `useCompletedList` and `useTodoListLoaded` read one `["activityLists"]` query through `select`.
  - Existing mutation functions keep their logic but read and write the cache. Call sites are unchanged.
- **Stage 2 — Toggle mutation:** `useToggleTodo()` with `onMutate` (optimistic update), `onError` (undo only this activity's change, toast), `onSuccess` (write server list, toast). Used by `activity-list.tsx` and the activity detail screen.
- **Stage 3 — Start mutation:** same pattern. The "completed while start was in flight" check moves into `onSuccess`. Replace `pendingStarts` by disabling the start button while the mutation is pending.
- **Stage 4a — Reset mutation:** `useResetActivity()` with the same pattern. `reset: false` still calls `refreshTodoLists()` until stage 5.
- **Stage 4b — Replace `mutationCount`:** mutations cancel in-flight reads and refetch the lists once settled, so a load that raced a mutation is never left empty. Fixes the in-progress activity briefly showing as not started when it is started during the first load.
- **Stage 5 — dropped:** `markActivityCompleted` and `refreshTodoLists` already go through the cache after 4b. Keying lists by user ID is skipped; `clearCount` stays to guard in-flight requests across logout.
- **Stage 6a — Recommendations screen query:** the screen loads `["recommendations"]` with `useQuery` instead of `useAsyncData`. `clearRecommendationStore` resets that query, replacing the generation-change reload.
- **Stage 6b — Labels and interests from the query:** `useMatchLabels` and `useInterests` select from the recommendations query data. Delete the store's variables, listeners and setters, and `useLoadRecommendationsIfMissing`.
- **Stage 7 — Pattern weights from the query:** select pattern weights from the same query data; delete `lib/patterns/cache.ts`.
- **Stage 8 — Logout:** replace the three `clear…()` calls in the menu drawer with one `queryClient.clear()`.
- **Tests:** each stage updates the tests it touches. Assertions after a cache write use `waitFor`, since Query notifies components one tick later.

## Notes

- Hooks pass `queryClient` explicitly, so no `QueryClientProvider` is needed yet. Add one when a stage needs it.
- Optional later step: make `fetchTodoActivities` (full activity data for the To-Do tab) its own query.
- One commit per stage on `refactor/tanstack-query`, branched from `qa`.
