-- In Himachal Pradesh, how much of each larger buyer's awards goes to its top supplier?
WITH supplier_awards AS (
    SELECT buyer_chain, supplier_key, count(*) AS awards
    FROM hp_awards
    GROUP BY buyer_chain, supplier_key
),
ranked AS (
    SELECT
        *,
        sum(awards) OVER (PARTITION BY buyer_chain) AS buyer_awards,
        row_number() OVER (PARTITION BY buyer_chain ORDER BY awards DESC, supplier_key) AS position
    FROM supplier_awards
)
SELECT
    buyer_chain AS buyer,
    buyer_awards,
    awards AS top_supplier_awards,
    round(100.0 * awards / buyer_awards, 1) AS top_supplier_pct
FROM ranked
WHERE position = 1 AND buyer_awards >= 10
ORDER BY top_supplier_pct DESC, buyer
LIMIT 10;
