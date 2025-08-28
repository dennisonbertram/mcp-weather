# Transport Usage Examples

This directory contains comprehensive examples for using the OpenWeatherMap MCP Server with different transport protocols.

## 📁 Directory Structure

```
transport-examples/
├── README.md                    # This file
├── stdio-examples/              # STDIO transport examples
│   ├── claude-code-config.json  # Claude Code MCP configuration
│   ├── mcp-client.js           # Basic MCP client example
│   └── testing.sh              # Testing scripts
├── http-examples/               # HTTP transport examples
│   ├── client.js               # JavaScript HTTP client
│   ├── client.py               # Python HTTP client
│   ├── client.go               # Go HTTP client
│   ├── curl-examples.sh        # cURL examples
│   └── postman-collection.json # Postman collection
├── sse-examples/                # SSE transport examples
│   ├── browser-client.html     # Browser SSE client
│   ├── node-client.js          # Node.js SSE client
│   ├── python-client.py        # Python SSE client
│   └── real-time-dashboard.html # Real-time weather dashboard
└── deployment/                  # Deployment examples
    ├── docker-compose.yml       # Docker deployment
    ├── Dockerfile              # Docker image
    ├── kubernetes.yaml         # Kubernetes deployment
    ├── systemd.service         # Systemd service
    └── nginx.conf              # Nginx reverse proxy
```

## 🚀 Quick Start

### STDIO Transport (MCP Clients)
```bash
# Start server in STDIO mode
npm run start:stdio

# With Claude Code
# Add configuration to your MCP settings
```

### HTTP Transport (Web APIs)
```bash
# Start HTTP server
npm run start:http

# Test with cURL
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/list","id":1}'
```

### SSE Transport (Real-time)
```bash
# Start SSE server
npm run start:sse

# Test with browser
# Open browser to http://localhost:3001/sse
```

## 📚 Detailed Examples

Each subdirectory contains:
- Complete working examples
- Configuration files
- Test scripts
- Documentation
- Best practices

## 🔗 Integration Guides

- **STDIO**: Integration with MCP clients (Claude Code, etc.)
- **HTTP**: REST API integration for web applications
- **SSE**: Real-time applications and dashboards
- **Deployment**: Production deployment configurations

See individual directories for detailed implementation examples.