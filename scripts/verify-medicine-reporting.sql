BEGIN;
DO $$ BEGIN
 IF afyadawa_private.medicine_reporting_classification('other','medicine','Antibiotics') <> 'other'
 OR afyadawa_private.medicine_reporting_classification('medicine','other','Cosmetics') <> 'medicine'
 OR afyadawa_private.medicine_reporting_classification(NULL,'medicine',NULL) <> 'medicine'
 OR afyadawa_private.medicine_reporting_classification(NULL,'unknown','Ant-Pain') <> 'medicine'
 OR afyadawa_private.medicine_reporting_classification(NULL,'unknown',' PHARMACEUTICALS ') <> 'medicine'
 OR afyadawa_private.medicine_reporting_classification(NULL,'unknown','Personal Care & Hygiene') <> 'other'
 OR afyadawa_private.medicine_reporting_classification(NULL,'unknown',NULL) <> 'unknown'
 THEN RAISE EXCEPTION 'Medicine classification precedence failed'; END IF;
 IF has_function_privilege('anon','afyadawa_private.medicine_reporting_classification(text,text,text)','EXECUTE')
 OR has_function_privilege('authenticated','afyadawa_private.medicine_reporting_classification(text,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Internal classification helper exposed as API'; END IF;
END $$;
SELECT 'PASS: historical classification precedence, category fallback, unknown exclusion and private helper grants' AS result;
ROLLBACK;
