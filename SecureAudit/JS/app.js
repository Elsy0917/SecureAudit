// =========================================================================
// 1. ESTADO INICIAL Y PERSISTENCIA (localStorage / sessionStorage)
// =========================================================================

const DEFAULT_USERS = [
    { id: 1, name: "Administrador SOC", email: "admin@secureaudit.com", password: "admin123", role: "Administrador", status: "Activo", lastAccess: "2026-11-21 16:30" },
    { id: 2, name: "Carlos Mendoza", email: "auditor@secureaudit.com", password: "audit123", role: "Auditor", status: "Activo", lastAccess: "2026-11-21 15:10" },
    { id: 3, name: "Laura Gómez", email: "usuario@secureaudit.com", password: "user123", role: "Usuario Regular", status: "Activo", lastAccess: "2026-11-21 14:45" },
    { id: 4, name: "Roberto Díaz", email: "rdiaz@secureaudit.com", password: "user123", role: "Usuario Regular", status: "Inactivo", lastAccess: "2026-11-18 09:20" },
    { id: 5, name: "Sofía Herrera", email: "sherrera@secureaudit.com", password: "audit123", role: "Auditor", status: "Bloqueado", lastAccess: "2026-11-15 11:05" }
];

const DEFAULT_LOGS = [
    { id: 101, timestamp: "2026-11-21 16:30:12", user: "Administrador SOC", role: "Administrador", action: "Inicio de sesión exitoso", module: "Autenticación", severity: "Baja", ip: "192.168.1.10" },
    { id: 102, timestamp: "2026-11-21 16:12:45", user: "Carlos Mendoza", role: "Auditor", action: "Consulta de registros de auditoría", module: "Auditoría", severity: "Baja", ip: "192.168.1.24" },
    { id: 103, timestamp: "2026-11-21 15:50:03", user: "Desconocido", role: "N/A", action: "Intento fallido de autenticación (3x)", module: "Autenticación", severity: "Crítica", ip: "185.220.101.4" },
    { id: 104, timestamp: "2026-11-21 15:20:30", user: "Administrador SOC", role: "Administrador", action: "Modificación de permisos de usuario", module: "Gestión Usuarios", severity: "Alta", ip: "192.168.1.10" },
    { id: 105, timestamp: "2026-11-21 14:45:19", user: "Laura Gómez", role: "Usuario Regular", action: "Actualización de perfil", module: "Sistema", severity: "Media", ip: "192.168.1.33" }
];

const DEFAULT_ALERTS = [
    { id: "ALT-001", type: "Fuerza Bruta", description: "Múltiples intentos fallidos desde IP externa", ip: "185.220.101.4", risk: "Crítica", status: "Activa" },
    { id: "ALT-002", type: "Cambio de Privilegios", description: "Asignación de rol Administrador", ip: "192.168.1.10", risk: "Alta", status: "Revisada" }
];

function getUsers() {
    const stored = localStorage.getItem("sa_users");
    if (!stored) {
        localStorage.setItem("sa_users", JSON.stringify(DEFAULT_USERS));
        return [...DEFAULT_USERS];
    }
    return JSON.parse(stored);
}

function saveUsersList(users) {
    localStorage.setItem("sa_users", JSON.stringify(users));
}

function getAuditLogs() {
    const stored = localStorage.getItem("sa_logs");
    if (!stored) {
        localStorage.setItem("sa_logs", JSON.stringify(DEFAULT_LOGS));
        return [...DEFAULT_LOGS];
    }
    return JSON.parse(stored);
}

function addAuditLog(user, role, action, module, severity, ip = "192.168.1.15") {
    const logs = getAuditLogs();
    const now = new Date();
    const timestamp = now.toISOString().replace("T", " ").substring(0, 19);
    logs.unshift({
        id: Date.now(),
        timestamp,
        user,
        role,
        action,
        module,
        severity,
        ip
    });
    localStorage.setItem("sa_logs", JSON.stringify(logs));
}

function getAlerts() {
    const stored = localStorage.getItem("sa_alerts");
    if (!stored) {
        localStorage.setItem("sa_alerts", JSON.stringify(DEFAULT_ALERTS));
        return [...DEFAULT_ALERTS];
    }
    return JSON.parse(stored);
}

function getCurrentUser() {
    const data = sessionStorage.getItem("sa_current_user");
    return data ? JSON.parse(data) : null;
}

