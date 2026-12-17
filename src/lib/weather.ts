// Wetter von Open-Meteo (frei, ohne Schlüssel, CORS erlaubt)
export interface Weather { temp: number; min: number; max: number; rain: number; code: number; label: string; place?: string }

const CODES: [number[], string][] = [
  [[0], 'klar'], [[1, 2], 'leicht bewölkt'], [[3], 'bedeckt'], [[45, 48], 'Nebel'],
  [[51, 53, 55, 56, 57], 'Nieselregen'], [[61, 63, 65, 66, 67, 80, 81, 82], 'Regen'],
  [[71, 73, 75, 77, 85, 86], 'Schnee'], [[95, 96, 99], 'Gewitter'],
]

export async function geocode(city: string) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=de`)
  const j = await r.json()
  const g = j.results?.[0]
  if (!g) throw new Error('Ort nicht gefunden')
  return { lat: g.latitude as number, lon: g.longitude as number, name: g.name as string }
}

export async function forecast(lat: number, lon: number, dayOffset = 0): Promise<Weather> {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=8`)
  const j = await r.json()
  const i = Math.min(dayOffset, (j.daily?.time?.length ?? 1) - 1)
  const code = dayOffset === 0 ? j.current.weather_code : j.daily.weather_code[i]
  const label = CODES.find(([c]) => c.includes(code))?.[1] ?? '—'
  const max = j.daily.temperature_2m_max[i], min = j.daily.temperature_2m_min[i]
  return { temp: dayOffset === 0 ? j.current.temperature_2m : Math.round((max * 2 + min) / 3), min, max, rain: j.daily.precipitation_probability_max[i] ?? 0, code, label }
}
