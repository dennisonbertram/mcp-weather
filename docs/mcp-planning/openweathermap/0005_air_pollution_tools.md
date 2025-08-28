# Air Pollution Tools Implementation

## Overview
This task implements air quality monitoring tools that provide current, forecast, and historical pollution data including Air Quality Index (AQI) and pollutant concentrations.

## API Endpoints Covered

### Current Air Pollution
- **Method**: GET
- **URL**: /data/2.5/air_pollution
- **Purpose**: Get current air quality data
- **Parameters**: lat, lon, appid

### Air Pollution Forecast
- **Method**: GET
- **URL**: /data/2.5/air_pollution/forecast
- **Purpose**: Get forecasted air quality
- **Parameters**: lat, lon, appid

### Historical Air Pollution
- **Method**: GET
- **URL**: /data/2.5/air_pollution/history
- **Purpose**: Get historical air quality data
- **Parameters**: lat, lon, start, end, appid

## Tools to Implement

### Tool 1: get_air_pollution
**Purpose**: Get current air quality data and pollutant concentrations for a location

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
    "location": {
      "type": "string",
      "description": "City name (will be geocoded to coordinates)"
    }
  },
  "oneOf": [
    {"required": ["latitude", "longitude"]},
    {"required": ["location"]}
  ]
}
```

**Implementation Requirements**:
- If location provided, first geocode to get coordinates
- Connect to: `GET /data/2.5/air_pollution?lat={lat}&lon={lon}&appid={key}`
- Parse AQI value and provide interpretation
- Format pollutant concentrations with health implications
- Include all components: CO, NO, NO2, O3, SO2, PM2.5, PM10, NH3

**Testing Strategy**:
```bash
# Phase 1: API Testing
curl "https://api.openweathermap.org/data/2.5/air_pollution?lat=51.5074&lon=-0.1278&appid=$OPENWEATHER_API_KEY" \
  > fixtures/air_pollution_london.json

curl "https://api.openweathermap.org/data/2.5/air_pollution?lat=39.9042&lon=116.4074&appid=$OPENWEATHER_API_KEY" \
  > fixtures/air_pollution_beijing.json

curl "https://api.openweathermap.org/data/2.5/air_pollution?lat=28.6139&lon=77.2090&appid=$OPENWEATHER_API_KEY" \
  > fixtures/air_pollution_delhi.json

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_air_pollution","arguments":{"location":"Beijing"}},"id":1}' | node src/index.js

# Phase 3: Transport Testing
curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_air_pollution","arguments":{"latitude":51.5074,"longitude":-0.1278}},"id":1}'
```

**Response Format**:
```javascript
{
  location: {
    coordinates: { latitude: 51.5074, longitude: -0.1278 },
    name: "London" // if available from geocoding
  },
  timestamp: "2024-01-15T12:00:00Z",
  air_quality: {
    aqi: 3,
    level: "Moderate",
    description: "Air quality is acceptable for most people",
    color: "yellow",
    health_implications: "Sensitive groups may experience minor symptoms"
  },
  pollutants: {
    co: { value: 203.609, unit: "μg/m³", level: "Good" },
    no: { value: 0.0, unit: "μg/m³", level: "Good" },
    no2: { value: 35.57, unit: "μg/m³", level: "Good" },
    o3: { value: 75.102, unit: "μg/m³", level: "Moderate" },
    so2: { value: 7.75, unit: "μg/m³", level: "Good" },
    pm2_5: { value: 23.253, unit: "μg/m³", level: "Moderate" },
    pm10: { value: 42.73, unit: "μg/m³", level: "Good" },
    nh3: { value: 0.467, unit: "μg/m³", level: "Good" }
  },
  recommendations: [
    "Sensitive individuals should limit prolonged outdoor exertion",
    "Consider wearing a mask if spending extended time outdoors"
  ]
}
```

### Tool 2: get_air_pollution_forecast
**Purpose**: Get forecasted air quality data for the next 5 days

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
    "location": {
      "type": "string",
      "description": "City name (will be geocoded)"
    },
    "hours": {
      "type": "number",
      "description": "Number of hours to forecast (default: 24, max: 120)",
      "minimum": 1,
      "maximum": 120
    }
  },
  "oneOf": [
    {"required": ["latitude", "longitude"]},
    {"required": ["location"]}
  ]
}
```

**Implementation Requirements**:
- Connect to: `GET /data/2.5/air_pollution/forecast?lat={lat}&lon={lon}&appid={key}`
- Process hourly forecast data
- Identify trends (improving/worsening)
- Highlight peak pollution times
- Provide daily summaries

