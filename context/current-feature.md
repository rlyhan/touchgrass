# Current Feature

## To-do list

Parent branch: `qa`

Users can add activities to a personal to-do list from any activity card and view them on a To-Do screen.

- Each profile stores a to-do list as an array of activity IDs. The ID is the Sanity document `_id`, not the slug, so slug edits in Sanity don't break saved items. Mock activities use `activity-<slug>` IDs for the Sanity-down fallback.
- An activity card (recommendations, browse, detail) shows a plus button at the top right of its image. Tapping it adds the activity and turns it into a tick; tapping the tick removes it. The match-label badge moves to the top left.
- The bottom nav gets a **To-Do** tab (`List` icon) between Home and Browse, linking to `/to-do`, which lists every added activity.

### Tasks

1. `feat:` Add `id` (Sanity `_id`) to `Activity`; give mock activities `activity-<slug>` IDs
2. `feat:` `todo_list` column on `profiles`; `GET /profile/to-do`, `PUT` and `DELETE /profile/to-do/:activityId`
3. `feat:` Plus/tick to-do toggle on `ActivityCard`, badge moved to top left
4. `feat:` `/to-do` screen and To-Do tab in the bottom nav
