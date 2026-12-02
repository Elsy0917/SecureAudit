const byId = id => document.getElementById(id);
const value = id => byId(id).value;
let accounts = [];
let charts = [];
let auditEvents = [];

function loginError(message) {
    byId('login-error-msg').textContent = message;
    byId('login-error-alert').classList.remove('d-none');
}

function fillQuickLogin(email) {
    byId('login-email').value = email;
    byId('login-password').value = '';
    byId('login-password').focus();
}

async function simulateFailedLogin() {
    if (!currentSession) {
        loginError('Simulación: credenciales inválidas.');
        return;
    }
    await request(async () => {
        await api('simulate-alert', {});
        await showAlerts();
    })();
}

async function handleLogin(event) {
    event.preventDefault();
    const button = event.submitter;
    if (button) button.disabled = true;
    byId('login-error-alert').classList.add('d-none');
    try {
        await api('login', { correo: value('login-email'), password: value('login-password') });
        byId('login-form').reset();
        await startDashboard();
    } catch (error) {
        loginError(error.message);
    } finally {
        if (button) button.disabled = false;
    }
}

async function handleLogout() {
    await request(async () => {
        await api('logout', {});
        location.replace('index.html');
    })();
}

function toggleSidebar() {
    byId('sidebar').classList.toggle('show');
}

function setTab(name) {
    document.querySelectorAll('.tab-content-view').forEach(tab => {
        tab.classList.toggle('d-none', tab.id !== 'tab-' + name);
    });
    document.querySelectorAll('.sidebar-link[data-dashboard-tab]').forEach(link => {
        link.classList.toggle('active', link.dataset.dashboardTab === name);
    });
    byId('page-title').textContent = {
        dashboard: 'Dashboard Operativo',
        users: 'Usuarios y Permisos',
        'audit-logs': 'Bitácora de Auditoría',
        alerts: 'Alertas de Seguridad',
        reports: 'Reportes',
    }[name];
    byId('sidebar').classList.remove('show');
}

function renderRows(id, rows) {
    const body = byId(id);
    body.replaceChildren();
    for (const values of rows) {
        const row = body.insertRow();
        for (const item of values) {
            const cell = row.insertCell();
            if (item instanceof HTMLElement) cell.append(item);
            else cell.textContent = item ?? '—';
        }
    }
}

function chart(id, type, labels, values, colors) {
    if (!window.Chart) return;
    charts.push(new Chart(byId(id), {
        type,
        data: { labels, datasets: [{ data: values, backgroundColor: colors }] },
        options: { responsive: true, plugins: { legend: { display: type !== 'bar' } } },
    }));
}

async function renderDashboard() {
    const { actividades, alertas, usuarios_activos } = await api('dashboard');
    const pending = alertas.filter(alert => alert.estado !== 'Resuelta');
    const critical = pending.filter(alert => alert.severidad === 'Alta');
    byId('metric-total-events').textContent = can('VER_BITACORA') ? actividades.length : '—';
    byId('metric-critical-alerts').textContent = can('VER_ALERTAS') ? critical.length : '—';
    byId('metric-active-users').textContent = usuarios_activos ?? '—';
    byId('metric-modified-records').textContent = can('VER_BITACORA')
        ? actividades.filter(event => ['INSERT', 'UPDATE', 'DELETE'].includes(event.tipo_accion)).length : '—';
    byId('sidebar-alert-count').textContent = pending.length;
    byId('notif-badge').classList.toggle('d-none', !pending.length);
    const notifications = byId('notif-dropdown');
    notifications.replaceChildren();
    for (const alert of pending.slice(0, 5)) {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.className = 'dropdown-item text-wrap';
        link.href = 'alertas_Seguridad.html';
        link.textContent = alert.tipo_regla;
        item.append(link);
        notifications.append(item);
    }
    if (!pending.length) {
        const item = document.createElement('li');
        item.textContent = 'Sin alertas pendientes';
        notifications.append(item);
    }
    renderRows('table-dashboard-recent', actividades.slice(0, 10).map(event => [
        event.fecha_hora, event.usuario, event.tipo_accion, event.modulo, event.severidad, event.direccion_ip,
    ]));
    charts.forEach(item => item.destroy());
    charts = [];
    const actions = [...new Set(actividades.map(event => event.tipo_accion))];
    chart('chart-events-type', 'bar', actions, actions.map(action => actividades.filter(event => event.tipo_accion === action).length), '#5c9bff');
    const levels = ['Baja', 'Media', 'Alta'];
    chart('chart-severity-doughnut', 'doughnut', levels, levels.map(level => actividades.filter(event => event.severidad === level).length), ['#39b98a', '#eab74d', '#ed6570']);
}

