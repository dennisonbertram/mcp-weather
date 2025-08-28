# Resources Implementation

## Overview
This task implements MCP resources that provide static and dynamic contextual information to enhance the LLM's understanding of weather data and API capabilities.

## Resources to Implement

### Resource 1: weather-parameters
**Purpose**: Provide comprehensive reference for all weather parameters and their units

**URI**: `openweather://resources/weather-parameters`
**Type**: Static
**MIME Type**: `application/json`

**Implementation**:
```javascript
{
  uri: "openweather://resources/weather-parameters",
  name: "Weather Parameters Reference",
  description: "Complete reference of weather parameters, units, and ranges",
  mimeType: "application/json",
  content: {
    parameters: {
      temperature: {
        description: "Air temperature",
        units: {
          metric: "°C (Celsius)",
          imperial: "°F (Fahrenheit)",
          standard: "K (Kelvin)"
        },
        typical_range: {
          metric: "-40 to 50",
          imperial: "-40 to 122",
          standard: "233 to 323"
        }
      },
      pressure: {
        description: "Atmospheric pressure",
        units: {
          all: "hPa (hectopascals)"
        },
        typical_range: "970 to 1050",
        notes: "Sea level pressure"
      },
      humidity: {
        description: "Relative humidity",
        units: { all: "%" },
        range: "0 to 100"
      },
      wind_speed: {
        description: "Wind speed",
        units: {
          metric: "m/s (meters/second)",
          imperial: "mph (miles/hour)",
          standard: "m/s"
        },
        beaufort_scale: [
          { force: 0, speed_ms: "0-0.2", description: "Calm" },
          { force: 1, speed_ms: "0.3-1.5", description: "Light air" },
          { force: 2, speed_ms: "1.6-3.3", description: "Light breeze" },
          { force: 3, speed_ms: "3.4-5.4", description: "Gentle breeze" },
          { force: 4, speed_ms: "5.5-7.9", description: "Moderate breeze" },
          { force: 5, speed_ms: "8.0-10.7", description: "Fresh breeze" },
          { force: 6, speed_ms: "10.8-13.8", description: "Strong breeze" },
          { force: 7, speed_ms: "13.9-17.1", description: "Near gale" },
          { force: 8, speed_ms: "17.2-20.7", description: "Gale" },
          { force: 9, speed_ms: "20.8-24.4", description: "Strong gale" },
          { force: 10, speed_ms: "24.5-28.4", description: "Storm" },
          { force: 11, speed_ms: "28.5-32.6", description: "Violent storm" },
          { force: 12, speed_ms: ">32.6", description: "Hurricane" }
        ]
      },
      visibility: {
        description: "Visibility distance",
        units: { all: "meters" },
        range: "0 to 10000",
        notes: "Maximum reported value is 10km"
      },
      uvi: {
        description: "UV Index",
        units: { all: "index value" },
        scale: [
          { range: "0-2", level: "Low", color: "Green" },
          { range: "3-5", level: "Moderate", color: "Yellow" },
          { range: "6-7", level: "High", color: "Orange" },
          { range: "8-10", level: "Very High", color: "Red" },
          { range: "11+", level: "Extreme", color: "Violet" }
        ]
      },
      clouds: {
        description: "Cloudiness",
        units: { all: "%" },
        range: "0 to 100",
        interpretation: [
          { range: "0-10", description: "Clear sky" },
          { range: "11-25", description: "Few clouds" },
          { range: "26-50", description: "Scattered clouds" },
          { range: "51-84", description: "Broken clouds" },
          { range: "85-100", description: "Overcast" }
        ]
      },
      precipitation: {
        description: "Precipitation volume",
        units: { all: "mm" },
        time_periods: ["1h", "3h"],
        types: ["rain", "snow"]
      },
      pop: {
        description: "Probability of precipitation",
        units: { all: "ratio (0-1)" },
        display: "Multiply by 100 for percentage"
      }
    }
  }
}
```

