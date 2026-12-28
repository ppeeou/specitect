Ticketing platform - notes for the architecture page

We need two pictures of the same system: one for the proposal to the client, which should show what each part does without naming products or the network, and one for the operations team with the actual products and the network.

- One VPC. The public subnet holds the ALB, the private subnet holds everything else we run.
- Visitors buy tickets in a web app. It calls the ALB, which passes requests to the ticket API (ECS). There are two ticket API services with the same code: one runs in availability zone A, the other in availability zone B.
- Both ticket APIs read and write the same Aurora PostgreSQL. The writer is in zone A, and it replicates to a reader in zone B.
- Seat holds are kept in ElastiCache for Redis, in zone A only. Both ticket APIs use it. Operations calls this the single point of failure.
- Payment goes through Stripe. The ticket APIs call Stripe, and Stripe reports the result later by calling a webhook on the ALB.
- A fraud check is wanted by the client, but nobody has decided how to do it.

The old PHP site keeps running until June. It is not part of this and should not be drawn.
