#!/bin/sh
# One AG-UI run without a web page: POST a RunAgentInput, read the event stream (SSE).
# Start the server first: npm run server

curl -sN http://localhost:4119/agent \
  -H 'Content-Type: application/json' \
  -H 'Accept: text/event-stream' \
  -d '{
    "threadId": "thread-1",
    "runId": "run-1",
    "messages": [{ "id": "msg-1", "role": "user", "content": "Does Lissie already have a present?" }],
    "state": {},
    "tools": [],
    "context": [],
    "forwardedProps": {}
  }'
