-- Align the customer-facing catalogue summaries with the approved tiers.
-- Existing plan permission columns and capacity enforcement are unchanged.
UPDATE public.subscription_plans
SET features = CASE slug
  WHEN 'starter' THEN jsonb_build_array(
    '1 branch', '3 staff accounts', 'Point of sale (POS)',
    'Inventory management', 'Sales and expense reports',
    'Employee shift management', 'Expenses management'
  )
  WHEN 'growth' THEN jsonb_build_array(
    '1 branch', '4 staff accounts', 'Everything in Essential',
    'AI sales insights', 'AI prescription assistant',
    'Supplier order management', 'Inventory ordering, receiving, batch and expiry management',
    'Employee shift management', 'Expenses management'
  )
  WHEN 'professional' THEN jsonb_build_array(
    '3 branches', '12 staff accounts', 'Everything in Retail Plus',
    'Stock transfers', 'AI forecasting and OCR',
    'Wholesale and proforma invoices', 'Inventory ordering, receiving, batch and expiry management',
    'Expenses management and financial reporting', 'Priority support'
  )
  WHEN 'network' THEN jsonb_build_array(
    '6 branches', '18 staff accounts', 'Everything in Pharmacy Pro',
    'Multi-branch management', 'MedPoint integration',
    'Centralized financial reports', 'Inventory ordering, receiving, batch and expiry management',
    'Priority support'
  )
  WHEN 'enterprise' THEN jsonb_build_array(
    'Customized branch limits', 'Customized staff limits',
    'Enterprise integrations', 'Dedicated support',
    'Centralized inventory management', 'Inter-branch stock transfers',
    'Advanced reporting and financial analytics', 'Advanced AI analytics and forecasting',
    'Dedicated account manager', 'Custom onboarding'
  )
  ELSE features
END,
updated_at = now()
WHERE slug IN ('starter', 'growth', 'professional', 'network', 'enterprise');
