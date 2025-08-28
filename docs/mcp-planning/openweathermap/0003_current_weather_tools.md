# Current Weather & Geocoding Tools Implementation

## Overview
This task implements core weather retrieval and geocoding tools that form the foundation of the OpenWeatherMap MCP server.

## API Endpoints Covered

### Current Weather Data
- **Method**: GET
- **URL**: /data/2.5/weather
- **Purpose**: Get current weather for a location
- **Parameters**: 
  - q: City name, state code, country code
  - lat/lon: Geographic coordinates
  - id: City ID
  - units: metric/imperial/standard
  - lang: Language code

### Geocoding API
- **Method**: GET  
- **URL**: /geo/1.0/direct
- **Purpose**: Convert location name to coordinates
- **Parameters**:
  - q: Location query
  - limit: Number of results
  
### Reverse Geocoding
- **Method**: GET
- **URL**: /geo/1.0/reverse
- **Purpose**: Convert coordinates to location name
- **Parameters**:
  - lat/lon: Coordinates
  - limit: Number of results

## Tools to Implement

### Tool 1: get_current_weather
**Purpose**: Get current weather conditions for a specified location by name

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "location": {
      "type": "string",
      "description": "City name, optionally with state/country code (e.g., 'London', 'London,UK', 'New York,NY,US')"
    },
    "units": {
      "type": "string",
      "enum": ["metric", "imperial", "standard"],
      "description": "Units of measurement (default: metric)"
    },
    "lang": {
      "type": "string",
      "description": "Language code for weather descriptions (default: en)"
    }
  },
  "required": ["location"]
}
```

**Implementation Requirements**:
- Connect to API endpoint: `GET /data/2.5/weather?q={location}&units={units}&lang={lang}&appid={key}`
- Parse location string to handle city, state, country formats
- Return formatted weather data including temp, feels_like, humidity, wind, conditions
- Handle 404 errors for invalid locations gracefully

**Testing Strategy**:
```bash
# Phase 1: API Testing
curl "https://api.openweathermap.org/data/2.5/weather?q=London,UK&units=metric&appid=$OPENWEATHER_API_KEY" \
  > fixtures/current_weather_london.json

curl "https://api.openweathermap.org/data/2.5/weather?q=New%20York,NY,US&units=imperial&appid=$OPENWEATHER_API_KEY" \
  > fixtures/current_weather_newyork.json

# Phase 2: MCP Tool Testing  
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_current_weather","arguments":{"location":"London,UK","units":"metric"}},"id":1}' | node src/index.js

# Phase 3: Transport Testing
curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_current_weather","arguments":{"location":"Paris"}},"id":1}'
```

### Tool 2: get_weather_by_coordinates
**Purpose**: Get current weather for specific geographic coordinates

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "latitude": {
      "type": "number",
      "description": "Latitude (-90 to 90)",
      "minimum": -90,
      "maximum": 90
    },
    "longitude": {
      "type": "number",
      "description": "Longitude (-180 to 180)",
      "minimum": -180,
      "maximum": 180
    },
    "units": {
      "type": "string",
      "enum": ["metric", "imperial", "standard"],
      "description": "Units of measurement (default: metric)"
    },
    "lang": {
      "type": "string",
      "description": "Language code for weather descriptions (default: en)"
    }
  },
  "required": ["latitude", "longitude"]
}
```

**Implementation Requirements**:
- Connect to API endpoint: `GET /data/2.5/weather?lat={lat}&lon={lon}&units={units}&lang={lang}&appid={key}`
- Validate coordinate ranges
- Return same formatted data as get_current_weather
- Include location name from response

**Testing Strategy**:
```bash
# Phase 1: API Testing
curl "https://api.openweathermap.org/data/2.5/weather?lat=51.5074&lon=-0.1278&units=metric&appid=$OPENWEATHER_API_KEY" \
  > fixtures/weather_by_coords_london.json

curl "https://api.openweathermap.org/data/2.5/weather?lat=40.7128&lon=-74.0060&units=imperial&appid=$OPENWEATHER_API_KEY" \
  > fixtures/weather_by_coords_nyc.json

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_weather_by_coordinates","arguments":{"latitude":51.5074,"longitude":-0.1278}},"id":1}' | node src/index.js
```

### Tool 3: geocode_location
**Purpose**: Convert a location name to geographic coordinates

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "location": {
      "type": "string",
      "description": "City name, optionally with state/country code"
    },
    "limit": {
      "type": "number",
      "description": "Maximum number of results (default: 5)",
      "minimum": 1,
      "maximum": 10
    }
  },
  "required": ["location"]
}
```

**Implementation Requirements**:
- Connect to API endpoint: `GET /geo/1.0/direct?q={location}&limit={limit}&appid={key}`
- Return array of matching locations with name, lat, lon, country, state
- Handle multiple matches appropriately
- Provide clear location descriptions

**Testing Strategy**:
```bash
# Phase 1: API Testing
curl "https://api.openweathermap.org/geo/1.0/direct?q=Springfield&limit=5&appid=$OPENWEATHER_API_KEY" \
  > fixtures/geocode_springfield.json