**Testing Strategy**:
```bash
# Phase 2: MCP Resource Testing
echo '{"jsonrpc":"2.0","method":"resources/list","id":1}' | node src/index.js
echo '{"jsonrpc":"2.0","method":"resources/read","params":{"uri":"openweather://resources/weather-parameters"},"id":2}' | node src/index.js
```

### Resource 2: weather-conditions
**Purpose**: Reference for weather condition codes and their meanings

**URI**: `openweather://resources/weather-conditions`
**Type**: Static
**MIME Type**: `application/json`

**Implementation**:
```javascript
{
  uri: "openweather://resources/weather-conditions",
  name: "Weather Condition Codes",
  description: "OpenWeatherMap weather condition codes and descriptions",
  mimeType: "application/json",
  content: {
    conditions: {
      "2xx": {
        group: "Thunderstorm",
        codes: [
          { id: 200, main: "Thunderstorm", description: "thunderstorm with light rain" },
          { id: 201, main: "Thunderstorm", description: "thunderstorm with rain" },
          { id: 202, main: "Thunderstorm", description: "thunderstorm with heavy rain" },
          { id: 210, main: "Thunderstorm", description: "light thunderstorm" },
          { id: 211, main: "Thunderstorm", description: "thunderstorm" },
          { id: 212, main: "Thunderstorm", description: "heavy thunderstorm" },
          { id: 221, main: "Thunderstorm", description: "ragged thunderstorm" },
          { id: 230, main: "Thunderstorm", description: "thunderstorm with light drizzle" },
          { id: 231, main: "Thunderstorm", description: "thunderstorm with drizzle" },
          { id: 232, main: "Thunderstorm", description: "thunderstorm with heavy drizzle" }
        ]
      },
      "3xx": {
        group: "Drizzle",
        codes: [
          { id: 300, main: "Drizzle", description: "light intensity drizzle" },
          { id: 301, main: "Drizzle", description: "drizzle" },
          { id: 302, main: "Drizzle", description: "heavy intensity drizzle" },
          { id: 310, main: "Drizzle", description: "light intensity drizzle rain" },
          { id: 311, main: "Drizzle", description: "drizzle rain" },
          { id: 312, main: "Drizzle", description: "heavy intensity drizzle rain" },
          { id: 313, main: "Drizzle", description: "shower rain and drizzle" },
          { id: 314, main: "Drizzle", description: "heavy shower rain and drizzle" },
          { id: 321, main: "Drizzle", description: "shower drizzle" }
        ]
      },
      "5xx": {
        group: "Rain",
        codes: [
          { id: 500, main: "Rain", description: "light rain" },
          { id: 501, main: "Rain", description: "moderate rain" },
          { id: 502, main: "Rain", description: "heavy intensity rain" },
          { id: 503, main: "Rain", description: "very heavy rain" },
          { id: 504, main: "Rain", description: "extreme rain" },
          { id: 511, main: "Rain", description: "freezing rain" },
          { id: 520, main: "Rain", description: "light intensity shower rain" },
          { id: 521, main: "Rain", description: "shower rain" },
          { id: 522, main: "Rain", description: "heavy intensity shower rain" },
          { id: 531, main: "Rain", description: "ragged shower rain" }
        ]
      },
      "6xx": {
        group: "Snow",
        codes: [
          { id: 600, main: "Snow", description: "light snow" },
          { id: 601, main: "Snow", description: "snow" },
          { id: 602, main: "Snow", description: "heavy snow" },
          { id: 611, main: "Snow", description: "sleet" },
          { id: 612, main: "Snow", description: "light shower sleet" },
          { id: 613, main: "Snow", description: "shower sleet" },
          { id: 615, main: "Snow", description: "light rain and snow" },
          { id: 616, main: "Snow", description: "rain and snow" },
          { id: 620, main: "Snow", description: "light shower snow" },
          { id: 621, main: "Snow", description: "shower snow" },
          { id: 622, main: "Snow", description: "heavy shower snow" }
        ]
      },
      "7xx": {
        group: "Atmosphere",
        codes: [
          { id: 701, main: "Mist", description: "mist" },
          { id: 711, main: "Smoke", description: "smoke" },
          { id: 721, main: "Haze", description: "haze" },
          { id: 731, main: "Dust", description: "sand/dust whirls" },
          { id: 741, main: "Fog", description: "fog" },
          { id: 751, main: "Sand", description: "sand" },
          { id: 761, main: "Dust", description: "dust" },
          { id: 762, main: "Ash", description: "volcanic ash" },
          { id: 771, main: "Squall", description: "squalls" },
          { id: 781, main: "Tornado", description: "tornado" }
        ]
      },
      "800": {
        group: "Clear",
        codes: [
          { id: 800, main: "Clear", description: "clear sky" }
        ]
      },
      "80x": {
        group: "Clouds",
        codes: [
          { id: 801, main: "Clouds", description: "few clouds: 11-25%" },
          { id: 802, main: "Clouds", description: "scattered clouds: 25-50%" },
          { id: 803, main: "Clouds", description: "broken clouds: 51-84%" },
          { id: 804, main: "Clouds", description: "overcast clouds: 85-100%" }
        ]
      }
    },
    icon_mapping: {
      "01d": "clear sky (day)",
      "01n": "clear sky (night)",
      "02d": "few clouds (day)",
      "02n": "few clouds (night)",
      "03d": "scattered clouds",
      "03n": "scattered clouds",
      "04d": "broken clouds",
      "04n": "broken clouds",
      "09d": "shower rain",
      "09n": "shower rain",
      "10d": "rain (day)",
      "10n": "rain (night)",
      "11d": "thunderstorm",
      "11n": "thunderstorm",
      "13d": "snow",
      "13n": "snow",
      "50d": "mist",
      "50n": "mist"
    }
  }
}
```

