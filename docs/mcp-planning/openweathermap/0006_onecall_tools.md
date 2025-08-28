# One Call API 3.0 Tools Implementation

## Overview
This task implements the comprehensive One Call API 3.0 tools that provide current, minutely, hourly, and daily weather data in a single API call, plus historical weather access.

## API Endpoints Covered

### One Call API 3.0
- **Method**: GET
- **URL**: /data/3.0/onecall
- **Purpose**: Comprehensive weather data
- **Parameters**:
  - lat/lon: Coordinates (required)
  - exclude: Parts to exclude (optional)
  - units: Unit system
  - lang: Language

### One Call Time Machine
- **Method**: GET
- **URL**: /data/3.0/onecall/timemachine
- **Purpose**: Historical weather data
- **Parameters**:
  - lat/lon: Coordinates
  - dt: Unix timestamp
  - units: Unit system

### One Call Day Summary
- **Method**: GET
- **URL**: /data/3.0/onecall/day_summary
- **Purpose**: Daily weather summary
- **Parameters**:
  - lat/lon: Coordinates
  - date: YYYY-MM-DD format

## Tools to Implement

### Tool 1: get_onecall_weather
**Purpose**: Get comprehensive weather data including current, minutely, hourly, and daily forecasts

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
    "exclude": {
      "type": "array",
      "items": {
        "type": "string",
        "enum": ["current", "minutely", "hourly", "daily", "alerts"]
      },
      "description": "Parts to exclude from response"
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
  "required": ["latitude", "longitude"]
}
```

**Implementation Requirements**:
- Connect to: `GET /data/3.0/onecall?lat={lat}&lon={lon}&exclude={exclude}&units={units}&appid={key}`
- Handle subscription check (One Call 3.0 may require subscription)
- Process all data sections: current, minutely, hourly, daily, alerts
- Format response for optimal LLM consumption
- Handle missing sections gracefully

**Testing Strategy**:
```bash
# Phase 1: API Testing (may require subscription)
curl "https://api.openweathermap.org/data/3.0/onecall?lat=51.5074&lon=-0.1278&units=metric&appid=$OPENWEATHER_API_KEY" \
  > fixtures/onecall_london_full.json 2>&1

# Test with exclusions
curl "https://api.openweathermap.org/data/3.0/onecall?lat=40.7128&lon=-74.0060&exclude=minutely,alerts&appid=$OPENWEATHER_API_KEY" \
  > fixtures/onecall_nyc_partial.json 2>&1

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_onecall_weather","arguments":{"latitude":51.5074,"longitude":-0.1278}},"id":1}' | node src/index.js

