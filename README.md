# Sky & Salah — Weather and Prayer Times

A live weather dashboard and an accurate prayer-time tracker in one calm, glassy interface. The background is an
animated canvas sky that follows the real weather and the time of day: sun or moon, drifting clouds, rain, snow,
fog, twinkling stars and lightning.

**Live demo:** https://weather-forecast-pro.onrender.com/

## Features

- **Current conditions**: temperature (animated count-up), feels-like, humidity, wind, rain chance, today's high/low, sunrise and sunset
- **Next 24 hours**: hourly temperature, conditions and rain chance
- **7-day outlook**: range bars that compare each day against the whole week. Rain icons are only shown when the rain chance supports them
- **Prayer times**: Fajr, Dhuhr, Asr, Maghrib and Isha (University of Islamic Sciences, Karachi method), a live countdown to the next prayer with a progress ring, plus sunrise and the Hijri date
- **City search with suggestions** as you type (keyboard navigation supported), or one-tap **geolocation**
- **Local clock**: date and time shown in the searched city's own timezone
- **Saved cities**: star a city to pin it as a chip (stored in your browser)
- **°C / °F** toggle that's remembered between visits
- Loading skeletons, toasts, responsive layout and `prefers-reduced-motion` support

## Tech stack

React 19 · TypeScript · Vite · Tailwind CSS 4 · Motion · Lucide icons · HTML Canvas

**APIs (free, no keys needed)**
- [Open-Meteo](https://open-meteo.com/): forecast and city geocoding
- [Al Adhan](https://aladhan.com/prayer-times-api): prayer times and Hijri date
- [BigDataCloud](https://www.bigdatacloud.com/): reverse geocoding for "use my location"

## Run locally

```bash
git clone https://github.com/Hassan-Shahzad2/Weather_Forecast_Pro.git
cd Weather_Forecast_Pro
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

## Deploy (Render static site)

- **Build command:** `npm install && npm run build`
- **Publish directory:** `dist`

No environment variables are needed.

## Project structure

```
src/
  App.tsx         layout, search, cards, forecast, prayer countdown
  weather.ts      API calls, weather codes, time helpers
  SkyCanvas.tsx   animated weather sky
  icons.tsx       weather and brand icons
  index.css       Tailwind + per-weather sky palettes
public/           favicons and web manifest
```

## Author

**Muhammad Hassan Shahzad** — [GitHub](https://github.com/Hassan-Shahzad2) · [LinkedIn](https://www.linkedin.com/in/muhammad-hassan-shahzad-182439388) · contact.hassanshahzad@gmail.com
