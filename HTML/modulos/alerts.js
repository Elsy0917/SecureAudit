export async function mount(root) {
    const byId = id => root.querySelector('#' + id);
    let alertasSeguridad = [];

    async function cargarAlertas() {
      alertasSeguridad = await api('alerts');
      renderizarAlertas();
    }

    function badgeSeveridad(sev) {
      if (sev === 'Alta') return '<span class="badge bg-danger"><i class="bi bi-exclamation-octagon me-1"></i>Severidad Alta</span>';
      if (sev === 'Media') return '<span class="badge bg-warning text-dark"><i class="bi bi-exclamation-triangle me-1"></i>Severidad Media</span>';
      return '<span class="badge bg-primary"><i class="bi bi-info-circle me-1"></i>Severidad Baja</span>';
    }

    function badgeEstado(est) {
      if (est === 'Pendiente') return '<span class="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle">Pendiente</span>';
      if (est === 'En Revisión') return '<span class="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle">En Revisión</span>';
      return '<span class="badge rounded-pill bg-success-subtle text-success border border-success-subtle">Resuelta</span>';
    }

    function renderizarAlertas() {
      const estadoFiltro = byId('filtroEstado').value;
      const sevFiltro = byId('filtroSeveridad').value;
      const reglaFiltro = byId('filtroTipoRegla').value;
      const textoFiltro = byId('filtroTexto').value.toLowerCase().trim();

      const filtradas = alertasSeguridad.filter(a =>
        (!estadoFiltro || a.estado === estadoFiltro) &&
        (!sevFiltro || a.severidad === sevFiltro) &&
        (!reglaFiltro || a.tipo_regla === reglaFiltro) &&
        (!textoFiltro || a.usuario.toLowerCase().includes(textoFiltro) || a.direccion_ip.includes(textoFiltro))
      );

      const contenedor = byId('contenedorAlertas');
      const vacio = byId('estadoVacio');
      contenedor.innerHTML = '';

      if (filtradas.length === 0) {
        vacio.classList.remove('d-none');
      } else {
        vacio.classList.add('d-none');
        filtradas.forEach(alerta => {
          const claseSev = alerta.severidad === 'Alta' ? 'sev-alta' : (alerta.severidad === 'Media' ? 'sev-media' : 'sev-baja');
          const claseRes = alerta.estado === 'Resuelta' ? 'alert-resuelta' : 'bg-body-tertiary';
          const card = document.createElement('div');
          card.className = `card alert-card shadow-sm ${claseSev} ${claseRes}`;
          card.innerHTML = `
            <div class="card-body">
              <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                <div class="d-flex flex-wrap align-items-center gap-2">
                  <span class="fw-bold text-muted">#${alerta.id_alerta}</span>
                  ${badgeSeveridad(alerta.severidad)}
                  <h6 class="mb-0 fw-bold text-body">${escapeHtml(alerta.tipo_regla)}</h6>
                </div>
                <div class="d-flex align-items-center gap-2">
                  ${badgeEstado(alerta.estado)}
                  <small class="text-muted"><i class="bi bi-clock me-1"></i>${alerta.fecha_hora}</small>
                </div>
              </div>
              <p class="mb-2 text-secondary small">${escapeHtml(alerta.descripcion)}</p>
              ${alerta.observacion ? `<div class="alert alert-light border py-1 px-2 mb-2 small"><strong>Nota:</strong> ${escapeHtml(alerta.observacion)}</div>` : ''}
              <div class="d-flex flex-wrap justify-content-between align-items-center pt-2 border-top gap-2">
                <div class="d-flex flex-wrap align-items-center gap-3 small">
                  <span><i class="bi bi-person-fill text-primary me-1"></i><strong>Usuario:</strong> ${escapeHtml(alerta.usuario)}</span>
                  <span><i class="bi bi-hdd-network text-primary me-1"></i><strong>IP:</strong> <span class="ip-badge">${escapeHtml(alerta.direccion_ip)}</span></span>
                </div>
                <div class="d-flex gap-2">
                  ${can('GESTIONAR_ALERTAS') && alerta.estado !== 'Resuelta' ? `<button class="btn btn-sm btn-outline-success" data-action="resolve" data-item-id="${alerta.id_alerta}"><i class="bi bi-check-lg me-1"></i>Resolver Rápido</button>` : ''}
                  <button class="btn btn-sm btn-primary" ${can('GESTIONAR_ALERTAS') ? '' : 'hidden'} data-action="manage" data-item-id="${alerta.id_alerta}"><i class="bi bi-sliders me-1"></i>Gestionar</button>
                </div>
              </div>
            </div>
          `;
          contenedor.appendChild(card);
        });
      }

      byId('kpiPendientes').textContent = alertasSeguridad.filter(a => a.estado === 'Pendiente').length;
      byId('kpiAlta').textContent = alertasSeguridad.filter(a => a.severidad === 'Alta' && a.estado !== 'Resuelta').length;
      byId('kpiRevision').textContent = alertasSeguridad.filter(a => a.estado === 'En Revisión').length;
      byId('kpiResueltas').textContent = alertasSeguridad.filter(a => a.estado === 'Resuelta').length;
    }

    function abrirGestion(idAlerta) {
      const alerta = alertasSeguridad.find(a => a.id_alerta === idAlerta);
      if (!alerta) return;
      byId('gestId').textContent = alerta.id_alerta;
      byId('gestIdHidden').value = alerta.id_alerta;
      byId('gestTitulo').textContent = alerta.tipo_regla;
      byId('gestDescripcion').textContent = alerta.descripcion;
      byId('gestUsuario').textContent = alerta.usuario;
      byId('gestIp').textContent = alerta.direccion_ip;
      byId('gestFecha').textContent = alerta.fecha_hora;
      byId('gestNuevoEstado').value = alerta.estado;
      byId('gestObservacion').value = alerta.observacion || '';
      bootstrap.Modal.getOrCreateInstance(byId('modalGestionarAlerta')).show();
    }

    byId('formGestionarAlerta').addEventListener('submit', request(async () => {
      const id = Number(byId('gestIdHidden').value);
      const estado = byId('gestNuevoEstado').value;
      const observacion = byId('gestObservacion').value;
      await api('alert', { id, estado, observacion });
      bootstrap.Modal.getInstance(byId('modalGestionarAlerta')).hide();
      await cargarAlertas();
      mostrarAlerta('Alerta actualizada.');
    }));

    const resolverRapido = id => request(async () => {
      const alerta = alertasSeguridad.find(item => item.id_alerta === id);
      await api('alert', { id, estado: 'Resuelta', observacion: alerta.observacion || 'Incidente revisado y cerrado desde el panel.' });
      await cargarAlertas();
      mostrarAlerta('Alerta resuelta.');
    })();

    byId('btnMarcarTodasRevisadas').addEventListener('click', request(async () => {
      await api('review-alerts', {});
      byId('filtroEstado').value = 'En Revisión';
      await cargarAlertas();
      mostrarAlerta('Las alertas pendientes pasaron a revisión.');
    }));

    byId('btnSimularAlerta').addEventListener('click', request(async () => {
      await api('simulate-alert', {});
      byId('filtroEstado').value = 'Pendiente';
      await cargarAlertas();
      mostrarAlerta('Alerta de prueba generada.');
    }));

    function mostrarAlerta(msg) {
      const el = byId('alertaFeedback');
      byId('alertaTexto').textContent = msg;
      el.classList.remove('d-none');
      el.classList.add('show');
    }

    function ocultarAlerta() {
      const el = byId('alertaFeedback');
      el.classList.remove('show');
      el.classList.add('d-none');
    }

    ['filtroEstado', 'filtroSeveridad', 'filtroTipoRegla'].forEach(id => byId(id).addEventListener('change', renderizarAlertas));
    byId('filtroTexto').addEventListener('input', renderizarAlertas);
    root.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        switch (button.dataset.action) {
        case 'dismiss': ocultarAlerta(); break;
        case 'resolve': resolverRapido(Number(button.dataset.itemId)); break;
        case 'manage': abrirGestion(Number(button.dataset.itemId)); break;
        }
    });

    for (const id of ['btnMarcarTodasRevisadas', 'btnSimularAlerta']) {
      byId(id).hidden = !can('GESTIONAR_ALERTAS');
    }
    await cargarAlertas();
}
