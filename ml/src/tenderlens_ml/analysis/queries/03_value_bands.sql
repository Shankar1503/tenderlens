-- Do larger Assam tenders attract more bidders?
WITH banded AS (
    SELECT
        CASE
            WHEN estimated_value IS NULL THEN '5. not recorded'
            WHEN estimated_value < 2500000 THEN '1. under 25 lakh'
            WHEN estimated_value < 10000000 THEN '2. 25 lakh to 1 crore'
            WHEN estimated_value < 50000000 THEN '3. 1 to 5 crore'
            ELSE '4. 5 crore and over'
        END AS value_band,
        bid_count
    FROM assam
    WHERE bid_count > 0 AND fiscal_year <= 2020
)
SELECT
    value_band,
    count(*) AS tenders_with_bids,
    median(bid_count) AS median_bids,
    round(100.0 * avg(CASE WHEN bid_count = 1 THEN 1 ELSE 0 END), 1) AS single_bid_pct
FROM banded
GROUP BY value_band
ORDER BY value_band;
