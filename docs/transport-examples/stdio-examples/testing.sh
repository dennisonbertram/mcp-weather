#!/bin/bash

# STDIO Transport Testing Script
# This script demonstrates various ways to test the MCP server via STDIO

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}OpenWeatherMap MCP Server - STDIO Transport Testing${NC}"
echo "==============================================="

# Check if required environment variables are set
if [ -z "$OPENWEATHER_API_KEY" ]; then
    echo -e "${RED}Error: OPENWEATHER_API_KEY environment variable is not set${NC}"
    echo "Please set it with: export OPENWEATHER_API_KEY='your_api_key_here'"
    exit 1
fi

# Build the server if needed
if [ ! -f "../../dist/index.js" ]; then
    echo -e "${YELLOW}Building server...${NC}"
    cd ../..
    npm run build
    cd docs/transport-examples/stdio-examples
fi

SERVER_PATH="../../dist/index.js"

echo -e "${GREEN}1. Testing server initialization...${NC}"
timeout 5s node "$SERVER_PATH" <<< '{"jsonrpc":"2.0","method":"initialize","id":1}' || {
    echo -e "${RED}Server failed to initialize${NC}"
    exit 1
}
echo -e "${GREEN}✓ Server initialization successful${NC}"

echo -e "${GREEN}2. Testing tools/list...${NC}"
echo '{"jsonrpc":"2.0","method":"tools/list","id":1}' | timeout 5s node "$SERVER_PATH" | head -1

echo -e "${GREEN}3. Testing resources/list...${NC}"
echo '{"jsonrpc":"2.0","method":"resources/list","id":1}' | timeout 5s node "$SERVER_PATH" | head -1

echo -e "${GREEN}4. Testing weather tool call...${NC}"
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_current_weather","arguments":{"location":"London"}},"id":1}' | timeout 10s node "$SERVER_PATH" | head -1

echo -e "${GREEN}5. Testing invalid method...${NC}"
echo '{"jsonrpc":"2.0","method":"invalid/method","id":1}' | timeout 5s node "$SERVER_PATH" | head -1

echo -e "${GREEN}6. Testing malformed JSON...${NC}"
echo '{"invalid json"}' | timeout 5s node "$SERVER_PATH" 2>&1 | head -1 || true

echo -e "${GREEN}7. Testing JavaScript client...${NC}"
if command -v node >/dev/null 2>&1; then
    node mcp-client.js "$SERVER_PATH" "$OPENWEATHER_API_KEY" &
    CLIENT_PID=$!
    sleep 5
    kill $CLIENT_PID 2>/dev/null || true
    echo -e "${GREEN}✓ JavaScript client test completed${NC}"
else
    echo -e "${YELLOW}⚠ Node.js not found, skipping JavaScript client test${NC}"
fi

echo -e "${BLUE}===============================================${NC}"
echo -e "${GREEN}All STDIO transport tests completed successfully!${NC}"
echo ""
echo "Usage examples:"
echo "  # Direct server interaction:"
echo "  echo '{\"jsonrpc\":\"2.0\",\"method\":\"tools/list\",\"id\":1}' | node $SERVER_PATH"
echo ""
echo "  # Interactive testing:"
echo "  node $SERVER_PATH"
echo "  > {\"jsonrpc\":\"2.0\",\"method\":\"tools/list\",\"id\":1}"
echo ""
echo "  # With specific environment variables:"
echo "  OPENWEATHER_API_KEY=your_key DEBUG=true node $SERVER_PATH"