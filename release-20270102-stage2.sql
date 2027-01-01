BEGIN;
-- Stage 2: retire legacy offers only after the new checkout deploys.
DO $migration$
DECLARE definition text:=pg_get_functiondef('public.cart_price(jsonb,text)'::regprocedure);
BEGIN
 IF strpos(definition,'^[0-8]$')=0 OR strpos(definition,'between 1 and 8')=0 THEN
  RAISE EXCEPTION 'Stage 1 not present';
 END IF;
 EXECUTE replace(definition,'^[0-8]$','^[0-578]$');
END
$migration$;
UPDATE public.coupons SET active=false WHERE code IN ('FIRST10','WELCOME500','VIDEO20');
COMMIT;
