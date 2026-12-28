# Food photos

Real photos for the foods in `src/lib/foods.json` and `src/lib/meals.json`. The files are in `public/foods/`.

- The photos come from Wikimedia Commons and from Flickr. Most Flickr photos were found through Google's Open Images list, and a few through Openverse.
- Every photo is free to use: CC0, public domain, CC BY or CC BY-SA. Each photo keeps its own license.
- The photos were cropped to a square, made smaller and saved as WebP.
- `photos.json` links each food name to a file: `"Pork sisig": "pork-sisig"` means `public/foods/pork-sisig.webp`. Two foods can share one file.
- A `~` before the file name means the photo shows a similar food, not that exact one.
- `credits.json` has the title, author, license and source page of each photo. CC BY and CC BY-SA photos need this credit shown in the app.
- Files that start with `p-` are packaged products and have their own lists.
