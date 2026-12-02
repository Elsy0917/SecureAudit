export async function mount(root) {
    const byId = id => root.querySelector('#' + id);
    let actividadesBitacora = [];
    let reportesConsolidados = [];

    async function cargarReportes() {
      const datos = await api('reports');
      ({ reportes: reportesConsolidados, actividades: actividadesBitacora } = datos);
      const modulos = new Set(actividadesBitacora.map(actividad => actividad.modulo));
      byId('filtroModuloActividades').replaceChildren(new Option('Todos los módulos', ''), ...Array.from(modulos, modulo => new Option(modulo, modulo)));
      renderizarTablaReportes();
      renderizarActividadesSeleccionables();
    }

    let reporteActualVista = null;

    function badgeTipoReporte(tipo) {
      const clases = {
        'Seguridad': 'bg-primary-subtle text-primary border border-primary-subtle',
        'Actividad': 'bg-info-subtle text-info-emphasis border border-info-subtle',
        'Alertas': 'bg-danger-subtle text-danger border border-danger-subtle'
      };
      return `<span class="badge badge-type ${clases[tipo] || 'bg-secondary'}">${tipo}</span>`;
    }

    function renderizarTablaReportes() {
      const tipoFiltro = byId('filtroTipoReporte').value;
      const fechaFiltro = byId('filtroFechaReporte').value;
      const textoFiltro = byId('filtroBuscarReporte').value.toLowerCase().trim();

      const filtrados = reportesConsolidados.filter(rep =>
        (!tipoFiltro || rep.tipo_reporte === tipoFiltro) &&
        (!fechaFiltro || rep.fecha_generacion.split(' ')[0] === fechaFiltro) &&
        (!textoFiltro || rep.nombre_reporte.toLowerCase().includes(textoFiltro))
      );

      const tbody = byId('tablaReportesBody');
      const vacio = byId('estadoVacio');
      tbody.innerHTML = '';
      byId('contadorReportes').textContent = `${filtrados.length} reportes`;

      if (filtrados.length === 0) {
        vacio.classList.remove('d-none');
      } else {
        vacio.classList.add('d-none');
        filtrados.forEach(rep => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td class="ps-4 fw-semibold text-muted">#${rep.id_reporte}</td>
            <td class="fw-bold text-body">${escapeHtml(rep.nombre_reporte)}</td>
            <td>${badgeTipoReporte(rep.tipo_reporte)}</td>
            <td>${rep.fecha_generacion}</td>
            <td class="text-center"><span class="badge rounded-pill bg-body-tertiary text-body border">${rep.actividades_ids.length} registros</span></td>
            <td class="text-center pe-4">
              <button class="btn btn-sm btn-outline-primary" data-action="detail" data-item-id="${rep.id_reporte}"><i class="bi bi-file-earmark-text me-1"></i>Consultar</button>
            </td>
          `;
          tbody.appendChild(tr);
        });
      }
    }

    function renderizarActividadesSeleccionables() {
      const contenedor = byId('listaActividadesDisponibles');
      contenedor.innerHTML = '';
      actividadesBitacora.forEach(act => {
        const div = document.createElement('div');
        div.className = 'form-check py-1 border-bottom';
        div.id = 'actFila_' + act.id_actividad;
        div.innerHTML = `
          <input class="form-check-input check-actividad" type="checkbox" value="${act.id_actividad}" id="actCheck_${act.id_actividad}">
          <label class="form-check-label small w-100" for="actCheck_${act.id_actividad}">
            <div class="d-flex justify-content-between">
              <span><strong>#${act.id_actividad}</strong> [${escapeHtml(act.tipo_accion)}] - <strong>${escapeHtml(act.usuario)}</strong>: ${escapeHtml(act.descripcion)}</span>
              <span class="text-muted ms-2 text-nowrap">${act.fecha_hora}</span>
            </div>
          </label>
          <input class="form-control form-control-sm mt-2 d-none" id="actNota_${act.id_actividad}"
            aria-label="Observación para actividad ${act.id_actividad}" placeholder="Observación para esta actividad" maxlength="500" disabled>
        `;
        contenedor.appendChild(div);
      });
      root.querySelectorAll('.check-actividad').forEach(chk => {
        chk.addEventListener('change', () => {
          const nota = byId('actNota_' + chk.value);
          nota.disabled = !chk.checked;
          nota.classList.toggle('d-none', !chk.checked);
          byId('contadorSeleccionadas').textContent = `${root.querySelectorAll('.check-actividad:checked').length} seleccionadas`;
        });
      });
    }

    const hoy = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo' }).format(new Date());
    const niveles = ['Baja', 'Media', 'Alta'];

    function filtrarActividades() {
      const rango = byId('filtroRangoActividades').value;
      const modulo = byId('filtroModuloActividades').value;
      const severidad = byId('filtroSeveridadActividades').value;
      const fecha = new Date(hoy() + 'T00:00:00Z');
      fecha.setUTCDate(fecha.getUTCDate() - Number(rango));
      const desde = fecha.toISOString().slice(0, 10);
      for (const actividad of actividadesBitacora) {
        const coincide = (!rango || actividad.fecha_hora.slice(0, 10) >= desde)
          && (!modulo || actividad.modulo === modulo)
          && niveles.indexOf(actividad.severidad) >= niveles.indexOf(severidad);
        byId('actFila_' + actividad.id_actividad).hidden = !coincide;
      }
    }

    function actividadesSeleccionadas() {
      return Array.from(root.querySelectorAll('.check-actividad:checked'), c => Number(c.value));
    }

    function notasPara(ids) {
      return Object.fromEntries(ids.map(id => [id, byId('actNota_' + id).value]));
    }

    byId('formNuevoReporte').addEventListener('submit', request(async (e) => {
      const ids = actividadesSeleccionadas();
      const nombre = byId('inputNombreReporte').value;
      const tipo = byId('inputTipoReporte').value;
      const observaciones = byId('inputObservaciones').value;
      const notas_actividad = notasPara(ids);
      await api('report', { nombre, tipo, observaciones, ids, notas_actividad });
      bootstrap.Modal.getInstance(byId('modalNuevoReporte')).hide();
      e.target.reset();
      byId('contadorSeleccionadas').textContent = '0 seleccionadas';
      byId('filtroTipoReporte').value = '';
      byId('filtroFechaReporte').value = '';
      byId('filtroBuscarReporte').value = '';
      await cargarReportes();
      mostrarAlerta('Reporte generado correctamente.');
    }));

    function verReporte(idReporte) {
      const rep = reportesConsolidados.find(r => r.id_reporte === idReporte);
      if (rep) mostrarVistaPrevia(rep);
    }

    function verBorrador() {
      const seleccionadas = actividadesSeleccionadas();
      const ids = seleccionadas.length ? seleccionadas : actividadesBitacora
        .filter(act => !byId('actFila_' + act.id_actividad).hidden)
        .map(act => act.id_actividad);
      const modal = byId('modalNuevoReporte');
      modal.addEventListener('hidden.bs.modal', () => mostrarVistaPrevia({
        id_reporte: null,
        nombre_reporte: byId('inputNombreReporte').value.trim() || 'Reporte de auditoría',
        tipo_reporte: byId('inputTipoReporte').value,
        fecha_generacion: hoy(),
        observaciones: byId('inputObservaciones').value,
        actividades_ids: ids,
        notas_actividad: notasPara(ids),
      }), { once: true });
      bootstrap.Modal.getInstance(modal).hide();
    }

    function mostrarVistaPrevia(rep) {
      reporteActualVista = rep;

      byId('prevId').textContent = rep.id_reporte === null ? 'Borrador' : `#${rep.id_reporte}`;
      byId('prevTitulo').textContent = rep.nombre_reporte;
      byId('prevFecha').textContent = rep.fecha_generacion;
      byId('prevTipoBadge').innerHTML = badgeTipoReporte(rep.tipo_reporte);
      byId('prevObservaciones').textContent = rep.observaciones;

      const tbody = byId('prevTablaActividades');
      tbody.innerHTML = '';
      rep.actividades_ids.forEach(idAct => {
        const act = actividadesBitacora.find(a => a.id_actividad === idAct);
        if (act) tbody.innerHTML += `<tr><td>#${act.id_actividad}</td><td>${act.fecha_hora}</td><td>${escapeHtml(act.usuario)}</td><td><strong>${escapeHtml(act.tipo_accion)}</strong></td><td>${escapeHtml(act.descripcion)}</td><td><code>${escapeHtml(act.direccion_ip)}</code></td><td>${escapeHtml(rep.notas_actividad[idAct])}</td></tr>`;
      });
      bootstrap.Modal.getOrCreateInstance(byId('modalVerReporte')).show();
    }

    byId('btnExportarReporteCSV').addEventListener('click', () => {
      if (!reporteActualVista) return;
      const encabezados = ['id_reporte', 'nombre_reporte', 'tipo_reporte', 'id_actividad', 'fecha_hora', 'usuario', 'tipo_accion', 'descripcion', 'direccion_ip', 'observacion_actividad'];
      const filas = reporteActualVista.actividades_ids.map(idAct => {
        const act = actividadesBitacora.find(a => a.id_actividad === idAct);
        return [reporteActualVista.id_reporte, reporteActualVista.nombre_reporte, reporteActualVista.tipo_reporte,
          act.id_actividad, act.fecha_hora, act.usuario, act.tipo_accion, act.descripcion, act.direccion_ip, reporteActualVista.notas_actividad[idAct]];
      });
      downloadCsv('reporte_' + (reporteActualVista.id_reporte ?? 'borrador') + '_secureaudit.csv', [encabezados, ...filas]);
    });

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

    ['filtroTipoReporte', 'filtroFechaReporte'].forEach(id => byId(id).addEventListener('change', renderizarTablaReportes));
    ['filtroRangoActividades', 'filtroModuloActividades', 'filtroSeveridadActividades']
      .forEach(id => byId(id).addEventListener('change', filtrarActividades));
    byId('filtroBuscarReporte').addEventListener('input', renderizarTablaReportes);
    root.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        switch (button.dataset.action) {
        case 'dismiss': ocultarAlerta(); break;
        case 'detail': verReporte(Number(button.dataset.itemId)); break;
        case 'preview': verBorrador(); break;
        case 'print': window.print(); break;
        }
    });

    root.querySelector('[data-bs-target="#modalNuevoReporte"]').hidden = !can('CREAR_REPORTES');
    await cargarReportes();
}