function setCurrentUser(user) {
    sessionStorage.setItem("sa_current_user", JSON.stringify(user));
}

// =========================================================================
// 2. INICIALIZACIÓN POR PÁGINA
// =========================================================================

document.addEventListener("DOMContentLoaded", () => {
    const isLoginPage = !!document.getElementById("view-login");
    const isRegisterPage = !!document.getElementById("view-register");
    const isDashboardPage = !!document.getElementById("chart-events-type");
    const isUsersPage = !!document.getElementById("table-users-body");

    const currentUser = getCurrentUser();

    // Protección de rutas privadas
    if ((isDashboardPage || isUsersPage) && !currentUser) {
        window.location.href = "index.html";
        return;
    }

    // Si ya hay sesión activa y entra al login, redirigir al dashboard
    if (isLoginPage && currentUser) {
        window.location.href = "dashboard.html";
        return;
    }

    // Cargar cabecera y sidebar común en vistas privadas
    if (currentUser && (isDashboardPage || isUsersPage)) {
        initUserHeader(currentUser);
        renderNotifications();
    }

    if (isDashboardPage) {
        renderDashboardMetrics();
        renderDashboardCharts();
        renderDashboardRecentTable();
    }

    if (isUsersPage) {
        applyRolePermissions(currentUser.role);
        renderUsersTable();
    }
});

// =========================================================================
// 3. LOGIN Y REGISTRO (index.html / registro.html)
// =========================================================================

function fillQuickLogin(email, password) {
    const emailInput = document.getElementById("login-email");
    const passInput = document.getElementById("login-password");
    if (emailInput && passInput) {
        emailInput.value = email;
        passInput.value = password;
    }
}

function handleLogin(event) {
    event.preventDefault();
    const email = document.getElementById("login-email").value.trim().toLowerCase();
    const password = document.getElementById("login-password").value;
    const errorAlert = document.getElementById("login-error-alert");
    const errorMsg = document.getElementById("login-error-msg");

    const users = getUsers();
    const foundUser = users.find(u => u.email.toLowerCase() === email && u.password === password);

    if (!foundUser) {
        errorMsg.textContent = "Correo o contraseña incorrectos.";
        errorAlert.classList.remove("d-none");
        addAuditLog(email || "Desconocido", "N/A", "Intento de inicio de sesión fallido", "Autenticación", "Media");
        return;
    }

    if (foundUser.status !== "Activo") {
        errorMsg.textContent = `Acceso denegado. Estado de la cuenta: ${foundUser.status}.`;
        errorAlert.classList.remove("d-none");
        addAuditLog(foundUser.name, foundUser.role, `Intento de acceso con cuenta ${foundUser.status}`, "Autenticación", "Alta");
        return;
    }

    // Actualizar último acceso
    foundUser.lastAccess = new Date().toISOString().replace("T", " ").substring(0, 16);
    saveUsersList(users);

    setCurrentUser(foundUser);
    addAuditLog(foundUser.name, foundUser.role, "Inicio de sesión exitoso", "Autenticación", "Baja");

    window.location.href = "dashboard.html";
}

function simulateFailedLogin() {
    const errorAlert = document.getElementById("login-error-alert");
    const errorMsg = document.getElementById("login-error-msg");

    addAuditLog("atacante@externo.net", "N/A", "Múltiples intentos fallidos de acceso (Simulación)", "Autenticación", "Crítica", "185.220.101.99");

    const alerts = getAlerts();
    alerts.unshift({
        id: "ALT-" + String(alerts.length + 1).padStart(3, "0"),
        type: "Intrusión Detectada",
        description: "Simulación de ataque de fuerza bruta en login",
        ip: "185.220.101.99",
        risk: "Crítica",
        status: "Activa"
    });
    localStorage.setItem("sa_alerts", JSON.stringify(alerts));

    if (errorAlert && errorMsg) {
        errorMsg.textContent = "Alerta generada: Se registró un intento anómalo en la bitácora.";
        errorAlert.classList.remove("d-none");
    }
}

