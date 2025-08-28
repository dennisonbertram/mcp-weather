# README & Packaging Documentation

## Overview
This task creates comprehensive documentation and packaging configuration for the OpenWeatherMap MCP server, ensuring easy installation and deployment.

## README.md Structure

```markdown
# OpenWeatherMap MCP Server

Access real-time weather data, forecasts, and air quality information through the Model Context Protocol.

## What it does

This MCP server provides comprehensive weather data from OpenWeatherMap, enabling LLMs to:
- Get current weather for any location worldwide
- Retrieve 5-day weather forecasts with 3-hour intervals
- Check air quality and pollution levels
- Convert between city names and geographic coordinates
- Access detailed weather data through the One Call API

## Installation

### Claude Code
```bash
claude mcp add openweathermap --env OPENWEATHER_API_KEY=your_key -- npx -y @mcp/openweathermap-server
```

### Claude CLI  
```bash
claude mcp add --scope user openweathermap --env OPENWEATHER_API_KEY=your_key -- npx -y @mcp/openweathermap-server
```

### Cursor
Add to your Cursor configuration (`~/.cursor/config.json`):
```json
{
  "mcp": {
    "servers": {
      "openweathermap": {
        "command": "npx",
        "args": ["-y", "@mcp/openweathermap-server"],
        "env": {
          "OPENWEATHER_API_KEY": "your_key"
        }
      }
    }
  }
}
```

### Cline
Add to your Cline MCP settings:
```json
{
  "openweathermap": {
    "command": "npx",
    "args": ["-y", "@mcp/openweathermap-server"],
    "env": {
      "OPENWEATHER_API_KEY": "your_key"
    }
  }
}
```

## Configuration

### Required Environment Variables
- `OPENWEATHER_API_KEY` - Your OpenWeatherMap API key (get one at https://openweathermap.org/api)

### Optional Environment Variables
- `OPENWEATHER_BASE_URL` - Base API URL (default: https://api.openweathermap.org/data/2.5)
- `DEBUG` - Enable debug logging (default: false)
- `RATE_LIMIT_CALLS` - API calls per window (default: 60)
- `RATE_LIMIT_WINDOW` - Rate limit window in ms (default: 60000)

## Available Tools

### Weather Tools
- `get_current_weather` - Get current weather for a location
- `get_weather_by_coordinates` - Get weather by latitude/longitude
- `get_5day_forecast` - Get 5-day weather forecast
- `get_hourly_forecast` - Get hourly weather forecast

### Location Tools
- `geocode_location` - Convert city name to coordinates
- `reverse_geocode` - Convert coordinates to location name

### Air Quality Tools
- `get_air_pollution` - Get current air pollution data
- `get_air_pollution_forecast` - Get air pollution forecast
- `get_air_pollution_history` - Get historical air pollution data

### Advanced Tools
- `get_onecall_weather` - Get comprehensive weather data (One Call API)
- `search_cities` - Search for cities by name pattern

## Available Resources

- `weather-parameters` - OpenWeatherMap API parameters reference
- `weather-conditions` - Weather condition codes and descriptions
- `api-status` - Current API key status and limits
- `supported-languages` - List of supported language codes

## Available Prompts

- `weather-report` - Generate a detailed weather report
- `travel-weather` - Check weather for travel planning
- `severe-weather-check` - Check for severe weather alerts
- `weekly-forecast` - Get weekly weather overview
- `compare-cities-weather` - Compare weather between cities

## Examples

### Get Current Weather
```
User: "What's the weather in New York?"
Assistant: I'll check the current weather in New York for you.
[Uses get_current_weather tool]
```

### Check Air Quality
```
User: "How's the air quality in Beijing?"
Assistant: I'll check the current air quality in Beijing.
[Uses get_air_pollution tool]
```

### Travel Planning
```
User: "I'm traveling to Paris next week. What's the forecast?"
Assistant: I'll get the 5-day forecast for Paris.
[Uses get_5day_forecast tool]
```

## Development

### Local Development
```bash
# Clone the repository
git clone https://github.com/your-org/mcp-openweathermap-server
cd mcp-openweathermap-server

