import { evaluate } from "mathjs";
import type Anthropic from "@anthropic-ai/sdk";

// Tool schemas sent to Claude. web_search is a server-side tool Anthropic
// executes itself (no client execution needed); calculator and get_weather
// are client tools we execute locally and feed back as tool_result.
export const toolDefinitions: Anthropic.Tool[] = [
  {
    name: "calculator",
    description: "Evaluate a mathematical expression and return the numeric result. Supports +, -, *, /, ^, sqrt, sin, cos, etc.",
    input_schema: {
      type: "object",
      properties: {
        expression: { type: "string", description: "The math expression to evaluate, e.g. '(125 * 89) / 7'" },
      },
      required: ["expression"],
    },
  },
  {
    name: "get_weather",
    description: "Get the current weather for a named city or location.",
    input_schema: {
      type: "object",
      properties: {
        location: { type: "string", description: "City name, e.g. 'Ranchi' or 'New York'" },
      },
      required: ["location"],
    },
  },
];

export const serverTools = [{ type: "web_search_20250305" as const, name: "web_search" as const }];

export async function executeTool(name: string, input: Record<string, unknown>): Promise<string> {
  try {
    if (name === "calculator") {
      const result = evaluate(String(input.expression));
      return String(result);
    }
    if (name === "get_weather") {
      return await getWeather(String(input.location));
    }
    return `Unknown tool: ${name}`;
  } catch (err) {
    return `Tool error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// Open-Meteo is free and keyless — good fit for a portfolio project since it
// doesn't add another API key to manage.
async function getWeather(location: string): Promise<string> {
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`
  );
  const geo = (await geoRes.json()) as { results?: { name: string; country: string; latitude: number; longitude: number }[] };
  const place = geo?.results?.[0];
  if (!place) return `Could not find a location matching "${location}".`;

  const weatherRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m`
  );
  const weather = (await weatherRes.json()) as { current?: { temperature_2m: number; wind_speed_10m: number; weather_code: number } };
  const c = weather?.current;
  if (!c) return `Could not fetch weather for ${place.name}.`;

  return `Current weather in ${place.name}, ${place.country}: ${c.temperature_2m}°C, wind ${c.wind_speed_10m} km/h (WMO code ${c.weather_code}).`;
}
