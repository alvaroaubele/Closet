# Closet Atelier

PWA mobile-first de gestión inteligente de armario, curaduría de estilo, grafo de combinaciones, crítica pre-compra y try-on digital calibrado a tus medidas.

## Flujo Progresivo por Tandas (Google Drive)

1. Sube fotos de una tanda de prendas a `Closet Project/01_inbox/` en Google Drive.
2. Ejecuta la ingesta:
   ```bash
   npm run ingest
   ```
   (Con `GEMINI_API_KEY` configurada, cataloga automáticamente categoría, color, tejido, formalidad y estaciones usando `gemini-4-hydrogen`; luego mueve las fotos procesadas a `02_catalog/`.)

## Desarrollo Local

```bash
npm install
npm run dev
```

Opcionalmente define `GEMINI_API_KEY` en `.env.local` para activar la crítica en vivo con `gemini-4-neon` (sin la clave, el motor local de grafo de compatibilidad funciona al 100%).

## Módulos

- **Inventario (`/`)**: catálogo filtrable, indicadores de transición de peso y conexiones por prenda.
- **Grafo & Looks**: red interactiva de compatibilidad y lookbook generado automáticamente.
- **Auditoría**: qué eliminar (baja sinergia / fuera de estilo) y qué añadir priorizando compras inmunes a la transición de peso.
- **Modo Tienda (Crítica)**: evalúa una prenda candidata antes de comprar y muestra exactamente con qué prendas de tu armario combina.
- **Try-On & Medidas**: avatar calibrado (1.88 m, 97 → 85 kg) y seguimiento de evolución.
- **Calibrador de Estilo**: presets editables y sliders en vivo (arranca en *Smart-Casual / Minimalista Atemporal*).
