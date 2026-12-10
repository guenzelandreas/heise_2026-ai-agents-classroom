#!/bin/sh
# One A2A message by hand, without Triage: JSON-RPC over HTTP POST.

echo "🎁 message/send, A2A 0.3"
curl -s http://localhost:4121/api/a2a/giftAgent \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"message/send","params":{"message":{"kind":"message","role":"user","messageId":"msg-1","parts":[{"kind":"text","text":"Who still needs a present?"}]}}}'
echo
echo
echo "🎁 SendMessage, A2A 1.0"
curl -s http://localhost:4121/api/a2a/giftAgent \
  -H 'Content-Type: application/json' \
  -H 'A2A-Version: 1.0' \
  -d '{"jsonrpc":"2.0","id":2,"method":"SendMessage","params":{"message":{"role":"ROLE_USER","messageId":"msg-2","parts":[{"text":"Who still needs a present?"}]}}}'
echo
