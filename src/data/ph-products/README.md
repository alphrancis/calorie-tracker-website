# Products sold in the Philippines

`products.json` contains information from [Open Food Facts](https://world.openfoodfacts.org), which is made available
under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). This changed copy is
available under the same license. Everything else in this repository is separate from it.

Some products were added by hand: ones with a Philippine barcode (starting with 480) but no country in the export, and
imported brands that Philippine stores sell. Values of three come from elsewhere: Nescafé Gold and Nescafé Classic use
USDA's regular instant coffee powder (FDC 171893), and San Miguel Pale Pilsen uses FatSecret (140 kcal and 9 g carbs per 330 ml).

What was changed: only products sold in the Philippines with complete nutrition facts are kept, names are tidied,
duplicates and entries with impossible numbers are left out, and values are rounded to one decimal.
`node scripts/ph-products.mjs` makes a new copy from the latest export and keeps the ones added by hand.

Each row: name, then kcal, protein, carbs, fat, fiber and sugar per 100 g, one serving in g, 1 for liquids, barcode, front photo.

The front photo is `language.version`, such as `en.12`, or empty when there is none. `src/lib/pack.js` turns it and the
barcode into an address. The photos themselves are not in this repository: the app shows them from Open Food Facts,
where they are available under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