async function showUsers() {
    const result = await api('users');
    accounts = result.usuarios;
    const select = byId('user-role');
    select.replaceChildren(...result.roles.map(role => new Option(role.nombre_rol, role.id_rol)));
    renderRows('table-users-body', accounts.map(account => {
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Editar';
        edit.className = 'btn btn-outline-light btn-sm';
        edit.hidden = !currentSession.administrador;
        edit.addEventListener('click', () => openUserModal(account.id));
        return [account.id, account.nombre, account.correo, account.nombre_rol, account.estado, account.ultimo_acceso, edit];
    }));
    byId('btn-add-user').hidden = !currentSession.administrador;
    setTab('users');
}

function openUserModal(id) {
    const account = accounts.find(user => user.id === id);
    byId('user-form').reset();
    byId('user-id').value = account?.id ?? '';
    byId('user-name').value = account?.nombre ?? '';
    byId('user-email').value = account?.correo ?? '';
    byId('user-status').value = account?.estado ?? 'Activo';
    if (account) byId('user-role').value = account.id_rol;
    byId('user-password').required = !account;
    byId('userModalTitle').textContent = account ? 'Editar usuario' : 'Crear usuario';
    bootstrap.Modal.getOrCreateInstance(byId('userModal')).show();
}

const saveUser = request(async () => {
    const payload = {
        nombre: value('user-name'), correo: value('user-email'), id_rol: Number(value('user-role')),
        estado: value('user-status'), password: value('user-password'),
    };
    if (value('user-id')) payload.id = Number(value('user-id'));
    await api('user', payload);
    bootstrap.Modal.getInstance(byId('userModal')).hide();
    await showUsers();
});

byId('password-form').addEventListener('submit', request(async event => {
    await api('password', { actual: value('current-password'), password: value('new-password') });
    event.target.reset();
    bootstrap.Modal.getInstance(byId('passwordModal')).hide();
    byId('password-feedback').classList.remove('d-none');
}));

function auditRows() {
    const search = value('filter-audit-search').trim().toLowerCase();
    const role = value('filter-audit-role');
    const level = value('filter-audit-severity');
    return auditEvents.filter(event =>
        (!role || event.nombre_rol === role) &&
        (!level || event.severidad === (level === 'Crítica' ? 'Alta' : level)) &&
        (!search || [event.usuario, event.tipo_accion, event.descripcion].some(text => text.toLowerCase().includes(search)))
    ).map(event => [
        event.fecha_hora, event.usuario, event.nombre_rol, event.tipo_accion,
        event.modulo, event.severidad, event.direccion_ip,
    ]);
}

function renderAuditLogs() {
    renderRows('table-audit-body', auditRows());
}

function clearFilters() {
    for (const id of ['filter-audit-search', 'filter-audit-role', 'filter-audit-severity']) byId(id).value = '';
    renderAuditLogs();
}

function exportAuditCSV() {
    downloadCsv('bitacora_secureaudit.csv', [
        ['Fecha y hora', 'Usuario', 'Rol', 'Acción', 'Módulo', 'Severidad', 'IP'], ...auditRows(),
    ]);
}

