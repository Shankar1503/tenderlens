-- How has the Assam single-bid rate changed from year to year?
-- FY2021 onwards is left out because its bid counts are incomplete.
WITH yearly AS (
    SELECT
        fiscal_year,
        count(*) AS tenders_with_bids,
        100.0 * avg(CASE WHEN bid_count = 1 THEN 1 ELSE 0 END) AS single_bid_pct
    FROM assam
    WHERE bid_count > 0 AND fiscal_year <= 2020
    GROUP BY fiscal_year
)
SELECT
    fiscal_year,
    tenders_with_bids,
    round(single_bid_pct, 1) AS single_bid_pct,
    round(single_bid_pct - lag(single_bid_pct) OVER (ORDER BY fiscal_year), 1) AS change_in_points
FROM yearly
ORDER BY fiscal_year;
