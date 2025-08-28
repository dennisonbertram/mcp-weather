#!/usr/bin/env python3

"""
Python HTTP Client Example
Demonstrates how to interact with the OpenWeatherMap MCP Server via HTTP transport
"""

import json
import time
import uuid
import asyncio
import aiohttp
import requests
from typing import Dict, Any, Optional, List


class WeatherHttpClient:
    """Synchronous HTTP client for OpenWeatherMap MCP Server"""
    
    def __init__(self, base_url: str = 'http://localhost:3000', session_id: Optional[str] = None):
        self.base_url = base_url.rstrip('/')
        self.session_id = session_id or f"session-{int(time.time())}-{uuid.uuid4().hex[:8]}"
        self.request_id = 1
        
    def request(self, method: str, params: Dict[str, Any] = None) -> Dict[str, Any]:
        """Send a JSON-RPC request to the server"""
        payload = {
            'jsonrpc': '2.0',
            'id': self.request_id,
            'method': method,
            'params': params or {}
        }
        self.request_id += 1
        
        headers = {
            'Content-Type': 'application/json',
            'mcp-session-id': self.session_id
        }
        
        response = requests.post(
            f'{self.base_url}/mcp',
            json=payload,
            headers=headers,
            timeout=30
        )
        
        response.raise_for_status()
        return response.json()
    
    def health_check(self) -> Dict[str, Any]:
        """Check server health"""
        response = requests.get(f'{self.base_url}/health')
        response.raise_for_status()
        return response.json()
    
    # Convenient wrapper methods
    def list_tools(self) -> Dict[str, Any]:
        """List available tools"""
        return self.request('tools/list')
    
    def call_tool(self, name: str, arguments: Dict[str, Any] = None) -> Dict[str, Any]:
        """Call a specific tool"""
        return self.request('tools/call', {'name': name, 'arguments': arguments or {}})
    
    def list_resources(self) -> Dict[str, Any]:
        """List available resources"""
        return self.request('resources/list')
    
    def read_resource(self, uri: str) -> Dict[str, Any]:
        """Read a specific resource"""
        return self.request('resources/read', {'uri': uri})
    
    # Weather-specific convenience methods
    def get_current_weather(self, location: str) -> Dict[str, Any]:
        """Get current weather for a location"""
        return self.call_tool('get_current_weather', {'location': location})
    
    def get_forecast(self, location: str) -> Dict[str, Any]:
        """Get 5-day forecast for a location"""
        return self.call_tool('get_5day_forecast', {'location': location})
    
    def get_air_quality(self, lat: float, lon: float) -> Dict[str, Any]:
        """Get air quality for coordinates"""
        return self.call_tool('get_air_pollution', {'lat': lat, 'lon': lon})
    
    def geocode(self, location: str) -> Dict[str, Any]:
        """Geocode a location name to coordinates"""
        return self.call_tool('geocode_location', {'location': location})


class AsyncWeatherHttpClient:
    """Asynchronous HTTP client for OpenWeatherMap MCP Server"""
    
    def __init__(self, base_url: str = 'http://localhost:3000', session_id: Optional[str] = None):
        self.base_url = base_url.rstrip('/')
        self.session_id = session_id or f"session-{int(time.time())}-{uuid.uuid4().hex[:8]}"
        self.request_id = 1
        self.session = None
    
    async def __aenter__(self):
        self.session = aiohttp.ClientSession()
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self.session:
            await self.session.close()
    
    async def request(self, method: str, params: Dict[str, Any] = None) -> Dict[str, Any]:
        """Send an async JSON-RPC request to the server"""
        payload = {
            'jsonrpc': '2.0',
            'id': self.request_id,
            'method': method,
            'params': params or {}
        }
        self.request_id += 1
        
        headers = {
            'Content-Type': 'application/json',
            'mcp-session-id': self.session_id
        }
        
        async with self.session.post(
            f'{self.base_url}/mcp',
            json=payload,
            headers=headers,
            timeout=30
        ) as response:
            response.raise_for_status()
            return await response.json()
    
    async def get_current_weather(self, location: str) -> Dict[str, Any]:
        """Get current weather for a location (async)"""
        return await self.request('tools/call', {
            'name': 'get_current_weather',
            'arguments': {'location': location}
        })