# Phase 3: Transport Testing
curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_onecall_weather","arguments":{"latitude":35.6762,"longitude":139.6503,"exclude":["minutely"]}},"id":1}'
```

**Response Format**:
```javascript
{
  location: {
    coordinates: { latitude: 51.5074, longitude: -0.1278 },
    timezone: "Europe/London",
    timezone_offset: 0
  },
  current: {
    timestamp: "2024-01-15T12:00:00Z",
    sunrise: "2024-01-15T07:45:00Z",
    sunset: "2024-01-15T16:30:00Z",
    temperature: {
      current: 8.5,
      feels_like: 5.2
    },
    pressure: 1015,
    humidity: 75,
    dew_point: 4.2,
    uvi: 0.5,
    clouds: 80,
    visibility: 10000,
    wind: {
      speed: 5.2,
      direction: 230,
      gust: 8.1
    },
    conditions: {
      main: "Clouds",
      description: "overcast clouds",
      icon: "04d"
    }
  },
  minutely: [
    {
      timestamp: "2024-01-15T12:00:00Z",
      precipitation: 0
    }
    // ... 60 entries for next hour
  ],
  hourly: [
    {
      timestamp: "2024-01-15T12:00:00Z",
      temperature: 8.5,
      feels_like: 5.2,
      pressure: 1015,
      humidity: 75,
      clouds: 80,
      wind_speed: 5.2,
      wind_direction: 230,
      conditions: {
        main: "Clouds",
        description: "overcast clouds"
      },
      precipitation_probability: 0.15,
      rain: null,
      snow: null
    }
    // ... 48 entries
  ],
  daily: [
    {
      date: "2024-01-15",
      sunrise: "2024-01-15T07:45:00Z",
      sunset: "2024-01-15T16:30:00Z",
      moonrise: "2024-01-15T09:30:00Z",
      moonset: "2024-01-15T19:45:00Z",
      moon_phase: 0.25,
      temperature: {
        day: 10.5,
        min: 4.2,
        max: 11.8,
        night: 6.3,
        eve: 8.7,
        morn: 5.1
      },
      feels_like: {
        day: 8.2,
        night: 3.4,
        eve: 6.1,
        morn: 2.8
      },
      pressure: 1015,
      humidity: 75,
      wind_speed: 5.2,
      wind_direction: 230,
      conditions: {
        main: "Clouds",
        description: "overcast clouds"
      },
      clouds: 80,
      precipitation_probability: 0.35,
      rain: 2.5,
      uvi: 1.2
    }
    // ... 8 entries
  ],
  alerts: [
    {
      sender: "Met Office",
      event: "Yellow Weather Warning",
      start: "2024-01-15T18:00:00Z",
      end: "2024-01-16T06:00:00Z",
      description: "Heavy rain expected",
      tags: ["rain", "flood"]
    }
  ]
}
```

### Tool 2: get_weather_timemachine
**Purpose**: Get historical weather data for a specific date and location

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "latitude": {
      "type": "number",
      "description": "Latitude",
      "minimum": -90,
      "maximum": 90
    },
    "longitude": {
      "type": "number",
      "description": "Longitude",
      "minimum": -180,
      "maximum": 180
    },
    "date": {
      "type": "string",
      "description": "Date (YYYY-MM-DD format or ISO string)"
    },
    "units": {
      "type": "string",
      "enum": ["metric", "imperial", "standard"],
      "description": "Units (default: metric)"
    }
  },
  "required": ["latitude", "longitude", "date"]
}
```

**Implementation Requirements**:
- Convert date to Unix timestamp
- Validate date is within available range (1979-01-01 to 4 days ahead)
- Connect to: `GET /data/3.0/onecall/timemachine?lat={lat}&lon={lon}&dt={timestamp}&units={units}&appid={key}`
- Process historical hourly data
- Calculate daily statistics

**Testing Strategy**:
```bash
# Phase 1: API Testing
TIMESTAMP=$(date -d "2024-01-01" +%s)
curl "https://api.openweathermap.org/data/3.0/onecall/timemachine?lat=51.5074&lon=-0.1278&dt=$TIMESTAMP&units=metric&appid=$OPENWEATHER_API_KEY" \
  > fixtures/timemachine_london_20240101.json 2>&1

# Test with different date
TIMESTAMP2=$(date -d "2023-12-25" +%s)
curl "https://api.openweathermap.org/data/3.0/onecall/timemachine?lat=40.7128&lon=-74.0060&dt=$TIMESTAMP2&appid=$OPENWEATHER_API_KEY" \
  > fixtures/timemachine_nyc_christmas.json 2>&1

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_weather_timemachine","arguments":{"latitude":51.5074,"longitude":-0.1278,"date":"2024-01-01"}},"id":1}' | node src/index.js
```

### Tool 3: get_weather_day_summary
**Purpose**: Get a comprehensive daily weather summary for any date (historical or forecast)

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "latitude": {
      "type": "number",
      "description": "Latitude",
      "minimum": -90,
      "maximum": 90
    },
    "longitude": {
      "type": "number",
      "description": "Longitude",
      "minimum": -180,
      "maximum": 180
    },
    "date": {
      "type": "string",
      "description": "Date in YYYY-MM-DD format"
    },
    "units": {
      "type": "string",
      "enum": ["metric", "imperial", "standard"],
      "description": "Units (default: metric)"
    },
    "lang": {
      "type": "string",
      "description": "Language code (default: en)"
    }
  },
  "required": ["latitude", "longitude", "date"]
}
```

**Implementation Requirements**:
- Validate date format and range
- Connect to: `GET /data/3.0/onecall/day_summary?lat={lat}&lon={lon}&date={date}&units={units}&appid={key}`
- Process comprehensive daily statistics
- Provide weather highlights and conditions

**Testing Strategy**:
```bash
# Phase 1: API Testing
curl "https://api.openweathermap.org/data/3.0/onecall/day_summary?lat=51.5074&lon=-0.1278&date=2024-01-15&units=metric&appid=$OPENWEATHER_API_KEY" \
  > fixtures/day_summary_london.json 2>&1

