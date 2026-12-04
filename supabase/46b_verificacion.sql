-- ============================================================================
--  Verificación del archivo 46 (objetivos de venta)
--  Va aparte: el SQL Editor envuelve todo en una transacción y un error acá
--  revertiría la tabla.
-- ============================================================================

-- 1. La tabla debe existir con sus columnas esperadas.
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'objetivos_venta'
ORDER BY ordinal_position;

-- 2. RLS activa.
SELECT relname AS tabla, relrowsecurity AS rls_activa
FROM pg_class
WHERE relname = 'objetivos_venta';

-- 3. Políticas: SELECT para authenticated, escritura sólo admin.
SELECT policyname AS politica, cmd AS operacion, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'objetivos_venta'
ORDER BY cmd;

-- 4. Restricción única que habilita el `upsert` de la app.
SELECT conname AS restriccion, pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE conrelid = 'public.objetivos_venta'::regclass
  AND contype = 'u';

-- 5. Índice por período.
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'objetivos_venta'
ORDER BY indexname;

-- 6. No debe haber objetivos cargados todavía (la tabla se crea vacía).
SELECT count(*) AS objetivos_cargados FROM objetivos_venta;
