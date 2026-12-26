-- Which larger Assam buyers have the highest single-bid rate among buyers of the same category?
-- These are raw rates. The app shows rates adjusted for sample size.
WITH rates AS (
    SELECT
        category,
        buyer,
        count(*) AS tenders_with_bids,
        100.0 * avg(CASE WHEN bid_count = 1 THEN 1 ELSE 0 END) AS single_bid_pct
    FROM assam
    WHERE bid_count > 0 AND fiscal_year <= 2020
    GROUP BY category, buyer
    HAVING count(*) >= 100
),
ranked AS (
    SELECT
        *,
        rank() OVER (PARTITION BY category ORDER BY single_bid_pct DESC) AS position,
        median(single_bid_pct) OVER (PARTITION BY category) AS typical_pct
    FROM rates
)
SELECT category, position, buyer, tenders_with_bids,
    round(single_bid_pct, 1) AS single_bid_pct, round(typical_pct, 1) AS typical_pct
FROM ranked
WHERE position <= 3
ORDER BY category, position;