# Historical date
curl "https://api.openweathermap.org/data/3.0/onecall/day_summary?lat=48.8566&lon=2.3522&date=2023-07-14&appid=$OPENWEATHER_API_KEY" \
  > fixtures/day_summary_paris_bastille.json 2>&1

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_weather_day_summary","arguments":{"latitude":51.5074,"longitude":-0.1278,"date":"2024-01-15"}},"id":1}' | node src/index.js
```

## Shared Utilities

### One Call Data Processor (`src/utils/onecall-processor.js`)
```javascript
export function processOneCallData(data) {
  const result = {
    location: {
      coordinates: { latitude: data.lat, longitude: data.lon },
      timezone: data.timezone,
      timezone_offset: data.timezone_offset
    }
  };
  
  // Process current weather
  if (data.current) {
    result.current = formatCurrentWeather(data.current);
  }
  
  // Process minutely precipitation
  if (data.minutely) {
    result.minutely = data.minutely.map(m => ({
      timestamp: new Date(m.dt * 1000).toISOString(),
      precipitation: m.precipitation
    }));
  }
  
  // Process hourly forecast
  if (data.hourly) {
    result.hourly = data.hourly.map(formatHourlyWeather);
  }
  
  // Process daily forecast
  if (data.daily) {
    result.daily = data.daily.map(formatDailyWeather);
  }
  
  // Process weather alerts
  if (data.alerts) {
    result.alerts = data.alerts.map(formatAlert);
  }
  
  return result;
}

function formatCurrentWeather(current) {
  return {
    timestamp: new Date(current.dt * 1000).toISOString(),
    sunrise: current.sunrise ? new Date(current.sunrise * 1000).toISOString() : null,
    sunset: current.sunset ? new Date(current.sunset * 1000).toISOString() : null,
    temperature: {
      current: current.temp,
      feels_like: current.feels_like
    },
    pressure: current.pressure,
    humidity: current.humidity,
    dew_point: current.dew_point,
    uvi: current.uvi,
    clouds: current.clouds,
    visibility: current.visibility,
    wind: {
      speed: current.wind_speed,
      direction: current.wind_deg,
      gust: current.wind_gust
    },
    conditions: current.weather ? {
      main: current.weather[0].main,
      description: current.weather[0].description,
      icon: current.weather[0].icon
    } : null,
    rain: current.rain,
    snow: current.snow
  };
}

function formatHourlyWeather(hour) {
  return {
    timestamp: new Date(hour.dt * 1000).toISOString(),
    temperature: hour.temp,
    feels_like: hour.feels_like,
    pressure: hour.pressure,
    humidity: hour.humidity,
    dew_point: hour.dew_point,
    uvi: hour.uvi,
    clouds: hour.clouds,
    visibility: hour.visibility,
    wind_speed: hour.wind_speed,
    wind_direction: hour.wind_deg,
    wind_gust: hour.wind_gust,
    conditions: hour.weather ? {
      main: hour.weather[0].main,
      description: hour.weather[0].description
    } : null,
    precipitation_probability: hour.pop,
    rain: hour.rain ? hour.rain['1h'] : null,
    snow: hour.snow ? hour.snow['1h'] : null
  };
}

