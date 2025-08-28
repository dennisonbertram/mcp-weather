# Forecast Tools Implementation

## Overview
This task implements weather forecast tools for short-term and long-term predictions, providing detailed weather forecasts through multiple endpoints.

## API Endpoints Covered

### 5-Day / 3-Hour Forecast
- **Method**: GET
- **URL**: /data/2.5/forecast
- **Purpose**: Get 5-day forecast with 3-hour intervals
- **Parameters**:
  - q: City name
  - lat/lon: Coordinates
  - cnt: Number of timestamps
  - units: Unit system
  - lang: Language

### Hourly Forecast (Pro)
- **Method**: GET
- **URL**: /data/2.5/forecast/hourly
- **Purpose**: Get hourly forecast data
- **Parameters**: Similar to 5-day forecast
- **Note**: Requires subscription

## Tools to Implement

### Tool 1: get_5day_forecast
**Purpose**: Retrieve 5-day weather forecast with 3-hour intervals for a location

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "location": {
      "type": "string",
      "description": "City name, optionally with state/country code"
    },
    "latitude": {
      "type": "number",
      "description": "Latitude (use either location or coordinates)"
    },
    "longitude": {
      "type": "number",
      "description": "Longitude (use either location or coordinates)"
    },
    "count": {
      "type": "number",
      "description": "Number of timestamps to return (default: 40, max: 40)",
      "minimum": 1,
      "maximum": 40
    },
    "units": {
      "type": "string",
      "enum": ["metric", "imperial", "standard"],
      "description": "Units of measurement (default: metric)"
    },
    "lang": {
      "type": "string",
      "description": "Language code (default: en)"
    }
  },
  "oneOf": [
    {"required": ["location"]},
    {"required": ["latitude", "longitude"]}
  ]
}
```

**Implementation Requirements**:
- Support both location name and coordinates
- Connect to: `GET /data/2.5/forecast?q={location}&cnt={count}&units={units}&appid={key}`
- Or: `GET /data/2.5/forecast?lat={lat}&lon={lon}&cnt={count}&units={units}&appid={key}`
- Parse and format forecast list with timestamps
- Group forecasts by day for easier consumption
- Calculate daily summaries (min/max temp, predominant conditions)

**Testing Strategy**:
```bash
# Phase 1: API Testing
curl "https://api.openweathermap.org/data/2.5/forecast?q=London,UK&cnt=10&units=metric&appid=$OPENWEATHER_API_KEY" \
  > fixtures/5day_forecast_london.json

curl "https://api.openweathermap.org/data/2.5/forecast?lat=48.8566&lon=2.3522&cnt=40&units=metric&appid=$OPENWEATHER_API_KEY" \
  > fixtures/5day_forecast_paris_full.json

# Test with minimal timestamps
curl "https://api.openweathermap.org/data/2.5/forecast?q=Tokyo&cnt=3&appid=$OPENWEATHER_API_KEY" \
  > fixtures/5day_forecast_tokyo_minimal.json

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_5day_forecast","arguments":{"location":"London,UK","count":10}},"id":1}' | node src/index.js

# Phase 3: Transport Testing
curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_5day_forecast","arguments":{"latitude":40.7128,"longitude":-74.0060}},"id":1}'
```

**Response Format**:
```javascript
{
  location: {
    name: "London",
    country: "GB",
    coordinates: { latitude: 51.5074, longitude: -0.1278 }
  },
  forecast_count: 10,
  forecasts: [
    {
      timestamp: "2024-01-15T15:00:00Z",
      temperature: { current: 8.5, min: 7.8, max: 9.2, feels_like: 5.3 },
      conditions: { main: "Clouds", description: "overcast clouds" },
      wind: { speed: 5.2, direction: 230, gust: 8.1 },
      precipitation: { probability: 0.15, rain_3h: 0, snow_3h: 0 },
      humidity: 75,
      pressure: 1015,
      visibility: 10000
    }
    // ... more forecast entries
  ],
  daily_summary: [
    {
      date: "2024-01-15",
      temp_min: 4.2,
      temp_max: 9.8,
      dominant_condition: "Clouds",
      precipitation_chance: 0.35,
      entries: 8
    }
    // ... more daily summaries
  ]
}
```

### Tool 2: get_hourly_forecast
**Purpose**: Get detailed hourly weather forecast (requires API subscription)

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "location": {
      "type": "string",
      "description": "City name"
    },
    "latitude": {
      "type": "number",
      "description": "Latitude"
    },
    "longitude": {
      "type": "number",
      "description": "Longitude"
    },
    "hours": {
      "type": "number",
      "description": "Number of hours to forecast (default: 48, max: 96)",
      "minimum": 1,
      "maximum": 96
    },
    "units": {
      "type": "string",
      "enum": ["metric", "imperial", "standard"]
    }
  },
  "oneOf": [
    {"required": ["location"]},
    {"required": ["latitude", "longitude"]}
  ]
}
```