function handleRegister(event) {
    event.preventDefault();

    const name = document.getElementById("reg-name").value.trim();
    const email = document.getElementById("reg-email").value.trim().toLowerCase();
    const role = document.getElementById("reg-role").value;
    const password = document.getElementById("reg-password").value;
    const confirmPassword = document.getElementById("reg-confirm-password").value;

    const errorAlert = document.getElementById("reg-error-alert");
    const errorMsg = document.getElementById("reg-error-msg");
    const successAlert = document.getElementById("reg-success-alert");

    errorAlert.classList.add("d-none");
    successAlert.classList.add("d-none");

    if (password !== confirmPassword) {
        errorMsg.textContent = "Las contraseñas no coinciden.";
        errorAlert.classList.remove("d-none");
        return;
    }

    const users = getUsers();
    if (users.some(u => u.email.toLowerCase() === email)) {
        errorMsg.textContent = "Este correo electrónico ya está registrado.";
        errorAlert.classList.remove("d-none");
        return;
    }

    const newId = users.length > 0 ? Math.max(...users.map(u => u.id)) + 1 : 1;
    const newUser = {
        id: newId,
        name,
        email,
        password,
        role,
        status: "Activo",
        lastAccess: "Nunca"
    };

    users.push(newUser);
    saveUsersList(users);
    addAuditLog(name, role, "Registro de nueva cuenta de usuario", "Gestión Usuarios", "Baja");

    successAlert.classList.remove("d-none");
    document.getElementById("register-form").reset();

    setTimeout(() => {
        window.location.href = "index.html";
    }, 1500);
}

function handleLogout() {
    const user = getCurrentUser();
    if (user) {
        addAuditLog(user.name, user.role, "Cierre de sesión", "Autenticación", "Baja");
    }
    sessionStorage.removeItem("sa_current_user");
    window.location.href = "index.html";
}

// =========================================================================
// 4. NAVEGACIÓN, PERFIL Y NOTIFICACIONES COMUNES
// =========================================================================

function toggleSidebar() {
    const sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.classList.toggle("show");
}

function initUserHeader(user) {
    const avatarEl = document.getElementById("user-avatar");
    const nameEl = document.getElementById("user-display-name");
    const roleEl = document.getElementById("user-display-role");
    const switcherEl = document.getElementById("role-switcher");

    const initials = user.name
        .split(" ")
        .slice(0, 2)
        .map(part => part[0]?.toUpperCase() || "")
        .join("");

    if (avatarEl) avatarEl.textContent = initials || "US";
    if (nameEl) nameEl.textContent = user.name;
    if (roleEl) roleEl.textContent = `Rol: ${user.role}`;
    if (switcherEl) switcherEl.value = user.role;
}

function switchRoleDemo(newRole) {
    const user = getCurrentUser();
    if (!user) return;
    user.role = newRole;
    setCurrentUser(user);
    initUserHeader(user);

    if (document.getElementById("table-users-body")) {
        applyRolePermissions(newRole);
        renderUsersTable();
    }
}

function renderNotifications() {
    const dropdown = document.getElementById("notif-dropdown");
    const badge = document.getElementById("notif-badge");
    if (!dropdown) return;

    const alerts = getAlerts().filter(a => a.status === "Activa");
    if (badge) {
        badge.classList.toggle("d-none", alerts.length === 0);
    }

    if (alerts.length === 0) {
        dropdown.innerHTML = `<li class="text-muted text-center py-2">Sin alertas activas</li>`;
        return;
    }

    dropdown.innerHTML = alerts.slice(0, 5).map(alert => `
        <li class="p-2 border-bottom border-secondary border-opacity-25">
            <div class="d-flex justify-content-between align-items-center">
                <strong class="text-danger">${alert.type}</strong>
                <span class="badge bg-danger">${alert.risk}</span>
            </div>
            <div class="text-light small mt-1">${alert.description}</div>
            <div class="text-muted extra-small" style="font-size: 0.72rem;">IP: ${alert.ip}</div>
        </li>
    `).join("");
}

// =========================================================================
// 5. LÓGICA DEL DASHBOARD (dashboard.html)
// =========================================================================

function renderDashboardMetrics() {
    const logs = getAuditLogs();
    const users = getUsers();
    const alerts = getAlerts();

    const totalEvents = logs.length;
    const criticalAlerts = alerts.filter(a => a.risk === "Crítica" && a.status === "Activa").length
        + logs.filter(l => l.severity === "Crítica").length;
    const activeUsers = users.filter(u => u.status === "Activo").length;
    const todayStr = new Date().toISOString().substring(0, 10);
    const modifiedToday = logs.filter(l => l.timestamp.startsWith(todayStr)).length;

    document.getElementById("metric-total-events").textContent = totalEvents;
    document.getElementById("metric-critical-alerts").textContent = criticalAlerts;
    document.getElementById("metric-active-users").textContent = activeUsers;
    document.getElementById("metric-modified-records").textContent = modifiedToday;
}

