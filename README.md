# FINVEST Intelligence

A responsive finance dashboard and stock-market intelligence learning project built with HTML5, CSS3, vanilla JavaScript, Finnhub REST API and Chart.js.

## Run locally
1. Download and extract the project.
2. Open `index.html` in a modern browser. For best results use VS Code Live Server or another simple static HTTP server.
3. Create a Finnhub account and obtain an API key from https://finnhub.io/.
4. Open **Settings** in the app, enter the key and save it.
5. Use **Test connection**. Then return to Overview.

## Files
- `index.html` – page structure and views
- `style.css` – responsive layout and light/dark themes
- `script.js` – Finnhub requests, caching, charts, local storage and application logic

## API endpoints used
- `/quote`
- `/stock/profile2`
- `/search`
- `/stock/candle`
- `/news`
- `/company-news`

## Important data availability notes
Finnhub API entitlements vary by plan, market and symbol. Historical stock candles and some advanced endpoints may require a paid plan. International quote coverage is not equivalent to US quote coverage. The application displays unavailable states rather than fabricating prices.

Market movers are calculated only from the small set of tracked/sample symbols loaded by this app. They are not a full exchange-wide gainers/losers feed. Sector performance, live index breadth, currency conversion and exchange-wide heatmaps are not represented as live data unless a suitable endpoint is added and access is confirmed.

## API key security
This is a frontend-only GitHub Pages project. A key entered in the app is stored in browser localStorage and is visible in browser developer tools/network requests. Never use a sensitive production credential. A production application should proxy API requests through a backend and protect credentials server-side.

## Portfolio and alerts
The portfolio is a hypothetical educational simulator. It does not place orders, execute trades, connect to a broker or move money. Price alerts are local browser alerts checked when the user requests a quote refresh/check; they are not guaranteed continuous monitoring.

## Deploy to GitHub Pages
1. Create a public GitHub repository.
2. Upload `index.html`, `style.css`, `script.js` and `README.md` to the repository root.
3. Open **Settings → Pages**.
4. Select **Deploy from a branch**, choose `main` and `/ (root)`, then save.
5. Wait for GitHub Pages to publish the site and open the generated URL.
6. Test API connection, search, quotes, news, watchlist, portfolio, alerts and mobile layout.

## Testing checklist
- [ ] API key saved and connection test returns a response
- [ ] Search finds a known ticker
- [ ] Profile and quote load where supported
- [ ] Candle endpoint shows data or a clear unavailable message
- [ ] Watchlist add/remove persists after refresh
- [ ] Simulated holdings calculate cost, value and return
- [ ] News categories load where supported
- [ ] Price alert can be configured and manually checked
- [ ] Light/dark mode persists
- [ ] Desktop, tablet and mobile layouts work

## Educational disclaimer
This platform is for learning and informational purposes only. It is not investment advice. Market information may be delayed, incomplete or unavailable.