**Testing Strategy**:
```bash
# Phase 1: API Testing
curl "https://api.openweathermap.org/data/2.5/air_pollution/forecast?lat=51.5074&lon=-0.1278&appid=$OPENWEATHER_API_KEY" \
  > fixtures/air_pollution_forecast_london.json

curl "https://api.openweathermap.org/data/2.5/air_pollution/forecast?lat=34.0522&lon=-118.2437&appid=$OPENWEATHER_API_KEY" \
  > fixtures/air_pollution_forecast_la.json

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_air_pollution_forecast","arguments":{"location":"Los Angeles","hours":48}},"id":1}' | node src/index.js
```

### Tool 3: get_air_pollution_history
**Purpose**: Get historical air quality data for a specified date range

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
    "start_date": {
      "type": "string",
      "description": "Start date (ISO format or YYYY-MM-DD)"
    },
    "end_date": {
      "type": "string",
      "description": "End date (ISO format or YYYY-MM-DD)"
    },
    "location": {
      "type": "string",
      "description": "City name (alternative to coordinates)"
    }
  },
  "oneOf": [
    {"required": ["latitude", "longitude", "start_date", "end_date"]},
    {"required": ["location", "start_date", "end_date"]}
  ]
}
```

**Implementation Requirements**:
- Convert dates to Unix timestamps
- Connect to: `GET /data/2.5/air_pollution/history?lat={lat}&lon={lon}&start={start}&end={end}&appid={key}`
- Calculate averages and trends
- Identify best/worst periods
- Compare to WHO guidelines

**Testing Strategy**:
```bash
# Phase 1: API Testing
START_TS=$(date -d "2024-01-01" +%s)
END_TS=$(date -d "2024-01-07" +%s)

curl "https://api.openweathermap.org/data/2.5/air_pollution/history?lat=51.5074&lon=-0.1278&start=$START_TS&end=$END_TS&appid=$OPENWEATHER_API_KEY" \
  > fixtures/air_pollution_history_london_week.json

# Phase 2: MCP Tool Testing
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_air_pollution_history","arguments":{"location":"London","start_date":"2024-01-01","end_date":"2024-01-07"}},"id":1}' | node src/index.js
```

## Shared Utilities

### AQI Interpreter (`src/utils/aqi-interpreter.js`)
```javascript
const AQI_LEVELS = [
  { value: 1, level: "Good", color: "green", description: "Air quality is satisfactory" },
  { value: 2, level: "Fair", color: "lightgreen", description: "Air quality is acceptable" },
  { value: 3, level: "Moderate", color: "yellow", description: "Sensitive groups may experience symptoms" },
  { value: 4, level: "Poor", color: "orange", description: "Everyone may experience symptoms" },
  { value: 5, level: "Very Poor", color: "red", description: "Health warnings of emergency conditions" }
];

// WHO Guidelines for pollutants (μg/m³)
const WHO_GUIDELINES = {
  pm2_5: { daily: 25, annual: 10 },
  pm10: { daily: 50, annual: 20 },
  o3: { eight_hour: 100 },
  no2: { hourly: 200, annual: 40 },
  so2: { daily: 20, ten_min: 500 },
  co: { eight_hour: 10000, hourly: 30000 }
};

export function interpretAQI(aqi) {
  const level = AQI_LEVELS.find(l => l.value === aqi) || AQI_LEVELS[0];
  return {
    ...level,
    health_implications: getHealthImplications(aqi),
    recommendations: getRecommendations(aqi)
  };
}

export function assessPollutantLevel(pollutant, value) {
  const guideline = WHO_GUIDELINES[pollutant];
  if (!guideline) return "Unknown";
  
  const threshold = guideline.daily || guideline.hourly || guideline.eight_hour;
  const ratio = value / threshold;
  
  if (ratio < 0.5) return "Good";
  if (ratio < 1) return "Acceptable";
  if (ratio < 1.5) return "Moderate";
  if (ratio < 2) return "Poor";
  return "Very Poor";
}

export function getHealthImplications(aqi) {
  switch(aqi) {
    case 1: return "Air quality poses little or no risk";
    case 2: return "Unusually sensitive people may experience symptoms";
    case 3: return "Sensitive groups may experience health effects";
    case 4: return "Everyone may begin to experience health effects";
    case 5: return "Health alert: everyone may experience serious effects";
    default: return "Unknown air quality level";
  }
}

