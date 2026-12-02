# SecureAudit

SecureAudit usa PHP 8.3 con PDO y MySQL de Laragon. El servidor web sirve la carpeta `HTML`. La API y las páginas usan el mismo origen.

## Iniciar en Windows

Inicia MySQL en Laragon y ejecuta estos comandos desde la raíz del proyecto en PowerShell.

```powershell
$php = (Get-ChildItem C:\laragon\bin\php -Filter php.exe -Recurse | Select-Object -First 1).FullName
& $php database/install.php
& $php -S 127.0.0.1:8765 -t HTML
```

Abre [SecureAudit](http://127.0.0.1:8765/). La primera instalación crea la cuenta `admin@secureaudit.com` y muestra su contraseña inicial en la consola. Puedes cambiarla desde el menú del sitio. También puedes proporcionar un correo como argumento de `install.php` y una contraseña mediante la variable `SECUREAUDIT_ADMIN_PASSWORD` antes de la primera instalación.

Por defecto, PHP se conecta a `secureaudit` en `127.0.0.1:3306` con el usuario local `root` de Laragon y contraseña vacía. Para usar otra configuración, establece `SECUREAUDIT_DB_HOST`, `SECUREAUDIT_DB_PORT`, `SECUREAUDIT_DB_NAME`, `SECUREAUDIT_DB_USER` y `SECUREAUDIT_DB_PASSWORD` antes de ejecutar los comandos.

El instalador crea las tablas `sa_*` dentro de la base existente. Las tablas `usuario`, `rol` y `permisos` se conservan. Los cambios en los módulos y los registros de autenticación se guardan en MySQL.
