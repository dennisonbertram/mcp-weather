# Client Libraries and Examples

This directory contains client libraries and connection examples for different programming languages and frameworks.

## 📋 Available Clients

### JavaScript/TypeScript
- **Browser Client**: Full-featured web client with real-time updates
- **Node.js Client**: Server-side client for HTTP and SSE transports
- **React Hook**: Custom React hook for easy integration
- **Vue.js Composable**: Vue 3 composable for reactive weather data

### Python
- **Sync Client**: Synchronous HTTP client using requests
- **Async Client**: Asynchronous client using aiohttp
- **CLI Tool**: Command-line interface for weather queries

### Go
- **HTTP Client**: Native Go client with context support
- **WebSocket Client**: Real-time client using WebSockets

### Other Languages
- **cURL Examples**: Shell scripts for testing and automation
- **Postman Collection**: Import-ready API collection
- **Insomnia Collection**: Alternative REST client collection

## 🚀 Quick Start Examples

### JavaScript (Browser)
```javascript
import { WeatherClient } from './weather-client.js';

const client = new WeatherClient('http://localhost:3000');
const weather = await client.getCurrentWeather('London');
console.log(weather);
```

### Python
```python
from weather_client import WeatherHttpClient

client = WeatherHttpClient()
weather = client.get_current_weather('London')
print(weather)
```

### Go
```go
import "github.com/your-org/mcp-weather/clients/go"

client := weather.NewClient("http://localhost:3000")
weather, err := client.GetCurrentWeather("London")
if err != nil {
    log.Fatal(err)
}
fmt.Println(weather)
```

## 🔧 Configuration

Each client supports the following configuration options:

- **Base URL**: Server endpoint URL
- **Session ID**: Unique session identifier
- **Timeout**: Request timeout duration
- **Retry Policy**: Automatic retry configuration
- **Rate Limiting**: Client-side rate limiting
- **Error Handling**: Custom error handling strategies

## 📚 Integration Guides

- **Web Applications**: Integration patterns for React, Vue, Angular
- **Mobile Apps**: React Native and Flutter examples
- **Server Applications**: Node.js, Python, Go server integration
- **CLI Tools**: Building command-line weather tools
- **Data Pipelines**: Batch processing and data collection

## 🧪 Testing

Each client includes:
- Unit tests
- Integration tests
- Mock server for testing
- Performance benchmarks
- Error condition tests

## 📖 Documentation

Detailed documentation for each client includes:
- API reference
- Configuration options
- Error handling
- Best practices
- Performance optimization