def main():
    """Example usage of the synchronous client"""
    client = WeatherHttpClient()
    
    try:
        print('🌦️ OpenWeatherMap MCP Python HTTP Client Example')
        print('=' * 50)
        print()
        
        # Health check
        print('1. Checking server health...')
        health = client.health_check()
        print(f'Health status: {health}')
        print()
        
        # List tools
        print('2. Listing available tools...')
        tools = client.list_tools()
        tool_names = [tool['name'] for tool in tools.get('result', {}).get('tools', [])]
        print(f'Available tools: {tool_names}')
        print()
        
        # Get weather for London
        print('3. Getting current weather for London...')
        london_weather = client.get_current_weather('London')
        print(f'London weather: {json.dumps(london_weather["result"], indent=2)}')
        print()
        
        # Get forecast for Tokyo
        print('4. Getting 5-day forecast for Tokyo...')
        tokyo_forecast = client.get_forecast('Tokyo')
        forecast_data = tokyo_forecast.get('result', {}).get('forecast', [])
        if forecast_data:
            print(f'Tokyo forecast (first entry): {json.dumps(forecast_data[0], indent=2)}')
        print()
        
        # Geocode New York
        print('5. Geocoding "New York"...')
        ny_coords = client.geocode('New York')
        coords_data = ny_coords.get('result', [])
        print(f'New York coordinates: {json.dumps(coords_data, indent=2)}')
        print()
        
        # Get air quality
        if coords_data:
            coord = coords_data[0]
            print('6. Getting air quality for New York...')
            air_quality = client.get_air_quality(coord['lat'], coord['lon'])
            print(f'New York air quality: {json.dumps(air_quality["result"], indent=2)}')
            print()
        
        # List and read resources
        print('7. Listing available resources...')
        resources = client.list_resources()
        resource_list = resources.get('result', {}).get('resources', [])
        resource_names = [r['name'] for r in resource_list]
        print(f'Available resources: {resource_names}')
        print()
        
        if resource_list:
            first_resource = resource_list[0]
            print(f'8. Reading resource "{first_resource["name"]}"...')
            resource_content = client.read_resource(first_resource['uri'])
            content_str = json.dumps(resource_content['result'], indent=2)
            preview = content_str[:200] + '...' if len(content_str) > 200 else content_str
            print(f'Resource content preview: {preview}')
        
    except requests.RequestException as e:
        print(f'Request error: {e}')
        print('Make sure the MCP server is running on HTTP transport:')
        print('  npm run start:http')
    except KeyError as e:
        print(f'Response format error: {e}')
    except Exception as e:
        print(f'Unexpected error: {e}')


async def batch_example():
    """Example of batch operations using async client"""
    print('\n🚀 Async Batch Operations Example')
    print('=' * 35)
    print()
    
    locations = ['London', 'Paris', 'Tokyo', 'New York', 'Sydney']
    
    async with AsyncWeatherHttpClient() as client:
        try:
            print('Getting weather for multiple cities concurrently...')
            
            # Create tasks for concurrent execution
            tasks = [
                client.get_current_weather(location)
                for location in locations
            ]
            
            # Execute all tasks concurrently
            results = await asyncio.gather(*tasks, return_exceptions=True)
            
            # Process results
            for location, result in zip(locations, results):
                if isinstance(result, Exception):
                    print(f'❌ {location}: {result}')
                else:
                    weather_data = result.get('result', {})
                    temp = weather_data.get('temperature', {}).get('current', 'N/A')
                    desc = weather_data.get('condition', {}).get('description', 'N/A')
                    print(f'✅ {location}: {temp}°C, {desc}')
                    
        except Exception as e:
            print(f'Batch operation error: {e}')


def performance_test():
    """Performance test with multiple sequential requests"""
    print('\n⚡ Performance Test')
    print('=' * 20)
    print()
    
    client = WeatherHttpClient()
    iterations = 10
    
    try:
        print(f'Making {iterations} sequential requests...')
        start_time = time.time()
        
        for i in range(iterations):
            client.get_current_weather('London')
            print('.', end='', flush=True)
        
        end_time = time.time()
        total_time = end_time - start_time
        avg_time = total_time / iterations
        
        print(f'\n\nCompleted {iterations} requests in {total_time:.2f}s')
        print(f'Average response time: {avg_time * 1000:.2f}ms')
        print(f'Requests per second: {1 / avg_time:.2f}')
        
    except Exception as e:
        print(f'Performance test error: {e}')


if __name__ == '__main__':
    # Run synchronous examples
    main()
    
    # Run async batch example
    asyncio.run(batch_example())
    
    # Run performance test
    performance_test()