# Súper Lista

A shared grocery list for Tegucigalpa with live store prices, a barcode scanner and spending
tracking. Android app (APK built by GitHub on every push to `main`), plus a web version so an
iPhone can share the same list.

| | | | |
|---|---|---|---|
| ![The list](screenshots/list.png) | ![Shopping, in the dark theme](screenshots/shopping.png) | ![Adding things](screenshots/add.png) | ![The receipt at the end](screenshots/receipt.png) |
| ![What to cook tonight](screenshots/dinner.png) | ![What's probably at home](screenshots/home.png) | ![Prices](screenshots/prices.png) | ![Spending](screenshots/spending.png) |

## What it does

- **Shared list** — add items from either phone and see them appear on the other. Items are
  sorted by aisle automatically, show who added them, and accept quantities typed inline
  (`2 leche`, `tomates x3`). Works offline inside the store and syncs when the signal returns.
- **Aisles in your order** — the app watches the order you check things off and, after two trips to a
  store, sorts the list the way you walk it. Every store has its own route, and one that moves its
  shelves is learned again. The strip under the total shows the aisles still ahead; tap one to go there.
- **Price memory** — every finished trip teaches it what things cost. An item says so when its price is
  clearly above or below what you usually pay, or when it was cheaper at another store lately. Tap an
  item to see everything you've paid for it.
- **Many ways to add** — several at once (`leche, huevos y pan`), a list pasted from a chat, what's due
  again going by your own rhythm, and meals: baleadas, plato típico, nacatamales in December and a dozen
  more put their ingredients on the list, for as many people as you say. What's probably at home is left out.
- **What can we cook tonight?** — suggests dinners from what's probably still at home. It goes by your
  finished trips: when each thing was bought and how much of it, how long it usually lasts, and how often
  you buy it. First come the dinners you could make now, starting with the ones that use what's about to go
  bad, and then the ones that are a thing or two short; one tap puts only that on the list. It's a guess, so
  one tap also corrects it (*we're out of this*, *we do have this*, *we cooked this*) and the other phone
  sees it too. Cooking something uses up what was fresh, and the same dinner isn't suggested the next day.
  With no trips yet, tick what you have and see what comes up.
- **Live prices** — searches the online catalogs of **La Colonia, Walmart, Paiz and PriceSmart** at once.
  The same product (matched by barcode) is shown side by side with the cheapest store marked.
- **Where is my list cheapest?** — prices the whole list at the three stores and totals only the
  identical products all three sell, so the comparison is like for like.
- **Barcode scanner** — scan a product in the store and the matching list item is checked off,
  with that store's price when it is known. Unknown matches are asked once and remembered.
- **Your own prices** — with no signal, and on the iPhone too: what the list would cost at each store going
  by what you last paid there, and a price list of what you buy most.
- **Trip budget and cart total** — a running total of what is in the cart against today's budget, with an
  amount suggested so the month's budget lasts. The screen stays on while you shop (Settings turns that off).
- **The receipt** — finishing a trip prints one, with how it compares with your usual trip, what's left of
  the budget, and what went up or down.
- **Spending** — the month day by day against the last one and the budget, by aisle, by store (and which
  one is cheaper for the same things), the products you spend the most on, and your "personal inflation":
  how the prices of the things you buy again have moved.
- **Extras** — repeat a past trip, CSV export, Spanish/English, light/dark.

**SuperCoop** publishes no prices online, so the app learns them there: scanning something asks what it
costs, and finishing a trip remembers the prices you typed. Until then the list borrows another store's
price and says so; a borrowed price that was never corrected counts towards the trip's total, but not as
a SuperCoop price. The same goes for any other store without a catalog.

PriceSmart's search gives no barcodes, so its products aren't matched one to one with the other stores'.
Catalog prices can differ from the shelf.

## Getting the app

Download the latest APK from the [releases page](https://github.com/CarDuarte/super-shopping/releases/latest).
See [SETUP.md](SETUP.md) for the one-time steps: signing key, shared list, iPhone version.

## Development

```
npm install
npm run dev      # http://localhost:5173, with a proxy standing in for the app's native HTTP
npm test         # unit tests for matching, aisles and routes, price memory, meals, the kitchen and spending maths
npm run android  # build the web app and copy it into android/
```

Built with React, Vite and Capacitor. Sync is Firestore; the scanner decodes on the device.

```
src/lib/         data layer (local + Firestore), store price lookups, matching, spending maths, the
                 learned routes (route.ts), past prices (memory.ts), the meals (meals.ts), the foods
                 they're made of (foods.ts) and what's probably at home (kitchen.ts)
src/components/  the four screens (list, prices, spending, settings), their sheets, the scanner, the
                 receipt, and the aisle drawings (art.tsx)
android/         the Android wrapper project
.github/workflows/build-apk.yml   APK on every push to main
.github/workflows/web.yml         web version on GitHub Pages (public repos)
firestore.rules  database access rules
```
