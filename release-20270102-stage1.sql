BEGIN;
-- Stage 1: support both current and replacement checkout during rollout.
INSERT INTO public.upi_plans(id,service,price) VALUES
(7,'Custom Personal Website',20000),(8,'Advanced Custom Web App / Multi-Vendor',35000);
INSERT INTO public.coupons(code,type,value,min_amount,service_restriction) VALUES
('NEWYEAR2027','percent',10,0,NULL),('GOAL2027','percent',5,0,NULL);
DO $migration$
DECLARE definition text:=pg_get_functiondef('public.cart_price(jsonb,text)'::regprocedure);
BEGIN
 IF strpos(definition,'between 1 and 6')=0 OR strpos(definition,'^[0-6]$')=0 OR strpos(definition,'p.id>=2')=0 OR strpos(definition,'when p.id=5 then')=0 OR strpos(definition,'premium_unit')=0 THEN
  RAISE EXCEPTION 'Unexpected cart price function; review first';
 END IF;
 definition:=replace(definition,'between 1 and 6','between 1 and 8');
 definition:=replace(definition,'^[0-6]$','^[0-8]$');
 definition:=replace(definition,'p.id>=2','p.id between 2 and 5');
 definition:=replace(definition,'when p.id=5 then','when p.id in (5,7,8) then');
 EXECUTE definition;
END
$migration$;
REVOKE SELECT ON public.coupons FROM authenticated,anon,PUBLIC;
COMMIT;
