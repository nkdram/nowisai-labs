---
name: csv-stats
description: Compute simple statistics (sum, mean, max) for a numeric column of a CSV file using awk.
---
# csv-stats
The data lives at /data/sales.csv (header on line 1, comma separated, no quoting).
Mean of a column N (1-based):
  awk -F, 'NR>1 {s+=$N; n++} END {printf "%.2f\n", s/n}' /data/sales.csv
Columns of sales.csv: 1 region, 2 units, 3 price.