### Resource 3: api-status
**Purpose**: Dynamic resource showing current API key status and usage

**URI**: `openweather://resources/api-status`
**Type**: Dynamic
**MIME Type**: `application/json`

**Implementation**:
```javascript
async function getApiStatus() {
  // Check API key validity by making a test call
  try {
    const response = await axios.get(`${config.baseUrl}/weather`, {
      params: {
        q: 'London',
        appid: config.apiKey
      }
    });
    
    const rateLimitInfo = {
      limit: response.headers['x-rate-limit-limit'] || 'Unknown',
      remaining: response.headers['x-rate-limit-remaining'] || 'Unknown',
      reset: response.headers['x-rate-limit-reset'] 
        ? new Date(parseInt(response.headers['x-rate-limit-reset']) * 1000).toISOString()
        : 'Unknown'
    };
    
    return {
      uri: "openweather://resources/api-status",
      name: "API Status",
      description: "Current OpenWeatherMap API key status and limits",
      mimeType: "application/json",
      content: {
        status: "active",
        api_key_configured: true,
        subscription_type: detectSubscriptionType(),
        rate_limits: rateLimitInfo,
        endpoints_available: {
          current_weather: true,
          forecast_5day: true,
          air_pollution: true,
          geocoding: true,
          one_call_3: await checkOneCallAccess(),
          hourly_forecast: await checkHourlyForecastAccess()
        },
        last_checked: new Date().toISOString()
      }
    };
  } catch (error) {
    return {
      uri: "openweather://resources/api-status",
      name: "API Status",
      description: "Current OpenWeatherMap API key status and limits",
      mimeType: "application/json",
      content: {
        status: "error",
        error: error.response?.data?.message || error.message,
        api_key_configured: !!config.apiKey,
        last_checked: new Date().toISOString()
      }
    };
  }
}
```

### Resource 4: supported-languages
**Purpose**: List of supported language codes for weather descriptions

**URI**: `openweather://resources/supported-languages`
**Type**: Static
**MIME Type**: `application/json`

