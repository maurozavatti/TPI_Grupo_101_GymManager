import { prepararPanel } from '../../panel/estructura.ts'
import { ErrorAPI, solicitarAPI } from '../../servicios/api.ts'
import { incluyeRol } from '../../servicios/roles.ts'

interface Cliente {
  id: string
  nombre: string
  apellido: string
  dni: string
  activo: boolean
}

interface HistoriaClinica {
  antecedentes: string
  lesiones: string
  observaciones: string
  fechaActualizacion: string | null
  modificadoPor: string | null
}

const usuario = await prepararPanel('Historia clínica', ['ADMIN', 'ENTRENADOR', 'USUARIO'])

if (usuario) {
  const esPersonal = incluyeRol(usuario.rol, ['ADMIN', 'ENTRENADOR'])
  const el = <T extends HTMLElement>(selector: string): T => {
    const resultado = document.querySelector<T>(selector)
    if (!resultado) throw new Error(`Falta el elemento ${selector}`)
    return resultado
  }
  const selectorSeccion = el<HTMLElement>('#selector-seccion')
  const buscarCliente = el<HTMLInputElement>('#buscar-cliente-historia')
  const resultadosCliente = el<HTMLUListElement>('#resultados-cliente-historia')
  const tarjeta = el<HTMLElement>('#tarjeta-historia')
  const mensaje = el<HTMLParagraphElement>('#mensaje-historia')
  const formulario = el<HTMLFormElement>('#formulario-historia')
  const botonGuardar = el<HTMLButtonElement>('#guardar-historia')
  let clienteActual: Cliente | null = null

  function normalizarTexto(texto: string): string {
    return texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  }

  function limpiarCampos(): void {
    el<HTMLTextAreaElement>('#antecedentes').value = ''
    el<HTMLTextAreaElement>('#lesiones').value = ''
    el<HTMLTextAreaElement>('#observaciones').value = ''
  }

  async function cargarHistoria(clienteId?: string): Promise<void> {
    tarjeta.hidden = true
    mensaje.textContent = 'Cargando historia clínica...'
    const ruta = esPersonal && clienteId
      ? `/api/historia?clienteId=${encodeURIComponent(clienteId)}`
      : '/api/historia'

    try {
      const datos = await solicitarAPI<{
        cliente: Cliente
        historiaClinica: HistoriaClinica | null
      }>(ruta)
      clienteActual = datos.cliente
      el<HTMLElement>('#nombre-cliente').textContent =
        `${datos.cliente.apellido}, ${datos.cliente.nombre} · DNI ${datos.cliente.dni}`
      el<HTMLElement>('#estado-historia').textContent = datos.cliente.activo
        ? 'Ficha activa'
        : 'Ficha inactiva'
      limpiarCampos()
      if (datos.historiaClinica) {
        el<HTMLTextAreaElement>('#antecedentes').value = datos.historiaClinica.antecedentes
        el<HTMLTextAreaElement>('#lesiones').value = datos.historiaClinica.lesiones
        el<HTMLTextAreaElement>('#observaciones').value = datos.historiaClinica.observaciones
        const fecha = datos.historiaClinica.fechaActualizacion
          ? new Date(datos.historiaClinica.fechaActualizacion).toLocaleString('es-AR')
          : 'Fecha no disponible'
        const autor = datos.historiaClinica.modificadoPor
          ? ` · Modificada por ${datos.historiaClinica.modificadoPor}`
          : ''
        el<HTMLElement>('#fecha-historia').textContent = `Última actualización: ${fecha}${autor}`
      } else {
        el<HTMLElement>('#fecha-historia').textContent = 'Todavía no hay información cargada.'
      }
      tarjeta.hidden = false
      mensaje.textContent = ''
    } catch (error) {
      clienteActual = null
      mensaje.textContent = error instanceof Error ? error.message : 'No se pudo consultar la historia clínica.'
      mensaje.classList.add('estado-error')
    }
  }

  if (esPersonal) {
    selectorSeccion.hidden = false
    let clientes: Cliente[] = []

    function ocultarResultados(): void {
      resultadosCliente.replaceChildren()
      resultadosCliente.hidden = true
    }

    function elegirCliente(cliente: Cliente): void {
      buscarCliente.value = `${cliente.apellido}, ${cliente.nombre}${cliente.activo ? '' : ' (inactivo)'}`
      ocultarResultados()
      void cargarHistoria(cliente.id)
    }

    function mostrarResultados(textoBuscado = buscarCliente.value): void {
      const busqueda = normalizarTexto(textoBuscado.trim())
      resultadosCliente.replaceChildren()

      const coincidencias = clientes
        .filter((cliente) => {
          const texto = normalizarTexto(`${cliente.nombre} ${cliente.apellido} ${cliente.dni}`)
          return texto.includes(busqueda)
        })

      if (coincidencias.length === 0) {
        const item = document.createElement('li')
        item.className = 'sin-resultados'
        item.textContent = 'No se encontraron clientes.'
        resultadosCliente.append(item)
        resultadosCliente.hidden = false
        return
      }

      for (const cliente of coincidencias) {
        const item = document.createElement('li')
        const boton = document.createElement('button')
        boton.type = 'button'
        boton.className = `resultado-cliente${cliente.activo ? '' : ' inactivo'}`
        boton.textContent = `${cliente.apellido}, ${cliente.nombre} · DNI ${cliente.dni}${cliente.activo ? '' : ' (inactivo)'}`
        boton.addEventListener('click', () => elegirCliente(cliente))
        item.append(boton)
        resultadosCliente.append(item)
      }
      resultadosCliente.hidden = false
    }

    try {
      const datos = await solicitarAPI<{ clientes: Cliente[] }>('/api/clientes')
      clientes = datos.clientes
        .sort((a, b) => `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`, 'es'))
      mensaje.textContent = 'Buscá un cliente para consultar o actualizar su historia.'
    } catch (error) {
      mensaje.textContent = error instanceof Error ? error.message : 'No se pudo cargar el listado de clientes.'
      mensaje.classList.add('estado-error')
    }

    buscarCliente.addEventListener('input', () => {
      if (!buscarCliente.value.trim()) {
        tarjeta.hidden = true
        clienteActual = null
      }
      mostrarResultados()
    })
    buscarCliente.addEventListener('focus', () => mostrarResultados(''))
    buscarCliente.addEventListener('click', () => {
      if (resultadosCliente.hidden) mostrarResultados('')
    })
    document.addEventListener('pointerdown', evento => {
      if (evento.target instanceof Node && !selectorSeccion.contains(evento.target)) {
        ocultarResultados()
      }
    })
    selectorSeccion.addEventListener('focusout', evento => {
      if (evento.relatedTarget instanceof Node && !selectorSeccion.contains(evento.relatedTarget)) {
        ocultarResultados()
      }
    })
  } else {
    await cargarHistoria()
  }

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault()
    if (!clienteActual) return
    const clienteId = clienteActual.id
    const antecedentes = el<HTMLTextAreaElement>('#antecedentes').value.trim()
    const lesiones = el<HTMLTextAreaElement>('#lesiones').value.trim()
    const observaciones = el<HTMLTextAreaElement>('#observaciones').value.trim()
    if (!antecedentes && !lesiones && !observaciones) {
      mensaje.textContent = 'Completá al menos un campo de la historia clínica.'
      mensaje.classList.add('estado-error')
      return
    }

    botonGuardar.disabled = true
    mensaje.textContent = 'Guardando historia clínica...'
    mensaje.classList.remove('estado-error')
    try {
      await solicitarAPI('/api/historia', {
        method: 'POST',
        body: JSON.stringify({
          ...(esPersonal ? { clienteId } : {}),
          antecedentes,
          lesiones,
          observaciones,
        }),
      })
      await cargarHistoria(esPersonal ? clienteId : undefined)
      mensaje.textContent = 'Historia clínica guardada correctamente.'
    } catch (error) {
      mensaje.textContent = error instanceof Error ? error.message : 'No se pudo guardar la historia clínica.'
      mensaje.classList.add('estado-error')
      if (error instanceof ErrorAPI) {
        for (const campo of formulario.querySelectorAll<HTMLTextAreaElement>('textarea')) {
          campo.toggleAttribute('aria-invalid', error.campos.includes(campo.name))
        }
      }
    } finally {
      botonGuardar.disabled = false
    }
  })
}
