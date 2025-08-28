# Prompts Implementation

## Overview
This task implements interactive prompt templates that leverage the available tools and resources to provide guided weather interactions for users.

## Prompts to Implement

### Prompt 1: weather-report
**Purpose**: Generate a comprehensive weather report for a location

**Arguments**:
```json
{
  "location": {
    "type": "string",
    "description": "City name or coordinates",
    "required": true
  },
  "detail_level": {
    "type": "string",
    "enum": ["basic", "detailed", "full"],
    "description": "Level of detail (default: detailed)",
    "required": false
  },
  "units": {
    "type": "string",
    "enum": ["metric", "imperial"],
    "description": "Unit system (default: metric)",
    "required": false
  }
}
```

**Template**:
```
Generate a comprehensive weather report for {{location}}.

Level of detail: {{detail_level || "detailed"}}
Units: {{units || "metric"}}

Please provide:
1. Current weather conditions including temperature, humidity, wind, and visibility
2. Today's forecast with hourly breakdown for the next 12 hours
3. 5-day forecast summary with daily highs/lows and conditions
4. Air quality assessment if available
5. Any weather alerts or warnings
6. Sunrise and sunset times
7. Recommendations for outdoor activities

Use the following tools as needed:
- get_current_weather for current conditions
- get_5day_forecast for extended forecast
- get_air_pollution for air quality data
- get_onecall_weather for comprehensive data if available

Format the report in a clear, readable manner suitable for {{detail_level}} level of detail.
```

**Related Tools**: 
- get_current_weather
- get_5day_forecast
- get_air_pollution
- get_onecall_weather

**Related Resources**:
- weather-parameters
- weather-conditions

### Prompt 2: travel-weather
**Purpose**: Check weather conditions for travel planning

**Arguments**:
```json
{
  "destination": {
    "type": "string",
    "description": "Destination city",
    "required": true
  },
  "travel_date": {
    "type": "string",
    "description": "Travel date (YYYY-MM-DD)",
    "required": true
  },
  "duration_days": {
    "type": "number",
    "description": "Trip duration in days (default: 3)",
    "required": false
  },
  "activities": {
    "type": "string",
    "description": "Planned activities (e.g., 'beach, hiking, sightseeing')",
    "required": false
  }
}
```

**Template**:
```
Travel Weather Planning for {{destination}}

Travel Date: {{travel_date}}
Duration: {{duration_days || 3}} days
Planned Activities: {{activities || "general sightseeing"}}

Please provide:

1. Weather forecast for the travel period
   - Use get_5day_forecast or get_onecall_weather
   - Include daily temperature ranges and conditions
   - Highlight any significant weather changes

2. Packing recommendations based on expected weather
   - Consider temperature variations
   - Account for precipitation probability
   - Suggest appropriate clothing and gear

3. Activity suitability assessment
   - Best times for outdoor activities
   - Indoor alternatives for poor weather days
   - UV index considerations for sun exposure

4. Travel advisories
   - Check for any severe weather warnings
   - Air quality considerations
   - Best and worst days during the trip

5. Comparison with current weather at origin (if different)
   - Temperature differences to help with acclimatization
   - Humidity and pressure changes

Format the information as a practical travel weather guide.
```

**Related Tools**:
- get_5day_forecast
- get_onecall_weather
- get_air_pollution
- geocode_location

### Prompt 3: severe-weather-check
**Purpose**: Check for severe weather conditions and alerts

**Arguments**:
```json
{
  "locations": {
    "type": "string",
    "description": "Comma-separated list of locations to check",
    "required": true
  },
  "time_period": {
    "type": "string",
    "enum": ["today", "tomorrow", "next_3_days", "next_week"],
    "description": "Time period to check (default: next_3_days)",
    "required": false
  }
}
```

