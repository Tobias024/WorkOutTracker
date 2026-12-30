-- SPDX-License-Identifier: AGPL-3.0-only
-- Rutinas archivadas: salen de la lista y de "Seguir entrenando" sin borrarse.
-- Null = activa. Se setea/limpia desde el cliente (la policy routines_all ya
-- permite al dueño actualizar su fila).
--
-- Down: alter table routines drop column archived_at;

alter table routines add column if not exists archived_at timestamptz;
