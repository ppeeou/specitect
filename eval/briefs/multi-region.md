DR plan (draft v0.3)

Goal: switch to the Tokyo region when the Seoul region fails. RTO 15 minutes, RPO 1 minute.

Setup
- Two regions: Seoul (primary) and Tokyo (standby).
- Users connect through Route 53. Route 53 runs health checks and sends traffic to Tokyo if Seoul fails. Normally it sends traffic only to Seoul.
- Each region has the same setup: ALB -> ECS service (API) -> Aurora, plus an ElastiCache for sessions that the API uses.
- Aurora is a global database. Seoul is the writer and replicates to Tokyo. The Tokyo side is read-only.
- Static files are in S3. The Seoul bucket replicates to the Tokyo bucket across regions. The API in each region reads the bucket in its own region.
- Sessions (ElastiCache) are not replicated between regions.
- Tokyo ECS normally idles with at least one task.

Notes
- Adding a Singapore region: to be reviewed next year.
- Failover drill: once a quarter.