**Template**:
```
Severe Weather Assessment

Locations to check: {{locations}}
Time period: {{time_period || "next_3_days"}}

For each location, please check:

1. Weather Alerts and Warnings
   - Use get_onecall_weather to check for alerts if available
   - Identify any severe weather conditions

2. Potentially Hazardous Conditions
   - Heavy rain (>50mm in 24 hours)
   - Strong winds (>60 km/h or 35 mph)
   - Extreme temperatures (below -10°C/14°F or above 35°C/95°F)
   - Snow or ice conditions
   - Low visibility (fog, mist, dust)
   - High UV index (>8)

3. Air Quality Concerns
   - Use get_air_pollution to check AQI
   - Highlight any poor air quality days (AQI > 3)

4. Risk Assessment
   - Overall risk level (Low/Moderate/High/Extreme)
   - Specific risks for vulnerable populations
   - Impact on transportation
   - Outdoor activity recommendations

5. Comparison Between Locations
   - Identify safest location
   - Highlight major differences

Provide clear safety recommendations and precautions for each identified risk.
```

**Related Tools**:
- get_onecall_weather
- get_5day_forecast
- get_air_pollution
- get_current_weather

### Prompt 4: weekly-forecast
**Purpose**: Get a structured weekly weather overview

**Arguments**:
```json
{
  "location": {
    "type": "string",
    "description": "Location for forecast",
    "required": true
  },
  "start_day": {
    "type": "string",
    "description": "Starting day (default: today)",
    "required": false
  },
  "include_hourly": {
    "type": "boolean",
    "description": "Include hourly breakdown (default: false)",
    "required": false
  }
}
```

**Template**:
```
Weekly Weather Forecast for {{location}}

Starting from: {{start_day || "today"}}
Include hourly detail: {{include_hourly || false}}

Please provide a 7-day weather outlook:

1. Daily Summary Table
   Create a table showing:
   - Day and date
   - High/Low temperatures
   - Weather conditions (icon representation)
   - Precipitation probability
   - Wind speed
   - Notable features (e.g., "Coldest day", "Rain likely")

2. Week Overview
   - General weather pattern for the week
   - Temperature trend (warming/cooling/stable)
   - Wettest/driest days
   - Best days for outdoor activities

3. Detailed Daily Forecasts
   For each day, provide:
   - Morning/Afternoon/Evening/Night conditions
   - Temperature progression
   - Wind changes
   - Precipitation timing (if any)
   {{#if include_hourly}}
   - Hourly breakdown for daytime hours (6 AM - 10 PM)
   {{/if}}

4. Week Highlights
   - Sunrise/sunset times (first and last day)
   - Moon phases if available
   - Any significant weather events
   - Air quality forecast summary

5. Planning Recommendations
   - Best days for specific activities
   - Days to avoid outdoor plans
   - Energy usage considerations (heating/cooling needs)

Use get_5day_forecast for near-term data and get_onecall_weather for extended information if available.
```

**Related Tools**:
- get_5day_forecast
- get_onecall_weather
- get_forecast_summary

### Prompt 5: compare-cities-weather
**Purpose**: Compare weather conditions between multiple cities

**Arguments**:
```json
{
  "cities": {
    "type": "string",
    "description": "Comma-separated list of cities to compare",
    "required": true
  },
  "comparison_date": {
    "type": "string",
    "description": "Date for comparison (default: today)",
    "required": false
  },
  "metrics": {
    "type": "string",
    "description": "Specific metrics to compare (default: all)",
    "required": false
  }
}
```

