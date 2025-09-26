We're writing a static site in a single HTML file.

It will use a very specific scheme for fetching data from Google Sheets.
    - The goal is to fetch the data without an API key and without using a proxy to bypass CORS.
    - The working approach is detailed in [how-to-read-google-sheets.md](how-to-read-google-sheets.md).

The data will be real estate adverts:
    - there will be columns for web links,
    - coordinates for plotting on the map,
    - ad title,
    - etc.


The sheet: 
    - https://docs.google.com/spreadsheets/d/e/2PACX-1vSwwf1ErKTR6Z47bkBquE7ImXdUXDVGbOzFTo0IPILd53MAhmjhtzzLM5Mopy-7Lnw7JgnbkSxDG9zD/pub?output=csv
    - Data is in Sheet1
    - first row are column names
    - might include entries without coordinates, those shouldn't appear on the map, evidently
    - first few rows:
        adder,links,notes,coords
        egle,https://www.aruodas.lt/sklypai-jonavoje-dirvaliu-k-salia-misko-ramioje-vietoje-erdvus-sklypas-11-1434197/,,"55.035083,24.186444"


Goals
    - A goal is to plot these adverts on a map. Use Leaflet for that.
    - Also, render the sheet in table format for inspection. Use some JS library to avoid verbosity.
    - Plotted points must be clickable and have a link to open the coords in another map app;
        - same goes for coords in the table.
    - Make sure all of this is maximally mobile-friendly.