export function getRecommendations(aqi) {
  const recommendations = [];
  
  if (aqi >= 3) {
    recommendations.push("Sensitive individuals should limit outdoor activities");
  }
  if (aqi >= 4) {
    recommendations.push("Everyone should avoid prolonged outdoor exertion");
    recommendations.push("Consider wearing an N95 mask outdoors");
  }
  if (aqi === 5) {
    recommendations.push("Avoid all outdoor activities if possible");
    recommendations.push("Keep windows closed and use air purifiers indoors");
  }
  
  return recommendations;
}

export function analyzeTrends(historicalData) {
  const timestamps = historicalData.list.map(item => item.dt);
  const aqiValues = historicalData.list.map(item => item.main.aqi);
  
  const avgAqi = aqiValues.reduce((a, b) => a + b, 0) / aqiValues.length;
  const trend = calculateTrend(aqiValues);
  
  const pollutantTrends = {};
  const pollutants = ['co', 'no', 'no2', 'o3', 'so2', 'pm2_5', 'pm10', 'nh3'];
  
  pollutants.forEach(pollutant => {
    const values = historicalData.list.map(item => item.components[pollutant]);
    pollutantTrends[pollutant] = {
      average: values.reduce((a, b) => a + b, 0) / values.length,
      max: Math.max(...values),
      min: Math.min(...values),
      trend: calculateTrend(values)
    };
  });
  
  return {
    period: {
      start: new Date(timestamps[0] * 1000).toISOString(),
      end: new Date(timestamps[timestamps.length - 1] * 1000).toISOString()
    },
    average_aqi: avgAqi.toFixed(1),
    trend,
    pollutant_analysis: pollutantTrends,
    best_period: findBestPeriod(historicalData),
    worst_period: findWorstPeriod(historicalData)
  };
}

function calculateTrend(values) {
  if (values.length < 2) return "stable";
  
  const firstHalf = values.slice(0, Math.floor(values.length / 2));
  const secondHalf = values.slice(Math.floor(values.length / 2));
  
  const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
  const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
  
  const change = ((secondAvg - firstAvg) / firstAvg) * 100;
  
  if (change > 10) return "worsening";
  if (change < -10) return "improving";
  return "stable";
}
```

## Success Criteria
- [ ] Current air pollution data includes AQI and all pollutants
- [ ] AQI interpretation provides clear health guidance
- [ ] Forecast shows hourly predictions with trends
- [ ] Historical data analysis identifies patterns
- [ ] Location geocoding works when coordinates not provided
- [ ] WHO guidelines comparison is accurate
- [ ] Recommendations are appropriate for AQI levels
- [ ] Date/time conversion handles timezones correctly
- [ ] All three test phases pass

## Vitest Test Suite
```javascript
// tests/air-pollution.test.js
import { describe, it, expect } from 'vitest';
import { interpretAQI, assessPollutantLevel, analyzeTrends } from '../src/utils/aqi-interpreter.js';
import fs from 'fs';

describe('Air Pollution Tools', () => {
  it('should interpret AQI levels correctly', () => {
    expect(interpretAQI(1).level).toBe('Good');
    expect(interpretAQI(3).level).toBe('Moderate');
    expect(interpretAQI(5).level).toBe('Very Poor');
  });
  
  it('should assess pollutant levels against WHO guidelines', () => {
    expect(assessPollutantLevel('pm2_5', 10)).toBe('Good');
    expect(assessPollutantLevel('pm2_5', 30)).toBe('Poor');
    expect(assessPollutantLevel('pm10', 100)).toBe('Very Poor');
  });
  
  it('should analyze historical trends', () => {
    const mockData = JSON.parse(
      fs.readFileSync('./fixtures/air_pollution_history_london_week.json', 'utf8')
    );
    const analysis = analyzeTrends(mockData);
    
    expect(analysis).toHaveProperty('average_aqi');
    expect(analysis).toHaveProperty('trend');
    expect(analysis.pollutant_analysis).toHaveProperty('pm2_5');
  });
  
  it('should provide appropriate health recommendations', () => {
    const goodAqi = interpretAQI(1);
    expect(goodAqi.recommendations).toHaveLength(0);
    
    const poorAqi = interpretAQI(4);
    expect(poorAqi.recommendations.length).toBeGreaterThan(0);
    expect(poorAqi.recommendations[0]).toContain('avoid');
  });
});
```

## Dependencies
- Depends on task 0001 (server setup) for API client
- May use geocoding from task 0003 if implementing location name support
- Can be developed in parallel with other tool tasks