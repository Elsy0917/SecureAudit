<?php
declare(strict_types=1);
require __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
session_name('secureaudit_session');
session_start([
    'cookie_httponly' => true,
    'cookie_samesite' => 'Strict',
    'cookie_secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'use_strict_mode' => true,
]);

final class ApiError extends RuntimeException {}
final class AccessDenied extends RuntimeException {}

function reject(int $status, string $message): never
{
    throw new ApiError($message, $status);
}

function respond(mixed $data): never
{
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

function field(array $data, string $name, int $limit, bool $required = true): string
{
    $value = $data[$name] ?? '';
    if (!is_string($value)) {
        reject(422, "Campo inválido: $name.");
    }
    $value = trim($value);
    if (($required && $value === '') || strlen($value) > $limit) {
        reject(422, "Campo inválido: $name.");
    }
    return $value;
}

function option(array $data, string $name, array $options): string
{
    $value = field($data, $name, 100);
    if (!in_array($value, $options, true)) {
        reject(422, "Opción inválida: $name.");
    }
    return $value;
}

function id(mixed $value): int
{
    if (!is_int($value) || $value < 1 || $value > 9007199254740991) {
        reject(422, 'Identificador inválido.');
    }
    return $value;
}

function ids(array $data): array
{
    $values = $data['ids'] ?? null;
    if (!is_array($values) || !array_is_list($values) || count($values) > 1000) {
        reject(422, 'Selección inválida.');
    }
    return array_unique(array_map('id', $values));
}

function password(array $data, string $name = 'password', bool $required = true): string
{
    $value = $data[$name] ?? '';
    if (!is_string($value) || strlen($value) > 72 || str_contains($value, "\0")
        || (($required || $value !== '') && strlen($value) < 12)) {
        reject(422, 'La contraseña debe tener entre 12 y 72 bytes.');
    }
    return $value;
}

function requirePermission(array $user, string $permission): void
{
    if (!$user['administrador'] && !in_array($permission, $user['permisos'], true)) {
        throw new AccessDenied('Tu rol no tiene permiso para esta operación.', 403);
    }
}

function audit(PDO $db, array $user, string $action, string $module, string $description, string $severity = 'Baja'): void
{
    query($db, 'INSERT INTO sa_bitacora (id_usuario, usuario, nombre, tipo_accion, modulo, descripcion, direccion_ip, severidad) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [$user['id'] ?? null, $user['correo'], $user['nombre'], $action, $module, $description, $_SERVER['REMOTE_ADDR'], $severity]);
}

function moduleFor(string $action): ?string
{
    return match ($action) {
        'roles', 'users', 'role', 'permission', 'matrix', 'user', 'delete-user' => 'Usuarios',
        'activity', 'dashboard' => 'Auditoría',
        'alerts', 'alert', 'review-alerts', 'simulate-alert' => 'Alertas',
        'reports', 'report' => 'Reportes',
        'password' => 'Autenticación',
        default => null,
    };
}

function recordDeniedAccess(PDO $db, ?array $user, string $action): void
{
    $module = moduleFor($action);
    if ($module === null) {
        return;
    }
    $actor = $user ?? ['correo' => 'Anónimo', 'nombre' => 'Sin sesión'];
    $description = "Se denegó el acceso a $module ($action).";
    $db->beginTransaction();
    audit($db, $actor, 'ACCESS_DENIED', $module, $description, 'Alta');
    query($db, 'INSERT INTO sa_alertas (tipo_regla, severidad, usuario, direccion_ip, descripcion) VALUES (?, ?, ?, ?, ?)',
        ['Acceso No Autorizado a Ruta', 'Alta', $actor['correo'], $_SERVER['REMOTE_ADDR'], $description]);
    $db->commit();
}

function activities(PDO $db): array
{
    return query($db, 'SELECT b.*, r.nombre_rol FROM sa_bitacora b
        LEFT JOIN sa_usuarios u ON u.id = b.id_usuario
        LEFT JOIN sa_roles r ON r.id_rol = u.id_rol
        ORDER BY b.id_actividad DESC')->fetchAll();
}

function dashboard(PDO $db, array $user): array
{
    $data = ['actividades' => [], 'alertas' => [], 'usuarios_activos' => null, 'severidad_propia' => null];
    if ($user['nombre_rol'] === 'Visitante') {
        $data['severidad_propia'] = (object)query($db, 'SELECT severidad, COUNT(*) FROM sa_bitacora
            WHERE id_usuario = ? GROUP BY severidad', [$user['id']])->fetchAll(PDO::FETCH_KEY_PAIR);
    }
    if ($user['administrador'] || in_array('VER_BITACORA', $user['permisos'], true)) {
        $data['actividades'] = activities($db);
    }
    if ($user['administrador'] || in_array('VER_ALERTAS', $user['permisos'], true)) {
        $data['alertas'] = query($db, 'SELECT * FROM sa_alertas ORDER BY id_alerta DESC')->fetchAll();
    }
    if ($user['administrador'] || in_array('GESTIONAR_USUARIOS', $user['permisos'], true)) {
        $data['usuarios_activos'] = (int)query($db, "SELECT COUNT(*) FROM sa_usuarios WHERE estado = 'Activo'")->fetchColumn();
    }
    return $data;
}

function readResource(PDO $db, array $user, string $resource): array
{
    switch ($resource) {
        case 'session':
            return $user;
        case 'dashboard':
            return dashboard($db, $user);
        case 'roles':
            requirePermission($user, 'GESTIONAR_ROLES');
            $matrix = [];
            foreach (query($db, 'SELECT * FROM sa_rol_permiso')->fetchAll() as $row) {
                $matrix[$row['id_rol']][] = $row['id_permiso'];
            }
            return [
                'roles' => query($db, 'SELECT * FROM sa_roles ORDER BY id_rol')->fetchAll(),
                'permisos' => query($db, 'SELECT * FROM sa_permisos ORDER BY id_permiso')->fetchAll(),
                'matriz' => (object)$matrix,
            ];
        case 'users':
            requirePermission($user, 'GESTIONAR_USUARIOS');
            return [
                'usuarios' => query($db, 'SELECT u.id, u.nombre, u.nombre_usuario, u.correo, u.id_rol, u.estado, u.ultimo_acceso, u.fecha_creacion, u.administrador, r.nombre_rol FROM sa_usuarios u JOIN sa_roles r USING (id_rol) ORDER BY u.id')->fetchAll(),
                'roles' => query($db, 'SELECT id_rol, nombre_rol FROM sa_roles ORDER BY id_rol')->fetchAll(),
            ];
        case 'activity':
            requirePermission($user, 'VER_BITACORA');
            return activities($db);
        case 'alerts':
            requirePermission($user, 'VER_ALERTAS');
            return query($db, 'SELECT * FROM sa_alertas ORDER BY id_alerta DESC')->fetchAll();
        case 'reports':
            requirePermission($user, 'VER_REPORTES');
            requirePermission($user, 'VER_BITACORA');
            $links = [];
            $notes = [];
            foreach (query($db, 'SELECT * FROM sa_reporte_actividad ORDER BY id_actividad DESC')->fetchAll() as $row) {
                $links[$row['id_reporte']][] = $row['id_actividad'];
                $notes[$row['id_reporte']][$row['id_actividad']] = $row['observaciones'];
            }
            $reports = query($db, 'SELECT * FROM sa_reportes ORDER BY id_reporte DESC')->fetchAll();
            foreach ($reports as &$report) {
                $report['actividades_ids'] = $links[$report['id_reporte']] ?? [];
                $report['notas_actividad'] = (object)($notes[$report['id_reporte']] ?? []);
            }
            return ['reportes' => $reports, 'actividades' => activities($db)];
        default:
            reject(404, 'Recurso desconocido.');
    }
}

function mutate(PDO $db, array $user, string $action, array $data): array
{
    switch ($action) {
        case 'password':
            $current = query($db, 'SELECT contrasena FROM sa_usuarios WHERE id = ? FOR UPDATE', [$user['id']])->fetchColumn();
            if (!password_verify(password($data, 'actual'), $current)) {
                reject(422, 'La contraseña actual es incorrecta.');
            }
            query($db, 'UPDATE sa_usuarios SET contrasena = ? WHERE id = ?', [password_hash(password($data), PASSWORD_DEFAULT), $user['id']]);
            audit($db, $user, 'UPDATE', 'Autenticación', 'Cambió su contraseña.');
            break;
        case 'role':
            requirePermission($user, 'GESTIONAR_ROLES');
            query($db, 'INSERT INTO sa_roles (nombre_rol, descripcion) VALUES (?, ?)', [field($data, 'nombre', 100), field($data, 'descripcion', 255, false)]);
            $newId = (int)$db->lastInsertId();
            audit($db, $user, 'INSERT', 'Usuarios', "Creó el rol #$newId.");
            return ['id' => $newId];
        case 'permission':
            requirePermission($user, 'GESTIONAR_ROLES');
            $name = field($data, 'nombre', 100);
            if (!preg_match('/^[A-Z][A-Z0-9_]*$/D', $name)) {
                reject(422, 'Usa letras mayúsculas, números o guiones bajos en el permiso.');
            }
            query($db, 'INSERT INTO sa_permisos (nombre_permiso, modulo, descripcion) VALUES (?, ?, ?)',
                [$name, option($data, 'modulo', ['Usuarios', 'Auditoría', 'Alertas', 'Reportes']), field($data, 'descripcion', 255, false)]);
            audit($db, $user, 'INSERT', 'Usuarios', "Creó el permiso $name.");
            break;
        case 'matrix':
            requirePermission($user, 'GESTIONAR_ROLES');
            $role = id($data['id'] ?? null);
            if (!query($db, 'SELECT id_rol FROM sa_roles WHERE id_rol = ? FOR UPDATE', [$role])->fetchColumn()) {
                reject(404, 'Rol inexistente.');
            }
            if (!$user['administrador']) {
                throw new AccessDenied('Solo la cuenta administradora puede asignar permisos.', 403);
            }
            $permissions = ids($data);
            query($db, 'DELETE FROM sa_rol_permiso WHERE id_rol = ?', [$role]);
            foreach ($permissions as $permission) {
                query($db, 'INSERT INTO sa_rol_permiso (id_rol, id_permiso) VALUES (?, ?)', [$role, $permission]);
            }
            audit($db, $user, 'UPDATE', 'Usuarios', "Actualizó los permisos del rol #$role.", 'Alta');
            break;
        case 'user':
            requirePermission($user, 'GESTIONAR_USUARIOS');
            if (!$user['administrador']) {
                throw new AccessDenied('Solo la cuenta administradora puede administrar cuentas.', 403);
            }
            $target = isset($data['id']) ? id($data['id']) : null;
            $name = field($data, 'nombre', 100);
            $username = field($data, 'nombre_usuario', 50);
            if (!preg_match('/^[a-zA-Z0-9._-]+$/D', $username)) {
                reject(422, 'El nombre de usuario admite letras, números, puntos, guiones y guiones bajos.');
            }
            $email = field($data, 'correo', 150);
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                reject(422, 'Correo inválido.');
            }
            $role = id($data['id_rol'] ?? null);
            $status = option($data, 'estado', ['Activo', 'Inactivo', 'Bloqueado']);
            $secret = password($data, 'password', $target === null);
            if ($target === null) {
                query($db, 'INSERT INTO sa_usuarios (nombre, nombre_usuario, correo, id_rol, estado, contrasena) VALUES (?, ?, ?, ?, ?, ?)',
                    [$name, $username, $email, $role, $status, password_hash($secret, PASSWORD_DEFAULT)]);
                $target = (int)$db->lastInsertId();
                audit($db, $user, 'INSERT', 'Usuarios', "Creó la cuenta #$target.");
            } else {
                $account = query($db, 'SELECT administrador FROM sa_usuarios WHERE id = ? FOR UPDATE', [$target])->fetch();
                if (!$account) {
                    reject(404, 'Cuenta inexistente.');
                }
                if ($account['administrador'] && $status !== 'Activo') {
                    reject(422, 'La cuenta administradora debe permanecer activa.');
                }
                query($db, 'UPDATE sa_usuarios SET nombre = ?, nombre_usuario = ?, correo = ?, id_rol = ?, estado = ? WHERE id = ?',
                    [$name, $username, $email, $role, $status, $target]);
                if ($secret !== '') {
                    query($db, 'UPDATE sa_usuarios SET contrasena = ? WHERE id = ?', [password_hash($secret, PASSWORD_DEFAULT), $target]);
                }
                audit($db, $user, 'UPDATE', 'Usuarios', "Actualizó la cuenta #$target.");
            }
            break;
        case 'delete-user':
            requirePermission($user, 'GESTIONAR_USUARIOS');
            if (!$user['administrador']) {
                throw new AccessDenied('Solo la cuenta administradora puede eliminar cuentas.', 403);
            }
            $target = id($data['id'] ?? null);
            $account = query($db, 'SELECT administrador FROM sa_usuarios WHERE id = ? FOR UPDATE', [$target])->fetch();
            if (!$account) {
                reject(404, 'Cuenta inexistente.');
            }
            if ($account['administrador'] || $target === $user['id']) {
                reject(422, 'La cuenta administradora debe conservarse.');
            }
            query($db, 'DELETE FROM sa_usuarios WHERE id = ?', [$target]);
            audit($db, $user, 'DELETE', 'Usuarios', "Eliminó la cuenta #$target.", 'Alta');
            break;
        case 'alert':
            requirePermission($user, 'GESTIONAR_ALERTAS');
            $target = id($data['id'] ?? null);
            if (!query($db, 'SELECT id_alerta FROM sa_alertas WHERE id_alerta = ? FOR UPDATE', [$target])->fetchColumn()) {
                reject(404, 'Alerta inexistente.');
            }
            $status = option($data, 'estado', ['Pendiente', 'En Revisión', 'Resuelta']);
            query($db, 'UPDATE sa_alertas SET estado = ?, observacion = ? WHERE id_alerta = ?',
                [$status, field($data, 'observacion', 500, false), $target]);
            audit($db, $user, 'UPDATE', 'Alertas', "Cambió el estado de la alerta #$target a $status.");
            break;
        case 'review-alerts':
            requirePermission($user, 'GESTIONAR_ALERTAS');
            $changed = $db->exec("UPDATE sa_alertas SET estado = 'En Revisión' WHERE estado = 'Pendiente'");
            if ($changed) {
                audit($db, $user, 'UPDATE', 'Alertas', "Envió $changed alertas a revisión.");
            }
            break;
        case 'simulate-alert':
            requirePermission($user, 'GESTIONAR_ALERTAS');
            query($db, 'INSERT INTO sa_alertas (tipo_regla, severidad, usuario, direccion_ip, descripcion) VALUES (?, ?, ?, ?, ?)',
                ['Acceso No Autorizado a Ruta', 'Alta', $user['correo'], $_SERVER['REMOTE_ADDR'], 'Alerta de prueba generada desde el panel.']);
            $newId = (int)$db->lastInsertId();
            audit($db, $user, 'INSERT', 'Alertas', "Generó la alerta de prueba #$newId.", 'Media');
            return ['id' => $newId];
        case 'report':
            requirePermission($user, 'CREAR_REPORTES');
            requirePermission($user, 'VER_REPORTES');
            requirePermission($user, 'VER_BITACORA');
            $selected = ids($data);
            if (!$selected) {
                reject(422, 'Selecciona al menos una actividad.');
            }
            query($db, 'INSERT INTO sa_reportes (nombre_reporte, tipo_reporte, observaciones) VALUES (?, ?, ?)',
                [field($data, 'nombre', 150), option($data, 'tipo', ['Seguridad', 'Actividad', 'Alertas']), field($data, 'observaciones', 500, false)]);
            $report = (int)$db->lastInsertId();
            $notes = $data['notas_actividad'] ?? [];
            if (!is_array($notes)) {
                reject(422, 'Observaciones de actividad inválidas.');
            }
            foreach ($selected as $activity) {
                $note = field($notes, (string)$activity, 500, false);
                query($db, 'INSERT INTO sa_reporte_actividad (id_reporte, id_actividad, observaciones) VALUES (?, ?, ?)',
                    [$report, $activity, $note === '' ? null : $note]);
            }
            audit($db, $user, 'INSERT', 'Reportes', "Generó el reporte #$report.");
            break;
        default:
            reject(404, 'Operación desconocida.');
    }
    return ['ok' => true];
}

try {
    $method = $_SERVER['REQUEST_METHOD'];
    $action = $_GET['action'] ?? 'session';
    if (!is_string($action) || !in_array($method, ['GET', 'POST'], true)) {
        reject(405, 'Solicitud inválida.');
    }
    $data = [];
    if ($method === 'POST') {
        if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
            reject(415, 'Se requiere JSON.');
        }
        $raw = file_get_contents('php://input', false, null, 0, 65537);
        if (strlen($raw) > 65536) {
            reject(413, 'Solicitud demasiado grande.');
        }
        $data = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        if (!is_array($data)) {
            reject(400, 'Solicitud inválida.');
        }
    }
    $db = connect();
    if ($method === 'POST' && $action === 'login') {
        $identifier = field($data, isset($data['identificador']) ? 'identificador' : 'correo', 150);
        $secret = $data['password'] ?? null;
        if (!is_string($secret) || strlen($secret) > 72 || str_contains($secret, "\0")) {
            reject(422, 'Credenciales inválidas.');
        }
        $failures = (int)query($db, "SELECT COUNT(*) FROM sa_bitacora WHERE tipo_accion = 'LOGIN_FAILED' AND direccion_ip = ? AND fecha_hora >= NOW() - INTERVAL 15 MINUTE", [$_SERVER['REMOTE_ADDR']])->fetchColumn();
        if ($failures >= 30) {
            reject(429, 'Demasiados intentos. Intenta de nuevo en 15 minutos.');
        }
        $column = str_contains($identifier, '@') ? 'correo' : 'nombre_usuario';
        $account = query($db, "SELECT id, nombre, correo, contrasena, estado FROM sa_usuarios WHERE $column = ?", [$identifier])->fetch();
        $hash = $account['contrasena'] ?? '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';
        if (!password_verify($secret, $hash) || !$account || $account['estado'] !== 'Activo') {
            $db->beginTransaction();
            audit($db, $account ?: ['correo' => $identifier, 'nombre' => 'Cuenta desconocida'], 'LOGIN_FAILED', 'Autenticación', 'Intento de inicio de sesión rechazado.', 'Media');
            if (($failures + 1) % 3 === 0) {
                query($db, 'INSERT INTO sa_alertas (tipo_regla, severidad, usuario, direccion_ip, descripcion) VALUES (?, ?, ?, ?, ?)',
                    ['Intentos Fallidos de Login', 'Alta', $account['correo'] ?? $identifier, $_SERVER['REMOTE_ADDR'], 'Se detectaron varios intentos fallidos desde la misma IP.']);
            }
            $db->commit();
            reject(401, 'Credenciales inválidas.');
        }
        $db->beginTransaction();
        query($db, 'UPDATE sa_usuarios SET ultimo_acceso = NOW() WHERE id = ?', [$account['id']]);
        audit($db, $account, 'LOGIN', 'Autenticación', 'Inicio de sesión exitoso.');
        $db->commit();
        session_regenerate_id(true);
        $_SESSION = ['user' => $account['id'], 'csrf' => bin2hex(random_bytes(32))];
        respond(['ok' => true]);
    }

    $user = query($db, "SELECT u.id, u.nombre, u.nombre_usuario, u.correo, u.id_rol, u.administrador, r.nombre_rol
        FROM sa_usuarios u JOIN sa_roles r USING (id_rol) WHERE u.id = ? AND u.estado = 'Activo'", [$_SESSION['user'] ?? 0])->fetch();
    if (!$user) {
        throw new AccessDenied('Inicia sesión para continuar.', 401);
    }
    $user['permisos'] = query($db, 'SELECT p.nombre_permiso FROM sa_permisos p JOIN sa_rol_permiso rp USING (id_permiso) WHERE rp.id_rol = ?', [$user['id_rol']])->fetchAll(PDO::FETCH_COLUMN);
    $user['csrf'] = $_SESSION['csrf'];

    if ($method === 'GET') {
        $result = readResource($db, $user, $action);
        $module = moduleFor($action);
        if ($module !== null) {
            audit($db, $user, 'READ', $module, "Consultó $module ($action).");
        }
        respond($result);
    }
    if (!hash_equals($user['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
        reject(403, 'Solicitud de sesión inválida.');
    }
    if ($action === 'logout') {
        audit($db, $user, 'LOGOUT', 'Autenticación', 'Cierre de sesión.');
        $_SESSION = [];
        session_regenerate_id(true);
        respond(['ok' => true]);
    }

    $db->beginTransaction();
    $result = mutate($db, $user, $action, $data);
    $db->commit();
    respond($result);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    if ($error instanceof AccessDenied && isset($db)) {
        try {
            recordDeniedAccess($db, $user ?: null, $action);
        } catch (Throwable $auditError) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            error_log((string)$auditError);
        }
    }
    [$status, $message] = match (true) {
        $error instanceof ApiError || $error instanceof AccessDenied => [$error->getCode(), $error->getMessage()],
        $error instanceof JsonException => [400, 'JSON inválido.'],
        $error instanceof PDOException && ($error->errorInfo[1] ?? 0) === 1062 => [409, 'Ese nombre o correo ya existe.'],
        $error instanceof PDOException && ($error->errorInfo[1] ?? 0) === 1452 => [422, 'La selección contiene un registro inexistente.'],
        default => [500, 'SecureAudit no pudo completar la operación.'],
    };
    if ($status === 500) {
        error_log((string)$error);
    }
    http_response_code($status);
    respond(['error' => $message]);
}