curl "https://api.openweathermap.org/geo/1.0/direct?q=Paris,FR&limit=1&appid=$OPENWEATHER_API_KEY" \
  > fixtures/geocode_paris.json

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"geocode_location","arguments":{"location":"Springfield","limit":3}},"id":1}' | node src/index.js
```

### Tool 4: reverse_geocode
**Purpose**: Convert geographic coordinates to location name

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "latitude": {
      "type": "number",
      "description": "Latitude (-90 to 90)",
      "minimum": -90,
      "maximum": 90
    },
    "longitude": {
      "type": "number",
      "description": "Longitude (-180 to 180)",
      "minimum": -180,
      "maximum": 180
    },
    "limit": {
      "type": "number",
      "description": "Maximum number of results (default: 1)",
      "minimum": 1,
      "maximum": 5
    }
  },
  "required": ["latitude", "longitude"]
}
```

**Implementation Requirements**:
- Connect to API endpoint: `GET /geo/1.0/reverse?lat={lat}&lon={lon}&limit={limit}&appid={key}`
- Return location name, country, state, and local names
- Format results clearly for LLM consumption

**Testing Strategy**:
```bash
# Phase 1: API Testing
curl "https://api.openweathermap.org/geo/1.0/reverse?lat=51.5074&lon=-0.1278&limit=1&appid=$OPENWEATHER_API_KEY" \
  > fixtures/reverse_geocode_london.json

curl "https://api.openweathermap.org/geo/1.0/reverse?lat=35.6762&lon=139.6503&limit=1&appid=$OPENWEATHER_API_KEY" \
  > fixtures/reverse_geocode_tokyo.json

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"reverse_geocode","arguments":{"latitude":51.5074,"longitude":-0.1278}},"id":1}' | node src/index.js
```

### Tool 5: search_cities
**Purpose**: Search for cities matching a pattern with pagination support

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "query": {
      "type": "string",
      "description": "Search query for city name"
    },
    "country_code": {
      "type": "string",
      "description": "ISO 3166 country code to filter results"
    },
    "state_code": {
      "type": "string",
      "description": "State code for US states"
    },
    "limit": {
      "type": "number",
      "description": "Maximum results (default: 10)",
      "minimum": 1,
      "maximum": 20
    }
  },
  "required": ["query"]
}
```

**Implementation Requirements**:
- Use geocoding API with structured queries
- Build query string based on provided filters
- Return enriched city data with population if available
- Sort by relevance/population

## Shared Utilities

### Weather Data Formatter (`src/utils/formatters.js`)
```javascript
export function formatWeatherData(data) {
  return {
    location: {
      name: data.name,
      country: data.sys.country,
      coordinates: {
        latitude: data.coord.lat,
        longitude: data.coord.lon
      }
    },
    current: {
      temperature: data.main.temp,
      feels_like: data.main.feels_like,
      humidity: data.main.humidity,
      pressure: data.main.pressure,
      visibility: data.visibility
    },
    wind: {
      speed: data.wind.speed,
      direction: data.wind.deg,
      gust: data.wind.gust
    },
    conditions: {
      main: data.weather[0].main,
      description: data.weather[0].description,
      icon: data.weather[0].icon
    },
    sun: {
      sunrise: new Date(data.sys.sunrise * 1000).toISOString(),
      sunset: new Date(data.sys.sunset * 1000).toISOString()
    },
    timestamp: new Date(data.dt * 1000).toISOString()
  };
}
```

## Success Criteria
- [ ] All 5 tools successfully call OpenWeatherMap API
- [ ] Current weather data is properly formatted
- [ ] Geocoding handles multiple results correctly
- [ ] Coordinate validation prevents invalid requests
- [ ] Error messages are clear and actionable
- [ ] Unit conversion works correctly
- [ ] Language parameter affects descriptions
- [ ] Rate limiting prevents API overuse
- [ ] All three test phases pass for each tool

## Vitest Test Suite
```javascript
// tests/current-weather.test.js
import { describe, it, expect } from 'vitest';
import fs from 'fs';

describe('Current Weather Tools', () => {
  it('should format weather data correctly', () => {
    const mockResponse = JSON.parse(
      fs.readFileSync('./fixtures/current_weather_london.json', 'utf8')
    );
    const formatted = formatWeatherData(mockResponse);
    expect(formatted.location.name).toBe('London');
    expect(formatted.current.temperature).toBeDefined();
  });
  
  it('should handle missing optional fields', () => {
    // Test with minimal response
  });
  
  it('should convert units properly', () => {
    // Test metric vs imperial conversions
  });
});
```

## Dependencies
- Depends on task 0001 (server setup) for API client and error handling
- No dependencies on other tool tasks - can be developed in parallel