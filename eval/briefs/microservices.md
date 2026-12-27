Meeting notes - shop backend structure (attendees: team lead Park, Kim, Lee)

1. Infrastructure
 - One VPC in the AWS Seoul region.
 - Only the ALB goes in the public subnet. All user requests come in through the ALB.
 - The EKS cluster and the data stores go in the private subnet.

2. Services (all deployed as Deployments in the shop namespace of the EKS cluster)
 - ALB -> ingress -> routed to each service
 - Three services: order, product, payment
 - Order service: saves orders in Aurora PostgreSQL. When an order is created it publishes an event to a Kafka (MSK) topic
 - Payment service: subscribes to that Kafka event and processes the payment. It calls the API of an external payment provider (Toss Payments)
 - Product service: looks in Redis (ElastiCache) first and reads from Aurora if it is not there

3. Other
 - Monitoring: Datadog or CloudWatch, not decided yet. Back to this next meeting.
 - Kim: CI/CD currently runs on GitHub Actions. (Agreed not to put it in this diagram.)
 - Next meeting: Thursday 2 pm
