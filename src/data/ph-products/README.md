# Products sold in the Philippines

`products.json` contains information from [Open Food Facts](https://world.openfoodfacts.org), which is made available
under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). This changed copy is
available under the same license. Everything else in this repository is separate from it.

What was changed: only products sold in the Philippines with complete nutrition facts are kept, names are tidied,
duplicates and entries with impossible numbers are left out, and values are rounded to one decimal.
`node scripts/ph-products.mjs` makes a new copy from the latest export.

Each row: name, then kcal, protein, carbs, fat, fiber and sugar per 100 g, one serving in g, 1 for liquids, barcode.
