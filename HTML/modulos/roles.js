export async function mount(root) {
    const byId = id => root.querySelector('#' + id);
    let roles = [];
    let permisos = [];
    let rolPermisos = {};
    let rolActivoId;

    async function cargarRoles(id = rolActivoId) {
      const datos = await api('roles');
      ({ roles, permisos, matriz: rolPermisos } = datos);
      seleccionarRol(id ?? roles[0].id_rol);
    }

    function renderizarRoles() {
      const lista = byId('listaRoles');
      byId('contadorRoles').textContent = roles.length;
      lista.innerHTML = '';
      roles.forEach(rol => {
        const cantPermisos = (rolPermisos[rol.id_rol] || []).length;
        const item = document.createElement('div');
        item.className = `list-group-item role-item p-3 ${rol.id_rol === rolActivoId ? 'active' : ''}`;
        item.innerHTML = `
          <div class="d-flex justify-content-between align-items-center">
            <h6 class="mb-1 fw-bold">${escapeHtml(rol.nombre_rol)}</h6>
            <span class="badge rounded-pill ${rol.id_rol === rolActivoId ? 'bg-primary' : 'bg-body-tertiary text-body border'}">${cantPermisos} permisos</span>
          </div>
          <p class="mb-0 small text-muted">${escapeHtml(rol.descripcion || 'Sin descripción')}</p>
        `;
        item.addEventListener('click', () => seleccionarRol(rol.id_rol));
        lista.appendChild(item);
      });
    }

    function seleccionarRol(idRol) {
      rolActivoId = idRol;
      const rol = roles.find(r => r.id_rol === idRol);
      byId('tituloRolSeleccionado').textContent = rol.nombre_rol;
      byId('descripcionRolSeleccionado').textContent = rol.descripcion || '';
      renderizarRoles();
      renderizarMatrizPermisos();
    }

    function renderizarMatrizPermisos() {
      const contenedor = byId('contenedorPermisos');
      contenedor.innerHTML = '';
      const asignados = rolPermisos[rolActivoId] || [];
      const modulos = [...new Set(permisos.map(p => p.modulo))];

      modulos.forEach(modulo => {
        const permisosModulo = permisos.filter(p => p.modulo === modulo);
        const card = document.createElement('div');
        card.className = 'module-card';
        let rowsHTML = '';
        permisosModulo.forEach(perm => {
          const checked = asignados.includes(perm.id_permiso) ? 'checked' : '';
          rowsHTML += `
            <div class="d-flex justify-content-between align-items-center p-3 border-bottom">
              <div class="pe-3">
                <div class="d-flex align-items-center gap-2 mb-1"><span class="badge-code">${escapeHtml(perm.nombre_permiso)}</span></div>
                <div class="small text-muted">${escapeHtml(perm.descripcion)}</div>
              </div>
              <div class="form-check form-switch m-0">
                <input class="form-check-input switch-permiso" type="checkbox" role="switch" data-id="${perm.id_permiso}" ${checked}>
              </div>
            </div>
          `;
        });
        card.innerHTML = `<div class="module-header px-3 py-2 d-flex align-items-center gap-2"><i class="bi bi-folder2-open text-primary"></i><span>Módulo: ${escapeHtml(modulo)}</span></div><div class="bg-body-tertiary">${rowsHTML}</div>`;
        contenedor.appendChild(card);
      });
    }

    byId('btnGuardarPermisos').addEventListener('click', request(async () => {
      const id = rolActivoId;
      const ids = Array.from(root.querySelectorAll('.switch-permiso:checked'), c => Number(c.dataset.id));
      await api('matrix', { id, ids });
      await cargarRoles();
      mostrarAlerta('Permisos actualizados. Acción registrada en la bitácora.');
    }));

    byId('btnSeleccionarTodos').addEventListener('click', () => {
      const switches = root.querySelectorAll('.switch-permiso');
      const todosMarcados = Array.from(switches).every(s => s.checked);
      switches.forEach(s => s.checked = !todosMarcados);
    });

    byId('formNuevoRol').addEventListener('submit', request(async (e) => {
      const nombre = byId('inputNombreRol').value;
      const descripcion = byId('inputDescripcionRol').value;
      const { id } = await api('role', { nombre, descripcion });
      bootstrap.Modal.getInstance(byId('modalNuevoRol')).hide();
      e.target.reset();
      await cargarRoles(id);
      mostrarAlerta('Rol creado correctamente.');
    }));

    byId('formNuevoPermiso').addEventListener('submit', request(async (e) => {
      const modulo = byId('inputModuloPermiso').value;
      const nombre = byId('inputNombrePermiso').value.trim().toUpperCase().replace(/\s+/g, '_');
      const descripcion = byId('inputDescripcionPermiso').value;
      await api('permission', { modulo, nombre, descripcion });
      bootstrap.Modal.getInstance(byId('modalNuevoPermiso')).hide();
      e.target.reset();
      await cargarRoles();
      mostrarAlerta('Permiso agregado correctamente.');
    }));

    function mostrarAlerta(mensaje) {
      const alerta = byId('alertaFeedback');
      byId('alertaTexto').textContent = mensaje;
      alerta.classList.remove('d-none');
      alerta.classList.add('show');
    }

    function ocultarAlerta() {
      const alerta = byId('alertaFeedback');
      alerta.classList.remove('show');
      alerta.classList.add('d-none');
    }

    root.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        switch (button.dataset.action) {
        case 'dismiss': ocultarAlerta(); break;
        }
    });

    byId('btnGuardarPermisos').hidden = !currentSession.administrador;
    await cargarRoles();
}