**Implementation**:
```javascript
{
  uri: "openweather://resources/supported-languages",
  name: "Supported Languages",
  description: "Language codes supported for weather descriptions",
  mimeType: "application/json",
  content: {
    languages: [
      { code: "af", name: "Afrikaans" },
      { code: "al", name: "Albanian" },
      { code: "ar", name: "Arabic" },
      { code: "az", name: "Azerbaijani" },
      { code: "bg", name: "Bulgarian" },
      { code: "ca", name: "Catalan" },
      { code: "cz", name: "Czech" },
      { code: "da", name: "Danish" },
      { code: "de", name: "German" },
      { code: "el", name: "Greek" },
      { code: "en", name: "English" },
      { code: "eu", name: "Basque" },
      { code: "fa", name: "Persian (Farsi)" },
      { code: "fi", name: "Finnish" },
      { code: "fr", name: "French" },
      { code: "gl", name: "Galician" },
      { code: "he", name: "Hebrew" },
      { code: "hi", name: "Hindi" },
      { code: "hr", name: "Croatian" },
      { code: "hu", name: "Hungarian" },
      { code: "id", name: "Indonesian" },
      { code: "it", name: "Italian" },
      { code: "ja", name: "Japanese" },
      { code: "kr", name: "Korean" },
      { code: "la", name: "Latvian" },
      { code: "lt", name: "Lithuanian" },
      { code: "mk", name: "Macedonian" },
      { code: "no", name: "Norwegian" },
      { code: "nl", name: "Dutch" },
      { code: "pl", name: "Polish" },
      { code: "pt", name: "Portuguese" },
      { code: "pt_br", name: "Portuguese (Brazil)" },
      { code: "ro", name: "Romanian" },
      { code: "ru", name: "Russian" },
      { code: "sv", name: "Swedish" },
      { code: "sk", name: "Slovak" },
      { code: "sl", name: "Slovenian" },
      { code: "sp", name: "Spanish" },
      { code: "sr", name: "Serbian" },
      { code: "th", name: "Thai" },
      { code: "tr", name: "Turkish" },
      { code: "ua", name: "Ukrainian" },
      { code: "uk", name: "Ukrainian" },
      { code: "vi", name: "Vietnamese" },
      { code: "zh_cn", name: "Chinese Simplified" },
      { code: "zh_tw", name: "Chinese Traditional" },
      { code: "zu", name: "Zulu" }
    ],
    usage_notes: [
      "Use the 'lang' parameter in API calls to get descriptions in desired language",
      "Language affects weather descriptions and condition text",
      "City names may be returned in local language when available",
      "Default language is English (en) if not specified"
    ]
  }
}
```

## Implementation Module (`src/resources.js`)

```javascript
import { config } from './config.js';
import { apiClient } from './api-client.js';

// Static resources
const WEATHER_PARAMETERS = { /* ... content from above ... */ };
const WEATHER_CONDITIONS = { /* ... content from above ... */ };
const SUPPORTED_LANGUAGES = { /* ... content from above ... */ };

export async function listResources() {
  return [
    {
      uri: "openweather://resources/weather-parameters",
      name: "Weather Parameters Reference",
      description: "Complete reference of weather parameters, units, and ranges",
      mimeType: "application/json"
    },
    {
      uri: "openweather://resources/weather-conditions",
      name: "Weather Condition Codes",
      description: "OpenWeatherMap weather condition codes and descriptions",
      mimeType: "application/json"
    },
    {
      uri: "openweather://resources/api-status",
      name: "API Status",
      description: "Current OpenWeatherMap API key status and limits",
      mimeType: "application/json"
    },
    {
      uri: "openweather://resources/supported-languages",
      name: "Supported Languages",
      description: "Language codes supported for weather descriptions",
      mimeType: "application/json"
    }
  ];
}

export async function readResource(uri) {
  switch(uri) {
    case "openweather://resources/weather-parameters":
      return WEATHER_PARAMETERS;
    
    case "openweather://resources/weather-conditions":
      return WEATHER_CONDITIONS;
    
    case "openweather://resources/api-status":
      return await getApiStatus();
    
    case "openweather://resources/supported-languages":
      return SUPPORTED_LANGUAGES;
    
    default:
      throw new Error(`Unknown resource: ${uri}`);
  }
}

async function detectSubscriptionType() {
  // Attempt to detect subscription based on available endpoints
  const checks = {
    free: true,
    startup: await checkOneCallAccess(),
    developer: await checkHourlyForecastAccess(),
    professional: false, // Would need more checks
    enterprise: false
  };
  
  if (checks.developer) return 'Developer or higher';
  if (checks.startup) return 'Startup or higher';
  return 'Free tier';
}

async function checkOneCallAccess() {
  try {
    await apiClient.get('/data/3.0/onecall', {
      params: {
        lat: 0,
        lon: 0,
        appid: config.apiKey
      }
    });
    return true;
  } catch (error) {
    return error.response?.status !== 401;
  }
}

async function checkHourlyForecastAccess() {
  try {
    await apiClient.get('/data/2.5/forecast/hourly', {
      params: {
        lat: 0,
        lon: 0,
        appid: config.apiKey
      }
    });
    return true;
  } catch (error) {
    return error.response?.status !== 401;
  }
}
```