# Install dependencies
npm install

# Set up environment
cp .env.example .env
# Edit .env with your API key

# Run in development mode
npm run dev
```

### Testing
```bash
# Run all tests
npm test

# Test API connectivity
npm run test:api

# Test MCP tools
npm run test:mcp

# Test transport layer
npm run test:transport
```

## API Limits

The free tier of OpenWeatherMap includes:
- 60 calls/minute
- 1,000,000 calls/month
- Current weather data
- 5-day forecasts
- Basic air pollution data

For higher limits and additional features, see https://openweathermap.org/price

## Contributing

Contributions welcome! Please read our contributing guidelines and submit PRs to our GitHub repository.

## License

MIT

## Support

- GitHub Issues: https://github.com/your-org/mcp-openweathermap-server/issues
- OpenWeatherMap API Docs: https://openweathermap.org/api
- MCP Documentation: https://modelcontextprotocol.io
```

## NPM Package Configuration

### package.json Updates for Publishing
```json
{
  "name": "@mcp/openweathermap-server",
  "version": "1.0.0",
  "description": "OpenWeatherMap integration for Model Context Protocol - access weather data, forecasts, and air quality",
  "keywords": [
    "mcp",
    "model-context-protocol",
    "weather",
    "openweathermap",
    "forecast",
    "air-quality",
    "llm",
    "ai"
  ],
  "homepage": "https://github.com/your-org/mcp-openweathermap-server",
  "bugs": {
    "url": "https://github.com/your-org/mcp-openweathermap-server/issues"
  },
  "repository": {
    "type": "git",
    "url": "git+https://github.com/your-org/mcp-openweathermap-server.git"
  },
  "license": "MIT",
  "author": "Your Name",
  "files": [
    "src/",
    "README.md",
    "LICENSE"
  ],
  "publishConfig": {
    "access": "public",
    "registry": "https://registry.npmjs.org/"
  }
}
```

### .npmignore
```
# Development files
.env
.env.local
*.log
node_modules/

# Test files
tests/
fixtures/
coverage/
*.test.js
*.spec.js

# Documentation
docs/
*.md
!README.md

# Config files
.gitignore
.eslintrc
.prettierrc
vitest.config.js

# Scripts
scripts/
```

### GitHub Actions Workflow (.github/workflows/publish.yml)
```yaml
name: Publish to NPM

on:
  release:
    types: [created]

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          registry-url: 'https://registry.npmjs.org'
      - run: npm ci
      - run: npm test
      - run: npm publish
        env:
          NODE_AUTH_TOKEN: ${{secrets.NPM_TOKEN}}
```

## Docker Deployment

### Dockerfile
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --only=production

# Copy source code
COPY src/ ./src/

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

USER nodejs

EXPOSE 3000

CMD ["node", "src/index.js", "--transport", "http", "--port", "3000"]
```

### docker-compose.yml
```yaml
version: '3.8'

services:
  mcp-openweathermap:
    build: .
    environment:
      - OPENWEATHER_API_KEY=${OPENWEATHER_API_KEY}
      - DEBUG=${DEBUG:-false}
    ports:
      - "3000:3000"
    restart: unless-stopped
```

## Success Criteria
- [ ] README provides clear installation instructions for all platforms
- [ ] All tools, resources, and prompts are documented
- [ ] Usage examples demonstrate key functionality
- [ ] NPM package configuration is complete
- [ ] Docker deployment options are provided
- [ ] Contributing guidelines are included
- [ ] API limits and pricing information is clear
- [ ] Local development instructions work correctly

## Dependencies
- Depends on task 0001 (server setup) for testing instructions
- Depends on tasks 0003-0008 for complete tool/resource/prompt listings