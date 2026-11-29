# Owner analytics

The signed-in profile menu links to `/?dashboard=1`. Only the verified Firebase UID can read its own dashboard through `GET /api/v1/account/me/analytics?days=30` (7, 30, or 90 days). Responses are never cached. All counts and deduplication records live in MongoDB, not Firestore.

## Counting

- An impression counts once per page visit when a listing detail opens in a foreground tab or when at least 50% of a listing card stays visible for one continuous second. A catalog visit and a detail visit can each count. Revalidation and rerenders reuse the visit ID.
- A click counts when a guest or signed-in visitor opens an ad detail page in a foreground tab, including direct links. The API uses a verified Firebase identity for members and a random browser identifier for guests.
- The same account or guest browser identifier can generate another click on the same ad five minutes after its last counted click. Ignored repeats do not extend the window.
- The server excludes the owner's signed-in activity and missing or unpublished ads. It never accepts an owner UID or client timestamp from the request.
- MongoDB transactions claim a unique visitor/ad gate and increment the daily count together. Failed counter writes roll back the claim. Gates expire after a day. Daily counters are indexed by owner and Pakistan calendar date.
- Deleted ads retain historical totals and appear as deleted in the selected period. All current ads appear even with zero traffic. Tracking begins at deployment, without estimated historical data.

## Limits

These are engagement statistics, not billing-certified measurements. Ad blockers, failed requests, and disabled JavaScript can undercount. Guest storage can be cleared and browser visibility can be simulated. The endpoint has a bounded per-visitor rate limit, but this is not a distributed anti-bot or multi-account fraud system. Add stronger abuse controls before using traffic to charge owners.

## Verification

`npm run check` covers API authorization, validation, rate limits, and date boundaries along with the existing suite and production build.

`backend/test/analytics-mongo.test.js` is an optional real replica-set integration test. Set `RENTMALL_TEST_MONGO=1` and `MONGODB_URI` to an accessible test replica set, then run `node --test backend/test/analytics-mongo.test.js`. It creates uniquely prefixed temporary collections and removes only those collections. It tests concurrent tabs, separate visitors, the exact five-minute boundary, owner exclusion, impression deduplication, rollback, and private aggregates. No production ads are used.

The browser implementation is nonblocking and the dashboard loads separately from the catalog bundle. Tracking errors do not prevent browsing or publishing.