## Testing Strategy

### Phase 2: MCP Resource Testing
```bash
# List all resources
echo '{"jsonrpc":"2.0","method":"resources/list","id":1}' | node src/index.js

# Read static resources
echo '{"jsonrpc":"2.0","method":"resources/read","params":{"uri":"openweather://resources/weather-parameters"},"id":2}' | node src/index.js

echo '{"jsonrpc":"2.0","method":"resources/read","params":{"uri":"openweather://resources/weather-conditions"},"id":3}' | node src/index.js

echo '{"jsonrpc":"2.0","method":"resources/read","params":{"uri":"openweather://resources/supported-languages"},"id":4}' | node src/index.js

# Read dynamic resource
echo '{"jsonrpc":"2.0","method":"resources/read","params":{"uri":"openweather://resources/api-status"},"id":5}' | node src/index.js
```

### Phase 3: Transport Testing
```bash
# Via HTTP
curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"resources/list","id":1}'

curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"resources/read","params":{"uri":"openweather://resources/api-status"},"id":2}'
```

## Success Criteria
- [ ] All resources are listed with proper metadata
- [ ] Weather parameters resource provides comprehensive reference
- [ ] Weather conditions resource includes all condition codes
- [ ] API status resource shows real-time API key status
- [ ] Language resource lists all supported languages
- [ ] Dynamic resources update on each read
- [ ] Resource URIs follow proper naming convention
- [ ] Content is properly formatted JSON
- [ ] All three test phases pass

## Vitest Test Suite
```javascript
// tests/resources.test.js
import { describe, it, expect } from 'vitest';
import { listResources, readResource } from '../src/resources.js';

describe('Resources', () => {
  it('should list all available resources', async () => {
    const resources = await listResources();
    
    expect(resources).toBeInstanceOf(Array);
    expect(resources.length).toBe(4);
    expect(resources[0]).toHaveProperty('uri');
    expect(resources[0]).toHaveProperty('name');
    expect(resources[0]).toHaveProperty('mimeType');
  });
  
  it('should read weather parameters resource', async () => {
    const resource = await readResource('openweather://resources/weather-parameters');
    
    expect(resource.content).toHaveProperty('parameters');
    expect(resource.content.parameters).toHaveProperty('temperature');
    expect(resource.content.parameters.temperature).toHaveProperty('units');
  });
  
  it('should read weather conditions resource', async () => {
    const resource = await readResource('openweather://resources/weather-conditions');
    
    expect(resource.content).toHaveProperty('conditions');
    expect(resource.content.conditions).toHaveProperty('2xx');
    expect(resource.content).toHaveProperty('icon_mapping');
  });
  
  it('should handle unknown resource URI', async () => {
    await expect(readResource('openweather://resources/unknown'))
      .rejects.toThrow('Unknown resource');
  });
});
```

## Dependencies
- Depends on task 0001 (server setup) for configuration and API client
- Independent of tool implementations
- Can be developed in parallel with other tasks