**Implementation Requirements**:
- Check if API key has access to hourly forecast endpoint
- Fallback to 5-day forecast with explanation if not available
- Connect to: `GET /data/2.5/forecast/hourly?lat={lat}&lon={lon}&cnt={hours}&appid={key}`
- Provide hourly breakdown with all parameters

**Testing Strategy**:
```bash
# Phase 1: API Testing (may fail with free tier)
curl "https://pro.openweathermap.org/data/2.5/forecast/hourly?lat=51.5&lon=-0.13&cnt=24&appid=$OPENWEATHER_API_KEY" \
  > fixtures/hourly_forecast_test.json 2>&1

# If fails, test error handling
echo "Testing hourly forecast API access..."

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_hourly_forecast","arguments":{"location":"London","hours":24}},"id":1}' | node src/index.js
```

### Tool 3: get_forecast_summary
**Purpose**: Get a simplified, human-friendly forecast summary for a location

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "location": {
      "type": "string",
      "description": "City name"
    },
    "days": {
      "type": "number",
      "description": "Number of days to summarize (1-5, default: 3)",
      "minimum": 1,
      "maximum": 5
    },
    "include_hourly": {
      "type": "boolean",
      "description": "Include hourly breakdown for today (default: false)"
    },
    "units": {
      "type": "string",
      "enum": ["metric", "imperial", "standard"]
    }
  },
  "required": ["location"]
}
```

**Implementation Requirements**:
- Use 5-day forecast API as data source
- Process and summarize data into daily overviews
- Highlight significant weather changes
- Identify optimal times for outdoor activities
- Flag any severe weather conditions

**Response Format**:
```javascript
{
  location: "London, GB",
  summary_period: "3 days",
  today: {
    date: "2024-01-15",
    summary: "Mostly cloudy with occasional rain",
    temp_range: { min: 4, max: 10, unit: "°C" },
    best_conditions: "14:00-17:00",
    warnings: ["Heavy rain expected after 20:00"]
  },
  upcoming: [
    {
      date: "2024-01-16",
      summary: "Clear skies, cold morning",
      temp_range: { min: 1, max: 8, unit: "°C" },
      highlights: ["Frost possible in morning", "Sunny afternoon"]
    }
  ],
  recommendations: [
    "Umbrella recommended for today evening",
    "Good conditions for outdoor activities tomorrow afternoon"
  ]
}
```

## Shared Utilities

### Forecast Data Processor (`src/utils/forecast-processor.js`)
```javascript
export function processForecastData(data, options = {}) {
  const forecasts = data.list.map(item => ({
    timestamp: new Date(item.dt * 1000).toISOString(),
    temperature: {
      current: item.main.temp,
      min: item.main.temp_min,
      max: item.main.temp_max,
      feels_like: item.main.feels_like
    },
    conditions: {
      main: item.weather[0].main,
      description: item.weather[0].description,
      icon: item.weather[0].icon
    },
    wind: {
      speed: item.wind.speed,
      direction: item.wind.deg,
      gust: item.wind.gust
    },
    precipitation: {
      probability: item.pop,
      rain_3h: item.rain?.['3h'] || 0,
      snow_3h: item.snow?.['3h'] || 0
    },
    humidity: item.main.humidity,
    pressure: item.main.pressure,
    visibility: item.visibility
  }));

  if (options.groupByDay) {
    return groupForecastsByDay(forecasts);
  }

  return forecasts;
}