function renderDashboardCharts() {
    const logs = getAuditLogs();

    // Conteo por módulo
    const modules = ["Autenticación", "Gestión Usuarios", "Auditoría", "Sistema"];
    const moduleCounts = modules.map(mod => logs.filter(l => l.module === mod).length);

    const ctxBar = document.getElementById("chart-events-type");
    if (ctxBar) {
        new Chart(ctxBar, {
            type: "bar",
            data: {
                labels: modules,
                datasets: [{
                    label: "Cantidad de Eventos",
                    data: moduleCounts,
                    backgroundColor: ["#3b82f6", "#10b981", "#8b5cf6", "#f59e0b"],
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.1)" } },
                    y: { beginAtZero: true, ticks: { color: "#94a3b8", stepSize: 1 }, grid: { color: "rgba(148,163,184,0.1)" } }
                }
            }
        });
    }

    // Conteo por severidad
    const severities = ["Baja", "Media", "Alta", "Crítica"];
    const severityCounts = severities.map(sev => logs.filter(l => l.severity === sev).length);

    const ctxDoughnut = document.getElementById("chart-severity-doughnut");
    if (ctxDoughnut) {
        new Chart(ctxDoughnut, {
            type: "doughnut",
            data: {
                labels: severities,
                datasets: [{
                    data: severityCounts,
                    backgroundColor: ["#3b82f6", "#f59e0b", "#f97316", "#ef4444"],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: "bottom",
                        labels: { color: "#cbd5e1", padding: 14 }
                    }
                }
            }
        });
    }
}

function renderDashboardRecentTable() {
    const tbody = document.getElementById("table-dashboard-recent");
    if (!tbody) return;

    const logs = getAuditLogs().slice(0, 8);
    tbody.innerHTML = logs.map(log => `
        <tr>
            <td class="text-muted small">${log.timestamp}</td>
            <td class="fw-semibold text-white">${log.user}</td>
            <td>${log.action}</td>
            <td><span class="badge bg-secondary bg-opacity-25 text-light">${log.module}</span></td>
            <td>${getSeverityBadge(log.severity)}</td>
            <td class="text-muted small"><code>${log.ip}</code></td>
        </tr>
    `).join("");
}

function getSeverityBadge(severity) {
    const map = {
        "Baja": "bg-info bg-opacity-15 text-info",
        "Media": "bg-warning bg-opacity-15 text-warning",
        "Alta": "bg-orange bg-opacity-25 text-warning",
        "Crítica": "bg-danger bg-opacity-20 text-danger"
    };
    const cls = map[severity] || "bg-secondary text-light";
    return `<span class="badge ${cls}">${severity}</span>`;
}

// =========================================================================
// 6. LÓGICA DE GESTIÓN DE USUARIOS (usuarios.html)
// =========================================================================

let userModalInstance = null;

function applyRolePermissions(role) {
    const btnAdd = document.getElementById("btn-add-user");
    if (btnAdd) {
        btnAdd.classList.toggle("d-none", role !== "Administrador");
    }
}

function renderUsersTable() {
    const tbody = document.getElementById("table-users-body");
    if (!tbody) return;

    const searchVal = (document.getElementById("filter-user-search")?.value || "").toLowerCase();
    const roleVal = document.getElementById("filter-user-role")?.value || "";
    const statusVal = document.getElementById("filter-user-status")?.value || "";

    const currentUser = getCurrentUser();
    const isAdmin = currentUser?.role === "Administrador";

    const filtered = getUsers().filter(u => {
        const matchSearch = u.name.toLowerCase().includes(searchVal) || u.email.toLowerCase().includes(searchVal);
        const matchRole = !roleVal || u.role === roleVal;
        const matchStatus = !statusVal || u.status === statusVal;
        return matchSearch && matchRole && matchStatus;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">No se encontraron usuarios con esos filtros.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(u => {
        const statusBadge =
            u.status === "Activo" ? "bg-success bg-opacity-15 text-success" :
            u.status === "Bloqueado" ? "bg-danger bg-opacity-15 text-danger" :
            "bg-secondary bg-opacity-25 text-secondary";

        const roleBadge =
            u.role === "Administrador" ? "bg-danger bg-opacity-15 text-danger" :
            u.role === "Auditor" ? "bg-warning bg-opacity-15 text-warning" :
            "bg-primary bg-opacity-15 text-primary";

        const actionButtons = isAdmin ? `
            <button class="btn btn-sm btn-outline-primary me-1" onclick="openUserModal(${u.id})" title="Editar">
                <i class="bi bi-pencil-square"></i>
            </button>
            <button class="btn btn-sm btn-outline-danger" onclick="deleteUser(${u.id})" title="Eliminar">
                <i class="bi bi-trash"></i>
            </button>
        ` : `<span class="text-muted small">Solo lectura</span>`;

        return `
            <tr>
                <td class="text-muted">#${u.id}</td>
                <td class="fw-semibold text-white">${u.name}</td>
                <td class="text-muted">${u.email}</td>
                <td><span class="badge ${roleBadge}">${u.role}</span></td>
                <td><span class="badge ${statusBadge}">${u.status}</span></td>
                <td class="text-muted small">${u.lastAccess}</td>
                <td class="text-end">${actionButtons}</td>
            </tr>
        `;
    }).join("");
}

