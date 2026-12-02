<?php
declare(strict_types=1);

function migrate(PDO $db): void
{
    $db->exec("UPDATE sa_roles SET nombre_rol = 'Visitante' WHERE nombre_rol = 'Usuario Regular'");

    $column = static function (string $table, string $name) use ($db): ?string {
        $type = query($db, 'SELECT DATA_TYPE FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [$table, $name])->fetchColumn();
        return $type === false ? null : $type;
    };

    if (!$column('sa_usuarios', 'nombre_usuario')) {
        $db->exec('ALTER TABLE sa_usuarios ADD nombre_usuario VARCHAR(50) NULL UNIQUE');
    }
    $db->exec("UPDATE sa_usuarios SET nombre_usuario = CONCAT('cuenta-', id) WHERE nombre_usuario IS NULL");
    if (query($db, "SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'sa_usuarios' AND COLUMN_NAME = 'nombre_usuario'")->fetchColumn() === 'YES') {
        $db->exec('ALTER TABLE sa_usuarios MODIFY nombre_usuario VARCHAR(50) NOT NULL');
    }
    if (!$column('sa_usuarios', 'fecha_creacion')) {
        $db->exec('ALTER TABLE sa_usuarios ADD fecha_creacion DATETIME NULL DEFAULT NULL');
        $db->exec("UPDATE sa_usuarios u SET fecha_creacion = (
            SELECT MIN(a.fecha_hora) FROM sa_bitacora a WHERE a.tipo_accion = 'INSERT'
            AND a.modulo = 'Usuarios' AND a.descripcion = CONCAT('Creó la cuenta #', u.id, '.')
        ) WHERE u.fecha_creacion IS NULL");
    }
    if (!query($db, "SELECT COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'sa_usuarios' AND COLUMN_NAME = 'fecha_creacion'")->fetchColumn()) {
        $db->exec('ALTER TABLE sa_usuarios MODIFY fecha_creacion DATETIME NULL DEFAULT CURRENT_TIMESTAMP');
    }

    if (!$column('sa_bitacora', 'id_usuario')) {
        $db->exec('ALTER TABLE sa_bitacora ADD id_usuario INT NULL, ADD CONSTRAINT sa_bitacora_usuario_fk
            FOREIGN KEY (id_usuario) REFERENCES sa_usuarios(id) ON DELETE SET NULL');
        $db->exec("UPDATE sa_bitacora b
            JOIN sa_usuarios u ON u.correo = b.usuario AND u.nombre = b.nombre
            SET b.id_usuario = u.id WHERE b.nombre <> 'Cuenta desconocida'");
    }

    $activityForeignKey = static function () use ($db): string|false {
        return query($db, "SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sa_reporte_actividad'
            AND COLUMN_NAME = 'id_actividad' AND REFERENCED_TABLE_NAME = 'sa_bitacora'")->fetchColumn();
    };
    if ($column('sa_bitacora', 'id_actividad') !== 'bigint' || $column('sa_reporte_actividad', 'id_actividad') !== 'bigint') {
        $key = $activityForeignKey();
        if ($key !== false) {
            $db->exec('ALTER TABLE sa_reporte_actividad DROP FOREIGN KEY `' . str_replace('`', '``', $key) . '`');
        }
        $db->exec('ALTER TABLE sa_bitacora MODIFY id_actividad BIGINT NOT NULL AUTO_INCREMENT');
        $db->exec('ALTER TABLE sa_reporte_actividad MODIFY id_actividad BIGINT NOT NULL');
    }
    if ($activityForeignKey() === false) {
        $db->exec('ALTER TABLE sa_reporte_actividad ADD CONSTRAINT sa_reporte_actividad_bitacora_fk
            FOREIGN KEY (id_actividad) REFERENCES sa_bitacora(id_actividad)');
    }
    if (!$column('sa_reporte_actividad', 'id_actividad_reporte')) {
        $db->exec('ALTER TABLE sa_reporte_actividad ADD UNIQUE KEY sa_reporte_evento (id_reporte, id_actividad),
            DROP PRIMARY KEY, ADD id_actividad_reporte INT AUTO_INCREMENT PRIMARY KEY');
    }
    if (!$column('sa_reporte_actividad', 'observaciones')) {
        $db->exec('ALTER TABLE sa_reporte_actividad ADD observaciones TEXT NULL');
    }
}
