export async function mount(root) {
    const byId = id => root.querySelector('#' + id);
    let registrosActividad = [];
    let registrosFiltrados = [];

    function obtenerBadgeAccion(accion) {
      const estilos = {
        'LOGIN': 'bg-success-subtle text-success border border-success-subtle',
        'INSERT': 'bg-primary-subtle text-primary border border-primary-subtle',
        'UPDATE': 'bg-warning-subtle text-warning-emphasis border border-warning-subtle',
        'DELETE': 'bg-danger-subtle text-danger border border-danger-subtle',
        'LOGIN_FAILED': 'bg-dark text-white'
      };
      return `<span class="badge badge-action ${estilos[accion] || 'bg-secondary text-white'}">${accion}</span>`;
    }

    function renderizarTabla(datos) {
      const tbody = byId('tablaBitacoraBody');
      const estadoVacio = byId('estadoVacio');
      tbody.innerHTML = '';

      if (datos.length === 0) {
        estadoVacio.classList.remove('d-none');
      } else {
        estadoVacio.classList.add('d-none');
        datos.forEach(reg => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td class="ps-4 fw-semibold text-muted">#${reg.id_actividad}</td>
            <td class="text-nowrap">${reg.fecha_hora}</td>
            <td><div class="fw-semibold text-body">${escapeHtml(reg.usuario)}</div><div class="small text-muted">${escapeHtml(reg.nombre)}</div></td>
            <td>${obtenerBadgeAccion(reg.tipo_accion)}</td>
            <td>${escapeHtml(reg.modulo)}</td>
            <td>${escapeHtml(reg.severidad)}</td>
            <td>${escapeHtml(reg.descripcion)}</td>
            <td><span class="ip-badge">${escapeHtml(reg.direccion_ip)}</span></td>
            <td class="text-center pe-4">
              <button class="btn btn-sm btn-outline-primary" data-action="detail" data-item-id="${reg.id_actividad}"><i class="bi bi-eye"></i></button>
            </td>
          `;
          tbody.appendChild(tr);
        });
      }
      byId('kpiTotal').textContent = datos.length;
      byId('kpiLogin').textContent = datos.filter(d => d.tipo_accion === 'LOGIN').length;
      byId('kpiUpdate').textContent = datos.filter(d => d.tipo_accion === 'UPDATE').length;
      byId('kpiDelete').textContent = datos.filter(d => d.tipo_accion === 'DELETE').length;
      byId('textoPaginacion').textContent = `Mostrando ${datos.length} de ${registrosActividad.length} registros`;
    }

    function aplicarFiltros() {
      const usuario = byId('filtroUsuario').value;
      const accion = byId('filtroAccion').value;
      const modulo = byId('filtroModulo').value;
      const rol = byId('filtroRol').value;
      const severidad = byId('filtroSeveridad').value;
      const desde = byId('filtroFechaDesde').value;
      const hasta = byId('filtroFechaHasta').value;
      const texto = byId('filtroBusqueda').value.toLowerCase().trim();

      registrosFiltrados = registrosActividad.filter(reg => {
        const fechaReg = reg.fecha_hora.split(' ')[0];
        return (!usuario || reg.usuario === usuario) &&
               (!accion || reg.tipo_accion === accion) &&
               (!modulo || reg.modulo === modulo) &&
               (!rol || reg.nombre_rol === rol) &&
               (!severidad || reg.severidad === severidad) &&
               (!desde || fechaReg >= desde) &&
               (!hasta || fechaReg <= hasta) &&
               (!texto || [reg.descripcion, reg.direccion_ip, reg.nombre, reg.usuario, reg.tipo_accion].some(campo => campo.toLowerCase().includes(texto)));
      });
      renderizarTabla(registrosFiltrados);
    }

    function verDetalle(idActividad) {
      const reg = registrosActividad.find(r => r.id_actividad === idActividad);
      if (!reg) return;
      byId('detId').textContent = reg.id_actividad;
      byId('detFecha').textContent = reg.fecha_hora;
      byId('detUsuario').textContent = `${reg.nombre} (@${reg.usuario})`;
      byId('detRol').textContent = reg.nombre_rol ?? '—';
      byId('detAccion').innerHTML = obtenerBadgeAccion(reg.tipo_accion);
      byId('detIp').textContent = reg.direccion_ip;
      byId('detDescripcion').textContent = reg.descripcion;
      bootstrap.Modal.getOrCreateInstance(byId('modalDetalleActividad')).show();
    }

    byId('btnExportarCSV').addEventListener('click', () => {
      const encabezados = ['id_actividad', 'fecha_hora', 'usuario', 'nombre_rol', 'tipo_accion', 'modulo', 'severidad', 'descripcion', 'direccion_ip'];
      const filas = registrosFiltrados.map(r => encabezados.map(campo => r[campo]));
      downloadCsv('bitacora_secureaudit.csv', [encabezados, ...filas]);
    });

    const filtros = ['filtroUsuario', 'filtroAccion', 'filtroModulo', 'filtroRol', 'filtroSeveridad', 'filtroFechaDesde', 'filtroFechaHasta'];
    filtros.forEach(id => byId(id).addEventListener('change', aplicarFiltros));
    byId('filtroBusqueda').addEventListener('input', aplicarFiltros);
    byId('btnLimpiarFiltros').addEventListener('click', () => {
      [...filtros, 'filtroBusqueda'].forEach(id => byId(id).value = '');
      aplicarFiltros();
    });

    root.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        switch (button.dataset.action) {
        case 'detail': verDetalle(Number(button.dataset.itemId)); break;
        }
    });

    registrosActividad = await api('activity');
    const usuarios = new Set(registrosActividad.map(reg => reg.usuario));
    const filtro = byId('filtroUsuario');
    for (const usuario of usuarios) filtro.add(new Option(usuario, usuario));
    const filtroModulo = byId('filtroModulo');
    for (const modulo of new Set(registrosActividad.map(reg => reg.modulo))) filtroModulo.add(new Option(modulo, modulo));
    const filtroRol = byId('filtroRol');
    for (const rol of new Set(registrosActividad.map(reg => reg.nombre_rol).filter(Boolean))) filtroRol.add(new Option(rol, rol));
    aplicarFiltros();
}
