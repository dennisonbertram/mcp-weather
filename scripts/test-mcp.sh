#!/bin/bash

# Test MCP Server Protocol
echo "Testing MCP Server Protocol..."

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m'

# Test 1: Server Initialization
echo -e "\n${GREEN}Test 1: Server Initialization${NC}"
echo '{"jsonrpc":"2.0","method":"initialize","params":{"protocolVersion":"1.0.0","capabilities":{"tools":{}}},"id":1}' | node dist/index.js 2>/dev/null | jq '.'

# Test 2: List Tools
echo -e "\n${GREEN}Test 2: List Available Tools${NC}"
echo '{"jsonrpc":"2.0","method":"tools/list","id":2}' | node dist/index.js 2>/dev/null | jq '.'

# Test 3: List Resources  
echo -e "\n${GREEN}Test 3: List Available Resources${NC}"
echo '{"jsonrpc":"2.0","method":"resources/list","id":3}' | node dist/index.js 2>/dev/null | jq '.'

echo -e "\n${GREEN}MCP Protocol tests completed${NC}"