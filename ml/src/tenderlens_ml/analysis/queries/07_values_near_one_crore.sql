-- Do Assam estimated values bunch just below 1 crore? No official threshold was verified,
-- so this is an observation and not a flag.
WITH bins AS (
    SELECT floor((estimated_value - 10000000) / 200000)::INTEGER AS bin, count(*) AS tenders
    FROM assam
    WHERE estimated_value BETWEEN 9000000 AND 10999999
    GROUP BY bin
)
SELECT
    100 + 2 * bin AS from_lakh,
    102 + 2 * bin AS to_lakh,
    tenders,
    tenders - lag(tenders) OVER (ORDER BY bin) AS change_from_previous
FROM bins
ORDER BY bin;
