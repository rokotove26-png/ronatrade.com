-- Fail closed: never re-enable owner-excluded tariff set 2.
UPDATE portal_private.market_intelligence_rules SET rule_status='RETIRED',updated_at=now()
WHERE rule_id='ALTAIR-AI93-OWNER-20261209-V2-SET1-ONLY' AND rule_status='TO_VERIFY';