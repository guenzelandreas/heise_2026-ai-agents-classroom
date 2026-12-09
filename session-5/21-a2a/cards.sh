#!/bin/sh
# Fetches the agent cards of the two remote agents. Start the server first: npm run server

echo "📇 Gift Elf, A2A 0.3 (default)"
curl -s http://localhost:4121/api/.well-known/giftAgent/agent-card.json
echo
echo
echo "📇 Party Reindeer, A2A 1.0"
curl -s -H 'A2A-Version: 1.0' http://localhost:4121/api/.well-known/celebrationAgent/agent-card.json
echo
echo
echo "📇 The spec's root path: Mastra serves no card there"
curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://localhost:4121/.well-known/agent-card.json
