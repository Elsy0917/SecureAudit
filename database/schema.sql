CREATE TABLE IF NOT EXISTS sa_roles (
    id_rol INT AUTO_INCREMENT PRIMARY KEY,
    nombre_rol VARCHAR(100) NOT NULL UNIQUE,
    descripcion VARCHAR(255) NOT NULL DEFAULT ''
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sa_permisos (
    id_permiso INT AUTO_INCREMENT PRIMARY KEY,
    nombre_permiso VARCHAR(100) NOT NULL UNIQUE,
    modulo VARCHAR(60) NOT NULL,
    descripcion VARCHAR(255) NOT NULL DEFAULT ''
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sa_rol_permiso (
    id_rol INT NOT NULL,
    id_permiso INT NOT NULL,
    PRIMARY KEY (id_rol, id_permiso),
    FOREIGN KEY (id_rol) REFERENCES sa_roles(id_rol),
    FOREIGN KEY (id_permiso) REFERENCES sa_permisos(id_permiso)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sa_usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    correo VARCHAR(150) NOT NULL UNIQUE,
    contrasena VARCHAR(255) NOT NULL,
    id_rol INT NOT NULL,
    administrador BOOLEAN NOT NULL DEFAULT FALSE,
    estado ENUM('Activo','Inactivo','Bloqueado') NOT NULL DEFAULT 'Activo',
    ultimo_acceso DATETIME DEFAULT NULL,
    FOREIGN KEY (id_rol) REFERENCES sa_roles(id_rol)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sa_bitacora (
    id_actividad INT AUTO_INCREMENT PRIMARY KEY,
    usuario VARCHAR(150) NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    tipo_accion VARCHAR(30) NOT NULL,
    modulo VARCHAR(60) NOT NULL,
    severidad ENUM('Baja','Media','Alta') NOT NULL DEFAULT 'Baja',
    descripcion VARCHAR(500) NOT NULL,
    direccion_ip VARCHAR(45) NOT NULL,
    fecha_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (fecha_hora)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sa_alertas (
    id_alerta INT AUTO_INCREMENT PRIMARY KEY,
    tipo_regla VARCHAR(100) NOT NULL,
    severidad ENUM('Baja','Media','Alta') NOT NULL,
    usuario VARCHAR(150) NOT NULL,
    direccion_ip VARCHAR(45) NOT NULL,
    descripcion VARCHAR(500) NOT NULL,
    estado ENUM('Pendiente','En Revisión','Resuelta') NOT NULL DEFAULT 'Pendiente',
    observacion VARCHAR(500) NOT NULL DEFAULT '',
    fecha_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sa_reportes (
    id_reporte INT AUTO_INCREMENT PRIMARY KEY,
    nombre_reporte VARCHAR(150) NOT NULL,
    tipo_reporte ENUM('Seguridad','Actividad','Alertas') NOT NULL,
    observaciones VARCHAR(500) NOT NULL,
    fecha_generacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sa_reporte_actividad (
    id_reporte INT NOT NULL,
    id_actividad INT NOT NULL,
    PRIMARY KEY (id_reporte, id_actividad),
    FOREIGN KEY (id_reporte) REFERENCES sa_reportes(id_reporte),
    FOREIGN KEY (id_actividad) REFERENCES sa_bitacora(id_actividad)
) ENGINE=InnoDB;
