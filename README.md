# Súper Lista

A shared grocery list for Tegucigalpa with live store prices, a barcode scanner and spending
tracking. Android app (APK built by GitHub on every push to `main`), plus a web version so an
iPhone can share the same list.

## What it does

- **Shared list** — add items from either phone and see them appear on the other. Items are
  sorted by aisle automatically, show who added them, and accept quantities typed inline
  (`2 leche`, `tomates x3`). Works offline inside the store and syncs when the signal returns.
- **Live prices** — searches the online catalogs of **La Colonia, Walmart, Paiz and PriceSmart** at once.
  The same product (matched by barcode) is shown side by side with the cheapest store marked.
- **Where is my list cheapest?** — prices the whole list at the three stores and totals only the
  identical products all three sell, so the comparison is like for like.
- **Barcode scanner** — scan a product in the store and the matching list item is checked off,
  with that store's price when it is known. Unknown matches are asked once and remembered.
- **Trip budget and cart total** — a running total of what is in the cart against today's budget.
- **Spending** — per month, by aisle, by store, the products you spend the most on, a monthly
  budget with a projection, and your "personal inflation": how the prices of the things you buy
  again have moved.
- **Extras** — "you usually buy" suggestions based on your own rhythm, repeat a past trip, CSV
  export, Spanish/English, light/dark.

PriceSmart has no open online catalog, so its prices are the ones the app learns when you scan or
finish a trip there. Catalog prices can differ from the shelf.

## Getting the app

Download the latest APK from the [releases page](https://github.com/CarDuarte/super-shopping/releases/latest).
See [SETUP.md](SETUP.md) for the one-time steps: signing key, shared list, iPhone version.

## Development

```
npm install
npm run dev      # http://localhost:5173, with a proxy standing in for the app's native HTTP
npm test         # unit tests for matching, aisles, spending maths and price grouping
npm run android  # build the web app and copy it into android/
```

Built with React, Vite and Capacitor. Sync is Firestore; the scanner decodes on the device.

```
src/lib/         data layer (local + Firestore), store price lookups, matching, spending maths
src/components/  the four screens (list, prices, spending, settings) and the scanner
android/         the Android wrapper project
.github/workflows/build-apk.yml   APK on every push to main
.github/workflows/web.yml         web version on GitHub Pages (public repos)
firestore.rules  database access rules
```
