-- Every invoice number ever used, kept after an invoice is deleted so a number never comes back.
CREATE TABLE invoice_numbers (number TEXT NOT NULL, invoice_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (number, invoice_id));
-- Invoices made before this keep the numbers they have, even if two share one.
INSERT OR IGNORE INTO invoice_numbers SELECT trim(json_extract(data, '$.number')), id, updated_at FROM items
  WHERE kind = 'invoice' AND COALESCE(json_extract(data, '$.deleted'), 0) = 0 AND COALESCE(json_extract(data, '$.sample'), 0) = 0 AND COALESCE(trim(json_extract(data, '$.number')), '') <> '';