**Template**:
```
Weather Comparison Analysis

Cities: {{cities}}
Date: {{comparison_date || "today"}}
Metrics to compare: {{metrics || "temperature, humidity, wind, conditions, air quality"}}

Please provide a comprehensive comparison:

1. Current Conditions Table
   For each city, show:
   - Current temperature (actual and feels like)
   - Weather conditions
   - Humidity
   - Wind speed and direction
   - Visibility
   - Air pressure
   - Air quality index

2. Statistical Comparison
   - Warmest/Coldest city
   - Most/Least humid
   - Windiest/Calmest
   - Best/Worst air quality
   - Clearest/Cloudiest skies

3. Detailed Analysis
   For each metric:
   - Range across cities (min to max)
   - Average value
   - Standard deviation (variability)
   - Which cities are outliers

4. Forecast Comparison (Next 3 Days)
   - Temperature trends for each city
   - Precipitation probability comparison
   - Which cities have similar patterns
   - Most stable vs. most variable weather

5. Recommendations
   - Best city for outdoor activities today
   - Best city for the coming weekend
   - Cities to avoid due to weather conditions
   - Travel considerations between cities

Use get_current_weather for each city and get_5day_forecast for trend analysis.
Include get_air_pollution data where available.

Present the comparison in a clear, visual format with emphasis on key differences.
```

**Related Tools**:
- get_current_weather
- get_5day_forecast
- get_air_pollution
- geocode_location

## Implementation Module (`src/prompts.js`)

```javascript
export const prompts = [
  {
    name: "weather-report",
    description: "Generate a comprehensive weather report for a location",
    arguments: [
      {
        name: "location",
        description: "City name or coordinates",
        required: true
      },
      {
        name: "detail_level",
        description: "Level of detail (basic/detailed/full)",
        required: false
      },
      {
        name: "units",
        description: "Unit system (metric/imperial)",
        required: false
      }
    ],
    template: WEATHER_REPORT_TEMPLATE
  },
  {
    name: "travel-weather",
    description: "Check weather conditions for travel planning",
    arguments: [
      {
        name: "destination",
        description: "Destination city",
        required: true
      },
      {
        name: "travel_date",
        description: "Travel date (YYYY-MM-DD)",
        required: true
      },
      {
        name: "duration_days",
        description: "Trip duration in days",
        required: false
      },
      {
        name: "activities",
        description: "Planned activities",
        required: false
      }
    ],
    template: TRAVEL_WEATHER_TEMPLATE
  },
  {
    name: "severe-weather-check",
    description: "Check for severe weather conditions and alerts",
    arguments: [
      {
        name: "locations",
        description: "Comma-separated list of locations",
        required: true
      },
      {
        name: "time_period",
        description: "Time period to check",
        required: false
      }
    ],
    template: SEVERE_WEATHER_TEMPLATE
  },
  {
    name: "weekly-forecast",
    description: "Get a structured weekly weather overview",
    arguments: [
      {
        name: "location",
        description: "Location for forecast",
        required: true
      },
      {
        name: "start_day",
        description: "Starting day",
        required: false
      },
      {
        name: "include_hourly",
        description: "Include hourly breakdown",
        required: false
      }
    ],
    template: WEEKLY_FORECAST_TEMPLATE
  },
  {
    name: "compare-cities-weather",
    description: "Compare weather conditions between multiple cities",
    arguments: [
      {
        name: "cities",
        description: "Comma-separated list of cities",
        required: true
      },
      {
        name: "comparison_date",
        description: "Date for comparison",
        required: false
      },
      {
        name: "metrics",
        description: "Specific metrics to compare",
        required: false
      }
    ],
    template: COMPARE_CITIES_TEMPLATE
  }
];

export function listPrompts() {
  return prompts.map(p => ({
    name: p.name,
    description: p.description,
    arguments: p.arguments
  }));
}

export function getPrompt(name, args = {}) {
  const prompt = prompts.find(p => p.name === name);
  if (!prompt) {
    throw new Error(`Unknown prompt: ${name}`);
  }
  
  // Validate required arguments
  const missingArgs = prompt.arguments
    .filter(arg => arg.required && !args[arg.name])
    .map(arg => arg.name);
  
  if (missingArgs.length > 0) {
    throw new Error(`Missing required arguments: ${missingArgs.join(', ')}`);
  }
  
  // Simple template substitution
  let rendered = prompt.template;
  for (const [key, value] of Object.entries(args)) {
    const regex = new RegExp(`{{${key}(\\s*\\|\\|\\s*"[^"]*")?}}`, 'g');
    rendered = rendered.replace(regex, (match, defaultValue) => {
      if (value !== undefined && value !== null) {
        return value;
      }
      if (defaultValue) {
        return defaultValue.replace(/\s*\|\|\s*"/, '').replace(/"$/, '');
      }
      return '';
    });
  }
  
  // Handle conditional sections
  rendered = rendered.replace(/{{#if\s+(\w+)}}([\s\S]*?){{\/if}}/g, (match, condition, content) => {
    return args[condition] ? content : '';
  });
  
  return {
    messages: [
      {
        role: "user",
        content: rendered
      }
    ]
  };
}
```

## Testing Strategy

### Phase 2: MCP Prompt Testing
```bash
# List all prompts
echo '{"jsonrpc":"2.0","method":"prompts/list","id":1}' | node src/index.js

# Get weather report prompt
echo '{"jsonrpc":"2.0","method":"prompts/get","params":{"name":"weather-report","arguments":{"location":"London","detail_level":"detailed"}},"id":2}' | node src/index.js

# Get travel weather prompt
echo '{"jsonrpc":"2.0","method":"prompts/get","params":{"name":"travel-weather","arguments":{"destination":"Paris","travel_date":"2024-06-15","duration_days":5}},"id":3}' | node src/index.js

# Test missing required arguments
echo '{"jsonrpc":"2.0","method":"prompts/get","params":{"name":"weather-report","arguments":{}},"id":4}' | node src/index.js
```

### Phase 3: Transport Testing
```bash
curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"prompts/list","id":1}'

curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"prompts/get","params":{"name":"compare-cities-weather","arguments":{"cities":"London,Paris,New York"}},"id":2}'
```

## Success Criteria
- [ ] All prompts are listed with proper metadata
- [ ] Template substitution works correctly
- [ ] Default values are applied when arguments missing
- [ ] Required arguments are validated
- [ ] Conditional sections render properly
- [ ] Prompts generate valid user messages
- [ ] Related tools are properly referenced
- [ ] Templates are comprehensive and useful
- [ ] All three test phases pass

## Vitest Test Suite
```javascript
// tests/prompts.test.js
import { describe, it, expect } from 'vitest';
import { listPrompts, getPrompt } from '../src/prompts.js';

describe('Prompts', () => {
  it('should list all available prompts', () => {
    const prompts = listPrompts();
    
    expect(prompts).toBeInstanceOf(Array);
    expect(prompts.length).toBe(5);
    expect(prompts[0]).toHaveProperty('name');
    expect(prompts[0]).toHaveProperty('description');
    expect(prompts[0]).toHaveProperty('arguments');
  });
  
  it('should get weather report prompt with arguments', () => {
    const result = getPrompt('weather-report', {
      location: 'London',
      detail_level: 'detailed'
    });
    
    expect(result.messages).toBeInstanceOf(Array);
    expect(result.messages[0].role).toBe('user');
    expect(result.messages[0].content).toContain('London');
    expect(result.messages[0].content).toContain('detailed');
  });
  
  it('should apply default values', () => {
    const result = getPrompt('weather-report', {
      location: 'Paris'
    });
    
    expect(result.messages[0].content).toContain('Paris');
    expect(result.messages[0].content).toContain('metric');
  });
  
  it('should validate required arguments', () => {
    expect(() => getPrompt('weather-report', {}))
      .toThrow('Missing required arguments: location');
  });
  
  it('should handle conditional sections', () => {
    const withHourly = getPrompt('weekly-forecast', {
      location: 'Tokyo',
      include_hourly: true
    });
    
    const withoutHourly = getPrompt('weekly-forecast', {
      location: 'Tokyo',
      include_hourly: false
    });
    
    expect(withHourly.messages[0].content).toContain('Hourly breakdown');
    expect(withoutHourly.messages[0].content).not.toContain('Hourly breakdown');
  });
});
```

## Dependencies
- Depends on all tool implementations (tasks 0003-0006) being defined
- Depends on resources (task 0007) for reference data
- Should be implemented after tools are finalized