# OpenWeatherMap MCP Server Overview

## Purpose
The OpenWeatherMap MCP Server provides comprehensive weather data access through MCP tools, resources, and prompts. It enables LLMs to retrieve current weather, forecasts, air quality data, and geocoding information from the OpenWeatherMap API.

## API Analysis
### Target API: OpenWeatherMap API
- **Base URL**: https://api.openweathermap.org/data/2.5
- **Authentication**: API Key in query parameter (appid)
- **Rate Limits**: Varies by subscription (Free tier: 60 calls/minute, 1M calls/month)
- **Documentation**: https://openweathermap.org/api

### Scope Coverage
This MCP server will cover the core weather functionality:
1. **Current Weather Data** - Real-time weather for any location
2. **5-Day/3-Hour Forecast** - Detailed weather predictions
3. **Geocoding** - Convert between location names and coordinates
4. **Air Pollution** - Air quality index and pollutant data
5. **One Call API 3.0** - Comprehensive weather data (current, minutely, hourly, daily)

## MCP Architecture
### Server Capabilities
- ✅ Tools: 12 tools planned
- ✅ Resources: 4 resources planned  
- ✅ Prompts: 5 prompts planned
- ✅ Logging: Structured logging with debug mode

### Environment Configuration
```bash
# Required environment variables (.env file)
OPENWEATHER_API_KEY=your_api_key_here
OPENWEATHER_BASE_URL=https://api.openweathermap.org/data/2.5
OPENWEATHER_GEO_URL=https://api.openweathermap.org/geo/1.0
OPENWEATHER_ONECALL_URL=https://api.openweathermap.org/data/3.0
DEBUG=false
RATE_LIMIT_CALLS=60
RATE_LIMIT_WINDOW=60000
```

### Dependencies
- Node.js 18+
- @modelcontextprotocol/sdk@0.6.2
- axios@1.7.9
- zod@3.24.1
- dotenv@16.4.7
- p-queue@8.0.1 (for rate limiting)

## Development Approach
### 3-Phase Testing Strategy
1. **API Testing**: Direct curl commands to validate API endpoints
2. **MCP Tool Testing**: Test tools via stdio with JSON-RPC
3. **Transport Testing**: Test HTTP/SSE server functionality
4. **Automated Testing**: Vitest with real API response fixtures

### Parallel Development
Each component task is designed for independent development:
- Server setup can proceed independently
- Tool clusters can be developed in parallel
- Resources can be added incrementally
- Prompts depend on tools but can be developed once tools are defined

## Task Overview
- [ ] 0001_server_setup_config.md - Server foundation & configuration
- [ ] 0002_readme_packaging.md - Documentation & deployment
- [ ] 0003_current_weather_tools.md - Current weather & geocoding tools
- [ ] 0004_forecast_tools.md - Forecast-related tools
- [ ] 0005_air_pollution_tools.md - Air quality tools
- [ ] 0006_onecall_tools.md - One Call API 3.0 tools
- [ ] 0007_resources.md - Static and dynamic resources
- [ ] 0008_prompts.md - Interactive prompt templates

## Error Handling Strategy
All tools will implement comprehensive error handling:
- Invalid API key detection (401 errors)
- Rate limiting (429 errors) with automatic retry
- Invalid location handling (404 errors)
- Network timeout handling
- Graceful degradation for missing data fields

## Security Considerations
- API key stored securely in environment variables
- No hardcoded credentials
- Input validation for all user-provided parameters
- Safe handling of location data
- Rate limiting to prevent abuse