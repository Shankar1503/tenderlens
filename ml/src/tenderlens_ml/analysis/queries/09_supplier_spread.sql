-- How concentrated are Himachal Pradesh awards across all suppliers?
WITH totals AS (
    SELECT supplier_key, count(*) AS awards
    FROM hp_awards
    GROUP BY supplier_key
),
running AS (
    SELECT
        ntile(10) OVER (ORDER BY awards DESC, supplier_key) AS supplier_tenth,
        awards
    FROM totals
)
SELECT
    supplier_tenth,
    count(*) AS suppliers,
    sum(awards)::INTEGER AS awards,
    round(100.0 * sum(sum(awards)) OVER (ORDER BY supplier_tenth) / sum(sum(awards)) OVER (), 1)
        AS running_share_pct
FROM running
GROUP BY supplier_tenth
ORDER BY supplier_tenth;