export function groupForecastsByDay(forecasts) {
  const grouped = {};
  
  forecasts.forEach(forecast => {
    const date = forecast.timestamp.split('T')[0];
    if (!grouped[date]) {
      grouped[date] = {
        date,
        entries: [],
        temp_min: Infinity,
        temp_max: -Infinity,
        conditions: {},
        max_precipitation: 0
      };
    }
    
    grouped[date].entries.push(forecast);
    grouped[date].temp_min = Math.min(grouped[date].temp_min, forecast.temperature.min);
    grouped[date].temp_max = Math.max(grouped[date].temp_max, forecast.temperature.max);
    grouped[date].max_precipitation = Math.max(
      grouped[date].max_precipitation, 
      forecast.precipitation.probability
    );
    
    // Track condition frequency
    const condition = forecast.conditions.main;
    grouped[date].conditions[condition] = (grouped[date].conditions[condition] || 0) + 1;
  });
  
  // Determine dominant condition for each day
  Object.values(grouped).forEach(day => {
    day.dominant_condition = Object.entries(day.conditions)
      .sort((a, b) => b[1] - a[1])[0][0];
  });
  
  return Object.values(grouped);
}

export function generateForecastSummary(dailyForecasts) {
  return dailyForecasts.map(day => ({
    date: day.date,
    summary: generateDaySummary(day),
    temp_range: { min: day.temp_min, max: day.temp_max },
    highlights: identifyHighlights(day),
    warnings: identifyWarnings(day)
  }));
}
```

## Success Criteria
- [ ] 5-day forecast returns properly formatted 3-hour interval data
- [ ] Daily summaries accurately aggregate forecast data
- [ ] Hourly forecast handles pro/free tier gracefully
- [ ] Forecast summary provides actionable insights
- [ ] Temperature ranges are calculated correctly
- [ ] Precipitation probability is properly interpreted
- [ ] Wind data includes gust information when available
- [ ] All timestamps are in ISO 8601 format
- [ ] Location validation works for both methods
- [ ] All three test phases pass

## Vitest Test Suite
```javascript
// tests/forecast.test.js
import { describe, it, expect } from 'vitest';
import { processForecastData, groupForecastsByDay } from '../src/utils/forecast-processor.js';
import fs from 'fs';

describe('Forecast Tools', () => {
  it('should process 5-day forecast data correctly', () => {
    const mockData = JSON.parse(
      fs.readFileSync('./fixtures/5day_forecast_london.json', 'utf8')
    );
    const processed = processForecastData(mockData);
    
    expect(processed).toBeInstanceOf(Array);
    expect(processed[0]).toHaveProperty('timestamp');
    expect(processed[0].temperature).toHaveProperty('current');
  });
  
  it('should group forecasts by day', () => {
    const mockData = JSON.parse(
      fs.readFileSync('./fixtures/5day_forecast_paris_full.json', 'utf8')
    );
    const grouped = processForecastData(mockData, { groupByDay: true });
    
    expect(grouped).toBeInstanceOf(Array);
    expect(grouped[0]).toHaveProperty('date');
    expect(grouped[0]).toHaveProperty('dominant_condition');
  });
  
  it('should calculate daily temperature ranges', () => {
    const mockData = JSON.parse(
      fs.readFileSync('./fixtures/5day_forecast_london.json', 'utf8')
    );
    const grouped = groupForecastsByDay(processForecastData(mockData));
    
    grouped.forEach(day => {
      expect(day.temp_min).toBeLessThanOrEqual(day.temp_max);
      expect(day.temp_min).not.toBe(Infinity);
      expect(day.temp_max).not.toBe(-Infinity);
    });
  });
});
```

## Dependencies
- Depends on task 0001 (server setup) for API client
- Can be developed in parallel with task 0003 (current weather tools)
- Shares formatting utilities but can implement independently