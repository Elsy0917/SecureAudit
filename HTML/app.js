const byId = id => document.getElementById(id);
const value = id => byId(id).value;
let accounts = [];
let charts = [];

function loginError(message) {
    byId('login-error-msg').textContent = message;
    byId('login-error-alert').classList.remove('d-none');
}

function fillQuickLogin(email) {
    byId('login-email').value = email;
    byId('login-password').value = '';
    byId('login-password').focus();
}

function simulateFailedLogin() {
    loginError('Simulación: credenciales inválidas.');
}

async function handleLogin(event) {
    event.preventDefault();
    const button = event.submitter;
    if (button) button.disabled = true;
    byId('login-error-alert').classList.add('d-none');
    try {
        await api('login', { identificador: value('login-email'), password: value('login-password') });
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
        link.classList.toggle('active', link.dataset.dashboardTab === (name === 'roles' ? 'users' : name));
    });
    byId('page-title').textContent = {
        dashboard: 'Dashboard Operativo',
        users: 'Usuarios y Permisos',
        'audit-logs': 'Bitácora de Auditoría',
        alerts: 'Alertas de Seguridad',
        reports: 'Reportes',
        roles: 'Roles y Permisos',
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
        options: {
            responsive: true,
            maintainAspectRatio: type !== 'doughnut',
            plugins: { legend: { display: type !== 'bar', labels: { boxWidth: 12 } } },
        },
    }));
}

async function renderDashboard() {
    const { actividades, alertas, usuarios_activos, severidad_propia } = await api('dashboard');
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
        link.href = '#alerts';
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
    const severityCard = byId('card-event-severity');
    const showSeverity = severidad_propia !== null || can('VER_BITACORA');
    severityCard.hidden = !showSeverity;
    severityCard.classList.toggle('d-none', !showSeverity);
    if (showSeverity) {
        const levels = ['Baja', 'Media', 'Alta'];
        const counts = levels.map(level => severidad_propia === null
            ? actividades.filter(event => event.severidad === level).length
            : Number(severidad_propia[level] ?? 0));
        chart('chart-severity-doughnut', 'doughnut', levels, counts, ['#39b98a', '#eab74d', '#ed6570']);
    }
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
        const actions = document.createElement('div');
        actions.className = 'd-flex gap-2 justify-content-end';
        actions.append(edit);
        if (currentSession.administrador && !account.administrador) {
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'btn btn-outline-danger btn-sm';
            remove.textContent = 'Eliminar';
            remove.addEventListener('click', request(async () => {
                if (!window.confirm('¿Eliminar la cuenta de ' + account.nombre + '?')) return;
                await api('delete-user', { id: account.id });
                await showUsers();
            }));
            actions.append(remove);
        }
        return [account.id, account.nombre, account.correo, account.nombre_rol, account.estado, account.ultimo_acceso, actions];
    }));
    byId('btn-add-user').hidden = !currentSession.administrador;
}

function openUserModal(id) {
    const account = accounts.find(user => user.id === id);
    byId('user-form').reset();
    byId('user-id').value = account?.id ?? '';
    byId('user-name').value = account?.nombre ?? '';
    byId('user-email').value = account?.correo ?? '';
    byId('user-username').value = account?.nombre_usuario ?? '';
    byId('user-status').value = account?.estado ?? 'Activo';
    if (account) byId('user-role').value = account.id_rol;
    byId('user-password').required = !account;
    byId('userModalTitle').textContent = account ? 'Editar usuario' : 'Crear usuario';
    bootstrap.Modal.getOrCreateInstance(byId('userModal')).show();
}

const saveUser = request(async () => {
    const payload = {
        nombre: value('user-name'), nombre_usuario: value('user-username'), correo: value('user-email'), id_rol: Number(value('user-role')),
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

const modules = new Set(['audit-logs', 'alerts', 'reports', 'roles']);
let navigation = 0;

async function openTab() {
    if (!currentSession) return;
    const turn = ++navigation;
    const requested = location.hash.slice(1);
    const tab = requested === 'users' || modules.has(requested) ? requested : 'dashboard';
    const view = byId('module-view');
    view.replaceChildren();
    view.classList.toggle('d-none', !modules.has(tab));
    document.getElementById('api-error')?.remove();
    setTab(tab);

    try {
        if (tab === 'dashboard') {
            await renderDashboard();
        } else if (tab === 'users') {
            await showUsers();
        } else {
            const root = document.createElement('div');
            const url = 'modulos/' + tab;
            const [response, { mount }] = await Promise.all([fetch(url + '.html'), import('./' + url + '.js')]);
            if (!response.ok) throw new Error('No se pudo abrir el módulo.');
            root.innerHTML = await response.text();
            if (turn !== navigation) return;
            view.append(root);
            await mount(root);
        }
    } catch (error) {
        if (turn !== navigation) return;
        view.replaceChildren();
        errorMessage(error);
    }
}

window.addEventListener('hashchange', openTab);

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
    document.querySelector('.sidebar-link[data-dashboard-tab="reports"]').classList.toggle('d-none', !can('VER_REPORTES') || !can('VER_BITACORA'));
    if (!can('VER_ALERTAS')) byId('notification-menu').classList.add('d-none');
    await openTab();
}

startDashboard(true);
