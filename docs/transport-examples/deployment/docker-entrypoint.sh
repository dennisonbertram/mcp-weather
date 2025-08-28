#!/bin/bash
set -e

# OpenWeatherMap MCP Server Docker Entry Point
# Handles different transport protocols and configurations

echo "🌦️ Starting OpenWeatherMap MCP Server"
echo "======================================"

# Check for required environment variables
if [ -z "$OPENWEATHER_API_KEY" ]; then
    echo "❌ Error: OPENWEATHER_API_KEY environment variable is required"
    echo "Please set it with your OpenWeatherMap API key"
    exit 1
fi

echo "✅ OpenWeatherMap API key is configured"

# Set default values
NODE_ENV=${NODE_ENV:-production}
LOG_LEVEL=${LOG_LEVEL:-info}
HOST=${HOST:-0.0.0.0}
PORT=${PORT:-3000}

echo "Environment: $NODE_ENV"
echo "Log Level: $LOG_LEVEL"
echo "Host: $HOST"
echo "Port: $PORT"

# Determine transport type from arguments
TRANSPORT_TYPE="stdio"
if [[ "$*" == *"--http"* ]]; then
    TRANSPORT_TYPE="http"
elif [[ "$*" == *"--sse"* ]]; then
    TRANSPORT_TYPE="sse"
fi

echo "Transport: $TRANSPORT_TYPE"

# Configure health check based on transport
if [ "$TRANSPORT_TYPE" = "http" ]; then
    echo "Health check endpoint: http://$HOST:$PORT/health"
elif [ "$TRANSPORT_TYPE" = "sse" ]; then
    echo "SSE endpoint: http://$HOST:$PORT/sse"
    echo "Health check endpoint: http://$HOST:$PORT/health"
elif [ "$TRANSPORT_TYPE" = "stdio" ]; then
    echo "STDIO transport active (no HTTP endpoints)"
fi

# Create log directory if it doesn't exist
mkdir -p /app/logs

# Start the server
echo "🚀 Starting server with arguments: $@"
echo "======================================"

# If no arguments provided, use default HTTP transport
if [ $# -eq 0 ]; then
    exec node dist/index.js --http --host "$HOST" --port "$PORT"
else
    exec node dist/index.js "$@"
fi