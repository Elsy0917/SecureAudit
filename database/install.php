<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/../HTML/api/db.php';
require __DIR__ . '/migrate.php';

try {
    $db = connect();
    $db->exec(file_get_contents(__DIR__ . '/schema.sql'));
    migrate($db);
    $db->beginTransaction();
    foreach (['Administrador', 'Auditor', 'Visitante'] as $role) {
        query($db, 'INSERT INTO sa_roles (nombre_rol) VALUES (?) ON DUPLICATE KEY UPDATE id_rol = id_rol', [$role]);
    }
    $permissions = [
        'GESTIONAR_ROLES' => 'Usuarios',
        'GESTIONAR_USUARIOS' => 'Usuarios',
        'VER_BITACORA' => 'Auditoría',
        'VER_ALERTAS' => 'Alertas',
        'GESTIONAR_ALERTAS' => 'Alertas',
        'VER_REPORTES' => 'Reportes',
        'CREAR_REPORTES' => 'Reportes',
    ];
    foreach ($permissions as $name => $module) {
        query($db, 'INSERT INTO sa_permisos (nombre_permiso, modulo) VALUES (?, ?) ON DUPLICATE KEY UPDATE id_permiso = id_permiso', [$name, $module]);
    }
    if (!query($db, 'SELECT 1 FROM sa_usuarios LIMIT 1')->fetchColumn()) {
        $db->exec("INSERT INTO sa_rol_permiso (id_rol, id_permiso)
            SELECT r.id_rol, p.id_permiso FROM sa_roles r CROSS JOIN sa_permisos p
            WHERE r.nombre_rol = 'Administrador'
            OR (r.nombre_rol = 'Auditor' AND p.nombre_permiso NOT LIKE 'GESTIONAR_%')");
        $email = $argv[1] ?? 'admin@secureaudit.com';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) {
            throw new InvalidArgumentException('Correo del administrador inválido.');
        }
        $password = getenv('SECUREAUDIT_ADMIN_PASSWORD') ?: bin2hex(random_bytes(12));
        if (strlen($password) < 12 || strlen($password) > 72) {
            throw new InvalidArgumentException('La contraseña debe tener entre 12 y 72 bytes.');
        }
        query($db, "INSERT INTO sa_usuarios (nombre, nombre_usuario, correo, contrasena, id_rol, administrador)
            SELECT 'Administrador SOC', 'admin', ?, ?, id_rol, 1 FROM sa_roles WHERE nombre_rol = 'Administrador'",
            [$email, password_hash($password, PASSWORD_DEFAULT)]);
        $db->commit();
        echo "Administrador: $email\n";
        if (!getenv('SECUREAUDIT_ADMIN_PASSWORD')) {
            echo "Contraseña generada: $password\n";
        }
    } else {
        $db->commit();
        echo "Esquema disponible. La cuenta existente conserva su contraseña.\n";
    }
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . PHP_EOL);
    exit(1);
}
