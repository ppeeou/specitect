# Profile photo thumbnail feature

When a user uploads a profile photo in the web app, a thumbnail is created automatically.

- The web app is built with React and delivered through CloudFront. Users reach the web app through CloudFront.
- The web app requests an upload URL through API Gateway. Behind API Gateway is a Lambda function that issues upload URLs.
- The browser (the web app) uploads the original image straight to the S3 originals bucket with the issued URL.
- When a file lands in the originals bucket, an event goes into an SQS queue, and the thumbnail Lambda takes messages from the queue and processes them.
- The thumbnail Lambda saves the result to the S3 thumbnails bucket and records metadata (size, path) in a DynamoDB table.
- Messages that fail processing go to a DLQ (a separate SQS queue).

Schedule: launch at the end of March. Staffing: two backend engineers. Expected cost: about 30 dollars a month.

We are considering face recognition (Rekognition) to filter inappropriate photos later, but it is not in scope this time.
