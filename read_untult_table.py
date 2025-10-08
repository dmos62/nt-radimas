import csv
import re
from bs4 import BeautifulSoup

def parse_html_to_csv(html_file, csv_file):
    # Read HTML from file
    with open(html_file, "r", encoding="utf-8") as f:
        soup = BeautifulSoup(f, "html.parser")
    
    rows = []
    for tr in soup.find_all("tr"):
        cols = tr.find_all("td")
        if not cols:
            continue

        # --- year_month (strip (N) or any trailing markup) ---
        year_month_raw = cols[0].get_text(strip=True)
        year_month_match = re.match(r"\d{4}-\d{2}", year_month_raw)
        year_month = year_month_match.group(0) if year_month_match else year_month_raw

        # --- address ---
        address = cols[1].get_text(strip=True)

        # --- price (remove spaces, keep plain number) ---
        price_raw = cols[2].get_text(strip=True)
        price_match = re.search(r"\d[\d\s]*", price_raw)
        price = price_match.group(0).replace(" ", "") if price_match else ""

        # --- house area (only first number before units) ---
        area_raw = cols[3].get_text(strip=True)
        area_match = re.search(r"\d+", area_raw)
        area = area_match.group(0) if area_match else ""

        # --- build year ---
        build_year = cols[4].get_text(strip=True)

        # --- plot area (only number before 'a') ---
        plot_raw = cols[5].get_text(strip=True)
        plot_match = re.search(r"\d+", plot_raw)
        plot_area = plot_match.group(0) if plot_match else ""

        # --- structure ---
        structure = cols[6].get_text(strip=True)

        rows.append([
            year_month, address, price, area, build_year, plot_area, structure
        ])

    # Write CSV
    with open(csv_file, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "year_month", "address", "price_eur", "house_area_m2",
            "build_year", "plot_area_a", "structure_type"
        ])
        writer.writerows(rows)


if __name__ == "__main__":
    input_file_name = "untu-lt_girininku2_nt_sandoriai_2025-10-08.html"
    output_file_name = input_file_name + ".csv"
    parse_html_to_csv(input_file_name, output_file_name)
    print("CSV file created: " + output_file_name)
