# AfterFest demo checks · 20 December 2026

## Live deployment

CloudFormation reported UPDATE_COMPLETE for afterfest-campus in ap-south-1. The public health route returned ok and hosted true. The signed-out board, event list, campus map and reservation sign-in were checked. On the hosted student account the 20:40 Metro Station trip had one seat. A reservation issued a QR pass and the trip became full. Releasing that pass returned one seat, verified after reload. The dispatcher fleet page showed the restored seat. No real passenger or trip data was used.

## Repeatable local checks

From the project root with Node 22+ and the frontend built, run the following commands.

```sh
node --test backend/api.test.mjs aws/package.test.mjs
node backend/load.local.mjs
```

All ten tests passed. They cover route and asset delivery, shared initialization, sign-in, authorization and revocation, request limits, IAM scope, public data separation, reservation retries, competing riders, cancellation, event check-in, gate changes and duplicate boarding. AWS package tests use simulated services.

One loopback HTTP run using in-memory storage produced these results. Times vary by machine.

| Scenario | Concurrent clients | HTTP 200 | Expected HTTP 409 | p95 |
|---|---:|---:|---:|---:|
| 1,000 board reads | 20 | 1,000 | 0 | 17.8 ms |
| 50 riders competing for 1 seat | 50 | 1 | 49 | 52.6 ms |
| 50 riders competing for 8 seats | 50 | 8 | 42 | 28.5 ms |

All local holds were released and both seat counts restored. This measures the local API. It excludes cloud latency, Lambda starts, DynamoDB contention and gateway throttling.

## Public demo limits

The HTTP API stage targets 15 requests per second with a burst of 40. The app limits request bodies to 16 KiB and limits login and registration attempts per source per minute. The Lambda response policy sets CSP, HSTS, framing, MIME and privacy headers. The execution role is scoped to the app table and log group. There is no dedicated AWS WAF web ACL or customer-managed EC2 security group in this stack.

No live stress test, penetration test or independent certification was performed. Keep data fictional. Before using this for real transportation, add operational monitoring and recovery procedures, review staff credential rotation and data retention, replace table scans with indexed queries, and measure capacity and costs in an isolated AWS environment with the intended crowd size. Review gateway limits before admitting a crowd.
