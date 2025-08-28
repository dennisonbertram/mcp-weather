#!/bin/bash

# cURL Examples for OpenWeatherMap MCP Server HTTP Transport
# Demonstrates various API calls using cURL commands

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

BASE_URL="http://localhost:3000"
SESSION_ID="curl-session-$(date +%s)"

echo -e "${BLUE}OpenWeatherMap MCP Server - cURL Examples${NC}"
echo "========================================"
echo "Base URL: $BASE_URL"
echo "Session ID: $SESSION_ID"
echo ""

# Helper function to make MCP requests
make_mcp_request() {
    local method="$1"
    local params="$2"
    local id="$3"
    
    if [ -z "$params" ]; then
        payload="{\"jsonrpc\":\"2.0\",\"method\":\"$method\",\"id\":$id}"
    else
        payload="{\"jsonrpc\":\"2.0\",\"method\":\"$method\",\"params\":$params,\"id\":$id}"
    fi
    
    curl -s \
        -X POST \
        -H "Content-Type: application/json" \
        -H "mcp-session-id: $SESSION_ID" \
        -d "$payload" \
        "$BASE_URL/mcp" | jq '.'
}

# Helper function to print section headers
print_section() {
    echo -e "\n${GREEN}$1${NC}"
    echo "$(printf '=%.0s' {1..50})"
}

# Check if server is running
echo -e "${YELLOW}Checking if server is running...${NC}"
if ! curl -s "$BASE_URL/health" > /dev/null; then
    echo -e "${RED}Error: Server is not running at $BASE_URL${NC}"
    echo "Please start the server with: npm run start:http"
    exit 1
fi
echo -e "${GREEN}✓ Server is running${NC}"

# Health check
print_section "1. Health Check"
curl -s "$BASE_URL/health" | jq '.'

# List tools
print_section "2. List Available Tools"
make_mcp_request "tools/list" "" 1

# Initialize (if needed)
print_section "3. Initialize Connection"
make_mcp_request "initialize" '{"protocolVersion":"1.0.0","capabilities":{},"clientInfo":{"name":"curl-client","version":"1.0"}}' 2

# Get current weather for London
print_section "4. Get Current Weather (London)"
make_mcp_request "tools/call" '{"name":"get_current_weather","arguments":{"location":"London"}}' 3

# Get current weather by coordinates
print_section "5. Get Weather by Coordinates (Tokyo)"
make_mcp_request "tools/call" '{"name":"get_weather_by_coordinates","arguments":{"lat":35.6762,"lon":139.6503}}' 4

# Get 5-day forecast
print_section "6. Get 5-Day Forecast (Paris)"
make_mcp_request "tools/call" '{"name":"get_5day_forecast","arguments":{"location":"Paris"}}' 5

# Geocode location
print_section "7. Geocode Location (New York)"
make_mcp_request "tools/call" '{"name":"geocode_location","arguments":{"location":"New York"}}' 6

# Get air pollution data
print_section "8. Get Air Pollution (London coordinates)"
make_mcp_request "tools/call" '{"name":"get_air_pollution","arguments":{"lat":51.5074,"lon":-0.1278}}' 7

# Get hourly forecast
print_section "9. Get Hourly Forecast (Berlin)"
make_mcp_request "tools/call" '{"name":"get_hourly_forecast","arguments":{"location":"Berlin"}}' 8

# Get forecast summary
print_section "10. Get Forecast Summary (Sydney)"
make_mcp_request "tools/call" '{"name":"get_forecast_summary","arguments":{"location":"Sydney"}}' 9

# List resources
print_section "11. List Available Resources"
make_mcp_request "resources/list" "" 10

# Read a resource
print_section "12. Read Weather Parameters Resource"
make_mcp_request "resources/read" '{"uri":"weather://parameters"}' 11

# Test error handling
print_section "13. Test Error Handling (Invalid Tool)"
make_mcp_request "tools/call" '{"name":"invalid_tool","arguments":{}}' 12

# Test error handling
print_section "14. Test Error Handling (Invalid Location)"
make_mcp_request "tools/call" '{"name":"get_current_weather","arguments":{"location":"InvalidLocationXYZ12345"}}' 13

# Batch requests example
print_section "15. Batch Requests Example"
echo "Making multiple concurrent requests..."

# Array of locations for batch processing
locations=("London" "Paris" "Tokyo" "New York" "Sydney")
pids=()

# Start background requests
for i in "${!locations[@]}"; do
    location="${locations[$i]}"
    id=$((20 + i))
    echo "Starting request for $location..."
    (
        result=$(make_mcp_request "tools/call" "{\"name\":\"get_current_weather\",\"arguments\":{\"location\":\"$location\"}}" $id)
        temp=$(echo "$result" | jq -r '.result.temperature.current // "N/A"')
        desc=$(echo "$result" | jq -r '.result.condition.description // "N/A"')
        echo "✅ $location: ${temp}°C, $desc"
    ) &
    pids+=($!)
done

# Wait for all background jobs to complete
echo "Waiting for all requests to complete..."
for pid in "${pids[@]}"; do
    wait $pid
done

# Performance test
print_section "16. Performance Test"
echo "Making 5 sequential requests to measure response time..."
times=()

for i in {1..5}; do
    start_time=$(date +%s.%N)
    make_mcp_request "tools/call" '{"name":"get_current_weather","arguments":{"location":"London"}}' $((30 + i)) > /dev/null
    end_time=$(date +%s.%N)
    duration=$(echo "$end_time - $start_time" | bc)
    times+=($duration)
    echo "Request $i: ${duration}s"
done

# Calculate average
total=0
for time in "${times[@]}"; do
    total=$(echo "$total + $time" | bc)
done
average=$(echo "scale=3; $total / ${#times[@]}" | bc)
echo "Average response time: ${average}s"

# Session information
print_section "17. Session Information"
echo "Session ID used: $SESSION_ID"
curl -s "$BASE_URL/sessions" | jq '.'

echo -e "\n${BLUE}========================================${NC}"
echo -e "${GREEN}All cURL examples completed successfully!${NC}"
echo ""
echo "Common cURL patterns:"
echo ""
echo "# Basic health check:"
echo "curl $BASE_URL/health"
echo ""
echo "# List tools:"
echo "curl -X POST -H 'Content-Type: application/json' \\"
echo "     -d '{\"jsonrpc\":\"2.0\",\"method\":\"tools/list\",\"id\":1}' \\"
echo "     $BASE_URL/mcp"
echo ""
echo "# Get weather:"
echo "curl -X POST -H 'Content-Type: application/json' \\"
echo "     -H 'mcp-session-id: my-session' \\"
echo "     -d '{\"jsonrpc\":\"2.0\",\"method\":\"tools/call\",\"params\":{\"name\":\"get_current_weather\",\"arguments\":{\"location\":\"London\"}},\"id\":1}' \\"
echo "     $BASE_URL/mcp"
echo ""
echo "# Pretty print with jq:"
echo "curl ... | jq '.'"