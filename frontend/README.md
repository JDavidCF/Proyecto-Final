# StockNova — Frontend integrado

## Requisitos
- Node.js 20.19+ o 22.12+
- Backend FastAPI ejecutándose en `http://127.0.0.1:8000`

## Instalación
```bash
npm install
```

Copia `frontend/.env.example` a `frontend/.env` para configurar la URL del backend:
`VITE_API_BASE_URL=http://127.0.0.1:8000`. Puedes cambiar el idioma inicial mediante
`VITE_APP_DEFAULT_LANG`; la preferencia que el usuario seleccione se
guarda en el navegador y tiene prioridad.

## Ejecutar
```bash
npm run dev
```
Abre la dirección que muestre Vite (normalmente `http://localhost:5173`).
La vista previa de producción (`npm run preview`) suele usar `http://localhost:4173`;
ambas direcciones locales están permitidas por CORS en FastAPI.

En Vercel o Netlify configura `VITE_API_BASE_URL` con la URL pública de tu backend
en Render (por ejemplo, `https://tu-api.onrender.com`) y vuelve a desplegar el frontend.
No uses `localhost` en esa variable para un sitio publicado: apuntaría al equipo de
cada visitante, no al backend de Render.

## Compilar
```bash
npm run build
```

El frontend utiliza los endpoints reales de FastAPI. No contiene credenciales; no compartas tu `.env` ni agregues claves privadas al frontend.

## Consideraciones de integración
- El backend registra ventas por producto; el frontend envía una petición por cada línea de venta.
- El backend almacena los datos comerciales opcionales de productos, perfiles y direcciones guardadas, favoritos, cotizaciones, solicitudes de soporte y notificaciones. Los productos de cuentas cliente exponen disponibilidad resumida, nunca el número exacto de existencias.
- El equipo puede marcar productos como destacados desde el formulario de productos; la tienda usa esa selección real para su portada y sección editorial. La preferencia queda guardada por la migración `f3c8d1a2e907`.
- Las fichas destacadas muestran la descripción, marca, presentación, garantía y características registradas. Para incluir origen, fabricante o creador, agrega cada dato en `Características` con formato `Origen: Colombia`, `Fabricante: Empresa` o `Creador: Nombre`; no requiere otra migración.
- El precio guardado en cada pedido es el precio vigente con descuento al crearlo; los pedidos también conservan su dirección de entrega y los eventos de estado.
- Los clientes crean pedidos desde el catálogo. **Historial de compras** es una página independiente del menú superior y muestra las compras de la sesión con fotos actuales del catálogo, estado, detalle, opción de repetir y cancelación de pedidos pendientes. La gestión operativa de pedidos sigue disponible para personal y no requiere una migración adicional.
- El catálogo permite buscar también en descripciones, presentación, garantía y características; las categorías se recorren en una sola fila con flechas o desplazamiento táctil.
- Aplica las migraciones documentadas en `../migrations/README` antes de usar las funciones nuevas con una base existente.
- Guarda las fotos locales en `frontend/public/images/productos/` y usa rutas como `/images/productos/SKU-123.webp` en `imagen_url`. También se admiten URLs HTTPS.
- El sistema no procesa pagos ni registra una ubicación geográfica o stock mínimo de producto.

## Asistente de IA
El asistente usa el proxy de Gemini del backend. Para habilitar respuestas, configura
`GEMINI_API_KEY` en el `.env` del backend (puedes partir de `.env.example`) y reinicia
FastAPI. `GEMINI_MODEL` es opcional; el backend usa el valor de ejemplo si se omite.
Sin la clave, el backend devuelve un error explícito de configuración. No pongas la clave
en `frontend/.env`, en variables `VITE_*` ni en el código del navegador.
Para preguntas sobre productos, el backend consulta el catálogo con su conexión de base
de datos y envía al modelo solo los campos comerciales públicos que coincidan. El modelo
no recibe acceso SQL ni información de clientes o cantidades exactas de inventario.

## Dictado por voz
El dictado usa Web Speech API cuando el navegador la ofrece; requiere permiso de
micrófono y un contexto seguro (HTTPS o `localhost`). La disponibilidad de idiomas
depende del navegador y del dispositivo. Según el navegador, el reconocimiento puede
procesarse mediante un servicio externo; evita dictar contraseñas o datos sensibles.
