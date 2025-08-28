#!/bin/bash
# Test transport selection functionality

set -e

echo "Testing Transport Selection..."
echo "================================"

# Build the project
echo "Building project..."
npm run build

echo ""
echo "1. Testing default transport (should use stdio)..."
OUTPUT=$(echo '{"jsonrpc":"2.0","method":"tools/list","id":1}' | node dist/index.js 2>&1)
if echo "$OUTPUT" | grep -q '"transport":"stdio"'; then
  echo "✓ Default transport uses stdio"
else
  echo "✗ Default transport test failed"
  exit 1
fi

echo ""
echo "2. Testing explicit --stdio flag..."
OUTPUT=$(echo '{"jsonrpc":"2.0","method":"tools/list","id":1}' | node dist/index.js --stdio 2>&1)
if echo "$OUTPUT" | grep -q '"transport":"stdio"'; then
  echo "✓ Explicit --stdio flag works"
else
  echo "✗ Explicit stdio flag test failed"
  exit 1
fi

echo ""
echo "3. Testing --http flag (should fail with proper message)..."
OUTPUT=$(node dist/index.js --http 2>&1 || true)
if echo "$OUTPUT" | grep -q "HTTP transport not yet implemented (see task 0002)"; then
  echo "✓ HTTP transport shows proper error message"
else
  echo "✗ HTTP transport error test failed"
  exit 1
fi

echo ""
echo "4. Testing --sse flag (should fail with proper message)..."
OUTPUT=$(node dist/index.js --sse 2>&1 || true)
if echo "$OUTPUT" | grep -q "SSE transport not yet implemented (see task 0003)"; then
  echo "✓ SSE transport shows proper error message"
else
  echo "✗ SSE transport error test failed"
  exit 1
fi

echo ""
echo "5. Testing transport options parsing..."
OUTPUT=$(node dist/index.js --stdio --port 3000 --host localhost --debug 2>&1 | head -5)
if echo "$OUTPUT" | grep -q '"port":3000'; then
  echo "✓ Port option parsed correctly"
else
  echo "✗ Port option parsing failed"
  exit 1
fi

echo ""
echo "================================"
echo "All transport tests passed! ✓"