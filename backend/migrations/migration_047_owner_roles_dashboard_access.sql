-- Cabinet / pharmacy owner roles: grant dashboard access like doctor / pharmacist.
-- Frontend uses unified `/dashboard`; dashboard_route matches migration_032 patterns.

UPDATE public.roles
SET has_dashboard = TRUE,
    dashboard_route = '/doctor/dashboard'
WHERE LOWER(name) IN ('cabinet_owner', 'doctor_owner');

UPDATE public.roles
SET has_dashboard = TRUE,
    dashboard_route = '/pharmacy/dashboard'
WHERE LOWER(name) = 'pharmacy_owner';