async function showAudit() {
    auditEvents = await api('activity');
    const roles = new Set(auditEvents.map(event => event.nombre_rol).filter(Boolean));
    byId('filter-audit-role').replaceChildren(new Option('Todos los Roles', ''), ...Array.from(roles, role => new Option(role, role)));
    renderAuditLogs();
    setTab('audit-logs');
}

async function showAlerts() {
    const alerts = await api('alerts');
    renderRows('table-alerts-body', alerts.map(alert => {
        let action;
        if (can('GESTIONAR_ALERTAS') && alert.estado !== 'Resuelta') {
            action = document.createElement('button');
            action.type = 'button';
            action.className = 'btn btn-outline-success btn-sm';
            action.textContent = 'Resolver';
            action.addEventListener('click', request(async () => {
                await api('alert', { id: alert.id_alerta, estado: 'Resuelta', observacion: alert.observacion });
                await showAlerts();
            }));
        }
        return [alert.id_alerta, alert.tipo_regla, alert.descripcion, alert.direccion_ip, alert.severidad, alert.estado, action];
    }));
    setTab('alerts');
}

const generateReport = request(async () => {
    const { actividades } = await api('reports');
    const days = { today: 0, week: 6, month: 29 }[value('report-range')];
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo' }).format(new Date());
    const start = new Date(today + 'T00:00:00Z');
    start.setUTCDate(start.getUTCDate() - days);
    const from = start.toISOString().slice(0, 10);
    const module = value('report-module');
    const level = value('report-severity');
    const risk = ['Baja', 'Media', 'Alta'];
    const matching = actividades.filter(event =>
        event.fecha_hora.slice(0, 10) >= from &&
        (module === 'ALL' || module === event.modulo) &&
        risk.indexOf(event.severidad) >= risk.indexOf(level)
    );
    byId('report-date-str').textContent = 'Generado el: ' + today;
    byId('report-kpis').textContent = matching.length + ' eventos coincidentes';
    renderRows('report-table-body', matching.map(event => [event.fecha_hora, event.usuario, event.tipo_accion, event.severidad]));
});

const tabs = {
    dashboard: async () => {
        setTab('dashboard');
        await renderDashboard();
    },
    users: showUsers,
    'audit-logs': showAudit,
    alerts: showAlerts,
    reports: async () => setTab('reports'),
};
document.querySelectorAll('[data-dashboard-tab]').forEach(link => {
    link.addEventListener('click', request(tabs[link.dataset.dashboardTab]));
});

async function startDashboard(initial = false) {
    let account;
    try {
        account = await session();
    } catch (error) {
        if (!initial || error.message !== 'Inicia sesión para continuar.') loginError(error.message);
        return;
    }
    byId('view-login').classList.add('d-none');
    byId('app-wrapper').classList.remove('d-none');
    byId('user-avatar').textContent = account.nombre.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    byId('user-display-name').textContent = account.nombre;
    byId('user-display-role').textContent = account.nombre_rol;
    byId('role-switcher').replaceChildren(new Option(account.nombre_rol));
    document.querySelectorAll('[data-permission]').forEach(item => {
        item.hidden = !can(item.dataset.permission);
        item.classList.toggle('d-none', item.hidden);
    });
    byId('link-audit-from-dashboard').classList.toggle('d-none', !can('VER_BITACORA'));
    document.querySelector('#tab-alerts button[onclick="simulateFailedLogin()"]').hidden = !can('GESTIONAR_ALERTAS');
    document.querySelector('.sidebar-link[data-dashboard-tab="reports"]').classList.toggle('d-none', !can('VER_REPORTES') || !can('VER_BITACORA'));
    if (!can('VER_ALERTAS')) byId('notification-menu').classList.add('d-none');
    try {
        await renderDashboard();
    } catch (error) {
        errorMessage(error);
    }
}

startDashboard(true);
