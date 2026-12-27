# Design notes: internal documents Q&A chatbot

## Question flow
An employee asks a question in Slack and the "chatbot API" receives it. The chatbot API runs as an ECS Fargate service.
The chatbot API embeds the question with the OpenAI embedding API and searches the vector DB (Pinecone) for similar documents.
It then sends the question to the Claude API with the documents it found as context. It calls the Anthropic API directly, not through Bedrock.
The answer goes back to Slack. Conversation history is stored in DynamoDB.

## Document ingestion
Every night an EventBridge schedule runs the "document collector" Lambda.
The collector fetches documents from Confluence, stores the originals in an S3 bucket, embeds them with the OpenAI embedding API and indexes them in Pinecone.

## Not decided yet
- We may add a Redis cache for answers. We will decide after looking at traffic.
- The security team said personal data filtering is needed. How is undecided.