function openUserModal(userId = null) {
    const modalEl = document.getElementById("userModal");
    if (!modalEl) return;

    if (!userModalInstance) {
        userModalInstance = new bootstrap.Modal(modalEl);
    }

    const titleEl = document.getElementById("userModalTitle");
    const idInput = document.getElementById("user-id");
    const nameInput = document.getElementById("user-name");
    const emailInput = document.getElementById("user-email");
    const passInput = document.getElementById("user-password");
    const roleInput = document.getElementById("user-role");
    const statusInput = document.getElementById("user-status");

    if (userId) {
        const user = getUsers().find(u => u.id === userId);
        if (!user) return;
        titleEl.textContent = "Editar Usuario";
        idInput.value = user.id;
        nameInput.value = user.name;
        emailInput.value = user.email;
        passInput.value = "";
        passInput.required = false;
        roleInput.value = user.role;
        statusInput.value = user.status;
    } else {
        titleEl.textContent = "Crear Nuevo Usuario";
        idInput.value = "";
        nameInput.value = "";
        emailInput.value = "";
        passInput.value = "";
        passInput.required = true;
        roleInput.value = "Usuario Regular";
        statusInput.value = "Activo";
    }

    userModalInstance.show();
}

function saveUser(event) {
    event.preventDefault();

    const idVal = document.getElementById("user-id").value;
    const name = document.getElementById("user-name").value.trim();
    const email = document.getElementById("user-email").value.trim().toLowerCase();
    const password = document.getElementById("user-password").value;
    const role = document.getElementById("user-role").value;
    const status = document.getElementById("user-status").value;

    const users = getUsers();
    const currentUser = getCurrentUser();

    if (idVal) {
        const index = users.findIndex(u => u.id === Number(idVal));
        if (index !== -1) {
            users[index].name = name;
            users[index].email = email;
            if (password) users[index].password = password;
            users[index].role = role;
            users[index].status = status;

            addAuditLog(currentUser.name, currentUser.role, `Editó usuario: ${email}`, "Gestión Usuarios", "Media");
        }
    } else {
        if (users.some(u => u.email.toLowerCase() === email)) {
            alert("Ya existe un usuario con ese correo electrónico.");
            return;
        }
        const newId = users.length > 0 ? Math.max(...users.map(u => u.id)) + 1 : 1;
        users.push({
            id: newId,
            name,
            email,
            password: password || "123456",
            role,
            status,
            lastAccess: "Nunca"
        });
        addAuditLog(currentUser.name, currentUser.role, `Creó usuario: ${email} (${role})`, "Gestión Usuarios", "Media");
    }

    saveUsersList(users);
    renderUsersTable();
    if (userModalInstance) userModalInstance.hide();
}

function deleteUser(userId) {
    const currentUser = getCurrentUser();
    if (currentUser && currentUser.id === userId) {
        alert("No puedes eliminar tu propio usuario en sesión.");
        return;
    }

    if (!confirm("¿Estás seguro de eliminar este usuario?")) return;

    let users = getUsers();
    const target = users.find(u => u.id === userId);
    users = users.filter(u => u.id !== userId);
    saveUsersList(users);

    if (target && currentUser) {
        addAuditLog(currentUser.name, currentUser.role, `Eliminó usuario: ${target.email}`, "Gestión Usuarios", "Alta");
    }

    renderUsersTable();
}