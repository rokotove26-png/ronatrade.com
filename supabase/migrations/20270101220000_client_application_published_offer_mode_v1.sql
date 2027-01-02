-- Candidate only. Explicit nonbinding source state, not published-price acceptance,
-- a client counter-price or an alternate delivered-price calculation.
alter type portal_private.price_mode_enum add value if not exists 'REQUEST_PUBLISHED_OFFER';
alter type portal_private.price_mode_enum add value if not exists 'REQUEST_ALTERNATIVE_INQUIRY';
