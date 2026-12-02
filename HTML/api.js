async function api(action, data) {
    const options = data === undefined ? {} : {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': currentSession?.csrf ?? '' },
        body: JSON.stringify(data),
    };
    const response = await fetch('api/index.php?action=' + encodeURIComponent(action), options);
    const result = await response.json();
    if (!response.ok) {
        if (response.status === 401 && action !== 'login' && !document.getElementById('login-form')) {
            location.replace('index.html');
        }
        throw new Error(result.error || 'No se pudo completar la solicitud.');
    }
    return result;
}

let currentSession;

async function session() {
    currentSession = await api('session');
    return currentSession;
}

function can(permission) {
    return Boolean(currentSession?.administrador || currentSession?.permisos.includes(permission));
}

function escapeHtml(value) {
    const node = document.createElement('div');
    node.textContent = value ?? '';
    return node.innerHTML;
}

function errorMessage(error) {
    let notice = document.getElementById('api-error');
    if (!notice) {
        notice = document.createElement('div');
        notice.id = 'api-error';
        notice.className = 'alert alert-danger mx-3 mt-3';
        notice.setAttribute('role', 'alert');
    }
    const container = document.querySelector('.modal.show .modal-body')
        || document.getElementById('main-content') || document.querySelector('main') || document.body;
    container.prepend(notice);
    notice.textContent = error.message;
}

function request(handler) {
    return async function (event) {
        event?.preventDefault();
        const target = event?.submitter || event?.currentTarget;
        if (target instanceof HTMLButtonElement) target.disabled = true;
        document.getElementById('api-error')?.remove();
        try {
            await handler(event);
        } catch (error) {
            errorMessage(error);
        } finally {
            if (target instanceof HTMLButtonElement) target.disabled = false;
        }
    };
}

function downloadCsv(filename, rows) {
    const csv = rows.map(row => row.map(value => {
        let cell = String(value ?? '');
        if (/^\s*[=+\-@]|^[\t\r\n]/.test(cell)) cell = "'" + cell;
        return '"' + cell.replaceAll('"', '""') + '"';
    }).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