function formatDailyWeather(day) {
  return {
    date: new Date(day.dt * 1000).toISOString().split('T')[0],
    sunrise: day.sunrise ? new Date(day.sunrise * 1000).toISOString() : null,
    sunset: day.sunset ? new Date(day.sunset * 1000).toISOString() : null,
    moonrise: day.moonrise ? new Date(day.moonrise * 1000).toISOString() : null,
    moonset: day.moonset ? new Date(day.moonset * 1000).toISOString() : null,
    moon_phase: day.moon_phase,
    temperature: {
      day: day.temp.day,
      min: day.temp.min,
      max: day.temp.max,
      night: day.temp.night,
      eve: day.temp.eve,
      morn: day.temp.morn
    },
    feels_like: {
      day: day.feels_like.day,
      night: day.feels_like.night,
      eve: day.feels_like.eve,
      morn: day.feels_like.morn
    },
    pressure: day.pressure,
    humidity: day.humidity,
    wind_speed: day.wind_speed,
    wind_direction: day.wind_deg,
    wind_gust: day.wind_gust,
    conditions: day.weather ? {
      main: day.weather[0].main,
      description: day.weather[0].description
    } : null,
    clouds: day.clouds,
    precipitation_probability: day.pop,
    rain: day.rain,
    snow: day.snow,
    uvi: day.uvi
  };
}

function formatAlert(alert) {
  return {
    sender: alert.sender_name,
    event: alert.event,
    start: new Date(alert.start * 1000).toISOString(),
    end: new Date(alert.end * 1000).toISOString(),
    description: alert.description,
    tags: alert.tags || []
  };
}

export function validateDateRange(date) {
  const parsed = new Date(date);
  const minDate = new Date('1979-01-01');
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + 4);
  
  if (parsed < minDate || parsed > maxDate) {
    throw new Error(`Date must be between ${minDate.toISOString().split('T')[0]} and ${maxDate.toISOString().split('T')[0]}`);
  }
  
  return Math.floor(parsed.getTime() / 1000);
}
```

## Success Criteria
- [ ] One Call API returns comprehensive weather data
- [ ] All data sections are properly formatted
- [ ] Time Machine provides accurate historical data
- [ ] Day Summary aggregates daily statistics correctly
- [ ] Date validation prevents invalid requests
- [ ] Subscription requirements are handled gracefully
- [ ] Weather alerts are properly formatted
- [ ] Moon phase data is included when available
- [ ] All timestamps use ISO 8601 format
- [ ] All three test phases pass

## Vitest Test Suite
```javascript
// tests/onecall.test.js
import { describe, it, expect } from 'vitest';
import { processOneCallData, validateDateRange } from '../src/utils/onecall-processor.js';
import fs from 'fs';

describe('One Call API Tools', () => {
  it('should process comprehensive weather data', () => {
    const mockData = JSON.parse(
      fs.readFileSync('./fixtures/onecall_london_full.json', 'utf8')
    );
    const processed = processOneCallData(mockData);
    
    expect(processed).toHaveProperty('location');
    expect(processed).toHaveProperty('current');
    expect(processed.current).toHaveProperty('temperature');
  });
  
  it('should handle excluded sections gracefully', () => {
    const mockData = JSON.parse(
      fs.readFileSync('./fixtures/onecall_nyc_partial.json', 'utf8')
    );
    const processed = processOneCallData(mockData);
    
    expect(processed.minutely).toBeUndefined();
    expect(processed.alerts).toBeUndefined();
  });
  
  it('should validate date ranges correctly', () => {
    expect(() => validateDateRange('1978-12-31')).toThrow();
    expect(() => validateDateRange('2024-01-15')).not.toThrow();
    
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 5);
    expect(() => validateDateRange(futureDate.toISOString())).toThrow();
  });
  
  it('should format daily weather with moon phases', () => {
    const mockData = JSON.parse(
      fs.readFileSync('./fixtures/onecall_london_full.json', 'utf8')
    );
    const processed = processOneCallData(mockData);
    
    if (processed.daily && processed.daily.length > 0) {
      expect(processed.daily[0]).toHaveProperty('moon_phase');
      expect(processed.daily[0].moon_phase).toBeGreaterThanOrEqual(0);
      expect(processed.daily[0].moon_phase).toBeLessThanOrEqual(1);
    }
  });
});
```

## Dependencies
- Depends on task 0001 (server setup) for API client
- Can be developed in parallel with other tool tasks
- May require subscription for full functionality